import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { tableHeaders, tableRows } from '../../../helpers/tables';
import { routerAt } from '../../../helpers/routers';
import AuditLog from '@/views/admin/AuditLog.vue';
import { useAuditStore, useUsersStore } from '@/store';

const renamed = {
    eventId: 'event-2', occurredAt: '2026-12-20T17:30:00.000Z', actorId: 'user-1', actorUsername: 'admin',
    action: 'user.updated', targetType: 'user', targetId: 'user-2', targetLabel: 'alice',
    details: { changes: { firstName: { from: 'Alice', to: 'Alicia' } } },
};
const suspended = {
    eventId: 'event-1', occurredAt: '2026-12-20T17:00:00.000Z', actorId: 'user-1', actorUsername: 'admin',
    action: 'user.suspended', targetType: 'user', targetId: 'user-2', targetLabel: 'alice', details: {},
};

async function mountPage({ query = '', state = {} } = {}) {
    const pinia = createTestingPinia({
        initialState: {
            audit: { events: [renamed, suspended], nextCursor: null, ...state },
            user: { users: [{ userId: 'user-1', username: 'admin' }] },
        },
    });
    const router = await routerAt('/admin/audit-log', `/admin/audit-log${query}`);
    const wrapper = mountWithPlugins(AuditLog, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, router, store: useAuditStore(pinia), users: useUsersStore(pinia) };
}

// Settles once the page's next navigation has, which takes longer than flushPromises waits
async function navigation(router, act) {
    const done = new Promise(resolve => {
        const stop = router.afterEach(() => {
            stop();
            resolve();
        });
    });
    await act();
    await done;
    await flushPromises();
}

const field = (wrapper, name, label) => wrapper.findAllComponents({ name }).find(each => each.props('label') === label);

function choose(router, wrapper, name, label, value) {
    return navigation(router, () => field(wrapper, name, label).vm.$emit('update:modelValue', value));
}

// vitest.config.js runs every spec in America/New_York
describe('AuditLog', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the newest events, and the users to filter by', async () => {
        const { store, users } = await mountPage();

        expect(store.fetchEvents).toHaveBeenCalledExactlyOnceWith({});
        expect(users.fetchUsers).toHaveBeenCalledTimes(1);
    });

    it('lists each event: when, who, the action and target in words, and its details', async () => {
        const { wrapper } = await mountPage();

        expect(tableHeaders(wrapper)).toEqual(['When', 'Who', 'Action', 'Target', 'Details']);
        expect(tableRows(wrapper)).toEqual([
            ['Dec 20, 2026, 12:30 PM', 'admin', 'User updated', 'aliceUser', 'First name: Alice → Alicia'],
            ['Dec 20, 2026, 12:00 PM', 'admin', 'User suspended', 'aliceUser', ''],
        ]);
    });

    it('loads with the filters in the address, sending its days as times', async () => {
        const { store, wrapper } = await mountPage({ query: '?action=user.suspended&from=2026-12-01&to=2026-12-20' });

        expect(store.fetchEvents).toHaveBeenCalledExactlyOnceWith({
            action: 'user.suspended', from: '2026-12-01T05:00:00.000Z', to: '2026-12-21T05:00:00.000Z',
        });
        expect(field(wrapper, 'FrSelect', 'Action').props('modelValue')).toBe('user.suspended');
        expect(field(wrapper, 'FrDateRangeField', 'Dates').props('modelValue')).toEqual(['2026-12-01', '2026-12-20']);
    });

    it('puts a chosen filter in the address, and reloads from the newest', async () => {
        const { store, router, wrapper } = await mountPage({ query: '?actorId=user-1' });

        await choose(router, wrapper, 'FrSelect', 'Action', 'user.deleted');

        expect(router.currentRoute.value.query).toEqual({ actorId: 'user-1', action: 'user.deleted' });
        expect(store.fetchEvents).toHaveBeenLastCalledWith({ actorId: 'user-1', action: 'user.deleted' });
    });

    it('takes a filter out of the address when it is cleared', async () => {
        const { router, wrapper } = await mountPage({ query: '?actorId=user-1&action=user.deleted' });

        await choose(router, wrapper, 'FrAutocomplete', 'Who', null);

        expect(router.currentRoute.value.query).toEqual({ action: 'user.deleted' });
    });

    it('filters by a range of days, and by none once cleared', async () => {
        const { router, wrapper } = await mountPage();

        await choose(router, wrapper, 'FrDateRangeField', 'Dates', ['2026-12-01', '2026-12-05']);
        expect(router.currentRoute.value.query).toEqual({ from: '2026-12-01', to: '2026-12-05' });

        await choose(router, wrapper, 'FrDateRangeField', 'Dates', []);
        expect(router.currentRoute.value.query).toEqual({});
    });

    describe('one target', () => {
        it('is filtered to when its label is clicked, and named in a chip', async () => {
            const { store, router, wrapper } = await mountPage();

            await navigation(router, () => wrapper.find('[aria-label="Show only the events of alice"]').trigger('click'));

            expect(router.currentRoute.value.query).toEqual({ targetType: 'user', targetId: 'user-2' });
            expect(store.fetchEvents).toHaveBeenLastCalledWith({ targetType: 'user', targetId: 'user-2' });
            expect(wrapper.findAllComponents({ name: 'FrChip' }).map(chip => chip.props('label'))).toContain('User: alice');
        });

        it('is named by its id in the chip when it has no events', async () => {
            const { wrapper } = await mountPage({ query: '?targetType=session&targetId=session-9', state: { events: [] } });

            expect(wrapper.findAllComponents({ name: 'FrChip' }).map(chip => chip.props('label'))).toContain('Session: session-9');
        });

        it('is no longer filtered to once its chip is removed, keeping its type', async () => {
            const { router, wrapper } = await mountPage({ query: '?targetType=user&targetId=user-2' });

            const chip = wrapper.findAllComponents({ name: 'FrChip' }).find(each => each.props('removable'));
            await navigation(router, () => chip.vm.$emit('remove', new MouseEvent('click')));

            expect(router.currentRoute.value.query).toEqual({ targetType: 'user' });
        });

        it('is no longer filtered to when another target type is chosen', async () => {
            const { router, wrapper } = await mountPage({ query: '?targetType=user&targetId=user-2' });

            await choose(router, wrapper, 'FrSelect', 'Target type', 'role');

            expect(router.currentRoute.value.query).toEqual({ targetType: 'role' });
        });
    });

    it('offers more only while there is another page, and adds it on click', async () => {
        const { store, wrapper } = await mountPage({ query: '?action=user.created', state: { nextCursor: 'cursor-1' } });

        const more = wrapper.findAll('button').find(button => button.text() === 'Show more');
        await more.trigger('click');

        expect(store.fetchMoreEvents).toHaveBeenCalledExactlyOnceWith({ action: 'user.created' });
    });

    it('offers no more on the last page', async () => {
        const { wrapper } = await mountPage();

        expect(wrapper.findAll('button').map(button => button.text())).not.toContain('Show more');
    });

    it('says when no event matches', async () => {
        const { wrapper } = await mountPage({ state: { events: [] } });

        expect(wrapper.text()).toContain('No events match these filters');
    });
});
