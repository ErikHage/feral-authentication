import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, inputLabelled } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import { rowWith, tableHeaders, tableRows } from '../../../helpers/tables';
import ApplicationsAdmin from '@/views/admin/ApplicationsAdmin.vue';
import { useApplicationsStore, useKeysStore } from '@/store';

const feral = {
    applicationId: 'app-1', applicationName: 'Feral', applicationUrl: 'https://feral.test',
    keyPairId: 'key-2', previousKeyPairId: 'key-1',
};
const harvest = {
    applicationId: 'app-2', applicationName: 'Harvest', applicationUrl: 'https://harvest.test',
    keyPairId: 'key-1', previousKeyPairId: null,
};
const keys = [
    { keyId: 'key-1', keyName: 'first', algorithm: 'RS256' },
    { keyId: 'key-2', keyName: 'second', algorithm: 'EdDSA' },
    { keyId: 'key-3', keyName: 'third', algorithm: 'RS256' },
];

async function mountPage({ state = {} } = {}) {
    const router = { push: vi.fn() };
    const pinia = createTestingPinia({
        initialState: {
            application: { applications: [feral, harvest], ...state },
            key: { availableKeys: keys },
        },
    });
    const wrapper = mountWithPlugins(ApplicationsAdmin, {
        attachTo: document.body,
        global: { plugins: [pinia], mocks: { $router: router } },
    });
    await flushPromises();

    return { wrapper, router, applicationsStore: useApplicationsStore(pinia), keysStore: useKeysStore(pinia) };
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
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the applications and the keys', async () => {
        const { applicationsStore, keysStore } = await mountPage();

        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(1);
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

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, applicationsStore, keysStore } = await mountPage();

        await click(buttonLabelled(wrapper, 'Refresh'));

        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(2);
        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(2);
    });

    it("shows why the applications couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            state: { applicationsLoadError: "Couldn't load the applications: the service failed (500)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the applications: the service failed (500)");
    });

    describe('adding an application', () => {
        // The service refuses a key another application signs with or was rotated off
        it('opens an empty form, offering only the keys no application holds', async () => {
            const { wrapper } = await mountPage();

            const dialog = await openAddDialog(wrapper);

            expect(['Name', 'Url', 'Redirect URI'].map(label => inputLabelled(dialog, label).element.value))
                .toEqual(['', '', '']);
            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('options').map(key => key.keyId))
                .toEqual(['key-3']);
        });

        it('describes each key it offers by its algorithm', async () => {
            const { wrapper } = await mountPage();

            await openAddDialog(wrapper);

            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('optionDescription')).toBe('algorithm');
        });

        it('creates the application, reloads and closes', async () => {
            const { wrapper, applicationsStore } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await inputLabelled(dialog, 'Url').setValue('https://recipes.test');
            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');
            // Create is enabled once the form has validated
            await flushPromises();

            await click(buttonLabelled(dialogTitled('Add Application'), 'Create'));

            expect(applicationsStore.createApplication).toHaveBeenCalledWith({
                applicationName: 'Recipes', applicationUrl: 'https://recipes.test', redirectUri: '', keyPairId: 'key-3',
            });
            expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(2);
            expect(findDialog('Add Application')).toBeUndefined();
        });

        it('creates the application with a redirect URI, when one is given', async () => {
            const { wrapper, applicationsStore } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await inputLabelled(dialog, 'Url').setValue('https://recipes.test');
            await inputLabelled(dialog, 'Redirect URI').setValue('https://recipes.test/callback');
            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');
            await flushPromises();

            await click(buttonLabelled(dialogTitled('Add Application'), 'Create'));

            expect(applicationsStore.createApplication).toHaveBeenCalledWith(
                expect.objectContaining({ redirectUri: 'https://recipes.test/callback' }));
        });

        it('keeps Create disabled until every field is filled', async () => {
            const { wrapper } = await mountPage();
            const dialog = await openAddDialog(wrapper);
            const create = () => buttonLabelled(dialog, 'Create');
            expect(create().attributes('disabled')).toBeDefined();

            await inputLabelled(dialog, 'Name').setValue('Recipes');
            await inputLabelled(dialog, 'Url').setValue('https://recipes.test');
            await flushPromises();
            expect(create().attributes('disabled')).toBeDefined();

            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');
            await flushPromises();
            expect(create().attributes('disabled')).toBeUndefined();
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
        });
    });
});
