import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled } from '../../../helpers/fields';
import { rowWith, tableHeaders, tableRows } from '../../../helpers/tables';
import { linkRouter } from '../../../helpers/routers';
import KeysAdmin from '@/views/admin/KeysAdmin.vue';
import { useKeysStore } from '@/store';

const key1 = { keyId: 'key-1', keyName: 'first', algorithm: 'RS256', expiration: '2027-01-01T00:00:00.000Z' };
const key2 = { keyId: 'key-2', keyName: 'second', algorithm: 'EdDSA', expiration: '2027-06-01T00:00:00.000Z' };
const expired = { keyId: 'key-3', keyName: 'old', algorithm: 'RS256', expiration: '2020-01-01T00:00:00.000Z' };

async function mountPage({ state = {} } = {}) {
    const pinia = createTestingPinia({ initialState: { key: { availableKeys: [key1, key2], ...state } } });
    const wrapper = mountWithPlugins(KeysAdmin, { attachTo: document.body, global: { plugins: [pinia, linkRouter()] } });
    await flushPromises();

    return { wrapper, store: useKeysStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

describe('KeysAdmin', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the keys', async () => {
        const { store } = await mountPage();

        expect(store.fetchKeys).toHaveBeenCalledTimes(1);
    });

    it('lists the keys', async () => {
        const { wrapper } = await mountPage();

        expect(tableHeaders(wrapper)).toEqual(['Key Id', 'Key Name', 'Algorithm', 'Expiration', 'Actions']);
        expect(tableRows(wrapper)).toEqual([
            // Midnight UTC, the evening before in New York, the suite's time zone
            ['key-1', 'first', 'RS256', 'Dec 31, 2026, 7:00 PM', ''],
            ['key-2', 'second', 'EdDSA', 'May 31, 2027, 8:00 PM', ''],
        ]);
    });

    it("leads from a key's details button to its page", async () => {
        const { wrapper } = await mountPage();

        const details = rowWith(wrapper, 'second').find('[aria-label="Details of second"]');

        expect(details.attributes('href')).toBe('/admin/keys/key-2');
    });

    it('marks a key past its expiration as expired, and no other', async () => {
        const { wrapper } = await mountPage({ state: { availableKeys: [key1, expired] } });

        const expiration = rowWith(wrapper, 'old').findAll('td')[3];
        expect(expiration.findAll('span, .fr-chip').map(part => part.text()).filter(Boolean))
            .toEqual(['Dec 31, 2019, 7:00 PM', 'Expired']);
        expect(rowWith(wrapper, 'first').text()).not.toContain('Expired');
        expect(rowWith(wrapper, 'old').findComponent({ name: 'FrChip' }).props('color')).toBe('danger');
    });

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, store } = await mountPage();

        await click(buttonLabelled(wrapper, 'Refresh'));

        expect(store.fetchKeys).toHaveBeenCalledTimes(2);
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
