import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, inputLabelled } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import { rowWith, tableHeaders, tableRows } from '../../../helpers/tables';
import { linkRouter } from '../../../helpers/routers';
import UsersAdmin from '@/views/admin/UsersAdmin.vue';
import { SEARCH_DELAY_MS } from '@/utils/list-filters';
import { useUsersStore } from '@/store';

// As usersApi.fetchUsers maps them
const alice = {
    userId: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@example.test',
    username: 'alice', lastLogin: '2026-10-01T12:00:00Z', isSuspended: 'N',
};
const bob = {
    userId: 'user-2', firstName: 'Bob', lastName: 'Jones', email: 'bob@example.test',
    username: 'bob', lastLogin: null, isSuspended: 'Y',
};

const formLabels = ['First Name', 'Last Name', 'Email', 'Username', 'Password'];

async function mountPage({ state = {}, path = '/admin/users' } = {}) {
    const pinia = createTestingPinia({ initialState: { user: { shownUsers: [alice, bob], ...state } } });
    const router = linkRouter();
    await router.push(path);
    const wrapper = mountWithPlugins(UsersAdmin, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, router, store: useUsersStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

const formValues = dialog => formLabels.map(label => inputLabelled(dialog, label).element.value);

// Types each [label, value] in turn
async function fillIn(dialog, entries) {
    for (const [label, value] of entries) {
        await inputLabelled(dialog, label).setValue(value);
    }
    await flushPromises();
}

const carol = [
    ['First Name', 'Carol'], ['Last Name', 'White'], ['Email', 'carol@example.test'],
    ['Username', 'carol'], ['Password', 'a-secret-for-carol'],
];

describe('UsersAdmin', () => {
    it('loads the users', async () => {
        const { store } = await mountPage();

        expect(store.fetchShownUsers).toHaveBeenCalledTimes(1);
    });

    it('lists the users', async () => {
        const { wrapper } = await mountPage();

        expect(tableHeaders(wrapper)).toEqual(['First Name', 'Last Name', 'Username', 'Email', 'Last Login', 'Actions']);
        expect(tableRows(wrapper)).toEqual([
            // 12:00 UTC, in New York, the suite's time zone
            ['Alice', 'Smith', 'alice', 'alice@example.test', 'Oct 1, 2026, 8:00 AM', ''],
            // The chip's label runs on from the username, with no space in the text between
            ['Bob', 'Jones', 'bobSuspended', 'bob@example.test', '—', ''],
        ]);
    });

    // Bob is suspended, and alice isn't
    it('marks a suspended user with a chip beside their username', async () => {
        const { wrapper } = await mountPage();

        const chipsIn = email => rowWith(wrapper, email).findAllComponents({ name: 'FrChip' })
            .map(chip => [chip.props('label'), chip.props('color')]);

        expect(chipsIn('alice@example.test')).toEqual([]);
        expect(chipsIn('bob@example.test')).toEqual([['Suspended', 'danger']]);
    });

    describe('filtering', () => {
        const chipLabelled = (wrapper, label) => wrapper.findAll('.v-chip').find(chip => chip.text() === label);

        // The router settles a navigation a macrotask later than flushPromises waits
        async function navigated() {
            await new Promise(resolve => setTimeout(resolve, 10));
            await flushPromises();
        }

        it("loads the users the URL's filters match, and shows them", async () => {
            const { wrapper, store } = await mountPage({ path: '/admin/users?search=bob&status=suspended' });

            expect(store.fetchShownUsers).toHaveBeenCalledWith({ search: 'bob', status: 'suspended' });
            expect(inputLabelled(wrapper, 'Search users').element.value).toBe('bob');
        });

        it('loads everyone for a status the page does not offer', async () => {
            const { store } = await mountPage({ path: '/admin/users?status=deleted' });

            expect(store.fetchShownUsers).toHaveBeenCalledWith({ search: '', status: null });
        });

        it('puts the search in the URL, and reloads, once typing pauses', async () => {
            const { wrapper, router, store } = await mountPage();

            // Real timers: the router's navigation stalls under fake ones
            await inputLabelled(wrapper, 'Search users').setValue('bo');
            await navigated();
            expect(router.currentRoute.value.query).toEqual({});

            await new Promise(resolve => setTimeout(resolve, SEARCH_DELAY_MS));
            await navigated();
            expect(router.currentRoute.value.query).toEqual({ search: 'bo' });
            expect(store.fetchShownUsers).toHaveBeenLastCalledWith({ search: 'bo', status: null });
        });

        it('puts the status picked in the URL at once, keeping the search, and reloads', async () => {
            const { wrapper, router, store } = await mountPage({ path: '/admin/users?search=bob' });

            await click(chipLabelled(wrapper, 'Suspended'));
            await navigated();

            expect(router.currentRoute.value.query).toEqual({ search: 'bob', status: 'suspended' });
            expect(store.fetchShownUsers).toHaveBeenLastCalledWith({ search: 'bob', status: 'suspended' });
        });
    });

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, store } = await mountPage();

        await click(buttonLabelled(wrapper, 'Refresh'));

        expect(store.fetchShownUsers).toHaveBeenCalledTimes(2);
    });

    it("shows why the users couldn't be loaded", async () => {
        const { wrapper } = await mountPage({
            state: { shownUsersLoadError: "Couldn't load the users: you don't have permission" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the users: you don't have permission");
    });

    describe('adding a user', () => {
        it('opens an empty form', async () => {
            const { wrapper } = await mountPage();

            await click(buttonLabelled(wrapper, 'Add'));

            expect(formValues(dialogTitled('Add User'))).toEqual(['', '', '', '', '']);
        });

        it('adds the user, closes and reloads', async () => {
            const { wrapper, store } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            const dialog = dialogTitled('Add User');
            await fillIn(dialog, carol);

            await click(buttonLabelled(dialog, 'Save'));

            expect(store.addUser).toHaveBeenCalledWith({
                firstName: 'Carol', lastName: 'White',
                email: 'carol@example.test', username: 'carol', password: 'a-secret-for-carol',
                mustChangePassword: true,
            });
            expect(store.fetchShownUsers).toHaveBeenCalledTimes(2);
            expect(findDialog('Add User')).toBeUndefined();
        });

        // The admin chose the password, so the user is asked to choose their own unless told not to
        it('asks the new user to choose their own password, unless unticked', async () => {
            const { wrapper, store } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            const dialog = dialogTitled('Add User');
            const askToChange = inputLabelled(dialog, 'Ask them to choose a new password at first sign-in');
            expect(askToChange.element.checked).toBe(true);
            await fillIn(dialog, carol);

            await askToChange.setValue(false);
            await click(buttonLabelled(dialog, 'Save'));

            expect(store.addUser.mock.calls[0][0].mustChangePassword).toBe(false);
        });

        it('keeps Save disabled until every field is filled', async () => {
            const { wrapper } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            const dialog = dialogTitled('Add User');
            const save = () => buttonLabelled(dialog, 'Save');
            expect(save().attributes('disabled')).toBeDefined();

            await fillIn(dialog, carol.slice(0, -1));
            expect(save().attributes('disabled')).toBeDefined();

            await fillIn(dialog, carol.slice(-1));
            expect(save().attributes('disabled')).toBeUndefined();
        });

        it('adds nothing from an empty form', async () => {
            const { wrapper, store } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));

            await click(buttonLabelled(dialogTitled('Add User'), 'Save'));

            expect(store.addUser).not.toHaveBeenCalled();
        });

        it.each(formLabels)('says %s is required once it is cleared', async label => {
            const { wrapper } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            const dialog = dialogTitled('Add User');

            await fillIn(dialog, [[label, 'x'], [label, '']]);

            expect(fieldLabelled(dialog, label).text()).toContain('This field is required');
        });

        it('opens again without the last form\'s errors', async () => {
            const { wrapper } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            await fillIn(dialogTitled('Add User'), [['First Name', 'x'], ['First Name', '']]);
            await click(buttonLabelled(dialogTitled('Add User'), 'Cancel'));

            await click(buttonLabelled(wrapper, 'Add'));

            expect(dialogTitled('Add User').text()).not.toContain('is required');
        });

        it('adds nothing when cancelled', async () => {
            const { wrapper, store } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));

            await click(buttonLabelled(dialogTitled('Add User'), 'Cancel'));

            expect(store.addUser).not.toHaveBeenCalled();
            expect(findDialog('Add User')).toBeUndefined();
        });

        it('keeps Save disabled, and says why, for a password under 12 characters', async () => {
            const { wrapper } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            const dialog = dialogTitled('Add User');

            await fillIn(dialog, [...carol.slice(0, -1), ['Password', 'elevenchars']]);

            expect(buttonLabelled(dialog, 'Save').attributes('disabled')).toBeDefined();
            expect(fieldLabelled(dialog, 'Password').text()).toContain('At least 12 characters');
        });

        it('hides the password until its eye is clicked', async () => {
            const { wrapper } = await mountPage();
            await click(buttonLabelled(wrapper, 'Add'));
            const password = () => inputLabelled(dialogTitled('Add User'), 'Password');
            expect(password().attributes('type')).toBe('password');

            await click(fieldLabelled(dialogTitled('Add User'), 'Password').find('.mdi-eye-off'));

            expect(password().attributes('type')).toBe('text');
        });
    });

    it("leads from a user's details button to their details", async () => {
        const { wrapper } = await mountPage();

        const details = rowWith(wrapper, 'bob@example.test').find('[aria-label="Details of bob"]');

        expect(details.attributes('href')).toBe('/admin/users/user-2');
    });

    it("leads from a user's key button to their access", async () => {
        const { wrapper } = await mountPage();

        const manage = rowWith(wrapper, 'bob@example.test').find('[aria-label="Manage access of bob"]');

        expect(manage.attributes('href')).toBe('/admin/authorization/user-2');
    });

    it("leads from a user's sessions button to their sessions", async () => {
        const { wrapper } = await mountPage();

        const sessions = rowWith(wrapper, 'bob@example.test').find('[aria-label="Sessions of bob"]');

        expect(sessions.attributes('href')).toBe('/admin/users/user-2/sessions');
    });

    // Each action's icon is named by a tooltip, which wraps its button. Editing, suspending
    // and deleting are on the user's own page
    it('gives each action a tooltip, and leads only to other pages', async () => {
        const { wrapper } = await mountPage();

        const tooltipsIn = email => rowWith(wrapper, email).findAllComponents({ name: 'FrTooltip' })
            .map(tooltip => [tooltip.props('text'), tooltip.find('button, a').attributes('aria-label')]);

        expect(tooltipsIn('alice@example.test')).toEqual([
            ['Details', 'Details of alice'],
            ['Manage access', 'Manage access of alice'],
            ['Sessions', 'Sessions of alice'],
        ]);
        expect(tooltipsIn('bob@example.test').map(([text]) => text)).toEqual(['Details', 'Manage access', 'Sessions']);
    });
});
