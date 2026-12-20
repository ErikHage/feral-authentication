import axios from 'axios';
import accessApi from '@/api/access-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

const access = {
    userId: 'user-1',
    applications: [{ applicationId: 'app-1', applicationName: 'Billing', roles: [{ roleId: 'role-1', name: 'reader' }] }],
};

describe('accessApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it("fetches a user's access", async () => {
        axios.get.mockResolvedValue({ data: access });

        const fetched = await accessApi.fetchAccess('a-token', 'user-1');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users/user-1/access`, auth);
        expect(fetched).toEqual(access);
    });

    it("fetches the logged-in user's own access", async () => {
        axios.get.mockResolvedValue({ data: access });

        const fetched = await accessApi.fetchCurrentAccess('a-token');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users/current/access`, auth);
        expect(fetched).toEqual(access);
    });

    it("fetches an application's users", async () => {
        const users = [{ userId: 'user-1', username: 'alice', firstName: 'Alice', lastName: 'Smith', isSuspended: false, roles: [] }];
        axios.get.mockResolvedValue({ data: users });

        const fetched = await accessApi.fetchUsersOfApplication('a-token', 'app-1');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/applications/app-1/users`, auth);
        expect(fetched).toEqual(users);
    });

    it('grants an application to a user', async () => {
        axios.put.mockResolvedValue({ data: '' });

        await accessApi.grantApplication('a-token', 'user-1', 'app-1');

        expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/users/user-1/applications/app-1`, {}, auth);
    });

    it("removes an application from a user", async () => {
        axios.delete.mockResolvedValue({ data: '' });

        await accessApi.removeApplication('a-token', 'user-1', 'app-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/users/user-1/applications/app-1`, auth);
    });

    it('grants a role to a user', async () => {
        axios.put.mockResolvedValue({ data: '' });

        await accessApi.grantRole('a-token', 'user-1', 'role-1');

        expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/users/user-1/roles/role-1`, {}, auth);
    });

    it('removes a role from a user', async () => {
        axios.delete.mockResolvedValue({ data: '' });

        await accessApi.removeRole('a-token', 'user-1', 'role-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/users/user-1/roles/role-1`, auth);
    });

    it('passes a failed request through', async () => {
        const failure = Object.assign(new Error('Conflict'), { status: 409 });
        axios.delete.mockRejectedValue(failure);

        await expect(accessApi.removeRole('a-token', 'user-1', 'role-1')).rejects.toBe(failure);
    });
});
