import { createPinia, setActivePinia } from 'pinia';
import { useAuthenticationStore, useClientsStore } from '@/store';
import authenticationApi from '@/api/authentication-api';
import clientsApi from '@/api/clients-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/clients-api', () => ({
    default: {
        fetchClientsOfApplication: vi.fn(), addClient: vi.fn(), removeClient: vi.fn(), grantRole: vi.fn(), removeRole: vi.fn(),
    },
}));

vi.mock('@/api/authentication-api', () => ({ default: { logout: vi.fn() } }));

const role = roleId => ({ roleId, name: `name of ${roleId}`, description: '' });
const chronicle = { clientId: 'app-2', clientName: 'Chronicle', roles: [] };

describe('useClientsStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useClientsStore();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.resetAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no clients, not loading, and no load error', () => {
        expect(store.$state).toEqual({ clients: [], loading: false, clientsLoadError: null });
    });

    it("loads the application's clients", async () => {
        clientsApi.fetchClientsOfApplication.mockResolvedValue([chronicle]);

        await store.fetchClientsOfApplication('app-1');

        expect(clientsApi.fetchClientsOfApplication).toHaveBeenCalledWith('a-token', 'app-1');
        expect(store.clients).toEqual([chronicle]);
        expect(store.loading).toBe(false);
    });

    it("says why they couldn't be loaded", async () => {
        clientsApi.fetchClientsOfApplication.mockRejectedValue(httpError(500));

        await store.fetchClientsOfApplication('app-1');

        expect(store.clientsLoadError).toBe("Couldn't load the clients: the service failed (500)");
        expect(store.loading).toBe(false);
    });

    it.each([
        ['addClient', 'Added the client Chronicle'],
        ['removeClient', 'Removed the client Chronicle'],
    ])('%s saves, says so, and reloads the list', async (action, message) => {
        clientsApi.fetchClientsOfApplication.mockResolvedValue([chronicle]);

        expect(await store[action]('app-1', chronicle)).toBe(true);

        expect(clientsApi[action]).toHaveBeenCalledWith('a-token', 'app-1', 'app-2');
        expect(lastMessage()).toEqual({ color: 'success', text: message });
        expect(store.clients).toEqual([chronicle]);
    });

    it.each([
        ['addClient', 409, "Couldn't add the client Chronicle: only this service's own application can have clients"],
        ['removeClient', 404, "Couldn't remove the client Chronicle: it wasn't found"],
    ])('%s says why it was refused, and keeps the list', async (action, status, message) => {
        clientsApi[action].mockRejectedValue(httpError(status));

        expect(await store[action]('app-1', chronicle)).toBe(false);

        expect(lastMessage()).toEqual({ color: 'error', text: message });
        expect(clientsApi.fetchClientsOfApplication).not.toHaveBeenCalled();
    });

    describe('setRolesOfClient', () => {
        const holding = { ...chronicle, roles: [role('kept'), role('dropped')] };

        it('grants the roles it lacks, removes those left out, and reloads the list', async () => {
            clientsApi.fetchClientsOfApplication.mockResolvedValue([chronicle]);

            expect(await store.setRolesOfClient('app-1', holding, ['kept', 'added'])).toBe(true);

            expect(clientsApi.grantRole.mock.calls).toEqual([['a-token', 'app-1', 'app-2', 'added']]);
            expect(clientsApi.removeRole.mock.calls).toEqual([['a-token', 'app-1', 'app-2', 'dropped']]);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Roles of Chronicle saved' });
            expect(store.clients).toEqual([chronicle]);
        });

        it('stops at the first refusal, says why, and reloads the list, which may have changed part way', async () => {
            clientsApi.grantRole.mockResolvedValueOnce().mockRejectedValueOnce(httpError(409));
            clientsApi.fetchClientsOfApplication.mockResolvedValue([chronicle]);

            expect(await store.setRolesOfClient('app-1', holding, ['kept', 'one', 'two'])).toBe(false);

            expect(clientsApi.removeRole).not.toHaveBeenCalled();
            expect(lastMessage()).toEqual({
                color: 'error',
                text: "Couldn't change the roles of Chronicle: it is no longer a client, or that is the admin role, which no client can have",
            });
            expect(store.clients).toEqual([chronicle]);
        });
    });

    it('is emptied when the user logs out', async () => {
        store.$patch({ clients: [chronicle] });
        authenticationApi.logout.mockResolvedValue();

        await useAuthenticationStore().logout();

        expect(store.clients).toEqual([]);
    });
});
