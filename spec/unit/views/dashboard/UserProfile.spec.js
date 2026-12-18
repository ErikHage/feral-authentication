import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, inputLabelled, typeInto } from '../../../helpers/fields';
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

async function mountProfile({ state = {}, granted = applications } = {}) {
    const pinia = createTestingPinia({ initialState: { user: state } });
    const usersStore = useUsersStore(pinia);
    usersStore.loadCurrentUser.mockImplementation(async () => {
        usersStore.currentUser = {
            // A copy, so a test that changes the stored user can't change the next one's
            details: { ...alice },
            applications: granted,
        };
    });

    const wrapper = mountWithPlugins(UserProfile, { global: { plugins: [pinia] } });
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

    it('shows the personal details, with only the name editable', async () => {
        const { wrapper } = await mountProfile();

        const details = ['First Name', 'Last Name', 'Username', 'Email', 'Last Login', 'Suspended']
            .map(label => [label, inputLabelled(wrapper, label).element.value, inputLabelled(wrapper, label).element.disabled]);
        expect(details).toEqual([
            ['First Name', 'Alice', false],
            ['Last Name', 'Smith', false],
            ['Username', 'alice', true],
            ['Email', 'alice@example.test', true],
            // 12:00 UTC, in New York, the suite's time zone
            ['Last Login', 'Oct 1, 2026, 8:00 AM', true],
            ['Suspended', 'N', true],
        ]);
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
