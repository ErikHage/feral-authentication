import { createPinia, setActivePinia } from 'pinia';
import router from '@/router';
import { useAuthenticationStore } from '@/store';
import LoginPage from '@/views/LoginPage.vue';
import DashboardPage from '@/views/DashboardPage.vue';
import ApplicationPicker from '@/views/dashboard/ApplicationPicker.vue';
import UserProfile from '@/views/dashboard/UserProfile.vue';
import ActiveSessions from '@/views/dashboard/ActiveSessions.vue';
import AdminPage from '@/views/AdminPage.vue';
import UsersAdmin from '@/views/admin/UsersAdmin.vue';
import UserDetails from '@/views/admin/UserDetails.vue';
import AuthorizationAdmin from '@/views/admin/AuthorizationAdmin.vue';
import KeysAdmin from '@/views/admin/KeysAdmin.vue';
import KeyDetails from '@/views/admin/KeyDetails.vue';
import ApplicationsAdmin from '@/views/admin/ApplicationsAdmin.vue';
import ApplicationDetails from '@/views/admin/ApplicationDetails.vue';
import UserSessions from '@/views/admin/UserSessions.vue';
import NotFoundPage from '@/views/NotFoundPage.vue';
import AuthorizePage from '@/views/AuthorizePage.vue';
import ChangePasswordPage from '@/views/ChangePasswordPage.vue';
import authenticationApi from '@/api/authentication-api';
import usersApi from '@/api/users-api';

vi.mock('@/api/authentication-api', () => ({
    default: { verifyToken: vi.fn() },
}));

vi.mock('@/api/users-api', () => ({
    default: { fetchCurrentUser: vi.fn().mockResolvedValue({ mustChangePassword: false }) },
}));

const protectedPaths = [
    '/dashboard',
    '/dashboard/applications',
    '/dashboard/profile',
    '/dashboard/sessions',
    '/admin',
    '/admin/users',
    '/admin/authorization',
    '/admin/authorization/user-1',
    '/admin/keys',
    '/admin/applications',
    '/admin/applications/app-1',
    '/authorize',
];

// Each shell, only navigation on its own, and the first page it opens at
const shells = [
    ['/dashboard', '/dashboard/applications'],
    ['/admin', '/admin/users'],
];
const pagePaths = protectedPaths.filter(path => !shells.some(([shell]) => shell === path));

describe('router', () => {
    it('serves the app under /auth/', () => {
        expect(router.resolve('/login').href).toBe('/auth/login');
    });

    describe('routes', () => {
        it.each([
            ['/login', 'Login', [LoginPage]],
            ['/dashboard/applications', 'ApplicationPicker', [DashboardPage, ApplicationPicker]],
            ['/dashboard/profile', 'UserProfile', [DashboardPage, UserProfile]],
            ['/dashboard/sessions', 'ActiveSessions', [DashboardPage, ActiveSessions]],
            ['/admin/users', 'UsersAdmin', [AdminPage, UsersAdmin]],
            ['/admin/users/user-1', 'UserDetails', [AdminPage, UserDetails]],
            ['/admin/users/user-1/sessions', 'UserSessions', [AdminPage, UserSessions]],
            ['/admin/authorization', 'AuthorizationAdmin', [AdminPage, AuthorizationAdmin]],
            ['/admin/authorization/user-1', 'AuthorizationAdmin', [AdminPage, AuthorizationAdmin]],
            ['/admin/roles', 'NotFound', [NotFoundPage]],
            ['/admin/keys', 'KeysAdmin', [AdminPage, KeysAdmin]],
            ['/admin/keys/key-1', 'KeyDetails', [AdminPage, KeyDetails]],
            ['/admin/applications', 'ApplicationsAdmin', [AdminPage, ApplicationsAdmin]],
            ['/admin/applications/app-1', 'ApplicationDetails', [AdminPage, ApplicationDetails]],
            ['/authorize', 'Authorize', [AuthorizePage]],
            ['/change-password', 'ChangePassword', [ChangePasswordPage]],
            ['/no-such-page', 'NotFound', [NotFoundPage]],
            ['/admin/no-such-page', 'NotFound', [NotFoundPage]],
        ])('resolves %s to %s', (path, name, components) => {
            const route = router.resolve(path);

            expect(route.name).toBe(name);
            expect(route.matched.map(record => record.components.default)).toEqual(components);
        });

        it('has no page at the root of its own', () => {
            expect(router.resolve('/').matched.map(record => record.components?.default)).toEqual([undefined]);
        });

        it('passes the application id as a route param', () => {
            expect(router.resolve('/admin/applications/app-1').params).toEqual({ id: 'app-1' });
        });
    });

    describe('guard', () => {
        let store;

        beforeEach(async () => {
            setActivePinia(createPinia());
            store = useAuthenticationStore();
            vi.spyOn(console, 'log').mockImplementation(() => {});
            // Start each test from a page the guard always allows
            await router.push('/login');
        });

        afterEach(() => {
            localStorage.clear();
            vi.clearAllMocks();
            vi.restoreAllMocks();
        });

        // A token from an earlier visit, in a store created after it, as on a reload
        function reloadWithStoredToken() {
            localStorage.setItem('feral-token', 'a-token');
            setActivePinia(createPinia());
        }

        it.each(['/login', '/no-such-page'])('lets anyone open %s', async path => {
            await router.push(path);

            expect(router.currentRoute.value.path).toBe(path);
        });

        it.each(protectedPaths)('sends someone not logged in from %s to the login page', async path => {
            await router.push(path);

            expect(router.currentRoute.value.name).toBe('Login');
        });

        it('remembers where they were going', async () => {
            await router.push('/admin/users?tab=2');

            expect(router.currentRoute.value.name).toBe('Login');
            expect(router.currentRoute.value.query).toEqual({ redirect: '/admin/users?tab=2' });
        });

        // An application's request, whole, so sign-in can carry on with it
        it('remembers the whole of an authorization request', async () => {
            const request = '/authorize?response_type=code&client_id=app-1'
                + '&redirect_uri=https%3A%2F%2Fapp.test%2Fcallback&code_challenge=abc&code_challenge_method=S256&state=x%26y';

            await router.push(request);

            expect(router.currentRoute.value.name).toBe('Login');
            expect(router.resolve(router.currentRoute.value.query.redirect).query).toEqual({
                response_type: 'code', client_id: 'app-1', redirect_uri: 'https://app.test/callback',
                code_challenge: 'abc', code_challenge_method: 'S256', state: 'x&y',
            });
        });

        it.each(pagePaths)('lets someone logged in open %s', async path => {
            store.$patch({ isAuthenticated: true });

            await router.push(path);

            expect(router.currentRoute.value.path).toBe(path);
        });

        it('sends someone not logged in from the root to the login page, on to My Applications', async () => {
            await router.push('/');

            expect(router.currentRoute.value.name).toBe('Login');
            expect(router.currentRoute.value.query).toEqual({ redirect: '/dashboard/applications' });
        });

        it('opens My Applications at the root for someone logged in', async () => {
            store.$patch({ isAuthenticated: true });

            await router.push('/');

            expect(router.currentRoute.value.path).toBe('/dashboard/applications');
        });

        it.each(shells)('opens %s at its first page, %s', async (shell, firstPage) => {
            store.$patch({ isAuthenticated: true });

            await router.push(shell);

            expect(router.currentRoute.value.path).toBe(firstPage);
        });

        it('lets someone with a stored token the service accepts open the page they reload', async () => {
            reloadWithStoredToken();
            authenticationApi.verifyToken.mockResolvedValue(true);

            await router.push('/dashboard/profile');

            expect(authenticationApi.verifyToken).toHaveBeenCalledWith('a-token');
            expect(router.currentRoute.value.path).toBe('/dashboard/profile');
        });

        it('sends someone whose stored token the service rejects to the login page', async () => {
            reloadWithStoredToken();
            authenticationApi.verifyToken.mockResolvedValue(false);

            await router.push('/dashboard/profile');

            expect(router.currentRoute.value.name).toBe('Login');
            expect(localStorage.getItem('feral-token')).toBeNull();
        });

        describe('for a user an admin asked to choose a new password', () => {
            beforeEach(() => {
                store.$patch({ isAuthenticated: true, mustChangePassword: true });
            });

            it.each(pagePaths)('sends them from %s to choose it, remembering where they were going', async path => {
                await router.push(path);

                expect(router.currentRoute.value.name).toBe('ChangePassword');
                expect(router.currentRoute.value.query.redirect).toBe(router.resolve(path).fullPath);
            });

            // They come back to the application's sign-in once they've chosen it
            it('remembers the whole of an authorization request', async () => {
                const request = '/authorize?response_type=code&client_id=app-1&state=x%26y';

                await router.push(request);

                expect(router.currentRoute.value.name).toBe('ChangePassword');
                expect(router.currentRoute.value.query).toEqual({ redirect: request });
            });

            it('lets them choose it', async () => {
                await router.push('/change-password');

                expect(router.currentRoute.value.name).toBe('ChangePassword');
            });

            it('still lets them open the login page', async () => {
                await router.push('/login');

                expect(router.currentRoute.value.name).toBe('Login');
            });
        });

        it('sends someone logged in whose password needn\'t change from that page to My Applications', async () => {
            store.$patch({ isAuthenticated: true });

            await router.push('/change-password');

            expect(router.currentRoute.value.path).toBe('/dashboard/applications');
        });

        it('sends someone not logged in from that page to the login page', async () => {
            await router.push('/change-password');

            expect(router.currentRoute.value.name).toBe('Login');
        });

        it('sends someone whose reload says the password must change to choose it', async () => {
            reloadWithStoredToken();
            authenticationApi.verifyToken.mockResolvedValue(true);
            usersApi.fetchCurrentUser.mockResolvedValueOnce({ mustChangePassword: true });

            await router.push('/dashboard/profile');

            expect(router.currentRoute.value.name).toBe('ChangePassword');
            expect(router.currentRoute.value.query).toEqual({ redirect: '/dashboard/profile' });
        });

        it('checks a stored token only once', async () => {
            reloadWithStoredToken();
            authenticationApi.verifyToken.mockResolvedValue(true);

            await router.push('/dashboard/profile');
            await router.push('/admin/users');

            expect(authenticationApi.verifyToken).toHaveBeenCalledTimes(1);
        });
    });
});
