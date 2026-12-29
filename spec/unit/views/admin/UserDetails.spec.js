import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabels, inputLabelled, typeInto } from '../../../helpers/fields';
import { chipsOf, detailsOf, groupOf } from '../../../helpers/details';
import { routerAt } from '../../../helpers/routers';
import UserDetails from '@/views/admin/UserDetails.vue';
import { useUsersStore } from '@/store';

// As usersApi.fetchUser maps them
const alice = {
    userId: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@example.test',
    username: 'alice', lastLogin: '2026-10-01T12:00:00Z', isSuspended: 'N',
};
const suspendedBob = {
    userId: 'user-2', firstName: 'Bob', lastName: 'Jones', email: 'bob@example.test',
    username: 'bob', lastLogin: null, isSuspended: 'Y',
};

async function mountPage({ userId = 'user-1', user = {} } = {}) {
    const pinia = createTestingPinia({ initialState: { user: { userDetails: alice, ...user } } });
    const router = await routerAt('/admin/users/:userId', `/admin/users/${userId}`);
    const wrapper = mountWithPlugins(UserDetails, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, router, store: useUsersStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

const names = wrapper => ['First Name', 'Last Name'].map(label => inputLabelled(wrapper, label).element.value);

describe('UserDetails', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the user in the url', async () => {
        const { store } = await mountPage();

        expect(store.fetchUserDetails).toHaveBeenCalledWith('user-1');
    });

    it('loads the other user when the url moves to them', async () => {
        const { router, store } = await mountPage();

        await router.push('/admin/users/user-2');
        await flushPromises();

        expect(store.fetchUserDetails).toHaveBeenLastCalledWith('user-2');
    });

    it("shows what can't be changed as text under its labels, and the names as fields", async () => {
        const { wrapper } = await mountPage();

        // 12:00 UTC, in New York, the suite's time zone
        expect(detailsOf(wrapper)).toEqual([
            ['User Id', 'user-1'],
            ['Username', 'alice'],
            ['Email', 'alice@example.test'],
            ['Last Login', 'Oct 1, 2026, 8:00 AM'],
            ['Status', 'Active'],
        ]);
        expect(fieldLabels(wrapper)).toEqual(['First Name', 'Last Name']);
        expect(names(wrapper)).toEqual(['Alice', 'Smith']);
    });

    // Among other details, so its copy button shows on hover
    it('offers to copy the user id', async () => {
        const { wrapper } = await mountPage();

        expect(groupOf(wrapper, 'User Id').findComponent({ name: 'FrCopyField' }).props())
            .toMatchObject({ text: 'user-1', showButton: 'hover' });
    });

    it('marks a suspended user, and says when one has never logged in', async () => {
        const { wrapper } = await mountPage({ userId: 'user-2', user: { userDetails: suspendedBob } });

        expect(chipsOf(wrapper, 'Status')).toEqual(['Suspended']);
        expect(groupOf(wrapper, 'Status').findComponent({ name: 'FrChip' }).props('color')).toBe('danger');
        expect(groupOf(wrapper, 'Last Login').text()).toBe('—');
    });

    // As in the users list: icons, named for the user, with tooltips
    it("leads to the user's access and sessions, by icons with tooltips", async () => {
        const { wrapper } = await mountPage();

        const tooltips = wrapper.findAllComponents({ name: 'FrTooltip' })
            .map(tooltip => [tooltip.props('text'), tooltip.find('a').attributes('aria-label'), tooltip.find('a').attributes('href')]);

        expect(tooltips).toEqual([
            ['Manage access', 'Manage access of alice', '/admin/authorization/user-1'],
            ['Sessions', 'Sessions of alice', '/admin/users/user-1/sessions'],
        ]);
    });

    it('says there is no user with an unknown id, and shows nothing of one', async () => {
        const { wrapper } = await mountPage({ userId: 'user-9', user: { userDetails: null, userNotFound: true } });

        expect(wrapper.text()).toContain('No user with this id');
        expect(detailsOf(wrapper)).toEqual([]);
        expect(wrapper.findAllComponents({ name: 'FrIconBtn' })).toEqual([]);
    });

    it("says why the user couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            user: { userDetails: null, userDetailsLoadError: "Couldn't load the user: the service failed (500)" },
        });

        expect(wrapper.text()).toContain("Couldn't load the user: the service failed (500)");
        expect(wrapper.text()).not.toContain('No user with this id');
    });

    describe('saving the names', () => {
        it('is not possible before a name is changed', async () => {
            const { wrapper } = await mountPage();

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('is not possible with a name left empty', async () => {
            const { wrapper } = await mountPage();

            await typeInto(wrapper, 'First Name', '');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('is not possible once a name is changed back', async () => {
            const { wrapper } = await mountPage();
            await typeInto(wrapper, 'First Name', 'Alicia');

            await typeInto(wrapper, 'First Name', 'Alice');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('saves the names typed, then reloads the user', async () => {
            const { wrapper, store } = await mountPage();
            store.updateUser.mockResolvedValue(true);
            await typeInto(wrapper, 'First Name', 'Alicia');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(store.updateUser).toHaveBeenCalledWith({ userId: 'user-1', firstName: 'Alicia', lastName: 'Smith' });
            expect(store.fetchUserDetails).toHaveBeenCalledTimes(2);
        });

        // The store says why; the names stay to try again
        it('keeps the names typed when the save fails', async () => {
            const { wrapper, store } = await mountPage();
            store.updateUser.mockResolvedValue(false);
            await typeInto(wrapper, 'First Name', 'Alicia');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(store.fetchUserDetails).toHaveBeenCalledTimes(1);
            expect(names(wrapper)).toEqual(['Alicia', 'Smith']);
        });
    });

    it('reloads the user and puts back their saved names when Reset is pressed', async () => {
        const { wrapper, store } = await mountPage();
        await typeInto(wrapper, 'Last Name', 'Smythe');

        await click(buttonLabelled(wrapper, 'Reset'));

        expect(store.fetchUserDetails).toHaveBeenCalledTimes(2);
        expect(names(wrapper)).toEqual(['Alice', 'Smith']);
    });
});
