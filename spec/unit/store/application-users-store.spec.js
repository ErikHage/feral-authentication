import { createPinia, setActivePinia } from 'pinia';
import { useAccessStore, useApplicationUsersStore } from '@/store';
import accessApi from '@/api/access-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/access-api', () => ({
    default: {
        fetchAccess: vi.fn(),
        fetchUsersOfApplication: vi.fn(),
        grantApplication: vi.fn(),
        removeApplication: vi.fn(),
    },
}));

const feralAuthentication = { applicationId: 'app-1', applicationName: 'Feral Authentication', isAuthenticationService: true };
const billing = { applicationId: 'app-2', applicationName: 'Billing', isAuthenticationService: false };

const alice = { userId: 'user-1', username: 'alice', firstName: 'Alice', lastName: 'Smith', isSuspended: false, roles: [] };
const bob = { userId: 'user-2', username: 'bob', firstName: 'Bob', lastName: 'Jones', isSuspended: false, roles: [] };

describe('useApplicationUsersStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useApplicationUsersStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no users, not loading, and no load error', () => {
        expect(store.$state).toEqual({ applicationUsers: [], loading: false, applicationUsersLoadError: null });
    });

    describe('fetchUsersOfApplication', () => {
        it("loads the application's users", async () => {
            accessApi.fetchUsersOfApplication.mockResolvedValue([alice]);

            await store.fetchUsersOfApplication('app-2');

            expect(accessApi.fetchUsersOfApplication).toHaveBeenCalledWith('a-token', 'app-2');
            expect(store.applicationUsers).toEqual([alice]);
            expect(store.loading).toBe(false);
        });

        it("says why they couldn't be loaded", async () => {
            accessApi.fetchUsersOfApplication.mockRejectedValue(httpError(500));

            await store.fetchUsersOfApplication('app-2');

            expect(store.applicationUsersLoadError).toBe("Couldn't load the application's users: the service failed (500)");
            expect(store.loading).toBe(false);
        });
    });

    // Through the access store's grant, so the two pages say the same
    describe('addUser', () => {
        it("grants the application, as the access store does, and reloads the list", async () => {
            accessApi.fetchAccess.mockResolvedValue({ userId: 'user-2', applications: [] });
            accessApi.fetchUsersOfApplication.mockResolvedValue([alice, bob]);
            const grant = vi.spyOn(useAccessStore(), 'grantApplication');

            const added = await store.addUser(bob, billing, feralAuthentication);

            expect(grant).toHaveBeenCalledWith('user-2', billing, feralAuthentication);
            expect(accessApi.grantApplication.mock.calls).toEqual([
                ['a-token', 'user-2', 'app-1'],
                ['a-token', 'user-2', 'app-2'],
            ]);
            expect(added).toBe(true);
            expect(store.applicationUsers).toEqual([alice, bob]);
        });

        it('reloads the list after a failed grant, which may have granted the first of two', async () => {
            accessApi.fetchAccess.mockResolvedValue({ userId: 'user-2', applications: [] });
            accessApi.grantApplication.mockResolvedValueOnce().mockRejectedValueOnce(httpError(500));
            accessApi.fetchUsersOfApplication.mockResolvedValue([alice]);

            const added = await store.addUser(bob, billing, feralAuthentication);

            expect(added).toBe(false);
            expect(accessApi.fetchUsersOfApplication).toHaveBeenCalledWith('a-token', 'app-2');
        });
    });

    describe('removeUser', () => {
        it("removes the application from the user, as the access store does, and reloads the list", async () => {
            store.$patch({ applicationUsers: [alice, bob] });
            accessApi.fetchUsersOfApplication.mockResolvedValue([alice]);

            const removed = await store.removeUser(bob, billing);

            expect(accessApi.removeApplication).toHaveBeenCalledWith('a-token', 'user-2', 'app-2');
            expect(lastMessage()).toEqual({ color: 'success', text: 'Removed access to Billing' });
            expect(removed).toBe(true);
            expect(store.applicationUsers).toEqual([alice]);
        });

        it('says why it was refused, and keeps the list', async () => {
            store.$patch({ applicationUsers: [alice, bob] });
            accessApi.removeApplication.mockRejectedValue(httpError(409));

            const removed = await store.removeUser(bob, billing);

            expect(removed).toBe(false);
            expect(lastMessage().color).toBe('error');
            expect(accessApi.fetchUsersOfApplication).not.toHaveBeenCalled();
            expect(store.applicationUsers).toEqual([alice, bob]);
        });
    });
});
