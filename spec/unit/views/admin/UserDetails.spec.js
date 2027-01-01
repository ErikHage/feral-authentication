import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, fieldLabels, inputLabelled, typeInto } from '../../../helpers/fields';
import { chipsOf, detailsOf, groupOf } from '../../../helpers/details';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import { tableRows } from '../../../helpers/tables';
import { routerAt } from '../../../helpers/routers';
import UserDetails from '@/views/admin/UserDetails.vue';
import { listQueries, rememberListQuery } from '@/utils/list-filters';
import { useAuthenticationStore, useUsersStore } from '@/store';

// As usersApi.fetchUser maps them
const alice = {
    userId: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@example.test',
    username: 'alice', lastLogin: '2026-10-01T12:00:00Z', isSuspended: 'N',
};
const suspendedBob = {
    userId: 'user-2', firstName: 'Bob', lastName: 'Jones', email: 'bob@example.test',
    username: 'bob', lastLogin: null, isSuspended: 'Y',
};

// The admin looking at the page: someone else, unless a test says otherwise
async function mountPage({ userId = 'user-1', user = {}, actorId = 'user-9' } = {}) {
    const pinia = createTestingPinia({ initialState: { user: { userDetails: alice, ...user } } });
    useAuthenticationStore(pinia).actor = { userId: actorId };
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

const tooltipsOf = wrapper => wrapper.findAllComponents({ name: 'FrTooltip' })
    .map(tooltip => [tooltip.props('text'), tooltip.find('button, a').attributes('aria-label')]);

const action = (wrapper, label) => wrapper.find(`[aria-label="${label}"]`);

describe('UserDetails', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        delete listQueries.UsersAdmin;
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

    it('marks a user who must change their password, beside their status', async () => {
        const { wrapper } = await mountPage({ user: { userDetails: { ...alice, mustChangePassword: true } } });

        expect(groupOf(wrapper, 'Status').text()).toContain('Active');
        expect(chipsOf(wrapper, 'Status')).toEqual(['Must change password']);
        expect(groupOf(wrapper, 'Status').findComponent({ name: 'FrChip' }).props('color')).toBe('warning');
    });

    // As in the users list: icons, named for the user, with tooltips
    it('gives each action an icon and a tooltip, by what the user can do', async () => {
        const active = await mountPage();
        expect(tooltipsOf(active.wrapper)).toEqual([
            ['Manage access', 'Manage access of alice'],
            ['Sessions', 'Sessions of alice'],
            ['Suspend', 'Suspend alice'],
            ['Reset password', 'Reset password of alice'],
            ['Delete', 'Delete alice'],
        ]);
        active.wrapper.unmount();

        const suspended = await mountPage({ userId: 'user-2', user: { userDetails: suspendedBob } });
        expect(tooltipsOf(suspended.wrapper).map(([text]) => text))
            .toEqual(['Manage access', 'Sessions', 'Reinstate', 'Reset password', 'Delete']);
    });

    it("leads to the user's access and sessions", async () => {
        const { wrapper } = await mountPage();

        expect(action(wrapper, 'Manage access of alice').attributes('href')).toBe('/admin/authorization/user-1');
        expect(action(wrapper, 'Sessions of alice').attributes('href')).toBe('/admin/users/user-1/sessions');
    });

    describe('on your own page', () => {
        // A reset would end every session of yours, this one too
        it("turns off Suspend, Reset password and Delete, and says why in their tooltips", async () => {
            const { wrapper } = await mountPage({ actorId: 'user-1' });

            expect(tooltipsOf(wrapper)).toEqual([
                ['Manage access', 'Manage access of alice'],
                ['Sessions', 'Sessions of alice'],
                ["You can't suspend yourself", 'Suspend alice'],
                ['Change yours on your Profile', 'Reset password of alice'],
                ["You can't delete yourself", 'Delete alice'],
            ]);
            expect(action(wrapper, 'Suspend alice').attributes('disabled')).toBeDefined();
            expect(action(wrapper, 'Reset password of alice').attributes('disabled')).toBeDefined();
            expect(action(wrapper, 'Delete alice').attributes('disabled')).toBeDefined();
        });

        // Reinstating yourself can't lock you out, and you couldn't be here suspended anyway
        it('leaves the links, and the names, to use', async () => {
            const { wrapper } = await mountPage({ actorId: 'user-1' });

            expect(action(wrapper, 'Sessions of alice').attributes('disabled')).toBeUndefined();
            expect(inputLabelled(wrapper, 'First Name').attributes('disabled')).toBeUndefined();
        });
    });

    // Alice isn't suspended
    describe('suspending the user', () => {
        it('asks first, naming the user and what suspending does', async () => {
            const { wrapper } = await mountPage();

            await click(action(wrapper, 'Suspend alice'));

            const dialog = dialogTitled('Suspend User');
            expect(tableRows(dialog)).toEqual([['alice']]);
            expect(dialog.text()).toContain("They are signed out of every application, and can't sign in until reinstated.");
        });

        it('suspends them, closes and reloads, keeping names typed and not saved', async () => {
            const { wrapper, store } = await mountPage();
            await typeInto(wrapper, 'First Name', 'Alicia');
            await click(action(wrapper, 'Suspend alice'));

            await click(buttonLabelled(dialogTitled('Suspend User'), 'Suspend'));

            expect(store.suspendUser).toHaveBeenCalledWith('user-1');
            expect(store.fetchUserDetails).toHaveBeenCalledTimes(2);
            expect(findDialog('Suspend User')).toBeUndefined();
            expect(names(wrapper)).toEqual(['Alicia', 'Smith']);
        });

        it('suspends nobody when cancelled', async () => {
            const { wrapper, store } = await mountPage();
            await click(action(wrapper, 'Suspend alice'));

            await click(buttonLabelled(dialogTitled('Suspend User'), 'Cancel'));

            expect(store.suspendUser).not.toHaveBeenCalled();
            expect(findDialog('Suspend User')).toBeUndefined();
        });
    });

    it('reinstates a suspended user at once, and reloads, keeping names typed and not saved', async () => {
        const { wrapper, store } = await mountPage({ userId: 'user-2', user: { userDetails: suspendedBob } });
        await typeInto(wrapper, 'Last Name', 'Jonas');

        await click(action(wrapper, 'Reinstate bob'));

        expect(store.reinstateUser).toHaveBeenCalledWith('user-2');
        expect(store.fetchUserDetails).toHaveBeenCalledTimes(2);
        expect(names(wrapper)).toEqual(['Bob', 'Jonas']);
    });

    describe("resetting the user's password", () => {
        const FIELDS = ['New Password', 'Confirm New Password'];
        let mounted;
        const dialog = () => dialogTitled('Reset Password');
        const askToChange = () => inputLabelled(dialog(), 'Ask them to choose a new password at next sign-in');
        const reset = () => buttonLabelled(dialog(), 'Reset');

        async function typePasswords(next, confirmation) {
            await typeInto(dialog(), 'New Password', next);
            await typeInto(dialog(), 'Confirm New Password', confirmation);
        }

        beforeEach(async () => {
            mounted = await mountPage();
            await click(action(mounted.wrapper, 'Reset password of alice'));
        });

        // The dialog renders into the body, outside the page
        it('opens in a dialog, naming the user and what a reset does, in the danger colour', () => {
            expect(fieldLabels(mounted.wrapper)).toEqual(['First Name', 'Last Name']);
            expect(tableRows(dialog())).toEqual([['alice']]);
            const text = 'They are signed out of every application, and must sign in with the new password.';
            const warning = mounted.wrapper.findAllComponents({ name: 'FrText' }).find(each => each.text() === text);
            expect(warning?.props('color')).toBe('danger');
        });

        // The admin doesn't know the old one, so it isn't asked for
        it('asks for a new password and the new one again, hidden', () => {
            expect(fieldLabels(dialog())).toEqual([...FIELDS, 'Ask them to choose a new password at next sign-in']);
            expect(FIELDS.map(label => inputLabelled(dialog(), label).attributes('type'))).toEqual(['password', 'password']);
        });

        it('is not possible before anything is typed', () => {
            expect(reset().attributes('disabled')).toBeDefined();
        });

        it('is possible once both are typed, and the new one is taken', async () => {
            await typePasswords('the-new-password', 'the-new-password');

            expect(reset().attributes('disabled')).toBeUndefined();
        });

        it('is not possible, and says why, with a new password under 12 characters', async () => {
            await typePasswords('elevenchars', 'elevenchars');

            expect(reset().attributes('disabled')).toBeDefined();
            expect(fieldLabelled(dialog(), 'New Password').text()).toContain('At least 12 characters');
        });

        it("is not possible, and says why, when the confirmation doesn't match", async () => {
            await typePasswords('the-new-password', 'the-new-passw0rd');

            expect(reset().attributes('disabled')).toBeDefined();
            expect(fieldLabelled(dialog(), 'Confirm New Password').text()).toContain("Doesn't match the new password");
        });

        // A field is checked as it's typed in, not when another changes
        it('is not possible once the new password is changed after the confirmation', async () => {
            await typePasswords('the-new-password', 'the-new-password');

            await typeInto(dialog(), 'New Password', 'another-new-password');

            expect(reset().attributes('disabled')).toBeDefined();
        });

        it('resets it, then closes', async () => {
            mounted.store.resetPassword.mockResolvedValue(true);
            await typePasswords('the-new-password', 'the-new-password');

            await click(reset());

            expect(mounted.store.resetPassword).toHaveBeenCalledWith(
                { userId: 'user-1', password: 'the-new-password', mustChangePassword: true });
            expect(findDialog('Reset Password')).toBeUndefined();
        });

        // The admin has seen the password, so the user is asked to choose their own unless told not to
        it('asks the user to choose their own, unless unticked', async () => {
            mounted.store.resetPassword.mockResolvedValue(true);
            expect(askToChange().element.checked).toBe(true);
            await typePasswords('the-new-password', 'the-new-password');

            await askToChange().setValue(false);
            await click(reset());

            expect(mounted.store.resetPassword).toHaveBeenCalledWith(
                { userId: 'user-1', password: 'the-new-password', mustChangePassword: false });
        });

        // Its Status changes
        it('reads the user again once reset', async () => {
            mounted.store.resetPassword.mockResolvedValue(true);
            mounted.store.fetchUserDetails.mockClear();
            await typePasswords('the-new-password', 'the-new-password');

            await click(reset());

            expect(mounted.store.fetchUserDetails).toHaveBeenCalledWith('user-1');
        });

        it('asks again, ticked, after it was unticked and cancelled', async () => {
            await askToChange().setValue(false);
            await click(buttonLabelled(dialog(), 'Cancel'));

            await click(action(mounted.wrapper, 'Reset password of alice'));

            expect(askToChange().element.checked).toBe(true);
        });

        it('stays open with what was typed when the reset fails', async () => {
            mounted.store.resetPassword.mockResolvedValue(false);
            await typePasswords('the-new-password', 'the-new-password');

            await click(reset());

            expect(inputLabelled(dialog(), 'New Password').element.value).toBe('the-new-password');
            expect(reset().attributes('disabled')).toBeUndefined();
        });

        it('resets nothing when cancelled', async () => {
            await typePasswords('the-new-password', 'the-new-password');

            await click(buttonLabelled(dialog(), 'Cancel'));

            expect(findDialog('Reset Password')).toBeUndefined();
            expect(mounted.store.resetPassword).not.toHaveBeenCalled();
        });

        it('opens empty again, after a cancel', async () => {
            await typePasswords('the-new-password', 'the-new-password');
            await click(buttonLabelled(dialog(), 'Cancel'));

            await click(action(mounted.wrapper, 'Reset password of alice'));

            expect(FIELDS.map(label => inputLabelled(dialog(), label).element.value)).toEqual(['', '']);
        });
    });

    describe('deleting the user', () => {
        it('asks first, naming the user, and warns in the danger colour', async () => {
            const { wrapper } = await mountPage();

            await click(action(wrapper, 'Delete alice'));

            const dialog = dialogTitled('Delete User');
            expect(tableRows(dialog)).toEqual([['alice']]);
            const warning = wrapper.findAllComponents({ name: 'FrText' })
                .find(text => text.text() === 'Are you sure? This cannot be undone!');
            expect(warning?.props('color')).toBe('danger');
        });

        it('deletes them, then goes back to the users as they were last filtered', async () => {
            const { wrapper, router, store } = await mountPage();
            rememberListQuery('UsersAdmin', { status: 'suspended' });
            store.deleteUser.mockResolvedValue(true);
            await click(action(wrapper, 'Delete alice'));

            await click(buttonLabelled(dialogTitled('Delete User'), 'Delete'));

            expect(store.deleteUser).toHaveBeenCalledWith('user-1');
            // A navigation takes more than one turn of the promises
            await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/admin/users?status=suspended'));
        });

        // The store says why, such as their being the last admin
        it('stays on the page when the delete fails', async () => {
            const { wrapper, router, store } = await mountPage();
            store.deleteUser.mockResolvedValue(false);
            await click(action(wrapper, 'Delete alice'));

            await click(buttonLabelled(dialogTitled('Delete User'), 'Delete'));
            // Long enough for a navigation to have landed, had one started
            await new Promise(resolve => setTimeout(resolve, 50));
            await flushPromises();

            expect(router.currentRoute.value.fullPath).toBe('/admin/users/user-1');
            expect(findDialog('Delete User')).toBeUndefined();
        });

        it('deletes nothing when cancelled', async () => {
            const { wrapper, store } = await mountPage();
            await click(action(wrapper, 'Delete alice'));

            await click(buttonLabelled(dialogTitled('Delete User'), 'Cancel'));

            expect(store.deleteUser).not.toHaveBeenCalled();
            expect(findDialog('Delete User')).toBeUndefined();
        });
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
