import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, inputLabelled } from '../../../helpers/fields';
import { rowWith, tableHeaders, tableRows } from '../../../helpers/tables';
import { linkRouter } from '../../../helpers/routers';
import KeysAdmin from '@/views/admin/KeysAdmin.vue';
import { useApplicationsStore, useKeysStore } from '@/store';

const key1 = { keyId: 'key-1', applicationId: 'app-1', keyName: 'first', algorithm: 'RS256', expiration: '2027-01-01T00:00:00.000Z' };
const key2 = { keyId: 'key-2', applicationId: 'app-2', keyName: 'second', algorithm: 'EdDSA', expiration: '2027-06-01T00:00:00.000Z' };
const expired = { keyId: 'key-3', applicationId: 'app-1', keyName: 'old', algorithm: 'RS256', expiration: '2020-01-01T00:00:00.000Z' };
const harvest = { applicationId: 'app-1', applicationName: 'Harvest' };
const feral = { applicationId: 'app-2', applicationName: 'Feral' };

async function mountPage({ state = {}, applications = [harvest, feral] } = {}) {
    const pinia = createTestingPinia({
        initialState: { key: { availableKeys: [key1, key2], ...state }, application: { applications } },
    });
    const wrapper = mountWithPlugins(KeysAdmin, { attachTo: document.body, global: { plugins: [pinia, linkRouter()] } });
    await flushPromises();

    return { wrapper, store: useKeysStore(pinia), applicationsStore: useApplicationsStore(pinia) };
}

// The chip reading `label`, in a chip group of filters
function chip(wrapper, label) {
    const found = wrapper.findAll('.v-chip').find(each => each.text() === label);

    if (!found) {
        throw new Error(`no chip reading "${label}"`);
    }
    return found;
}

const keyNames = wrapper => tableRows(wrapper).map(row => row[1]);

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

// Whether a key has expired, or expires soon, is counted from the clock, so
// every test reads the same one: 11 days before first expires
const NOW = new Date('2026-12-21T12:00:00.000Z');

describe('KeysAdmin', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('loads the keys and the applications', async () => {
        const { store, applicationsStore } = await mountPage();

        expect(store.fetchKeys).toHaveBeenCalledTimes(1);
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
    });

    it('lists the keys, each with its application', async () => {
        const { wrapper } = await mountPage();

        expect(tableHeaders(wrapper)).toEqual(['Key Id', 'Key Name', 'Application', 'Algorithm', 'Expiration', 'Actions']);
        expect(tableRows(wrapper)).toEqual([
            // Midnight UTC, the evening before in New York, the suite's time zone
            ['key-1', 'first', 'Harvest', 'RS256', 'Dec 31, 2026, 7:00 PM', ''],
            ['key-2', 'second', 'Feral', 'EdDSA', 'May 31, 2027, 8:00 PM', ''],
        ]);
    });

    it("links each key's application to its page", async () => {
        const { wrapper } = await mountPage();

        expect(rowWith(wrapper, 'Feral').find('a').attributes('href')).toBe('/admin/applications/app-2');
    });

    it("shows by its id, with no link, an application the applications don't list", async () => {
        const { wrapper } = await mountPage({ applications: [harvest] });

        expect(tableRows(wrapper)[1][2]).toBe('app-2');
        expect(rowWith(wrapper, 'app-2').findAll('td')[2].find('a').exists()).toBe(false);
    });

    it("shows why the applications couldn't be loaded", async () => {
        const { wrapper, applicationsStore } = await mountPage({ applications: [] });
        applicationsStore.applicationsLoadError = "Couldn't load the applications: the service failed (500)";
        await flushPromises();

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the applications");
    });

    describe('filters', () => {
        const all = [key1, key2, expired];

        it('narrows the list to the keys whose name has what is typed, in any case', async () => {
            const { wrapper } = await mountPage({ state: { availableKeys: [key1, { ...key2, keyName: 'Second' }, expired] } });

            await inputLabelled(wrapper, 'Name').setValue('  sEC ');

            expect(keyNames(wrapper)).toEqual(['Second']);
        });

        it("narrows the list to one application's keys", async () => {
            const { wrapper } = await mountPage({ state: { availableKeys: all } });

            wrapper.findComponent({ name: 'FrAutocomplete' }).vm.$emit('update:modelValue', 'app-1');
            await flushPromises();

            expect(keyNames(wrapper)).toEqual(['first', 'old']);
        });

        it('offers the applications by name, in name order', async () => {
            const { wrapper } = await mountPage();

            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('options').map(each => each.applicationName))
                .toEqual(['Feral', 'Harvest']);
        });

        it('narrows the list to the keys that sign with an algorithm', async () => {
            const { wrapper } = await mountPage({ state: { availableKeys: all } });

            await chip(wrapper, 'RS256').trigger('click');
            await flushPromises();

            expect(keyNames(wrapper)).toEqual(['first', 'old']);
        });

        it('narrows the list to the expired keys, or to the others', async () => {
            const { wrapper } = await mountPage({ state: { availableKeys: all } });

            await chip(wrapper, 'Expired').trigger('click');
            await flushPromises();
            expect(keyNames(wrapper)).toEqual(['old']);

            await chip(wrapper, 'Not expired').trigger('click');
            await flushPromises();
            expect(keyNames(wrapper)).toEqual(['first', 'second']);
        });

        // Only a key an application signs with: second, which Feral signs with, and first, which nothing does,
        // both expire within 30 days of NOW
        it('narrows the list to the current keys that expire within 30 days', async () => {
            const soon = '2027-01-10T00:00:00.000Z';
            const { wrapper } = await mountPage({
                state: { availableKeys: [{ ...key1, expiration: soon }, { ...key2, expiration: soon }, expired] },
                applications: [harvest, { ...feral, keyPairId: 'key-2' }],
            });

            await chip(wrapper, 'Expires soon').trigger('click');
            await flushPromises();

            expect(keyNames(wrapper)).toEqual(['second']);
        });

        it('narrows by every filter set at once, and says when no key is left', async () => {
            const { wrapper } = await mountPage({ state: { availableKeys: all } });

            await chip(wrapper, 'EdDSA').trigger('click');
            wrapper.findComponent({ name: 'FrAutocomplete' }).vm.$emit('update:modelValue', 'app-1');
            await flushPromises();

            expect(tableRows(wrapper)).toEqual([['No key matches these filters']]);
        });

        it('shows every key again once a filter is cleared', async () => {
            const { wrapper } = await mountPage({ state: { availableKeys: all } });
            await chip(wrapper, 'RS256').trigger('click');
            await flushPromises();

            await chip(wrapper, 'RS256').trigger('click');
            await flushPromises();

            expect(keyNames(wrapper)).toEqual(['first', 'second', 'old']);
        });
    });

    it("leads from a key's details button to its page", async () => {
        const { wrapper } = await mountPage();

        const details = rowWith(wrapper, 'second').find('[aria-label="Details of second"]');

        expect(details.attributes('href')).toBe('/admin/keys/key-2');
    });

    it('marks a key past its expiration as expired, and no other', async () => {
        const { wrapper } = await mountPage({ state: { availableKeys: [key1, expired] } });

        const expiration = rowWith(wrapper, 'old').findAll('td')[4];
        expect(expiration.findAll('span, .fr-chip').map(part => part.text()).filter(Boolean))
            .toEqual(['Dec 31, 2019, 7:00 PM', 'Expired']);
        expect(rowWith(wrapper, 'first').text()).not.toContain('Expired');
        expect(rowWith(wrapper, 'old').findComponent({ name: 'FrChip' }).props('color')).toBe('danger');
    });

    it('marks a current key that expires within 30 days, and no other', async () => {
        const soon = '2027-01-10T00:00:00.000Z';
        const { wrapper } = await mountPage({
            state: { availableKeys: [{ ...key1, expiration: soon }, { ...key2, expiration: soon }] },
            applications: [harvest, { ...feral, keyPairId: 'key-2' }],
        });

        expect(rowWith(wrapper, 'second').findAll('.fr-chip').map(each => each.text())).toEqual(['Expires soon']);
        expect(rowWith(wrapper, 'second').findComponent({ name: 'FrChip' }).props('color')).toBe('warning');
        expect(rowWith(wrapper, 'first').findAll('.fr-chip')).toHaveLength(0);
    });

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, store, applicationsStore } = await mountPage();

        await click(buttonLabelled(wrapper, 'Refresh'));

        expect(store.fetchKeys).toHaveBeenCalledTimes(2);
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(2);
    });

    it("shows why the keys couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            state: { keysLoadError: "Couldn't load the keys: the service refused it (400)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the keys: the service refused it (400)");
    });

    // A key belongs to one application, so it is generated on that application's Keys tab
    it('offers no way to generate a key', async () => {
        const { wrapper } = await mountPage();

        expect(() => buttonLabelled(wrapper, 'Generate')).toThrow();
    });
});
