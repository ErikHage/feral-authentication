import { createPinia, setActivePinia } from 'pinia';
import { useKeysStore } from '@/store';
import keysApi from '@/api/keys-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/keys-api', () => ({
    default: {
        fetchKeys: vi.fn(),
        generateKey: vi.fn(),
    },
}));

const key1 = { keyId: 'key-1', keyName: 'first', algorithm: 'RS256', expiration: '2027-01-01T00:00:00.000Z' };
const key2 = { keyId: 'key-2', keyName: 'second', algorithm: 'EdDSA', expiration: '2027-06-01T00:00:00.000Z' };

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
        it('generates the key with the stored token, and names it in the message', async () => {
            keysApi.generateKey.mockResolvedValue(key2);

            await store.generateKey('second', '2027-01-01T00:00', 'EdDSA');

            expect(keysApi.generateKey).toHaveBeenCalledWith('a-token', 'second', '2027-01-01T00:00', 'EdDSA');
            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Key second generated' });
        });

        it('keeps nothing, leaving the page to fetch the list again', async () => {
            store.$patch({ availableKeys: [key2] });
            keysApi.generateKey.mockResolvedValue(key1);

            await store.generateKey('first', '2027-01-01T00:00', 'RS256');

            expect(store.keys).toBeUndefined();
            expect(store.availableKeys).toEqual([key2]);
        });

        it('is loading while the key is generated', async () => {
            let finish;
            keysApi.generateKey.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const generating = store.generateKey('first', '2027-01-01T00:00', 'RS256');

            expect(store.loading).toBe(true);
            finish(key1);
            await generating;
            expect(store.loading).toBe(false);
        });

        it('shows the error when it fails', async () => {
            keysApi.generateKey.mockRejectedValue(httpError(400));

            await store.generateKey('first', '2027-01-01T00:00', 'RS256');

            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't generate the key first: the service refused it (400)" });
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
