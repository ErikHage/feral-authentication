import { createPinia, setActivePinia } from 'pinia';
import { useAccessStore } from '@/store';
import accessApi from '@/api/access-api';
import rolesApi from '@/api/roles-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage, messages } from '../../helpers/notifications';

vi.mock('@/api/access-api', () => ({
    default: {
        fetchAccess: vi.fn(),
        grantApplication: vi.fn(),
        removeApplication: vi.fn(),
        grantRole: vi.fn(),
        removeRole: vi.fn(),
    },
}));

vi.mock('@/api/roles-api', () => ({
    default: {
        fetchRolesOfApplication: vi.fn(),
    },
}));

const feralAuthentication = { applicationId: 'app-1', applicationName: 'Feral Authentication', isAuthenticationService: true };
const billing = { applicationId: 'app-2', applicationName: 'Billing', isAuthenticationService: false };

const admin = { roleId: 'role-1', name: 'admin', description: 'Administers this service' };
const usersRead = { roleId: 'role-2', name: 'users_read', description: 'Reads users' };
const invoicesRead = { roleId: 'role-3', name: 'invoices_read', description: 'Reads invoices' };
const rolesOf = { 'app-1': [admin, usersRead], 'app-2': [invoicesRead] };

const accessWith = (userId, ...granted) => ({
    userId,
    applications: granted.map(({ applicationId, applicationName }) => ({ applicationId, applicationName, roles: [] })),
});

describe('useAccessStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useAccessStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
        rolesApi.fetchRolesOfApplication.mockImplementation(async (token, applicationId) => rolesOf[applicationId]);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no access and no load error', () => {
        expect(store.$state).toEqual({ access: null, rolesByApplication: {}, accessLoadError: null });
    });

    describe('loadAccess', () => {
        it("loads the user's access, and every role of each application they have", async () => {
            const access = accessWith('user-2', feralAuthentication, billing);
            accessApi.fetchAccess.mockResolvedValue(access);

            await store.loadAccess('user-2');

            expect(accessApi.fetchAccess).toHaveBeenCalledWith('a-token', 'user-2');
            expect(rolesApi.fetchRolesOfApplication).toHaveBeenCalledWith('a-token', 'app-1');
            expect(rolesApi.fetchRolesOfApplication).toHaveBeenCalledWith('a-token', 'app-2');
            expect(store.access).toEqual(access);
            expect(store.rolesByApplication).toEqual(rolesOf);
        });

        it('loads nothing, and says why, when it fails', async () => {
            store.$patch({ access: accessWith('user-1', billing), rolesByApplication: { 'app-2': [invoicesRead] } });
            accessApi.fetchAccess.mockRejectedValue(httpError(404));

            await store.loadAccess('user-9');

            expect(store.access).toBeNull();
            expect(store.rolesByApplication).toEqual({});
            expect(store.accessLoadError).toBe("Couldn't load the user's access: it wasn't found");
        });

        it('forgets an earlier failure once a load succeeds', async () => {
            accessApi.fetchAccess.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce(accessWith('user-1'));

            await store.loadAccess('user-1');
            await store.loadAccess('user-1');

            expect(store.accessLoadError).toBeNull();
        });

        // Choosing users in quick succession: alice's access answers after bob's
        it('keeps the later choice when an earlier one answers last', async () => {
            let answerForAlice;
            accessApi.fetchAccess
                .mockReturnValueOnce(new Promise(resolve => { answerForAlice = resolve; }))
                .mockResolvedValueOnce(accessWith('user-2', billing));

            const loadingAlice = store.loadAccess('user-1');
            await store.loadAccess('user-2');
            answerForAlice(accessWith('user-1', feralAuthentication));
            await loadingAlice;

            expect(store.access.userId).toBe('user-2');
        });

        it('says nothing of an earlier choice that fails after a later one', async () => {
            let failForAlice;
            accessApi.fetchAccess
                .mockReturnValueOnce(new Promise((resolve, reject) => { failForAlice = reject; }))
                .mockResolvedValueOnce(accessWith('user-2'));

            const loadingAlice = store.loadAccess('user-1');
            await store.loadAccess('user-2');
            failForAlice(httpError(500));
            await loadingAlice;

            expect(store.access.userId).toBe('user-2');
            expect(store.accessLoadError).toBeNull();
        });

        it('drops a load still running when the access is cleared', async () => {
            let answerForAlice;
            accessApi.fetchAccess.mockReturnValueOnce(new Promise(resolve => { answerForAlice = resolve; }));

            const loadingAlice = store.loadAccess('user-1');
            store.clearAccess();
            answerForAlice(accessWith('user-1'));
            await loadingAlice;

            expect(store.access).toBeNull();
        });
    });

    describe('grantApplication', () => {
        it("grants it, says so, reloads the user's access, and resolves to true", async () => {
            store.$patch({ access: accessWith('user-2', feralAuthentication) });
            accessApi.fetchAccess.mockResolvedValue(accessWith('user-2', feralAuthentication, billing));

            const saved = await store.grantApplication('user-2', billing, feralAuthentication);

            expect(accessApi.grantApplication).toHaveBeenCalledTimes(1);
            expect(accessApi.grantApplication).toHaveBeenCalledWith('a-token', 'user-2', 'app-2');
            expect(saved).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Granted Billing' });
            expect(store.access.applications.map(each => each.applicationId)).toEqual(['app-1', 'app-2']);
        });

        // Every login goes through this service's own application
        it("grants this service's application first, to a user without it, and says so", async () => {
            store.$patch({ access: accessWith('user-1') });
            accessApi.fetchAccess.mockResolvedValue(accessWith('user-1', feralAuthentication, billing));

            await store.grantApplication('user-1', billing, feralAuthentication);

            expect(accessApi.grantApplication.mock.calls).toEqual([
                ['a-token', 'user-1', 'app-1'],
                ['a-token', 'user-1', 'app-2'],
            ]);
            expect(lastMessage()).toEqual({
                color: 'success',
                text: 'Granted Billing, and Feral Authentication, which every login goes through',
            });
        });

        it("grants this service's application once, when it is the one chosen", async () => {
            store.$patch({ access: accessWith('user-1') });
            accessApi.fetchAccess.mockResolvedValue(accessWith('user-1', feralAuthentication));

            await store.grantApplication('user-1', feralAuthentication, feralAuthentication);

            expect(accessApi.grantApplication.mock.calls).toEqual([['a-token', 'user-1', 'app-1']]);
            expect(lastMessage().text).toBe('Granted Feral Authentication');
        });

        it("says what failed, reloads in case the first grant went through, and resolves to false", async () => {
            store.$patch({ access: accessWith('user-1') });
            accessApi.grantApplication.mockResolvedValueOnce().mockRejectedValueOnce(httpError(500));
            accessApi.fetchAccess.mockResolvedValue(accessWith('user-1', feralAuthentication));

            const saved = await store.grantApplication('user-1', billing, feralAuthentication);

            expect(saved).toBe(false);
            expect(messages().at(-1)).toEqual({ color: 'error', text: "Couldn't grant Billing: the service failed (500)" });
            expect(store.access.applications.map(each => each.applicationId)).toEqual(['app-1']);
        });

        // Reading the other user's access only to see if they have this service
        it('leaves alone a user chosen while it saves', async () => {
            store.$patch({ access: accessWith('user-1') });
            accessApi.fetchAccess.mockResolvedValue(accessWith('user-2', feralAuthentication));

            await store.grantApplication('user-2', billing, feralAuthentication);

            expect(accessApi.fetchAccess.mock.calls).toEqual([['a-token', 'user-2']]);
            expect(store.access.userId).toBe('user-1');
        });

        // As the Users tab of an application adds them
        describe('to a user whose access is not shown', () => {
            it("reads their access, and grants this service's application first if they lack it", async () => {
                accessApi.fetchAccess.mockResolvedValue(accessWith('user-2'));

                const saved = await store.grantApplication('user-2', billing, feralAuthentication);

                expect(accessApi.fetchAccess.mock.calls).toEqual([['a-token', 'user-2']]);
                expect(accessApi.grantApplication.mock.calls).toEqual([
                    ['a-token', 'user-2', 'app-1'],
                    ['a-token', 'user-2', 'app-2'],
                ]);
                expect(saved).toBe(true);
                expect(lastMessage().text).toBe('Granted Billing, and Feral Authentication, which every login goes through');
                expect(store.access).toBeNull();
            });

            it("grants only the application chosen to a user who has this service's", async () => {
                accessApi.fetchAccess.mockResolvedValue(accessWith('user-2', feralAuthentication));

                await store.grantApplication('user-2', billing, feralAuthentication);

                expect(accessApi.grantApplication.mock.calls).toEqual([['a-token', 'user-2', 'app-2']]);
                expect(lastMessage().text).toBe('Granted Billing');
            });

            it("says what failed, and grants nothing, when their access can't be read", async () => {
                accessApi.fetchAccess.mockRejectedValue(httpError(500));

                const saved = await store.grantApplication('user-2', billing, feralAuthentication);

                expect(saved).toBe(false);
                expect(accessApi.grantApplication).not.toHaveBeenCalled();
                expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't grant Billing: the service failed (500)" });
            });
        });
    });

    describe.each([
        ['removeApplication', billing, 'removeApplication', 'app-2', 'Removed access to Billing',
            "Couldn't remove access to Billing", 'that would leave no admin, or end your own access'],
        ['grantRole', invoicesRead, 'grantRole', 'role-3', 'Granted the role invoices_read',
            "Couldn't grant the role invoices_read", 'the user has no access to its application'],
        ['removeRole', admin, 'removeRole', 'role-1', 'Removed the role admin',
            "Couldn't remove the role admin", 'that would leave no admin, or remove your own admin role'],
    ])('%s', (action, item, apiAction, id, success, whatFailed, conflict) => {
        beforeEach(() => {
            store.$patch({ access: accessWith('user-2', feralAuthentication, billing) });
            accessApi.fetchAccess.mockResolvedValue(accessWith('user-2', feralAuthentication, billing));
        });

        it("saves, says so, reloads the user's access, and resolves to true", async () => {
            const saved = await store[action]('user-2', item);

            expect(accessApi[apiAction]).toHaveBeenCalledWith('a-token', 'user-2', id);
            expect(saved).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: success });
            expect(accessApi.fetchAccess).toHaveBeenCalledWith('a-token', 'user-2');
        });

        it('says why the service refused (409), reloads nothing, and resolves to false', async () => {
            accessApi[apiAction].mockRejectedValue(httpError(409));

            const saved = await store[action]('user-2', item);

            expect(saved).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: `${whatFailed}: ${conflict}` });
            expect(accessApi.fetchAccess).not.toHaveBeenCalled();
        });
    });
});
