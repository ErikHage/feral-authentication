import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, fieldLabels, inputLabelled, typeInto } from '../../../helpers/fields';
import { detailsOf } from '../../../helpers/details';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import UserProfile from '@/views/dashboard/UserProfile.vue';
import { useUsersStore } from '@/store';

const alice = {
    userId: 'user-1',
    firstName: 'Alice',
    lastName: 'Smith',
    username: 'alice',
    email: 'alice@example.test',
    lastLogin: '2026-10-01T12:00:00Z',
    isSuspended: 'N',
};
const applications = [
    {
        applicationId: 'app-1', applicationName: 'Feral Authentication', roles: [
            { roleId: 'role-1', name: 'admin', description: 'Administers this service' },
            { roleId: 'role-2', name: 'users_read', description: 'Reads users' },
        ],
    },
    { applicationId: 'app-2', applicationName: 'Harvest', roles: [] },
];

// The card titled `title`, to look for fields in only that one
const cardTitled = (wrapper, title) => wrapper.findAllComponents({ name: 'FrCard' })
    .find(card => card.props('title') === title);

async function mountProfile({ state = {}, granted = applications, details = alice } = {}) {
    const pinia = createTestingPinia({ initialState: { user: state } });
    const usersStore = useUsersStore(pinia);
    usersStore.loadCurrentUser.mockImplementation(async () => {
        usersStore.currentUser = {
            // A copy, so a test that changes the stored user can't change the next one's
            details: { ...details },
            applications: granted,
        };
    });

    // Attached, as the Change Password dialog renders into the body
    const wrapper = mountWithPlugins(UserProfile, { attachTo: document.body, global: { plugins: [pinia] } });
    await flushPromises();

    return { wrapper, usersStore };
}

describe('UserProfile', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('loads the logged-in user', async () => {
        const { usersStore } = await mountProfile();

        expect(usersStore.loadCurrentUser).toHaveBeenCalledTimes(1);
    });

    it("is headed with the user's name", async () => {
        const { wrapper } = await mountProfile();

        expect(wrapper.find('h1').text()).toBe('Alice Smith');
    });

    it('shows the name as fields to edit, and the other personal details as text', async () => {
        const { wrapper } = await mountProfile();
        const card = cardTitled(wrapper, 'Personal Details');

        const fields = fieldLabels(card)
            .map(label => [label, inputLabelled(card, label).element.value, inputLabelled(card, label).element.disabled]);
        expect(fields).toEqual([
            ['First Name', 'Alice', false],
            ['Last Name', 'Smith', false],
        ]);
        expect(detailsOf(wrapper)).toEqual([
            ['Username', 'alice'],
            ['Email', 'alice@example.test'],
            // 12:00 UTC, in New York, the suite's time zone
            ['Last Login', 'Oct 1, 2026, 8:00 AM'],
            ['Suspended', 'No'],
        ]);
    });

    // As text, the service's Y would read as a letter, not an answer
    it('says Yes for a suspended user', async () => {
        const { wrapper } = await mountProfile({ details: { ...alice, isSuspended: 'Y' } });

        expect(detailsOf(wrapper)).toContainEqual(['Suspended', 'Yes']);
    });

    it("shows each application the user may log in to, with their roles in it as chips", async () => {
        const { wrapper } = await mountProfile();

        const granted = wrapper.findAll('[role="region"]').map(region => [
            region.attributes('aria-label'),
            region.findAllComponents({ name: 'FrChip' }).map(chip => chip.text()),
        ]);
        expect(granted).toEqual([
            ['Feral Authentication', ['admin', 'users_read']],
            ['Harvest', []],
        ]);
        expect(wrapper.find('[aria-label="Harvest"]').text()).toContain('No roles');
    });

    it('says when the user may log in to no application', async () => {
        const { wrapper } = await mountProfile({ granted: [] });

        expect(wrapper.find('[role="region"]').exists()).toBe(false);
        expect(wrapper.text()).toContain("You can't log in to any application yet.");
    });

    describe('saving', () => {
        it('is not possible before anything is changed', async () => {
            const { wrapper } = await mountProfile();

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('is possible once a valid name is typed', async () => {
            const { wrapper } = await mountProfile();

            await typeInto(wrapper, 'First Name', 'Alicia');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeUndefined();
        });

        it('is not possible once the name is typed back as it was', async () => {
            const { wrapper } = await mountProfile();
            await typeInto(wrapper, 'First Name', 'Alicia');

            await typeInto(wrapper, 'First Name', 'Alice');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it.each(['First Name', 'Last Name'])('is not possible with an empty %s', async label => {
            const { wrapper } = await mountProfile();

            await typeInto(wrapper, label, '');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
            expect(fieldLabelled(wrapper, label).text()).toContain('This field is required');
        });

        it('saves the new name, then reloads', async () => {
            const { wrapper, usersStore } = await mountProfile();
            usersStore.updateCurrentUser.mockResolvedValue(true);
            await typeInto(wrapper, 'First Name', 'Alicia');

            await buttonLabelled(wrapper, 'Save').trigger('click');
            await flushPromises();

            expect(usersStore.updateCurrentUser).toHaveBeenCalledWith({ firstName: 'Alicia', lastName: 'Smith' });
            expect(usersStore.loadCurrentUser).toHaveBeenCalledTimes(2);
        });

        it('keeps the change when the save fails', async () => {
            const { wrapper, usersStore } = await mountProfile();
            usersStore.updateCurrentUser.mockResolvedValue(false);
            await typeInto(wrapper, 'First Name', 'Alicia');

            await buttonLabelled(wrapper, 'Save').trigger('click');
            await flushPromises();

            expect(usersStore.loadCurrentUser).toHaveBeenCalledTimes(1);
            expect(inputLabelled(wrapper, 'First Name').element.value).toBe('Alicia');
            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeUndefined();
        });

        it('keeps the stored user, and the heading, as they are until saved', async () => {
            const { wrapper, usersStore } = await mountProfile();

            await typeInto(wrapper, 'First Name', 'Alicia');

            expect(wrapper.find('h1').text()).toBe('Alice Smith');
            expect(usersStore.currentUser.details.firstName).toBe('Alice');
            expect(usersStore.updateCurrentUser).not.toHaveBeenCalled();
        });
    });

    describe('changing the password', () => {
        const FIELDS = ['Current Password', 'New Password', 'Confirm New Password'];
        let mounted;
        const dialog = () => dialogTitled('Change Password');
        const change = () => buttonLabelled(dialog(), 'Change');

        async function click(target) {
            await target.trigger('click');
            await flushPromises();
        }

        // Current, new and confirmation, in that order
        async function typePasswords(current, next, confirmation) {
            await typeInto(dialog(), 'Current Password', current);
            await typeInto(dialog(), 'New Password', next);
            await typeInto(dialog(), 'Confirm New Password', confirmation);
        }

        beforeEach(async () => {
            mounted = await mountProfile();
            await click(buttonLabelled(mounted.wrapper, 'Change Password'));
        });

        // The dialog renders into the body, outside the page
        it('opens in a dialog, leaving only the name as fields on the page', () => {
            expect(fieldLabels(mounted.wrapper)).toEqual(['First Name', 'Last Name']);
            expect(findDialog('Change Password')).toBeDefined();
        });

        it('asks for the current password, a new one, and the new one again, hidden', () => {
            expect(fieldLabels(dialog())).toEqual(FIELDS);
            expect(FIELDS.map(label => inputLabelled(dialog(), label).attributes('type')))
                .toEqual(['password', 'password', 'password']);
        });

        it('is not possible before anything is typed', () => {
            expect(change().attributes('disabled')).toBeDefined();
        });

        it('is possible once all three are typed, and the new one is taken', async () => {
            await typePasswords('the-first-password', 'the-second-password', 'the-second-password');

            expect(change().attributes('disabled')).toBeUndefined();
        });

        it('is not possible, and says why, with a new password under 12 characters', async () => {
            await typePasswords('the-first-password', 'elevenchars', 'elevenchars');

            expect(change().attributes('disabled')).toBeDefined();
            expect(fieldLabelled(dialog(), 'New Password').text()).toContain('At least 12 characters');
        });

        it('is not possible, and says why, with a new password that is the current one', async () => {
            await typePasswords('the-first-password', 'the-first-password', 'the-first-password');

            expect(change().attributes('disabled')).toBeDefined();
            expect(fieldLabelled(dialog(), 'New Password').text()).toContain('Must differ from the current password');
        });

        it("is not possible, and says why, when the confirmation doesn't match", async () => {
            await typePasswords('the-first-password', 'the-second-password', 'the-second-passw0rd');

            expect(change().attributes('disabled')).toBeDefined();
            expect(fieldLabelled(dialog(), 'Confirm New Password').text()).toContain("Doesn't match the new password");
        });

        // A field is checked as it's typed in, not when another changes
        it('is not possible once the new password is changed after the confirmation', async () => {
            await typePasswords('the-first-password', 'the-second-password', 'the-second-password');

            await typeInto(dialog(), 'New Password', 'the-third-password');

            expect(change().attributes('disabled')).toBeDefined();
        });

        it('changes it, then closes', async () => {
            mounted.usersStore.changeOwnPassword.mockResolvedValue(true);
            await typePasswords('the-first-password', 'the-second-password', 'the-second-password');

            await click(change());

            expect(mounted.usersStore.changeOwnPassword).toHaveBeenCalledWith({
                currentPassword: 'the-first-password', newPassword: 'the-second-password',
            });
            expect(findDialog('Change Password')).toBeUndefined();
        });

        it('stays open with what was typed when the change fails', async () => {
            mounted.usersStore.changeOwnPassword.mockResolvedValue(false);
            await typePasswords('not-the-first-password', 'the-second-password', 'the-second-password');

            await click(change());

            expect(inputLabelled(dialog(), 'Current Password').element.value).toBe('not-the-first-password');
            expect(change().attributes('disabled')).toBeUndefined();
        });

        it('changes nothing when cancelled', async () => {
            await typePasswords('the-first-password', 'the-second-password', 'the-second-password');

            await click(buttonLabelled(dialog(), 'Cancel'));

            expect(findDialog('Change Password')).toBeUndefined();
            expect(mounted.usersStore.changeOwnPassword).not.toHaveBeenCalled();
        });

        it('opens empty again, after a cancel', async () => {
            await typePasswords('the-first-password', 'the-second-password', 'the-second-password');
            await click(buttonLabelled(dialog(), 'Cancel'));

            await click(buttonLabelled(mounted.wrapper, 'Change Password'));

            expect(FIELDS.map(label => inputLabelled(dialog(), label).element.value)).toEqual(['', '', '']);
        });
    });

    it("shows only the alert when the user can't be loaded", async () => {
        const pinia = createTestingPinia({
            initialState: {
                user: { currentUserLoadError: "Couldn't load your profile: the service failed (500)" },
            },
        });

        const wrapper = mountWithPlugins(UserProfile, { global: { plugins: [pinia] } });
        await flushPromises();

        expect(wrapper.find('h1').exists()).toBe(false);
        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load your profile: the service failed (500)");
    });
});
