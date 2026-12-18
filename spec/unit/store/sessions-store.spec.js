import { createPinia, setActivePinia } from 'pinia';
import { useSessionsStore } from '@/store';
import sessionsApi from '@/api/sessions-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/sessions-api', () => ({
    default: {
        fetchSessionsForCurrentUser: vi.fn(),
        deleteSessionById: vi.fn(),
        fetchSessionsOfUser: vi.fn(),
        deleteAnySessionById: vi.fn(),
    },
}));

describe('useSessionsStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useSessionsStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no sessions and no load error', () => {
        expect(store.$state).toEqual({
            sessions: [],
            loading: false,
            sessionsLoadError: null,
            userSessions: [],
            userSessionsLoadError: null,
        });
    });

    describe('fetchUserSessions', () => {
        it("loads the current user's sessions with the stored token", async () => {
            sessionsApi.fetchSessionsForCurrentUser.mockResolvedValue([{ sessionId: 'session-1' }]);

            await store.fetchUserSessions();

            expect(sessionsApi.fetchSessionsForCurrentUser).toHaveBeenCalledWith('a-token');
            expect(store.sessions).toEqual([{ sessionId: 'session-1' }]);
            expect(store.loading).toBe(false);
        });

        it('is loading while the sessions are fetched', async () => {
            let finish;
            sessionsApi.fetchSessionsForCurrentUser.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const fetching = store.fetchUserSessions();

            expect(store.loading).toBe(true);
            finish([]);
            await fetching;
            expect(store.loading).toBe(false);
        });

        it('shows the error when it fails', async () => {
            sessionsApi.fetchSessionsForCurrentUser.mockRejectedValue(httpError(403));

            await store.fetchUserSessions();

            expect(store.sessions).toEqual([]);
            expect(store.loading).toBe(false);
            expect(store.sessionsLoadError).toBe("Couldn't load your sessions: you don't have permission");
        });
    });

    describe('deleteSessionById', () => {
        it('revokes the session and names it in the message', async () => {
            sessionsApi.deleteSessionById.mockResolvedValue();

            await store.deleteSessionById('session-1');

            expect(sessionsApi.deleteSessionById).toHaveBeenCalledWith('a-token', 'session-1');
            expect(lastMessage()).toEqual({ color: 'success', text: 'Session session-1 revoked' });
        });

        it('shows the error when it fails', async () => {
            sessionsApi.deleteSessionById.mockRejectedValue(httpError(404));

            await store.deleteSessionById('session-1');

            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't revoke the session: it wasn't found" });
        });
    });

    describe('fetchSessionsOfUser', () => {
        it("loads a user's sessions apart from the admin's own", async () => {
            sessionsApi.fetchSessionsOfUser.mockResolvedValue([{ sessionId: 'session-2' }]);

            await store.fetchSessionsOfUser('user-2');

            expect(sessionsApi.fetchSessionsOfUser).toHaveBeenCalledWith('a-token', 'user-2');
            expect(store.userSessions).toEqual([{ sessionId: 'session-2' }]);
            expect(store.sessions).toEqual([]);
        });

        // Another user's sessions must not stay on the page under this user's name
        it('forgets the sessions it had, and says why, when they fail to load', async () => {
            store.userSessions = [{ sessionId: 'session-2' }];
            sessionsApi.fetchSessionsOfUser.mockRejectedValue(httpError(404));

            await store.fetchSessionsOfUser('user-3');

            expect(store.userSessions).toEqual([]);
            expect(store.userSessionsLoadError).toBe("Couldn't load the user's sessions: it wasn't found");
        });

        it('clears the last load error once the sessions load', async () => {
            store.userSessionsLoadError = 'an old error';
            sessionsApi.fetchSessionsOfUser.mockResolvedValue([]);

            await store.fetchSessionsOfUser('user-2');

            expect(store.userSessionsLoadError).toBeNull();
        });
    });

    describe('endSessionOfUser', () => {
        it('ends the session through the admin route, and names it in the message', async () => {
            sessionsApi.deleteAnySessionById.mockResolvedValue();

            await store.endSessionOfUser('session-2');

            expect(sessionsApi.deleteAnySessionById).toHaveBeenCalledWith('a-token', 'session-2');
            expect(lastMessage()).toEqual({ color: 'success', text: 'Session session-2 ended' });
        });

        it("says why the session couldn't be ended", async () => {
            sessionsApi.deleteAnySessionById.mockRejectedValue(httpError(403));

            await store.endSessionOfUser('session-2');

            expect(lastMessage().color).toBe('error');
            expect(lastMessage().text).toMatch(/^Couldn't end the session: /);
        });
    });
});
