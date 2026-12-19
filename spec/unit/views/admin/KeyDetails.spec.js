import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { fieldLabels, inputLabelled } from '../../../helpers/fields';
import { tableHeaders, tableRows, rowWith } from '../../../helpers/tables';
import { routerAt } from '../../../helpers/routers';
import KeyDetails from '@/views/admin/KeyDetails.vue';
import { useApplicationsStore, useKeysStore } from '@/store';

const publicKey = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA\n-----END PUBLIC KEY-----\n';
const signing = {
    keyId: 'key-1', keyName: 'signing', algorithm: 'EdDSA', expiration: '2999-01-01T05:00:00.000Z', publicKey,
};
const expired = { ...signing, expiration: '2020-01-01T00:00:00.000Z' };

const feral = { applicationId: 'app-1', applicationName: 'Feral', keyPairId: 'key-1', previousKeyPairId: null };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest', keyPairId: 'key-2', previousKeyPairId: 'key-1' };
const other = { applicationId: 'app-3', applicationName: 'Other', keyPairId: 'key-2', previousKeyPairId: 'key-3' };

async function mountPage({ keyId = 'key-1', key = {}, applications = [feral, harvest, other] } = {}) {
    const pinia = createTestingPinia({
        initialState: {
            key: { keyDetails: signing, ...key },
            application: { applications },
        },
    });
    const router = await routerAt('/admin/keys/:keyId', `/admin/keys/${keyId}`);
    const wrapper = mountWithPlugins(KeyDetails, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, router, keysStore: useKeysStore(pinia), applicationsStore: useApplicationsStore(pinia) };
}

describe('KeyDetails', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the key in the url, and the applications', async () => {
        const { keysStore, applicationsStore } = await mountPage();

        expect(keysStore.fetchKey).toHaveBeenCalledWith('key-1');
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
    });

    it('loads the other key when the url moves to it', async () => {
        const { router, keysStore } = await mountPage();

        await router.push('/admin/keys/key-2');
        await flushPromises();

        expect(keysStore.fetchKey).toHaveBeenLastCalledWith('key-2');
    });

    it("shows the key's details, none of them editable", async () => {
        const { wrapper } = await mountPage();

        const details = fieldLabels(wrapper).map(label => [
            label, inputLabelled(wrapper, label).element.value, inputLabelled(wrapper, label).element.disabled,
        ]);
        // Midnight in New York, the suite's time zone
        expect(details).toEqual([
            ['Key Id', 'key-1', true],
            ['Key Name', 'signing', true],
            ['Algorithm', 'EdDSA', true],
            ['Expiration', 'Jan 1, 2999, 12:00 AM', true],
        ]);
    });

    it('shows the public key as it came', async () => {
        const { wrapper } = await mountPage();

        const block = wrapper.findComponent({ name: 'FrCodeBlock' });
        expect(block.props('label')).toBe('Public Key');
        expect(block.find('pre, code').element.textContent).toBe(publicKey);
    });

    it('marks a key past its expiration as expired', async () => {
        const { wrapper } = await mountPage({ key: { keyDetails: expired } });

        const chip = wrapper.findComponent({ name: 'FrChip' });
        expect(chip.text()).toBe('Expired');
        expect(chip.props('color')).toBe('danger');
    });

    it("doesn't mark a key that hasn't expired", async () => {
        const { wrapper } = await mountPage();

        expect(wrapper.findComponent({ name: 'FrChip' }).exists()).toBe(false);
    });

    it('lists the applications that sign with the key, or were rotated off it, each linked', async () => {
        const { wrapper } = await mountPage();

        expect(tableHeaders(wrapper)).toEqual(['Application', 'Use']);
        expect(tableRows(wrapper)).toEqual([['Feral', 'Current'], ['Harvest', 'Previous']]);
        expect(rowWith(wrapper, 'Harvest').find('a').attributes('href')).toBe('/admin/applications/app-2');
    });

    it('says when no application uses the key', async () => {
        const { wrapper } = await mountPage({ applications: [other] });

        expect(tableRows(wrapper)).toEqual([['No application uses this key']]);
    });

    it('says there is no key with an unknown id, and shows no details', async () => {
        const { wrapper } = await mountPage({ keyId: 'key-9', key: { keyDetails: null, keyNotFound: true } });

        expect(wrapper.text()).toContain('No key with this id');
        expect(fieldLabels(wrapper)).toEqual([]);
        expect(wrapper.find('table').exists()).toBe(false);
    });

    it("shows why the key couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            key: { keyDetails: null, keyDetailsLoadError: "Couldn't load the key: the service failed (500)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the key: the service failed (500)");
        expect(wrapper.text()).not.toContain('No key with this id');
    });
});
