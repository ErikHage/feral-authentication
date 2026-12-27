import { createPinia, setActivePinia } from 'pinia';
import { useAuthenticationStore, useClientSecretsStore } from '@/store';
import authenticationApi from '@/api/authentication-api';
import clientSecretsApi from '@/api/client-secrets-api';
import { httpError, refused } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/client-secrets-api', () => ({
    default: { fetchSecretsOfApplication: vi.fn(), addSecret: vi.fn(), deleteSecret: vi.fn() },
}));

vi.mock('@/api/authentication-api', () => ({ default: { logout: vi.fn() } }));

const live = {
    secretId: 'secret-1', applicationId: 'app-2', name: 'live', createdAt: '2026-12-01T10:00:00.000Z', lastUsedAt: null,
};

describe('useClientSecretsStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useClientSecretsStore();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no secrets, not loading, and no load error', () => {
        expect(store.$state).toEqual({ secrets: [], loading: false, secretsLoadError: null });
    });

    it("loads the application's secrets", async () => {
        clientSecretsApi.fetchSecretsOfApplication.mockResolvedValue([live]);

        await store.fetchSecretsOfApplication('app-2');

        expect(clientSecretsApi.fetchSecretsOfApplication).toHaveBeenCalledWith('a-token', 'app-2');
        expect(store.secrets).toEqual([live]);
        expect(store.loading).toBe(false);
    });

    it("says why they couldn't be loaded, until they are", async () => {
        clientSecretsApi.fetchSecretsOfApplication.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce([]);

        await store.fetchSecretsOfApplication('app-2');
        expect(store.secretsLoadError).toBe("Couldn't load the client secrets: the service failed (500)");
        expect(store.loading).toBe(false);

        await store.fetchSecretsOfApplication('app-2');
        expect(store.secretsLoadError).toBeNull();
    });

    it('gives a new secret to its caller, and keeps it nowhere', async () => {
        clientSecretsApi.addSecret.mockResolvedValue({ ...live, secret: 'feral_cs_abc' });

        const added = await store.addSecret('app-2', 'live');

        expect(clientSecretsApi.addSecret).toHaveBeenCalledWith('a-token', 'app-2', 'live');
        expect(added.secret).toBe('feral_cs_abc');
        expect(lastMessage()).toEqual({ color: 'success', text: 'Client secret live added' });
        expect(JSON.stringify(store.$state)).not.toContain('feral_cs_abc');
        expect(JSON.stringify({ ...localStorage })).not.toContain('feral_cs_abc');
        expect(console.log).not.toHaveBeenCalled();
    });

    it.each([
        [httpError(409), 'the application has a client secret of that name already'],
        [refused('name must be at most 255 characters'), 'name must be at most 255 characters'],
    ])('says why a secret was refused', async (failure, reason) => {
        clientSecretsApi.addSecret.mockRejectedValue(failure);

        expect(await store.addSecret('app-2', 'live')).toBeNull();

        expect(lastMessage()).toEqual({ color: 'error', text: `Couldn't add the client secret live: ${reason}` });
    });

    it('deletes a secret of its application', async () => {
        clientSecretsApi.deleteSecret.mockResolvedValue();

        expect(await store.deleteSecret(live)).toBe(true);

        expect(clientSecretsApi.deleteSecret).toHaveBeenCalledWith('a-token', 'app-2', 'secret-1');
        expect(lastMessage()).toEqual({ color: 'success', text: 'Client secret live deleted' });
    });

    it("says why a secret couldn't be deleted", async () => {
        clientSecretsApi.deleteSecret.mockRejectedValue(httpError(404));

        expect(await store.deleteSecret(live)).toBe(false);

        expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't delete the client secret live: it wasn't found" });
    });

    it('is emptied when the user logs out', async () => {
        store.$patch({ secrets: [live], secretsLoadError: 'failed' });
        authenticationApi.logout.mockResolvedValue();

        await useAuthenticationStore().logout();

        expect(store.$state).toEqual({ secrets: [], loading: false, secretsLoadError: null });
    });
});
