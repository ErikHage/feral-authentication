import axios from 'axios';
import permissionsApi from '@/api/permissions-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

describe('permissionsApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it("fetches an application's permissions", async () => {
        axios.get.mockResolvedValue({ data: [{ permissionId: 'perm-1' }] });

        const permissions = await permissionsApi.fetchPermissionsOfApplication('a-token', 'app-1');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/applications/app-1/permissions`, auth);
        expect(permissions).toEqual([{ permissionId: 'perm-1' }]);
    });

    it('adds a permission to an application, from its name and description only', async () => {
        axios.post.mockResolvedValue({ data: { permissionId: 'perm-1' } });

        const added = await permissionsApi.addPermission('a-token', 'app-1', {
            permissionId: null, name: 'read:users', description: 'Lists users',
        });

        expect(axios.post).toHaveBeenCalledWith(
            `${baseUrl}/applications/app-1/permissions`, { name: 'read:users', description: 'Lists users' }, auth);
        expect(added).toEqual({ permissionId: 'perm-1' });
    });

    // The service never renames one, so the name isn't sent
    it("changes a permission's description, and sends no name", async () => {
        axios.patch.mockResolvedValue({ data: { permissionId: 'perm-1' } });

        const updated = await permissionsApi.updatePermission('a-token', {
            permissionId: 'perm-1', name: 'read:users', description: 'Lists every user',
        });

        expect(axios.patch).toHaveBeenCalledWith(
            `${baseUrl}/permissions/perm-1`, { description: 'Lists every user' }, auth);
        expect(updated).toEqual({ permissionId: 'perm-1' });
    });

    it('deletes a permission', async () => {
        axios.delete.mockResolvedValue({ data: {} });

        await permissionsApi.deletePermission('a-token', 'perm-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/permissions/perm-1`, auth);
    });

    it('gives a role a permission', async () => {
        axios.put.mockResolvedValue({ data: '' });

        await permissionsApi.addPermissionToRole('a-token', 'role-1', 'perm-1');

        expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/roles/role-1/permissions/perm-1`, null, auth);
    });

    it('takes a permission off a role', async () => {
        axios.delete.mockResolvedValue({ data: '' });

        await permissionsApi.removePermissionFromRole('a-token', 'role-1', 'perm-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/roles/role-1/permissions/perm-1`, auth);
    });
});
