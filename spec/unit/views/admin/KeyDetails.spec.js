import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { chipsOf, detailsOf, groupOf } from '../../../helpers/details';
import { routerAt } from '../../../helpers/routers';
import KeyDetails from '@/views/admin/KeyDetails.vue';
import { useApplicationsStore, useKeysStore } from '@/store';

const publicKey = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA\n-----END PUBLIC KEY-----\n';
const signing = {
    keyId: 'key-1', applicationId: 'app-2', keyName: 'signing', algorithm: 'EdDSA',
    expiration: '2999-01-01T05:00:00.000Z', publicKey,
};
const expired = { ...signing, expiration: '2020-01-01T00:00:00.000Z' };

const feral = { applicationId: 'app-1', applicationName: 'Feral', keyPairId: 'key-4', previousKeyPairId: null };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest', keyPairId: 'key-1', previousKeyPairId: 'key-2' };
// Rotated in the hour before the page loads, then an hour or more before it
const rotated = { ...harvest, keyPairId: 'key-3', previousKeyPairId: 'key-1', keyRotatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString() };
const rotatedLongAgo = { ...rotated, keyRotatedAt: '2026-01-01T00:00:00.000Z' };
const rotatedTwice = { ...harvest, keyPairId: 'key-5', previousKeyPairId: 'key-3' };

async function mountPage({ keyId = 'key-1', key = {}, applications = [feral, harvest] } = {}) {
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

    it("shows the key's details as text under their labels, with nothing to type into", async () => {
        const { wrapper } = await mountPage();

        // Midnight in New York, the suite's time zone
        expect(detailsOf(wrapper)).toEqual([
            ['Key Id', 'key-1'],
            ['Key Name', 'signing'],
            ['Application', 'Harvest'],
            ['Status', 'Current'],
            ['Algorithm', 'EdDSA'],
            ['Expiration', 'Jan 1, 2999, 12:00 AM'],
        ]);
        expect(wrapper.findAll('input, textarea')).toHaveLength(0);
    });

    // Among other details, so its copy button shows on hover
    it('offers to copy the key id', async () => {
        const { wrapper } = await mountPage();

        expect(groupOf(wrapper, 'Key Id').findComponent({ name: 'FrCopyField' }).props())
            .toMatchObject({ text: 'key-1', showButton: 'hover' });
    });

    it('shows the public key as it came, to copy', async () => {
        const { wrapper } = await mountPage();

        const block = wrapper.findComponent({ name: 'FrCodeBlock' });
        expect(block.props('label')).toBe('Public Key');
        expect(block.props('copyable')).toBe(true);
        expect(block.find('pre, code').element.textContent).toBe(publicKey);
    });

    // In its expiration, so it is read as part of it
    it('marks the expiration of a key past it as expired', async () => {
        const { wrapper } = await mountPage({ key: { keyDetails: expired } });

        expect(chipsOf(wrapper, 'Expiration')).toEqual(['Expired']);
        expect(groupOf(wrapper, 'Expiration').findComponent({ name: 'FrChip' }).props('color')).toBe('danger');
    });

    it("doesn't mark a key that hasn't expired", async () => {
        const { wrapper } = await mountPage();

        expect(wrapper.findComponent({ name: 'FrChip' }).exists()).toBe(false);
    });

    describe('expiring within 30 days', () => {
        const soon = { ...signing, expiration: '2027-01-10T00:00:00.000Z' };

        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00.000Z') });
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('marks the key its application signs with', async () => {
            const { wrapper } = await mountPage({ key: { keyDetails: soon } });

            expect(chipsOf(wrapper, 'Expiration')).toEqual(['Expires soon']);
            expect(groupOf(wrapper, 'Expiration').findComponent({ name: 'FrChip' }).props('color')).toBe('warning');
        });

        // Its expiry stops nothing
        it("doesn't mark a key its application doesn't sign with", async () => {
            const { wrapper } = await mountPage({ key: { keyDetails: soon }, applications: [feral, rotated] });

            expect(wrapper.findComponent({ name: 'FrChip' }).exists()).toBe(false);
        });
    });

    it('links to the application the key belongs to', async () => {
        const { wrapper } = await mountPage();

        expect(groupOf(wrapper, 'Application').find('a').attributes('href')).toBe('/admin/applications/app-2');
    });

    it.each([
        ['Previous, once the application is rotated off it', rotated, 'Previous'],
        ['Not in use, an hour after it is rotated off', rotatedLongAgo, 'Not in use'],
        ['Not in use, once it is rotated off twice', rotatedTwice, 'Not in use'],
    ])("says what the key does now: %s", async (_, application, status) => {
        const { wrapper } = await mountPage({ applications: [feral, application] });

        expect(detailsOf(wrapper).find(([label]) => label === 'Status')).toEqual(['Status', status]);
    });

    // Only the applications say which key is which
    it("shows the application by its id, with no link, and the status as unknown, when the applications don't list it", async () => {
        const { wrapper } = await mountPage({ applications: [feral] });

        const details = Object.fromEntries(detailsOf(wrapper));
        expect([details.Application, details.Status]).toEqual(['app-2', 'Unknown']);
        expect(groupOf(wrapper, 'Application').find('a').exists()).toBe(false);
    });

    it('says there is no key with an unknown id, and shows no details', async () => {
        const { wrapper } = await mountPage({ keyId: 'key-9', key: { keyDetails: null, keyNotFound: true } });

        expect(wrapper.text()).toContain('No key with this id');
        expect(detailsOf(wrapper)).toEqual([]);
    });

    it("shows why the key couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            key: { keyDetails: null, keyDetailsLoadError: "Couldn't load the key: the service failed (500)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the key: the service failed (500)");
        expect(wrapper.text()).not.toContain('No key with this id');
    });
});
