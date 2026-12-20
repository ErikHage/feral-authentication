import { createPinia, setActivePinia } from 'pinia';
import { useAuditStore } from '@/store';
import auditApi from '@/api/audit-api';
import { httpError } from '../../helpers/http-errors';

vi.mock('@/api/audit-api', () => ({
    default: {
        fetchEvents: vi.fn(),
    },
}));

const event = n => ({ eventId: `event-${n}`, action: 'user.created' });

// A promise the spec settles when it chooses
function deferred() {
    let resolve;
    const promise = new Promise(settle => { resolve = settle; });
    return { promise, resolve };
}

describe('useAuditStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useAuditStore();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('loads the newest page for the filters', async () => {
        auditApi.fetchEvents.mockResolvedValue({ events: [event(2), event(1)], nextCursor: 'cursor-1' });

        await store.fetchEvents({ action: 'user.created' });

        expect(auditApi.fetchEvents).toHaveBeenCalledWith('a-token', { action: 'user.created' }, undefined);
        expect(store.events).toEqual([event(2), event(1)]);
        expect(store.nextCursor).toBe('cursor-1');
        expect(store.loading).toBe(false);
    });

    it('adds the next page below the ones shown, from the last cursor', async () => {
        auditApi.fetchEvents.mockResolvedValueOnce({ events: [event(3), event(2)], nextCursor: 'cursor-1' });
        auditApi.fetchEvents.mockResolvedValueOnce({ events: [event(1)], nextCursor: null });

        await store.fetchEvents({});
        await store.fetchMoreEvents({});

        expect(auditApi.fetchEvents).toHaveBeenLastCalledWith('a-token', {}, 'cursor-1');
        expect(store.events).toEqual([event(3), event(2), event(1)]);
        expect(store.nextCursor).toBeNull();
    });

    it('asks for no more after the last page', async () => {
        auditApi.fetchEvents.mockResolvedValue({ events: [event(1)], nextCursor: null });
        await store.fetchEvents({});

        await store.fetchMoreEvents({});

        expect(auditApi.fetchEvents).toHaveBeenCalledTimes(1);
    });

    it('replaces what was shown when the filters change', async () => {
        auditApi.fetchEvents.mockResolvedValueOnce({ events: [event(2)], nextCursor: 'cursor-1' });
        auditApi.fetchEvents.mockResolvedValueOnce({ events: [event(1)], nextCursor: null });

        await store.fetchEvents({});
        await store.fetchEvents({ action: 'user.deleted' });

        expect(store.events).toEqual([event(1)]);
        expect(store.nextCursor).toBeNull();
    });

    it('shows only the latest request, when an earlier one answers after it', async () => {
        const slow = deferred();
        auditApi.fetchEvents.mockReturnValueOnce(slow.promise);
        auditApi.fetchEvents.mockResolvedValueOnce({ events: [event(2)], nextCursor: null });

        const first = store.fetchEvents({});
        await store.fetchEvents({ action: 'user.created' });
        slow.resolve({ events: [event(1)], nextCursor: 'cursor-1' });
        await first;

        expect(store.events).toEqual([event(2)]);
        expect(store.nextCursor).toBeNull();
    });

    it("says why the log couldn't be loaded", async () => {
        auditApi.fetchEvents.mockRejectedValue(httpError(500));

        await store.fetchEvents({});

        expect(store.auditLoadError).toBe("Couldn't load the audit log: the service failed (500)");
        expect(store.loading).toBe(false);
    });
});
