import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import ApplicationPicker from '@/views/dashboard/ApplicationPicker.vue';
import { useApplicationsStore } from '@/store';

const feral = { applicationId: 'app-1', applicationName: 'Feral', applicationUrl: 'https://feral.test/dashboard' };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest', applicationUrl: 'https://harvest.test/landing',
    mascotAssetPath: '/ai-owl.jpg' };

// The portal's URL, as its links name it: encoded, as in a query
const PORTAL = encodeURIComponent('http://localhost:3000/auth');

async function mountPicker(applications) {
    const pinia = createTestingPinia();
    const applicationsStore = useApplicationsStore(pinia);
    applicationsStore.fetchApplicationsForCurrentUser.mockImplementation(async () => {
        applicationsStore.userAllowedApplications = applications;
    });

    const wrapper = mountWithPlugins(ApplicationPicker, { global: { plugins: [pinia] } });
    await flushPromises();

    return { wrapper, applicationsStore };
}

describe('ApplicationPicker', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        // The portal's base, as vite.config.js sets it. Vitest runs at /
        vi.stubEnv('BASE_URL', '/auth/');
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
    });

    it("loads the current user's applications", async () => {
        const { applicationsStore } = await mountPicker([feral]);

        expect(applicationsStore.fetchApplicationsForCurrentUser).toHaveBeenCalledTimes(1);
    });

    it('shows nothing until they have loaded', () => {
        const pinia = createTestingPinia();
        useApplicationsStore(pinia).fetchApplicationsForCurrentUser.mockReturnValue(new Promise(() => {}));

        const wrapper = mountWithPlugins(ApplicationPicker, { global: { plugins: [pinia] } });

        expect(wrapper.text()).toBe('');
    });

    it('shows a card per application', async () => {
        const { wrapper } = await mountPicker([feral, harvest]);

        expect(wrapper.find('h1').text()).toBe('Available Applications');
        expect(wrapper.findAllComponents({ name: 'FrCard' }).map(card => card.props('title'))).toEqual(['Feral', 'Harvest']);
    });

    it("shows each application's mascot, or the default one", async () => {
        const { wrapper } = await mountPicker([feral, harvest]);

        const images = wrapper.findAllComponents({ name: 'FrImage' }).map(image => image.props('src'));
        expect(images).toEqual(['/assets-test/default-mascot.jpg', '/assets-test/ai-owl.jpg']);
    });

    // The application signs on itself, with PKCE, if it signs on at all. The
    // iss says the portal sent the user (OIDC's third-party initiated login),
    // so the application signs on for whoever is signed in here now. jsdom's
    // page is at http://localhost:3000
    it("links each mascot to its application's own URL, with the portal as iss, in this tab", async () => {
        const { wrapper } = await mountPicker([feral, harvest]);

        const links = wrapper.findAll('a').map(link => ({
            href: link.attributes('href'), label: link.attributes('aria-label'), target: link.attributes('target'),
        }));
        expect(links).toEqual([
            { href: `https://feral.test/dashboard?iss=${PORTAL}`, label: 'Open Feral', target: undefined },
            { href: `https://harvest.test/landing?iss=${PORTAL}`, label: 'Open Harvest', target: undefined },
        ]);
    });

    it("keeps an application URL's own query, and adds the iss to it", async () => {
        const { wrapper } = await mountPicker([{ ...harvest, applicationUrl: 'https://harvest.test/landing?season=2026' }]);

        expect(wrapper.find('a').attributes('href')).toBe(`https://harvest.test/landing?season=2026&iss=${PORTAL}`);
    });

    it('links to an application URL as it is when it is not a full URL', async () => {
        const { wrapper } = await mountPicker([{ ...harvest, applicationUrl: '/harvest' }]);

        expect(wrapper.find('a').attributes('href')).toBe('/harvest');
    });

    // The service refuses one now, but may have stored one before it did. As a
    // link it would run as the portal, with the token it keeps
    it.each([
        'javascript:alert(1)',
        ' JavaScript:alert(1)',
        'java\nscript:alert(1)',
        'data:text/html,hello',
    ])('gives no link to an application URL that is not http or https: %j', async (applicationUrl) => {
        const { wrapper } = await mountPicker([{ ...harvest, applicationUrl }]);

        expect(wrapper.findComponent({ name: 'FrCard' }).text()).toContain('Harvest');
        expect(wrapper.find('a').attributes('href')).toBeUndefined();
    });

    it('shows no cards, and no error, when there are no applications', async () => {
        const { wrapper } = await mountPicker([]);

        expect(wrapper.find('h1').text()).toBe('Available Applications');
        expect(wrapper.findAllComponents({ name: 'FrCard' })).toHaveLength(0);
        expect(wrapper.findComponent({ name: 'FrAlert' }).exists()).toBe(false);
    });

    it("says so when the applications can't be loaded", async () => {
        const { wrapper, applicationsStore } = await mountPicker([]);

        applicationsStore.$patch({ userApplicationsLoadError: "Couldn't load your applications: you don't have permission" });
        await flushPromises();

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load your applications: you don't have permission");
    });
});
