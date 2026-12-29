import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../helpers/mount';
import { buttonLabelled, inputLabelled } from '../../helpers/fields';
import { dialogTitled, findDialog } from '../../helpers/dialogs';
import { rowWith, tableHeaders, tableRows } from '../../helpers/tables';
import ClientSecretsCard from '@/components/ClientSecretsCard.vue';
import { useClientSecretsStore } from '@/store';

const harvest = { applicationId: 'app-2', applicationName: 'Harvest' };
const secretNamed = (secretId, name, overrides = {}) => ({
    secretId, applicationId: 'app-2', name, createdAt: '2026-12-01T15:00:00.000Z', lastUsedAt: null, ...overrides,
});
const live = secretNamed('secret-1', 'live', { lastUsedAt: '2026-12-20T15:30:00.000Z' });
const spare = secretNamed('secret-2', 'spare');

function mountCard(secrets = [live, spare]) {
    const pinia = createTestingPinia({ initialState: { clientSecret: { secrets } } });
    const wrapper = mountWithPlugins(ClientSecretsCard, {
        attachTo: document.body, props: { application: harvest }, global: { plugins: [pinia] },
    });
    return { wrapper, store: useClientSecretsStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

async function add(wrapper, name) {
    await click(wrapper.find('[aria-label="Add Client Secret"]'));
    const dialog = dialogTitled('Add Client Secret');
    await inputLabelled(dialog, 'Name').setValue(name);
    await flushPromises();
    return dialog;
}

// In New York, the suite's time zone
describe('ClientSecretsCard', () => {
    it('lists each secret with when it was made and last used', () => {
        const { wrapper } = mountCard();

        expect(tableHeaders(wrapper)).toEqual(['Name', 'Created', 'Last used', 'Actions']);
        expect(tableRows(wrapper)).toEqual([
            ['live', 'Dec 1, 2026, 10:00 AM', 'Dec 20, 2026, 10:30 AM', ''],
            ['spare', 'Dec 1, 2026, 10:00 AM', 'Never', ''],
        ]);
    });

    // The store holds the last application's until this one's load
    it("leaves out another application's secrets", () => {
        const { wrapper } = mountCard([live, secretNamed('secret-3', 'theirs', { applicationId: 'app-3' })]);

        expect(tableRows(wrapper).map(([name]) => name)).toEqual(['live']);
    });

    it('says what one is for when there are none', () => {
        const { wrapper } = mountCard([]);

        expect(wrapper.text()).toContain('No client secrets. An application needs one only to call this service as itself');
    });

    it('adds a secret, reloads the list, and shows the secret until Done', async () => {
        const { wrapper, store } = mountCard();
        store.addSecret.mockResolvedValue({ ...secretNamed('secret-3', 'new'), secret: 'feral_cs_abc' });

        await click(buttonLabelled(await add(wrapper, 'new'), 'Add'));

        expect(store.addSecret).toHaveBeenCalledWith('app-2', 'new');
        expect(store.fetchSecretsOfApplication).toHaveBeenCalledWith('app-2');
        expect(findDialog('Add Client Secret')).toBeUndefined();
        const shown = dialogTitled('New Client Secret');
        expect(shown.text()).toContain('feral_cs_abc');
        expect(shown.text()).toContain("It won't be shown again.");
        const copyField = wrapper.findComponent({ name: 'FrCopyField' });
        expect(copyField.props('text')).toBe('feral_cs_abc');
        // The user is there to copy it, so the button shows without a hover
        expect(copyField.props('showButton')).toBe('always');

        await click(buttonLabelled(shown, 'Done'));

        expect(findDialog('New Client Secret')).toBeUndefined();
        expect(document.body.textContent).not.toContain('feral_cs_abc');
    });

    // The secret can't be shown again, so nothing but Done closes it
    it('offers no way to close the new secret but Done', async () => {
        const { wrapper, store } = mountCard();
        store.addSecret.mockResolvedValue({ ...secretNamed('secret-3', 'new'), secret: 'feral_cs_abc' });
        await click(buttonLabelled(await add(wrapper, 'new'), 'Add'));

        const shown = dialogTitled('New Client Secret');

        // The copy button has only an icon
        expect(shown.findAll('button').map(button => button.text()).filter(Boolean)).toEqual(['Done']);
        const dialog = wrapper.findAllComponents({ name: 'FrDialog' }).find(each => each.props('title') === 'New Client Secret');
        expect(dialog.findComponent({ name: 'VDialog' }).props('persistent')).toBe(true);
    });

    it('keeps the dialog open, with the name typed, when the add fails', async () => {
        const { wrapper, store } = mountCard();
        store.addSecret.mockResolvedValue(null);

        await click(buttonLabelled(await add(wrapper, 'live'), 'Add'));

        expect(inputLabelled(dialogTitled('Add Client Secret'), 'Name').element.value).toBe('live');
        expect(findDialog('New Client Secret')).toBeUndefined();
        expect(store.fetchSecretsOfApplication).not.toHaveBeenCalled();
    });

    it('adds one secret however often Add is pressed while it saves', async () => {
        const { wrapper, store } = mountCard();
        store.addSecret.mockReturnValue(new Promise(() => {}));
        await add(wrapper, 'new');
        const dialog = wrapper.findAllComponents({ name: 'FrDialog' }).find(each => each.props('title') === 'Add Client Secret');

        dialog.vm.$emit('confirm');
        await flushPromises();
        dialog.vm.$emit('confirm');
        await flushPromises();

        expect(store.addSecret).toHaveBeenCalledTimes(1);
    });

    it.each([['an empty name', ''], ['a name longer than the service keeps', 'x'.repeat(256)]])(
        "doesn't add %s", async (_what, name) => {
            const { wrapper, store } = mountCard();
            const dialog = await add(wrapper, 'x');
            await inputLabelled(dialog, 'Name').setValue(name);
            await flushPromises();

            expect(buttonLabelled(dialog, 'Add').attributes('disabled')).toBeDefined();
            await click(buttonLabelled(dialog, 'Add'));
            expect(store.addSecret).not.toHaveBeenCalled();
        });

    it('deletes a secret once confirmed, saying what stops, then reloads the list', async () => {
        const { wrapper, store } = mountCard();
        store.deleteSecret.mockResolvedValue(true);
        await click(rowWith(wrapper, 'spare').find('[aria-label="Delete spare"]'));
        const dialog = dialogTitled('Delete Client Secret');
        expect(dialog.text()).toContain('Delete the client secret spare? Harvest can get no new tokens with it from now on. '
            + 'A token it already has lasts up to 15 minutes. This cannot be undone.');

        await click(buttonLabelled(dialog, 'Delete'));

        expect(store.deleteSecret).toHaveBeenCalledWith(spare);
        expect(store.fetchSecretsOfApplication).toHaveBeenCalledWith('app-2');
    });

    it('deletes nothing when cancelled', async () => {
        const { wrapper, store } = mountCard();
        await click(rowWith(wrapper, 'spare').find('[aria-label="Delete spare"]'));

        await click(buttonLabelled(dialogTitled('Delete Client Secret'), 'Cancel'));

        expect(store.deleteSecret).not.toHaveBeenCalled();
    });
});
