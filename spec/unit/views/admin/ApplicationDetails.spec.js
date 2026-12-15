import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, fieldLabels, inputLabelled, typeInto } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import ApplicationDetails from '@/views/admin/ApplicationDetails.vue';
import { useApplicationsStore, useKeysStore } from '@/store';

const keys = [
    { keyId: 'key-1', keyName: 'first', algorithm: 'RS256' },
    { keyId: 'key-2', keyName: 'second', algorithm: 'EdDSA' },
    { keyId: 'key-3', keyName: 'third', algorithm: 'RS256' },
];
const rotated = {
    applicationId: 'app-1', applicationName: 'Feral', applicationUrl: 'https://feral.test',
    scope: 'feral', keyPairId: 'key-2', previousKeyPairId: 'key-1',
};
const neverRotated = {
    applicationId: 'app-2', applicationName: 'Harvest', applicationUrl: 'https://harvest.test',
    scope: 'harvest', keyPairId: 'key-1', previousKeyPairId: null,
};

async function mountDetails(applicationId = 'app-1', { state = {} } = {}) {
    // Copies, so a test that changes a stored application can't change the next one's
    const pinia = createTestingPinia({
        initialState: {
            application: { applications: [{ ...rotated }, { ...neverRotated }], ...state },
            key: { availableKeys: keys },
        },
    });
    const applicationsStore = useApplicationsStore(pinia);
    applicationsStore.selectApplication.mockImplementation(async id => {
        applicationsStore.selectedApplication = {
            applicationDetails: applicationsStore.applications.find(app => app.applicationId === id),
        };
    });

    const wrapper = mountWithPlugins(ApplicationDetails, {
        attachTo: document.body,
        global: { plugins: [pinia], mocks: { $route: { params: { id: applicationId } } } },
    });
    await flushPromises();

    return { wrapper, applicationsStore, keysStore: useKeysStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

describe('ApplicationDetails', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the keys and applications, then selects the one in the url', async () => {
        const { applicationsStore, keysStore } = await mountDetails('app-2');

        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(1);
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
        expect(applicationsStore.selectApplication).toHaveBeenCalledWith('app-2');
    });

    it('shows the details, with only the name, landing page and scope editable', async () => {
        const { wrapper } = await mountDetails();

        const details = ['Application Id', 'Application Name', 'Application Landing Page', 'Roles Scope', 'Key Pair Id']
            .map(label => [label, inputLabelled(wrapper, label).element.value, inputLabelled(wrapper, label).element.disabled]);
        expect(details).toEqual([
            ['Application Id', 'app-1', true],
            ['Application Name', 'Feral', false],
            ['Application Landing Page', 'https://feral.test', false],
            ['Roles Scope', 'feral', false],
            ['Key Pair Id', 'key-2', true],
        ]);
    });

    it('names the current and previous keys', async () => {
        const { wrapper } = await mountDetails();

        expect(inputLabelled(wrapper, 'Key Pair Name').element.value).toBe('second');
        expect(inputLabelled(wrapper, 'Previous Key Pair Id').element.value).toBe('key-1');
        expect(inputLabelled(wrapper, 'Previous Key Pair Name').element.value).toBe('first');
    });

    it('shows the algorithm of the current and previous keys', async () => {
        const { wrapper } = await mountDetails();

        expect(inputLabelled(wrapper, 'Key Pair Algorithm').element.value).toBe('EdDSA');
        expect(inputLabelled(wrapper, 'Previous Key Pair Algorithm').element.value).toBe('RS256');
    });

    it('shows no previous key for an application never rotated', async () => {
        const { wrapper } = await mountDetails('app-2');

        expect(fieldLabels(wrapper)).toEqual([
            'Application Id', 'Application Name', 'Application Landing Page', 'Roles Scope',
            'Key Pair Id', 'Key Pair Name', 'Key Pair Algorithm',
        ]);
    });

    it("shows why the applications couldn't be loaded", async () => {
        const { wrapper } = await mountDetails('app-1', {
            state: { applicationsLoadError: "Couldn't load the applications: the service failed (500)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the applications: the service failed (500)");
    });

    it('reloads when Reset is pressed', async () => {
        const { wrapper, applicationsStore, keysStore } = await mountDetails();

        await click(buttonLabelled(wrapper, 'Reset'));

        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(2);
        expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
    });

    it('puts back the saved details when Reset is pressed', async () => {
        const { wrapper } = await mountDetails();
        await typeInto(wrapper, 'Roles Scope', 'feral-2');

        await click(buttonLabelled(wrapper, 'Reset'));

        expect(inputLabelled(wrapper, 'Roles Scope').element.value).toBe('feral');
    });

    describe('saving', () => {
        it('is not possible before anything is changed', async () => {
            const { wrapper } = await mountDetails();

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('is possible once a valid change is typed', async () => {
            const { wrapper } = await mountDetails();

            await typeInto(wrapper, 'Roles Scope', 'feral-2');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeUndefined();
        });

        it('is not possible once the change is typed back as it was', async () => {
            const { wrapper } = await mountDetails();
            await typeInto(wrapper, 'Roles Scope', 'feral-2');

            await typeInto(wrapper, 'Roles Scope', 'feral');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it.each([
            ['Application Name', 'This field is required'],
            ['Application Landing Page', 'This field is required'],
            ['Roles Scope', 'This field is required'],
        ])('is not possible with an empty %s', async (label, message) => {
            const { wrapper } = await mountDetails();

            await typeInto(wrapper, label, '');

            expect(fieldLabelled(wrapper, label).text()).toContain(message);
            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('saves the changes, then reloads', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            applicationsStore.updateApplication.mockResolvedValue(true);
            await typeInto(wrapper, 'Roles Scope', 'feral-2');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(applicationsStore.updateApplication).toHaveBeenCalledWith({ ...rotated, scope: 'feral-2' });
            expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
        });

        it('keeps the change when the save fails', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            applicationsStore.updateApplication.mockResolvedValue(false);
            await typeInto(wrapper, 'Roles Scope', 'feral-2');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(1);
            expect(inputLabelled(wrapper, 'Roles Scope').element.value).toBe('feral-2');
            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeUndefined();
        });

        it('keeps the stored application as it is until saved', async () => {
            const { wrapper, applicationsStore } = await mountDetails();

            await typeInto(wrapper, 'Roles Scope', 'feral-2');

            expect(applicationsStore.applications[0].scope).toBe('feral');
        });
    });

    describe('rotating the key', () => {
        it('offers every key but the current one', async () => {
            const { wrapper } = await mountDetails();

            await click(buttonLabelled(wrapper, 'Rotate Key'));

            expect(dialogTitled('Choose New Key').exists()).toBe(true);
            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('options').map(key => key.keyId))
                .toEqual(['key-1', 'key-3']);
        });

        it("describes each key it offers by its algorithm", async () => {
            const { wrapper } = await mountDetails();

            await click(buttonLabelled(wrapper, 'Rotate Key'));

            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('optionDescription')).toBe('algorithm');
        });

        it('rotates to the chosen key, closes and reloads', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));
            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');

            await click(buttonLabelled(dialogTitled('Choose New Key'), 'Save'));

            expect(applicationsStore.rotateAuthenticationKey).toHaveBeenCalledWith('app-1', 'key-3');
            expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
            expect(findDialog('Choose New Key')).toBeUndefined();
        });

        it('keeps Save disabled until a key is chosen', async () => {
            const { wrapper } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));
            const save = () => buttonLabelled(dialogTitled('Choose New Key'), 'Save');
            expect(save().attributes('disabled')).toBeDefined();

            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');
            await flushPromises();

            expect(save().attributes('disabled')).toBeUndefined();
        });

        it('rotates nothing when no key is chosen', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));

            await click(buttonLabelled(dialogTitled('Choose New Key'), 'Save'));

            expect(applicationsStore.rotateAuthenticationKey).not.toHaveBeenCalled();
        });

        it('rotates nothing when cancelled', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));

            await click(buttonLabelled(dialogTitled('Choose New Key'), 'Cancel'));

            expect(applicationsStore.rotateAuthenticationKey).not.toHaveBeenCalled();
            expect(findDialog('Choose New Key')).toBeUndefined();
        });
    });
});
