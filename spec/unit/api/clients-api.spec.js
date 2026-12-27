import axios from 'axios';
import clientsApi from '@/api/clients-api';

vi.mock('axios');

const clientsUrl = 'https://api.test/feral-authentication-service/v0/applications/app-1/clients';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

describe('clientsApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it("fetches an application's clients", async () => {
        axios.get.mockResolvedValue({ data: [{ clientId: 'app-2' }] });

        const clients = await clientsApi.fetchClientsOfApplication('a-token', 'app-1');

        expect(axios.get).toHaveBeenCalledWith(clientsUrl, auth);
        expect(clients).toEqual([{ clientId: 'app-2' }]);
    });

    it.each([
        ['adds a client', 'addClient', 'put', ['app-2'], '/app-2'],
        ['grants a role to a client', 'grantRole', 'put', ['app-2', 'role-1'], '/app-2/roles/role-1'],
    ])('%s', async (_what, call, method, args, path) => {
        axios[method].mockResolvedValue({ data: '' });

        await clientsApi[call]('a-token', 'app-1', ...args);

        expect(axios[method]).toHaveBeenCalledWith(`${clientsUrl}${path}`, {}, auth);
    });

    it.each([
        ['removes a client', 'removeClient', ['app-2'], '/app-2'],
        ['removes a role from a client', 'removeRole', ['app-2', 'role-1'], '/app-2/roles/role-1'],
    ])('%s', async (_what, call, args, path) => {
        axios.delete.mockResolvedValue({ data: '' });

        await clientsApi[call]('a-token', 'app-1', ...args);

        expect(axios.delete).toHaveBeenCalledWith(`${clientsUrl}${path}`, auth);
    });
});
