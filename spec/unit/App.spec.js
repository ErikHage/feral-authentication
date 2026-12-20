import { flushPromises, mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { createFeralVuetifyOptions } from '@feral-auth/vue-components';
import { RouterView, createMemoryHistory, createRouter } from 'vue-router';
import { lastMessage } from '../helpers/notifications';
import { tokenFor } from '../helpers/tokens';
import App from '@/App.vue';
import { useAuthenticationStore } from '@/store';

// Every path shows a page that says where it is, and counts its mounts, so a
// spec can see which one the app shows, and whether switching frames
// remounted it. As in the app, the dashboard's and the admin's pages are the
// children of a parent route that needs someone logged in
let mounts;
function pagesRouter() {
    const page = {
        render() { return `the page at ${this.$route.path}`; },
        mounted() { mounts += 1; },
    };
    const loggedInSection = path => ({
        path,
        component: RouterView,
        meta: { requiresAuthenticated: true },
        children: [{ path: ':path(.*)*', component: page }],
    });
    return createRouter({
        history: createMemoryHistory(),
        routes: [
            loggedInSection('/dashboard'),
            loggedInSection('/admin'),
            { path: '/authorize', component: page, meta: { requiresAuthenticated: true, inAppShell: false } },
            { path: '/:path(.*)*', component: page, meta: { requiresAuthenticated: false } },
        ],
    });
}

// The app as main.js makes it: the feral themes, which FrAppShell switches between
async function mountApp({ showAppBar, token = null, path = '/dashboard/applications', selectedApplication = null }) {
    mounts = 0;
    const router = pagesRouter();
    await router.push(path);
    const pinia = createTestingPinia({
        initialState: { authentication: { showAppBar, token }, application: { selectedApplication } },
    });
    const vuetify = createVuetify(createFeralVuetifyOptions({ components, directives }));
    const wrapper = mount(App, { global: { plugins: [router, pinia, vuetify] }, attachTo: document.body });
    await flushPromises();
    return { wrapper, router, store: useAuthenticationStore(pinia) };
}

// The open user menu's row that says `text`. The menu renders into document.body,
// outside the wrapper. Fails, naming the rows there are, when none says it
function menuItemSaying(text) {
    const items = [...document.querySelectorAll('[role="listitem"]')];
    const item = items.find(element => element.textContent.trim() === text);
    if (!item) {
        throw new Error(`no menu row saying "${text}" (rows: ${JSON.stringify(items.map(element => element.textContent.trim()))})`);
    }
    return item;
}

describe('App', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    describe('logged out', () => {
        it("runs in FrAppFrame, with the app's name and the theme menu: no drawer, and no other buttons", async () => {
            const { wrapper } = await mountApp({ showAppBar: false, path: '/login' });

            expect(wrapper.findComponent({ name: 'FrAppFrame' }).props())
                .toMatchObject({ title: 'Feral', subtitle: 'Authentication', storagePrefix: 'feral-authentication' });
            expect(wrapper.find('header').text()).toContain('Feral');
            expect(wrapper.find('header').text()).toContain('Authentication');
            expect(wrapper.find('.fr-app-shell').exists()).toBe(false);
            expect(wrapper.find('nav').exists()).toBe(false);
            expect(wrapper.find('.fr-breadcrumbs').exists()).toBe(false);
            expect(wrapper.find('header').findAll('button').map(button => button.attributes('aria-label')))
                .toEqual(['Theme']);
        });

        it('has a queue for the toasts', async () => {
            const { wrapper } = await mountApp({ showAppBar: false, path: '/login' });

            expect(wrapper.findComponent({ name: 'FrSnackbarQueue' }).exists()).toBe(true);
        });
    });

    describe('logged in', () => {
        const token = tokenFor({ username: 'ada lovelace', roles: [] });

        it('runs in FrAppShell, with every page in its drawer', async () => {
            const { wrapper } = await mountApp({ showAppBar: true, token });
            const shell = wrapper.findComponent({ name: 'FrAppShell' });

            expect(shell.props()).toMatchObject({ title: 'Feral', subtitle: 'Authentication', storagePrefix: 'feral-authentication' });
            const links = wrapper.findAll('nav#app-nav a').map(link => link.attributes('aria-label'));
            expect(links).toEqual([
                'My Applications', 'Profile', 'Sessions',
                'Users', 'Authorization', 'Keys', 'Applications', 'Audit Log',
            ]);
        });

        it("marks the page's link, or the link it's under", async () => {
            const { wrapper, router } = await mountApp({ showAppBar: true, token, path: '/admin/applications/app-1' });

            expect(wrapper.find('#nav-ApplicationsAdmin').attributes('aria-current')).toBe('page');

            await router.push('/dashboard/profile');
            await flushPromises();
            expect(wrapper.find('#nav-UserProfile').attributes('aria-current')).toBe('page');
            expect(wrapper.find('#nav-ApplicationsAdmin').attributes('aria-current')).toBeUndefined();
        });

        it("shows the page's breadcrumbs in the toolbar: Admin and Applications, linked, then the application", async () => {
            const selectedApplication = { applicationDetails: { applicationId: 'app-1', applicationName: 'Game' } };
            const { wrapper } = await mountApp({ showAppBar: true, token, path: '/admin/applications/app-1', selectedApplication });
            const crumbs = wrapper.find('header nav[aria-label="Breadcrumb"]');

            expect(crumbs.findAll('li:not([aria-hidden])').map(item => item.text())).toEqual(['Admin', 'Applications', 'Game']);
            expect(crumbs.findAll('a').map(link => link.attributes('href')))
                .toEqual(['/admin/users', '/admin/applications']);
        });

        it("shows the user's menu, under their username from the token", async () => {
            const { wrapper } = await mountApp({ showAppBar: true, token });

            expect(wrapper.find('header button[aria-label="Account: ada lovelace"]').text()).toBe('AL');
        });

        it('logs out from the menu, and goes to the login page', async () => {
            const { wrapper, router, store } = await mountApp({ showAppBar: true, token });
            await wrapper.find('button[aria-label="Account: ada lovelace"]').trigger('click');
            await flushPromises();

            menuItemSaying('Logout').click();
            await flushPromises();

            expect(store.logout).toHaveBeenCalledOnce();
            await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'));
        });

        it('warns, once on the login page, when the service could not end the session', async () => {
            const { wrapper, router, store } = await mountApp({ showAppBar: true, token });
            store.logout.mockResolvedValue("Logged out here, but the service couldn't end the session: the service failed (500)");
            await wrapper.find('button[aria-label="Account: ada lovelace"]').trigger('click');
            await flushPromises();

            menuItemSaying('Logout').click();
            await vi.waitFor(() => expect(lastMessage()).toBeDefined());

            expect(router.currentRoute.value.path).toBe('/login');
            expect(lastMessage()).toEqual({
                color: 'warning', text: "Logged out here, but the service couldn't end the session: the service failed (500)",
            });
        });

        it('switches frames as the route moves on and off the pages that need a login', async () => {
            const { wrapper, router } = await mountApp({ showAppBar: true, token, path: '/login' });
            expect(wrapper.find('.fr-app-shell').exists()).toBe(false);

            await router.push('/admin/users');
            await flushPromises();
            expect(wrapper.find('.fr-app-shell').exists()).toBe(true);

            await router.push('/login');
            await flushPromises();
            expect(wrapper.find('.fr-app-shell').exists()).toBe(false);
            expect(wrapper.findComponent({ name: 'FrAppFrame' }).exists()).toBe(true);
        });

        // A stop on the way back to another application
        it('shows a page that needs a login, but is not in the shell, in FrAppFrame', async () => {
            const { wrapper } = await mountApp({ showAppBar: true, token, path: '/authorize' });

            expect(wrapper.find('.fr-app-shell').exists()).toBe(false);
            expect(wrapper.findComponent({ name: 'FrAppFrame' }).exists()).toBe(true);
            expect(wrapper.text()).toContain('the page at /authorize');
        });

        it('has no username without a token', async () => {
            const { wrapper } = await mountApp({ showAppBar: true });

            expect(wrapper.find('button[aria-label="Account: "]').exists()).toBe(true);
        });
    });

    // Switching frames remounts the page
    describe('as the store logs in and out', () => {
        it('leaves the login page in its frame, unmounted, as it logs in', async () => {
            const { wrapper, store } = await mountApp({ showAppBar: false, path: '/login' });

            store.showAppBar = true;
            await flushPromises();

            expect(wrapper.find('.fr-app-shell').exists()).toBe(false);
            expect(mounts).toBe(1);
        });

        it('leaves a dashboard page in the shell, unmounted, as it logs out', async () => {
            const { wrapper, store } = await mountApp({ showAppBar: true, token: tokenFor({ username: 'ada', roles: [] }) });

            store.showAppBar = false;
            store.token = null;
            await flushPromises();

            expect(wrapper.find('.fr-app-shell').exists()).toBe(true);
            expect(mounts).toBe(1);
        });
    });
});
