import { createPinia, setActivePinia } from 'pinia';
import { useRolesStore } from '@/store';
import rolesApi from '@/api/roles-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/roles-api', () => ({
    default: {
        fetchRolesOfApplication: vi.fn(),
        addRole: vi.fn(),
        updateRole: vi.fn(),
        deleteRole: vi.fn(),
    },
}));

const role = { roleId: 'role-1', name: 'users_read', description: 'Reads users' };

describe('useRolesStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useRolesStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no roles and no load error', () => {
        expect(store.$state).toEqual({
            roles: [],
            loading: false,
            rolesLoadError: null,
        });
    });

    describe('fetchRolesOfApplication', () => {
        it("loads the application's roles with the stored token", async () => {
            rolesApi.fetchRolesOfApplication.mockResolvedValue([role]);

            await store.fetchRolesOfApplication('app-1');

            expect(rolesApi.fetchRolesOfApplication).toHaveBeenCalledWith('a-token', 'app-1');
            expect(store.roles).toEqual([role]);
            expect(store.loading).toBe(false);
        });

        it('is loading while the roles are fetched', async () => {
            let finish;
            rolesApi.fetchRolesOfApplication.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const fetching = store.fetchRolesOfApplication('app-1');

            expect(store.loading).toBe(true);
            finish([]);
            await fetching;
            expect(store.loading).toBe(false);
        });

        it('keeps the previous roles and shows the error when it fails', async () => {
            store.$patch({ roles: [role] });
            rolesApi.fetchRolesOfApplication.mockRejectedValue(httpError(403));

            await store.fetchRolesOfApplication('app-1');

            expect(store.roles).toEqual([role]);
            expect(store.loading).toBe(false);
            expect(store.rolesLoadError).toBe("Couldn't load the roles: you don't have permission");
        });

        it('forgets an earlier failure once a load succeeds', async () => {
            rolesApi.fetchRolesOfApplication.mockRejectedValueOnce(httpError(403)).mockResolvedValueOnce([]);

            await store.fetchRolesOfApplication('app-1');
            await store.fetchRolesOfApplication('app-1');

            expect(store.rolesLoadError).toBeNull();
        });
    });

    describe('addRole', () => {
        it('adds the role to the application, names it, and resolves to the role added', async () => {
            rolesApi.addRole.mockResolvedValue({ ...role, applicationId: 'app-1' });

            const saved = await store.addRole('app-1', role);

            expect(rolesApi.addRole).toHaveBeenCalledWith('a-token', 'app-1', role);
            expect(saved).toEqual({ ...role, applicationId: 'app-1' });
            expect(lastMessage()).toEqual({ color: 'success', text: 'Role users_read added' });
        });

        it('says what a role name may be, when the service refuses it (400)', async () => {
            rolesApi.addRole.mockRejectedValue(httpError(400));

            const saved = await store.addRole('app-1', role);

            expect(saved).toBeNull();
            expect(lastMessage()).toEqual({
                color: 'error',
                text: "Couldn't add the role users_read: a role name is lower case letters, digits and underscores, starting with a letter",
            });
        });

        it('says the name is taken, when the service finds it is (409)', async () => {
            rolesApi.addRole.mockRejectedValue(httpError(409));

            await store.addRole('app-1', role);

            expect(lastMessage().text).toBe(
                "Couldn't add the role users_read: the application has a role of that name already, or this is the admin role");
        });
    });

    describe('updateRole', () => {
        it('saves the role, names it, and resolves to true', async () => {
            rolesApi.updateRole.mockResolvedValue({});

            const saved = await store.updateRole(role);

            expect(rolesApi.updateRole).toHaveBeenCalledWith('a-token', role);
            expect(saved).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Role users_read saved' });
        });

        it('resolves to false, and says why, when it fails', async () => {
            rolesApi.updateRole.mockRejectedValue(httpError(500));

            const saved = await store.updateRole(role);

            expect(saved).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't save the role users_read: the service failed (500)" });
        });
    });

    describe('deleteRole', () => {
        it('deletes the role, names it, and resolves to true', async () => {
            rolesApi.deleteRole.mockResolvedValue();

            const deleted = await store.deleteRole(role);

            expect(rolesApi.deleteRole).toHaveBeenCalledWith('a-token', 'role-1');
            expect(deleted).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Role users_read deleted' });
        });

        it('says the admin role cannot go, when the service refuses (409)', async () => {
            rolesApi.deleteRole.mockRejectedValue(httpError(409));

            const deleted = await store.deleteRole(role);

            expect(deleted).toBe(false);
            expect(lastMessage()).toEqual({
                color: 'error', text: "Couldn't delete the role users_read: the admin role of this service cannot be deleted",
            });
        });
    });
});
