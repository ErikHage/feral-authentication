import axios from 'axios';
import applicationsApi from '@/api/applications-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

describe('applicationsApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it('fetches every application', async () => {
        axios.get.mockResolvedValue({ data: [{ applicationId: 'app-1' }] });

        const applications = await applicationsApi.fetchApplications('a-token');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/applications`, { ...auth, params: {} });
        expect(applications).toEqual([{ applicationId: 'app-1' }]);
    });

    it('sends the search as the service takes it, trimmed', async () => {
        axios.get.mockResolvedValue({ data: [] });

        await applicationsApi.fetchApplications('a-token', { search: ' game ' });

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/applications`, { ...auth, params: { search: 'game' } });
    });

    // vitest.config.js runs every spec in America/New_York, so 10:00 in December is 15:00Z
    it('creates an application from its name, landing page, redirect URI and first key, and nothing else', async () => {
        const application = {
            applicationName: 'app', applicationUrl: 'https://app.test', redirectUri: 'https://app.test/callback',
            keyName: 'app 1', algorithm: 'EdDSA', expiration: '2028-12-01T10:00', extra: 'x',
        };
        axios.post.mockResolvedValue({ data: { applicationId: 'app-1' } });

        const created = await applicationsApi.createApplication('a-token', application);

        expect(axios.post).toHaveBeenCalledWith(`${baseUrl}/applications`, {
            applicationName: 'app', applicationUrl: 'https://app.test', redirectUri: 'https://app.test/callback',
            keyName: 'app 1', algorithm: 'EdDSA', expiration: '2028-12-01T15:00:00.000Z',
        }, auth);
        expect(created).toEqual({ applicationId: 'app-1' });
    });

    // No redirect URI keeps sign-in with PKCE off
    it.each([
        ['empty', ''],
        ['only spaces', '  '],
        ['missing', undefined],
    ])('creates an application with no redirect URI when the field is %s', async (_, redirectUri) => {
        axios.post.mockResolvedValue({ data: {} });

        await applicationsApi.createApplication('a-token', {
            applicationName: 'app', applicationUrl: 'https://app.test', redirectUri,
            keyName: 'app 1', algorithm: 'EdDSA', expiration: '2028-12-01T10:00',
        });

        expect(axios.post.mock.calls[0][1]).toHaveProperty('redirectUri', null);
    });

    // The service matches it exactly
    it('sends a redirect URI without the spaces around it', async () => {
        axios.post.mockResolvedValue({ data: {} });

        await applicationsApi.createApplication('a-token', {
            applicationName: 'app', applicationUrl: 'https://app.test', redirectUri: ' https://app.test/callback ',
            keyName: 'app 1', algorithm: 'EdDSA', expiration: '2028-12-01T10:00',
        });

        expect(axios.post.mock.calls[0][1].redirectUri).toBe('https://app.test/callback');
    });

    it("updates an application's name, landing page and redirect URI, and nothing else", async () => {
        const application = {
            applicationId: 'app-1', applicationName: 'app', applicationUrl: 'https://app.test',
            redirectUri: 'https://app.test/callback', keyPairId: 'key-1', previousKeyPairId: 'key-0',
        };
        axios.put.mockResolvedValue({ data: { applicationId: 'app-1' } });

        const updated = await applicationsApi.updateApplication('a-token', application);

        expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/applications/app-1`, {
            applicationName: 'app', applicationUrl: 'https://app.test', redirectUri: 'https://app.test/callback',
        }, auth);
        expect(updated).toEqual({ applicationId: 'app-1' });
    });

    // The service turns sign-in with PKCE off for a null
    it('clears the redirect URI when the field is emptied', async () => {
        axios.put.mockResolvedValue({ data: {} });

        await applicationsApi.updateApplication('a-token', {
            applicationId: 'app-1', applicationName: 'app', applicationUrl: 'https://app.test', redirectUri: '',
        });

        expect(axios.put.mock.calls[0][1]).toHaveProperty('redirectUri', null);
    });

    // An application loaded from a service that doesn't know redirect URIs
    // has none to send, and the service keeps what it has
    it('sends no redirect URI when the application has none at all', async () => {
        axios.put.mockResolvedValue({ data: {} });

        await applicationsApi.updateApplication('a-token', {
            applicationId: 'app-1', applicationName: 'app', applicationUrl: 'https://app.test',
        });

        expect(JSON.parse(JSON.stringify(axios.put.mock.calls[0][1]))).not.toHaveProperty('redirectUri');
    });

    it('rotates an application to a new key', async () => {
        axios.post.mockResolvedValue({ data: {} });

        const result = await applicationsApi.rotateAuthenticationKey('a-token', 'app-1', 'key-2');

        expect(axios.post).toHaveBeenCalledWith(
            `${baseUrl}/applications/app-1/rotate-key`, { newKeyId: 'key-2' }, auth);
        expect(result).toBeUndefined();
    });

    it("fetches the current user's applications", async () => {
        axios.get.mockResolvedValue({ data: [{ applicationId: 'app-1' }] });

        const applications = await applicationsApi.fetchApplicationsForUser('a-token');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users/current/applications`, auth);
        expect(applications).toEqual([{ applicationId: 'app-1' }]);
    });

    it('passes a failed request through', async () => {
        axios.get.mockRejectedValue(new Error('Request failed with status code 403'));

        await expect(applicationsApi.fetchApplications('a-token'))
            .rejects.toThrow('Request failed with status code 403');
    });
});
