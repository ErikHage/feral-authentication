import axios from 'axios';
import clientSecretsApi from '@/api/client-secrets-api';

vi.mock('axios');

const secretsUrl = 'https://api.test/feral-authentication-service/v0/applications/app-1/client-secrets';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

describe('clientSecretsApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it("fetches an application's client secrets", async () => {
        axios.get.mockResolvedValue({ data: [{ secretId: 'secret-1' }] });

        const secrets = await clientSecretsApi.fetchSecretsOfApplication('a-token', 'app-1');

        expect(axios.get).toHaveBeenCalledWith(secretsUrl, auth);
        expect(secrets).toEqual([{ secretId: 'secret-1' }]);
    });

    it('adds a client secret by name, and gives back the secret itself', async () => {
        axios.post.mockResolvedValue({ data: { secretId: 'secret-1', secret: 'feral_cs_abc' } });

        const added = await clientSecretsApi.addSecret('a-token', 'app-1', 'live');

        expect(axios.post).toHaveBeenCalledWith(secretsUrl, { name: 'live' }, auth);
        expect(added).toEqual({ secretId: 'secret-1', secret: 'feral_cs_abc' });
    });

    it('deletes a client secret', async () => {
        axios.delete.mockResolvedValue({ data: '' });

        await clientSecretsApi.deleteSecret('a-token', 'app-1', 'secret-1');

        expect(axios.delete).toHaveBeenCalledWith(`${secretsUrl}/secret-1`, auth);
    });
});
