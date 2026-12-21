import { createPinia, setActivePinia } from 'pinia';
import { useKeysStore } from '@/store';
import keysApi from '@/api/keys-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/keys-api', () => ({
    default: {
        fetchKeys: vi.fn(),
        fetchKey: vi.fn(),
        generateKey: vi.fn(),
        deleteKey: vi.fn(),
    },
}));

const key1 = { keyId: 'key-1', keyName: 'first', algorithm: 'RS256', expiration: '2027-01-01T00:00:00.000Z' };
const key2 = { keyId: 'key-2', keyName: 'second', algorithm: 'EdDSA', expiration: '2027-06-01T00:00:00.000Z' };
// As the Generate Key dialog gives them
const first = { keyName: 'first', expiration: '2027-01-01T00:00', algorithm: 'RS256' };
const second = { keyName: 'second', expiration: '2027-01-01T00:00', algorithm: 'EdDSA' };

describe('useKeysStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useKeysStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no keys and no load error', () => {
        expect(store.$state).toEqual({
            availableKeys: [],
            loading: false,
            keysLoadError: null,
            keyDetails: null,
            keyDetailsLoadError: null,
            keyNotFound: false,
        });
    });

    describe('fetchKey', () => {
        const details = { ...key1, publicKey: '-----BEGIN PUBLIC KEY-----\nMII\n-----END PUBLIC KEY-----\n' };

        it('loads the key with the stored token', async () => {
            keysApi.fetchKey.mockResolvedValue(details);

            await store.fetchKey('key-1');

            expect(keysApi.fetchKey).toHaveBeenCalledWith('a-token', 'key-1');
            expect(store.keyDetails).toEqual(details);
            expect(store.keyNotFound).toBe(false);
            expect(store.keyDetailsLoadError).toBeNull();
        });

        // The page says there's no such key, not that it couldn't load one
        it('marks an unknown key as not found, with no load error', async () => {
            keysApi.fetchKey.mockRejectedValue(httpError(404));

            await store.fetchKey('key-9');

            expect(store.keyNotFound).toBe(true);
            expect(store.keyDetailsLoadError).toBeNull();
            expect(store.keyDetails).toBeNull();
        });

        it('says why the key could not be loaded', async () => {
            keysApi.fetchKey.mockRejectedValue(httpError(500));

            await store.fetchKey('key-1');

            expect(store.keyDetailsLoadError).toMatch(/^Couldn't load the key: /);
            expect(store.keyNotFound).toBe(false);
        });

        // Another key's page must not show this one while it loads
        it('forgets the last key, and its failure, before loading another', async () => {
            store.$patch({ keyDetails: details, keyNotFound: true, keyDetailsLoadError: 'an old failure' });
            let seen;
            keysApi.fetchKey.mockImplementation(async () => {
                seen = { keyDetails: store.keyDetails, keyNotFound: store.keyNotFound, error: store.keyDetailsLoadError };
                return { ...key2, publicKey: 'pem' };
            });

            await store.fetchKey('key-2');

            expect(seen).toEqual({ keyDetails: null, keyNotFound: false, error: null });
            expect(store.keyDetails.keyId).toBe('key-2');
        });
    });

    describe('fetchKeys', () => {
        it('loads the keys with the stored token', async () => {
            keysApi.fetchKeys.mockResolvedValue([key1, key2]);

            await store.fetchKeys();

            expect(keysApi.fetchKeys).toHaveBeenCalledWith('a-token');
            expect(store.availableKeys).toEqual([key1, key2]);
            expect(store.loading).toBe(false);
        });

        it('reads a key with no algorithm, from a service before EdDSA, as RS256', async () => {
            const fromAnOlderService = { keyId: 'key-9', keyName: 'old', expiration: '2027-01-01T00:00:00.000Z' };
            keysApi.fetchKeys.mockResolvedValue([fromAnOlderService]);

            await store.fetchKeys();

            expect(store.availableKeys).toEqual([{ ...fromAnOlderService, algorithm: 'RS256' }]);
        });

        it('is loading while the keys are fetched', async () => {
            let finish;
            keysApi.fetchKeys.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const fetching = store.fetchKeys();

            expect(store.loading).toBe(true);
            finish([]);
            await fetching;
            expect(store.loading).toBe(false);
        });

        it('shows the error when it fails', async () => {
            keysApi.fetchKeys.mockRejectedValue(httpError(403));

            await store.fetchKeys();

            expect(store.loading).toBe(false);
            expect(store.keysLoadError).toBe("Couldn't load the keys: you don't have permission");
        });
    });

    describe('generateKey', () => {
        it("generates the application's key with the stored token, names it in the message, and says so", async () => {
            keysApi.generateKey.mockResolvedValue(key2);

            const generated = await store.generateKey('app-1', second);

            expect(generated).toBe(true);
            expect(keysApi.generateKey).toHaveBeenCalledWith('a-token', 'app-1', second);
            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Key second generated' });
        });

        it('keeps nothing, leaving the page to fetch the list again', async () => {
            store.$patch({ availableKeys: [key2] });
            keysApi.generateKey.mockResolvedValue(key1);

            await store.generateKey('app-1', first);

            expect(store.keys).toBeUndefined();
            expect(store.availableKeys).toEqual([key2]);
        });

        it('is loading while the key is generated', async () => {
            let finish;
            keysApi.generateKey.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const generating = store.generateKey('app-1', first);

            expect(store.loading).toBe(true);
            finish(key1);
            await generating;
            expect(store.loading).toBe(false);
        });

        it('shows the error when it fails, and says it failed', async () => {
            keysApi.generateKey.mockRejectedValue(httpError(400));

            const generated = await store.generateKey('app-1', first);

            expect(generated).toBe(false);
            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't generate the key first: the service refused it (400)" });
        });

        it('says the application has a key of that name, when the service finds one (409)', async () => {
            keysApi.generateKey.mockRejectedValue(httpError(409));

            await store.generateKey('app-1', first);

            expect(lastMessage().text).toBe("Couldn't generate the key first: the application has a key with that name already");
        });

        it('says the application is gone, when it has been deleted (404)', async () => {
            keysApi.generateKey.mockRejectedValue(httpError(404));

            await store.generateKey('app-1', first);

            expect(lastMessage().text).toBe("Couldn't generate the key first: the application wasn't found");
        });
    });

    describe('deleteKey', () => {
        it('deletes the key by its id with the stored token, and says so', async () => {
            keysApi.deleteKey.mockResolvedValue();

            const deleted = await store.deleteKey(key1);

            expect(deleted).toBe(true);
            expect(keysApi.deleteKey).toHaveBeenCalledWith('a-token', 'key-1');
            expect(lastMessage()).toEqual({ color: 'success', text: 'Key first deleted' });
        });

        it('says the key is still in use, when the service refuses it (409)', async () => {
            keysApi.deleteKey.mockRejectedValue(httpError(409));

            const deleted = await store.deleteKey(key1);

            expect(deleted).toBe(false);
            expect(lastMessage()).toEqual({
                color: 'error', text: "Couldn't delete the key first: its application signs with it, or still verifies with it",
            });
        });
    });

    describe('selectKey', () => {
        it('selects a listed key', async () => {
            store.$patch({ availableKeys: [key1, key2] });

            await store.selectKey('key-2');

            expect(store.selectedKey).toEqual({ keyDetails: key2 });
            expect(store.loading).toBe(false);
        });

        it('selects nothing for an unlisted key', async () => {
            store.$patch({ availableKeys: [key1] });

            await store.selectKey('key-9');

            expect(store.selectedKey).toEqual({ keyDetails: undefined });
        });
    });
});
