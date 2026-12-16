import axios from 'axios';
import rolesApi from '@/api/roles-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

describe('rolesApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it("fetches an application's roles", async () => {
        axios.get.mockResolvedValue({ data: [{ roleId: 'role-1' }] });

        const roles = await rolesApi.fetchRolesOfApplication('a-token', 'app-1');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/applications/app-1/roles`, auth);
        expect(roles).toEqual([{ roleId: 'role-1' }]);
    });

    it('adds a role to an application, from its name and description only', async () => {
        axios.post.mockResolvedValue({ data: { roleId: 'role-1' } });

        const added = await rolesApi.addRole('a-token', 'app-1', {
            roleId: null, name: 'users_read', description: 'Reads users',
        });

        expect(axios.post).toHaveBeenCalledWith(
            `${baseUrl}/applications/app-1/roles`, { name: 'users_read', description: 'Reads users' }, auth);
        expect(added).toEqual({ roleId: 'role-1' });
    });

    it("changes a role's name and description", async () => {
        axios.put.mockResolvedValue({ data: { roleId: 'role-1' } });

        const updated = await rolesApi.updateRole('a-token', {
            roleId: 'role-1', applicationId: 'app-1', name: 'users_write', description: 'Changes users',
        });

        expect(axios.put).toHaveBeenCalledWith(
            `${baseUrl}/roles/role-1`, { name: 'users_write', description: 'Changes users' }, auth);
        expect(updated).toEqual({ roleId: 'role-1' });
    });

    it('deletes a role', async () => {
        axios.delete.mockResolvedValue({ data: {} });

        await rolesApi.deleteRole('a-token', 'role-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/roles/role-1`, auth);
    });
});
