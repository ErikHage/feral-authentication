import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, inputLabelled } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import { rowWith, tableHeaders, tableRows } from '../../../helpers/tables';
import ApplicationsAdmin from '@/views/admin/ApplicationsAdmin.vue';
import { useApplicationsStore } from '@/store';
import { SEARCH_DELAY_MS } from '@/utils/list-filters';

const feral = {
    applicationId: 'app-1', applicationName: 'Feral', applicationUrl: 'https://feral.test',
    keyPairId: 'key-2', previousKeyPairId: 'key-1',
};
const harvest = {
    applicationId: 'app-2', applicationName: 'Harvest', applicationUrl: 'https://harvest.test',
    keyPairId: 'key-1', previousKeyPairId: null,
};

async function mountPage({ state = {}, query = {} } = {}) {
    const router = { push: vi.fn(), replace: vi.fn() };
    const pinia = createTestingPinia({
        initialState: {
            application: { shownApplications: [feral, harvest], ...state },
        },
    });
    const wrapper = mountWithPlugins(ApplicationsAdmin, {
        attachTo: document.body,
        global: { plugins: [pinia], mocks: { $router: router, $route: { query } } },
    });
    await flushPromises();

    return { wrapper, router, applicationsStore: useApplicationsStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

async function openAddDialog(wrapper) {
    await click(buttonLabelled(wrapper, 'Add'));
    return dialogTitled('Add Application');
}

describe('ApplicationsAdmin', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        // Only the clock, which the first key's expiration is counted from
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-21T15:30:45.000Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('loads the applications', async () => {
        const { applicationsStore } = await mountPage();

        expect(applicationsStore.fetchShownApplications).toHaveBeenCalledTimes(1);
    });

    it('lists the applications', async () => {
        const { wrapper } = await mountPage();

        expect(tableHeaders(wrapper)).toEqual(
            ['Application Name', 'Application Url', 'Key Id', 'Prev Key Id', 'Actions']);
        expect(tableRows(wrapper)).toEqual([
            ['Feral', 'https://feral.test', 'key-2', 'key-1', ''],
            ['Harvest', 'https://harvest.test', 'key-1', '', ''],
        ]);
    });

    it("opens an application's details from its pencil", async () => {
        const { wrapper, router } = await mountPage();

        await click(rowWith(wrapper, 'Harvest').find('[aria-label="Edit Harvest"]'));

        expect(router.push).toHaveBeenCalledWith('/admin/applications/app-2');
    });

    describe('searching', () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        it("loads the applications the URL's search matches, and shows it", async () => {
            const { wrapper, applicationsStore } = await mountPage({ query: { search: 'harv' } });

            expect(applicationsStore.fetchShownApplications).toHaveBeenCalledWith({ search: 'harv' });
            expect(inputLabelled(wrapper, 'Search applications').element.value).toBe('harv');
        });

        // Replaced, not pushed, so Back leaves the page rather than undoing a keystroke
        it('replaces the URL with the search once typing pauses', async () => {
            const { wrapper, router } = await mountPage({ query: { other: 'kept' } });
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

            await inputLabelled(wrapper, 'Search applications').setValue('har');
            await inputLabelled(wrapper, 'Search applications').setValue('harv');
            vi.advanceTimersByTime(SEARCH_DELAY_MS - 1);
            expect(router.replace).not.toHaveBeenCalled();

            vi.advanceTimersByTime(1);
            expect(router.replace).toHaveBeenCalledTimes(1);
            expect(router.replace).toHaveBeenCalledWith({ query: { other: 'kept', search: 'harv' } });
        });
    });

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, applicationsStore } = await mountPage();

        await click(buttonLabelled(wrapper, 'Refresh'));

        expect(applicationsStore.fetchShownApplications).toHaveBeenCalledTimes(2);
    });

    it("shows why the applications couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            state: { shownApplicationsLoadError: "Couldn't load the applications: the service failed (500)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the applications: the service failed (500)");
    });

    describe('adding an application', () => {
        // vitest.config.js runs every spec in America/New_York
        it("opens an empty form, offering an EdDSA first key that expires two years on", async () => {
            const { wrapper } = await mountPage();

            const dialog = await openAddDialog(wrapper);

            expect(['Name', 'Url', 'Redirect URI', 'Key Name'].map(label => inputLabelled(dialog, label).element.value))
                .toEqual(['', '', '', '']);
            expect(['EdDSA', 'RS256'].map(algorithm => buttonLabelled(dialog, algorithm).attributes('aria-pressed')))
                .toEqual(['true', 'false']);
            expect(inputLabelled(dialog, 'Key Expiration').element.value).toBe('2028-12-21T10:30');
        });

        it("names the first key after the application, until another name is typed", async () => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);

            await inputLabelled(dialog, 'Name').setValue('Recipes');
            expect(inputLabelled(dialog, 'Key Name').element.value).toBe('Recipes 1');

            await inputLabelled(dialog, 'Key Name').setValue('signing');
            await inputLabelled(dialog, 'Name').setValue('Recipes Service');
            expect(inputLabelled(dialog, 'Key Name').element.value).toBe('signing');
        });

        it('creates the application with its first key, reloads and closes', async () => {
            const { wrapper, applicationsStore } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await inputLabelled(dialog, 'Url').setValue('https://recipes.test');
            // Create is enabled once the form has validated
            await flushPromises();

            await click(buttonLabelled(dialogTitled('Add Application'), 'Create'));

            expect(applicationsStore.createApplication).toHaveBeenCalledWith({
                applicationName: 'Recipes', applicationUrl: 'https://recipes.test', redirectUri: '',
                keyName: 'Recipes 1', algorithm: 'EdDSA', expiration: '2028-12-21T10:30',
            });
            expect(applicationsStore.fetchShownApplications).toHaveBeenCalledTimes(2);
            expect(findDialog('Add Application')).toBeUndefined();
        });

        it('creates the application with the key chosen, and a redirect URI, when one is given', async () => {
            const { wrapper, applicationsStore } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await inputLabelled(dialog, 'Url').setValue('https://recipes.test');
            await inputLabelled(dialog, 'Redirect URI').setValue('https://recipes.test/callback');
            await inputLabelled(dialog, 'Key Name').setValue('signing');
            await click(buttonLabelled(dialog, 'RS256'));
            await inputLabelled(dialog, 'Key Expiration').setValue('2030-06-01T10:00');
            await flushPromises();

            await click(buttonLabelled(dialogTitled('Add Application'), 'Create'));

            expect(applicationsStore.createApplication).toHaveBeenCalledWith({
                applicationName: 'Recipes', applicationUrl: 'https://recipes.test',
                redirectUri: 'https://recipes.test/callback',
                keyName: 'signing', algorithm: 'RS256', expiration: '2030-06-01T10:00',
            });
        });

        it('keeps Create disabled until every field is filled', async () => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            const create = () => buttonLabelled(dialog, 'Create');
            expect(create().attributes('disabled')).toBeDefined();

            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await flushPromises();
            expect(create().attributes('disabled')).toBeDefined();

            await inputLabelled(dialog, 'Url').setValue('https://recipes.test');
            await flushPromises();
            expect(create().attributes('disabled')).toBeUndefined();

            await inputLabelled(dialog, 'Key Name').setValue('');
            await flushPromises();
            expect(create().attributes('disabled')).toBeDefined();
        });

        it('creates nothing from an empty form', async () => {
            const { wrapper, applicationsStore } = await mountPage();
            await openAddDialog(wrapper);

            await click(buttonLabelled(dialogTitled('Add Application'), 'Create'));

            expect(applicationsStore.createApplication).not.toHaveBeenCalled();
        });

        it.each(['Name', 'Url'])('says the %s is required once it is cleared', async label => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);

            await inputLabelled(dialog, label).setValue('x');
            await inputLabelled(dialog, label).setValue('');
            await flushPromises();

            expect(fieldLabelled(dialog, label).text()).toContain('This field is required');
        });

        it('opens again without the last form\'s errors', async () => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Name').setValue('x');
            await inputLabelled(dialog, 'Name').setValue('');
            await click(buttonLabelled(dialog, 'Cancel'));

            const reopened = await openAddDialog(wrapper);

            expect(reopened.text()).not.toContain('is required');
        });

        it('creates nothing when cancelled', async () => {
            const { wrapper, applicationsStore } = await mountPage();
            await openAddDialog(wrapper);

            await click(buttonLabelled(dialogTitled('Add Application'), 'Cancel'));

            expect(applicationsStore.createApplication).not.toHaveBeenCalled();
            expect(findDialog('Add Application')).toBeUndefined();
        });

        it('starts empty again after being cancelled', async () => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await click(buttonLabelled(dialog, 'Cancel'));

            const reopened = await openAddDialog(wrapper);

            expect(inputLabelled(reopened, 'Name').element.value).toBe('');
            expect(inputLabelled(reopened, 'Key Name').element.value).toBe('');
        });

        it('names the first key after the application again, after a typed name is cancelled', async () => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Key Name').setValue('signing');
            await click(buttonLabelled(dialog, 'Cancel'));

            const reopened = await openAddDialog(wrapper);
            await inputLabelled(reopened, 'Name').setValue('Recipes');

            expect(inputLabelled(reopened, 'Key Name').element.value).toBe('Recipes 1');
        });
    });
});
