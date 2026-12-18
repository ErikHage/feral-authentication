import { createPinia, setActivePinia } from 'pinia';
import { tokenFor } from '../../helpers/tokens';
import { useAuthenticationStore, useUsersStore, useApplicationsStore } from '@/store';
import authenticationApi from '@/api/authentication-api';
import { httpError, tooManyRequests } from '../../helpers/http-errors';
import { lastMessage, messages } from '../../helpers/notifications';
import { notify } from '@/store/notifications';

vi.mock('@/api/authentication-api', () => ({
    default: {
        login: vi.fn(),
        loginToApplication: vi.fn(),
        logout: vi.fn(),
        verifyToken: vi.fn(),
    },
}));

const tokenKey = 'feral-token';

// A store created after `token` was stored, as on a reload
function storeWith(token) {
    localStorage.setItem(tokenKey, token);
    setActivePinia(createPinia());
    return useAuthenticationStore();
}

describe('useAuthenticationStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        setActivePinia(createPinia());
        store = useAuthenticationStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(window, 'open').mockImplementation(() => null);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    describe('initial state', () => {
        it('starts logged out', () => {
            expect(store.$state).toEqual({
                token: null,
                isAuthenticated: false,
                loading: false,
                showAppBar: false,
            });
        });

        it('keeps a token that is already stored, and shows the app bar', () => {
            store = storeWith('a-token');

            expect(store.token).toBe('a-token');
            expect(store.showAppBar).toBe(true);
        });

        it('is not authenticated until the stored token is verified', () => {
            store = storeWith('a-token');

            expect(store.isAuthenticated).toBe(false);
        });
    });


    describe('authenticate', () => {
        it('stores the token and shows the app bar', async () => {
            authenticationApi.login.mockResolvedValue('a-token');

            await store.authenticate('alice', 'secret');

            expect(authenticationApi.login).toHaveBeenCalledWith('alice', 'secret');
            expect(localStorage.getItem(tokenKey)).toBe('a-token');
            expect(store.token).toBe('a-token');
            expect(store.isAuthenticated).toBe(true);
            expect(store.showAppBar).toBe(true);
            expect(store.loading).toBe(false);
            // The login page gives it, once it has left for a page in FrAppShell
            expect(messages()).toEqual([]);
        });

        it('is loading while the login is in flight', async () => {
            let finishLogin;
            authenticationApi.login.mockReturnValue(new Promise(resolve => { finishLogin = resolve; }));

            const authenticating = store.authenticate('alice', 'secret');

            expect(store.loading).toBe(true);
            finishLogin('a-token');
            await authenticating;
            expect(store.loading).toBe(false);
        });

        it('shows the error and stores nothing when the login fails', async () => {
            // The api wraps the HTTP client's error in its own
            authenticationApi.login.mockRejectedValue(new Error('Error logging in', { cause: httpError(401) }));

            await store.authenticate('alice', 'wrong');

            expect(localStorage.getItem(tokenKey)).toBeNull();
            expect(store.isAuthenticated).toBe(false);
            expect(store.showAppBar).toBe(false);
            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't log in: the username or password is wrong" });
        });

        it('says the same of an unknown username, which the service answers with 404', async () => {
            authenticationApi.login.mockRejectedValue(new Error('Error logging in', { cause: httpError(404) }));

            await store.authenticate('nobody', 'secret');

            expect(lastMessage().text).toBe("Couldn't log in: the username or password is wrong");
        });
    });

    describe('authenticate, past the rate limit', () => {
        it('says how long until the next attempt', async () => {
            authenticationApi.login.mockRejectedValue(new Error('Error logging in', { cause: tooManyRequests('840') }));

            await store.authenticate('alice', 'wrong');

            expect(store.isAuthenticated).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't log in: too many attempts. Try again in 14 minutes" });
        });
    });

    describe('loginToApplication', () => {
        beforeEach(() => {
            store = storeWith('a-token');
            authenticationApi.loginToApplication.mockResolvedValue('https://app.test/sso?token=x');
        });

        it("replaces this page with the application's redirect url", async () => {
            await store.loginToApplication('app-1', false);

            expect(authenticationApi.loginToApplication).toHaveBeenCalledWith('a-token', 'app-1');
            expect(window.open).toHaveBeenCalledWith('https://app.test/sso?token=x', '_self');
        });

        it('replaces this page when no newTab is given', async () => {
            await store.loginToApplication('app-1');

            expect(window.open).toHaveBeenCalledWith('https://app.test/sso?token=x', '_self');
        });

        it('opens the redirect url in a new tab when asked', async () => {
            await store.loginToApplication('app-1', true);

            expect(window.open).toHaveBeenCalledWith('https://app.test/sso?token=x', '_blank');
        });

        it('shows the error and opens nothing when it fails', async () => {
            authenticationApi.loginToApplication.mockRejectedValue(new Error('Error logging in', { cause: httpError(403) }));

            await store.loginToApplication('app-1', false);

            expect(window.open).not.toHaveBeenCalled();
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't open the application: you don't have permission" });
        });
    });

    describe('logout', () => {
        beforeEach(() => {
            store = storeWith('a-token');
            store.$patch({ isAuthenticated: true, showAppBar: true, loading: true });
        });

        it('logs out the token, forgets it and hides the app bar', async () => {
            authenticationApi.logout.mockResolvedValue();

            await store.logout();

            expect(authenticationApi.logout).toHaveBeenCalledWith('a-token');
            expect(localStorage.getItem(tokenKey)).toBeNull();
            expect(store.token).toBeNull();
            expect(store.isAuthenticated).toBe(false);
            expect(store.showAppBar).toBe(false);
            expect(store.loading).toBe(false);
        });

        it("forgets the user's data in the other stores", async () => {
            authenticationApi.logout.mockResolvedValue();
            const usersStore = useUsersStore();
            const applicationsStore = useApplicationsStore();
            const loggedOut = JSON.parse(JSON.stringify({ users: usersStore.$state, applications: applicationsStore.$state }));
            usersStore.$patch({ users: [{ userId: 'user-1' }], selectedUser: { details: {} } });
            applicationsStore.$patch({ applications: [{ applicationId: 'app-1' }], userAllowedApplications: [{}] });

            await store.logout();

            expect(usersStore.$state).toEqual(loggedOut.users);
            expect(applicationsStore.$state).toEqual(loggedOut.applications);
        });

        it('still logs out locally when the token has already expired', async () => {
            authenticationApi.logout.mockRejectedValue(httpError(401));

            await store.logout();

            expect(localStorage.getItem(tokenKey)).toBeNull();
            expect(store.isAuthenticated).toBe(false);
            expect(messages()).toEqual([]);
        });

        it("drops the last user's messages", async () => {
            authenticationApi.logout.mockResolvedValue();
            notify('success', 'User updated successfully!');

            await store.logout();

            expect(messages()).toEqual([]);
        });

        it('logs out locally, and returns a warning that the session may live on, when the service fails', async () => {
            authenticationApi.logout.mockRejectedValue(httpError(500));
            notify('success', 'User updated successfully!');

            const warning = await store.logout();

            expect(localStorage.getItem(tokenKey)).toBeNull();
            expect(store.isAuthenticated).toBe(false);
            // For App to give once it has left the page, since the frame changes then
            expect(warning).toBe("Logged out here, but the service couldn't end the session: the service failed (500)");
            expect(messages()).toEqual([]);
        });

        it('returns no warning when the service ends the session', async () => {
            authenticationApi.logout.mockResolvedValue();

            expect(await store.logout()).toBeNull();
        });
    });

    describe('tokenPresent', () => {
        it('is true when a token is stored', () => {
            store = storeWith('a-token');

            expect(store.tokenPresent()).toBe(true);
        });

        it('is false when no token is stored', () => {
            expect(store.tokenPresent()).toBe(false);
        });
    });

    describe('verifyToken', () => {
        it('is authenticated when the service accepts the stored token', async () => {
            store = storeWith('a-token');
            authenticationApi.verifyToken.mockResolvedValue(true);

            await store.verifyToken();

            expect(authenticationApi.verifyToken).toHaveBeenCalledWith('a-token');
            expect(store.isAuthenticated).toBe(true);
        });

        it('is not authenticated when the service rejects it', async () => {
            store.$patch({ isAuthenticated: true });
            authenticationApi.verifyToken.mockResolvedValue(false);

            await store.verifyToken();

            expect(store.isAuthenticated).toBe(false);
        });
    });

    describe('restoreSession', () => {
        it('checks nothing when no token is stored', async () => {
            await store.restoreSession();

            expect(authenticationApi.verifyToken).not.toHaveBeenCalled();
            expect(store.isAuthenticated).toBe(false);
        });

        it('is authenticated when the service accepts the stored token', async () => {
            store = storeWith('a-token');
            authenticationApi.verifyToken.mockResolvedValue(true);

            await store.restoreSession();

            expect(authenticationApi.verifyToken).toHaveBeenCalledWith('a-token');
            expect(store.isAuthenticated).toBe(true);
            expect(store.token).toBe('a-token');
        });

        it('checks nothing once authenticated', async () => {
            store = storeWith('a-token');
            store.$patch({ isAuthenticated: true });

            await store.restoreSession();

            expect(authenticationApi.verifyToken).not.toHaveBeenCalled();
        });

        it.each([
            ['the service rejects it', () => authenticationApi.verifyToken.mockResolvedValue(false)],
            ['checking it fails', () => authenticationApi.verifyToken.mockRejectedValue(new Error('Network Error'))],
        ])('forgets the token and hides the app bar when %s', async (_, arrange) => {
            store = storeWith('a-token');
            arrange();

            await store.restoreSession();

            expect(store.isAuthenticated).toBe(false);
            expect(store.token).toBeNull();
            expect(localStorage.getItem(tokenKey)).toBeNull();
            expect(store.showAppBar).toBe(false);
        });
    });

    it('clearToken forgets the stored token', () => {
        store = storeWith('a-token');

        store.clearToken();

        expect(localStorage.getItem(tokenKey)).toBeNull();
        expect(store.token).toBeNull();
    });

    it('endExpiredSession forgets the token, and logs this visit out', () => {
        store = storeWith('a-token');
        store.$patch({ isAuthenticated: true, showAppBar: true });

        store.endExpiredSession();

        expect(localStorage.getItem(tokenKey)).toBeNull();
        expect(store.token).toBeNull();
        expect(store.isAuthenticated).toBe(false);
        expect(store.showAppBar).toBe(false);
    });

    describe('actor', () => {
        const alice = { userId: 'user-1', sessionId: 'session-1' };
        const bob = { userId: 'user-2', sessionId: 'session-2' };

        it('is the payload of the stored token', () => {
            store = storeWith(tokenFor(alice));

            expect(store.actor).toEqual(alice);
        });

        it('is null when no token is stored', () => {
            expect(store.actor).toBeNull();
        });

        it('follows the token when someone else logs in', async () => {
            store = storeWith(tokenFor(alice));
            expect(store.actor).toEqual(alice);
            authenticationApi.logout.mockResolvedValue();
            authenticationApi.login.mockResolvedValue(tokenFor(bob));

            await store.logout();
            expect(store.actor).toBeNull();
            await store.authenticate('bob', 'secret');

            expect(store.actor).toEqual(bob);
        });
    });
});
