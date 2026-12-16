import axios from 'axios';
import authorizationCodesApi from '@/api/authorization-codes-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

const request = {
    response_type: 'code', client_id: 'app-1', redirect_uri: 'https://app.test/callback',
    code_challenge: 'a-challenge', code_challenge_method: 'S256', state: 'a-state',
};

describe('authorizationCodesApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it("asks for a code with the application's request, and resolves to where the browser goes", async () => {
        axios.post.mockResolvedValue({ data: { redirectUrl: 'https://app.test/callback?code=c&state=a-state' } });

        const redirectUrl = await authorizationCodesApi.authorize('a-token', request);

        expect(axios.post).toHaveBeenCalledWith(`${baseUrl}/authorize`, request, auth);
        expect(redirectUrl).toBe('https://app.test/callback?code=c&state=a-state');
    });

    it('sends only the parameters of an authorization request', async () => {
        axios.post.mockResolvedValue({ data: {} });

        await authorizationCodesApi.authorize('a-token', { ...request, prompt: 'none', scope: 'all' });

        expect(axios.post.mock.calls[0][1]).toEqual(request);
    });

    // For the service to judge: it knows which ones it needs
    it('leaves out a parameter the application left out', async () => {
        axios.post.mockResolvedValue({ data: {} });
        const { state, ...withoutState } = request;

        await authorizationCodesApi.authorize('a-token', withoutState);

        expect(axios.post.mock.calls[0][1]).toEqual(withoutState);
        expect(state).toBe('a-state');
    });

    it('sends a repeated parameter as it came, for the service to refuse', async () => {
        axios.post.mockResolvedValue({ data: {} });

        await authorizationCodesApi.authorize('a-token', { ...request, code_challenge: ['one', 'two'] });

        expect(axios.post.mock.calls[0][1].code_challenge).toEqual(['one', 'two']);
    });

    it('passes a refusal through', async () => {
        axios.post.mockRejectedValue(new Error('Request failed with status code 400'));

        await expect(authorizationCodesApi.authorize('a-token', request))
            .rejects.toThrow('Request failed with status code 400');
    });
});
