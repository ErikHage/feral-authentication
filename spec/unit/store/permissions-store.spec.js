import { createPinia, setActivePinia } from 'pinia';
import { usePermissionsStore } from '@/store';
import permissionsApi from '@/api/permissions-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/permissions-api', () => ({
    default: {
        fetchPermissionsOfApplication: vi.fn(),
        addPermission: vi.fn(),
        updatePermission: vi.fn(),
        deletePermission: vi.fn(),
        addPermissionToRole: vi.fn(),
        removePermissionFromRole: vi.fn(),
    },
}));

const permission = { permissionId: 'perm-1', name: 'read:users', description: 'Lists users' };
const role = { roleId: 'role-1', name: 'users_read' };
const held = ids => ids.map(permissionId => ({ permissionId, name: `n_${permissionId}:x`, description: '' }));

describe('usePermissionsStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = usePermissionsStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no permissions and no load error', () => {
        expect(store.$state).toEqual({
            permissions: [],
            loading: false,
            permissionsLoadError: null,
        });
    });

    describe('fetchPermissionsOfApplication', () => {
        it("loads the application's permissions with the stored token", async () => {
            permissionsApi.fetchPermissionsOfApplication.mockResolvedValue([permission]);

            await store.fetchPermissionsOfApplication('app-1');

            expect(permissionsApi.fetchPermissionsOfApplication).toHaveBeenCalledWith('a-token', 'app-1');
            expect(store.permissions).toEqual([permission]);
            expect(store.loading).toBe(false);
        });

        it('keeps the previous permissions and shows the error when it fails', async () => {
            store.$patch({ permissions: [permission] });
            permissionsApi.fetchPermissionsOfApplication.mockRejectedValue(httpError(403));

            await store.fetchPermissionsOfApplication('app-1');

            expect(store.permissions).toEqual([permission]);
            expect(store.loading).toBe(false);
            expect(store.permissionsLoadError).toBe("Couldn't load the permissions: you don't have permission");
        });

        it('forgets an earlier failure once a load succeeds', async () => {
            permissionsApi.fetchPermissionsOfApplication.mockRejectedValueOnce(httpError(403)).mockResolvedValueOnce([]);

            await store.fetchPermissionsOfApplication('app-1');
            await store.fetchPermissionsOfApplication('app-1');

            expect(store.permissionsLoadError).toBeNull();
        });
    });

    describe('addPermission', () => {
        it('adds the permission to the application, names it, and resolves to true', async () => {
            permissionsApi.addPermission.mockResolvedValue({});

            const saved = await store.addPermission('app-1', permission);

            expect(permissionsApi.addPermission).toHaveBeenCalledWith('a-token', 'app-1', permission);
            expect(saved).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Permission read:users added' });
        });

        it('says what a permission name may be, when the service refuses it (400)', async () => {
            permissionsApi.addPermission.mockRejectedValue(httpError(400));

            const saved = await store.addPermission('app-1', permission);

            expect(saved).toBe(false);
            expect(lastMessage()).toEqual({
                color: 'error',
                text: "Couldn't add the permission read:users: a permission name is an action and a resource, such as read:invoices",
            });
        });

        it('says the name is taken, when the service finds it is (409)', async () => {
            permissionsApi.addPermission.mockRejectedValue(httpError(409));

            await store.addPermission('app-1', permission);

            expect(lastMessage().text).toBe(
                "Couldn't add the permission read:users: the application has a permission of that name already");
        });
    });

    describe('updatePermission', () => {
        it('saves the permission, names it, and resolves to true', async () => {
            permissionsApi.updatePermission.mockResolvedValue({});

            const saved = await store.updatePermission(permission);

            expect(permissionsApi.updatePermission).toHaveBeenCalledWith('a-token', permission);
            expect(saved).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Permission read:users saved' });
        });

        it('resolves to false, and says why, when it fails', async () => {
            permissionsApi.updatePermission.mockRejectedValue(httpError(500));

            const saved = await store.updatePermission(permission);

            expect(saved).toBe(false);
            expect(lastMessage()).toEqual({
                color: 'error', text: "Couldn't save the permission read:users: the service failed (500)",
            });
        });
    });

    describe('deletePermission', () => {
        it('deletes the permission, names it, and resolves to true', async () => {
            permissionsApi.deletePermission.mockResolvedValue();

            const deleted = await store.deletePermission(permission);

            expect(permissionsApi.deletePermission).toHaveBeenCalledWith('a-token', 'perm-1');
            expect(deleted).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Permission read:users deleted' });
        });

        it('resolves to false, and says why, when it fails', async () => {
            permissionsApi.deletePermission.mockRejectedValue(httpError(500));

            const deleted = await store.deletePermission(permission);

            expect(deleted).toBe(false);
            expect(lastMessage().text).toBe("Couldn't delete the permission read:users: the service failed (500)");
        });
    });

    describe('setPermissionsOfRole', () => {
        it('gives the role each chosen permission it lacks, and takes off each it holds that was not chosen', async () => {
            const saved = await store.setPermissionsOfRole(role, held(['perm-1', 'perm-2']), ['perm-2', 'perm-3']);

            expect(permissionsApi.addPermissionToRole.mock.calls).toEqual([['a-token', 'role-1', 'perm-3']]);
            expect(permissionsApi.removePermissionFromRole.mock.calls).toEqual([['a-token', 'role-1', 'perm-1']]);
            expect(saved).toBe(true);
        });

        it('calls the service not at all when nothing changed', async () => {
            const saved = await store.setPermissionsOfRole(role, held(['perm-1']), ['perm-1']);

            expect(permissionsApi.addPermissionToRole).not.toHaveBeenCalled();
            expect(permissionsApi.removePermissionFromRole).not.toHaveBeenCalled();
            expect(saved).toBe(true);
        });

        it('stops at the first refusal, resolves to false, and names the role', async () => {
            permissionsApi.addPermissionToRole.mockRejectedValue(httpError(400));

            const saved = await store.setPermissionsOfRole(role, held(['perm-1']), ['perm-2']);

            expect(permissionsApi.removePermissionFromRole).not.toHaveBeenCalled();
            expect(saved).toBe(false);
            expect(lastMessage().text).toMatch(/^Couldn't change the permissions of the role users_read: /);
        });
    });
});
