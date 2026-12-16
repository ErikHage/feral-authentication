import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { createMemoryHistory, createRouter } from 'vue-router';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import AuthorizationAdmin from '@/views/admin/AuthorizationAdmin.vue';
import { useAccessStore, useApplicationsStore, useAuthenticationStore, useUsersStore } from '@/store';

const alice = { userId: 'user-1', username: 'alice', firstName: 'Alice', lastName: 'Smith', email: 'alice@example.test' };
const bob = { userId: 'user-2', username: 'bob', firstName: 'Bob', lastName: 'Jones', email: 'bob@example.test' };
const carol = { userId: 'user-3', username: 'carol', firstName: 'Carol', lastName: 'White', email: 'carol@example.test' };

const feralAuthentication = { applicationId: 'app-1', applicationName: 'Feral Authentication', isAuthenticationService: true };
const billing = { applicationId: 'app-2', applicationName: 'Billing', isAuthenticationService: false };
const harvest = { applicationId: 'app-3', applicationName: 'Harvest', isAuthenticationService: false };
const applications = [feralAuthentication, billing, harvest];

const admin = { roleId: 'role-1', name: 'admin', description: 'Administers this service' };
const usersRead = { roleId: 'role-2', name: 'users_read', description: 'Reads users' };
const invoicesRead = { roleId: 'role-3', name: 'invoices_read', description: 'Reads invoices' };
const rolesOf = { 'app-1': [admin, usersRead], 'app-2': [invoicesRead], 'app-3': [] };
const allRoles = Object.values(rolesOf).flat();

// What the service holds: each user's applications, and their role ids in each.
// Carol is an admin; bob reads users and has Billing, with no role in it
function aService() {
    return {
        'user-1': {},
        'user-2': { 'app-1': ['role-2'], 'app-2': [] },
        'user-3': { 'app-1': ['role-1'] },
    };
}

function accessOf(service, userId) {
    return {
        userId,
        applications: Object.entries(service[userId]).map(([applicationId, roleIds]) => ({
            applicationId,
            applicationName: applications.find(each => each.applicationId === applicationId).applicationName,
            roles: allRoles.filter(role => roleIds.includes(role.roleId)),
        })),
    };
}

// The page reads the user from the route, so a spec routes as the app does
async function mountPage({ path = '/admin/authorization', actor = carol, state = {} } = {}) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/admin/authorization/:userId?', component: { render: () => null } }],
    });
    await router.push(path);

    const pinia = createTestingPinia({
        initialState: {
            user: { users: [alice, bob, carol], ...state.user },
            application: { applications, ...state.application },
            access: { ...state.access },
        },
    });
    useAuthenticationStore(pinia).actor = { userId: actor.userId };

    const usersStore = useUsersStore(pinia);
    usersStore.selectUser.mockImplementation(async userId => {
        usersStore.selectedUser = { details: usersStore.users.find(user => user.userId === userId) };
    });
    usersStore.clearSelectedUser.mockImplementation(() => { usersStore.selectedUser = null; });

    // The access store's own behaviour has its own spec: here each change
    // saves to the fake service, and loading shows what it holds
    const service = aService();
    const accessStore = useAccessStore(pinia);
    accessStore.loadAccess.mockImplementation(async userId => {
        accessStore.access = accessOf(service, userId);
        accessStore.rolesByApplication = Object.fromEntries(
            Object.keys(service[userId]).map(applicationId => [applicationId, rolesOf[applicationId]]));
    });
    accessStore.clearAccess.mockImplementation(() => { accessStore.access = null; });
    const saving = change => async (userId, item) => {
        change(service[userId], item);
        await accessStore.loadAccess(userId);
        return true;
    };
    const applicationOfRole = role => Object.keys(rolesOf)
        .find(id => rolesOf[id].some(each => each.roleId === role.roleId));
    accessStore.grantApplication.mockImplementation(saving((held, application) => { held[application.applicationId] = []; }));
    accessStore.removeApplication.mockImplementation(saving((held, application) => { delete held[application.applicationId]; }));
    accessStore.grantRole.mockImplementation(saving((held, role) => { held[applicationOfRole(role)].push(role.roleId); }));
    accessStore.removeRole.mockImplementation(saving((held, role) => {
        const ids = held[applicationOfRole(role)];
        ids.splice(ids.indexOf(role.roleId), 1);
    }));

    const wrapper = mountWithPlugins(AuthorizationAdmin, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, router, usersStore, accessStore, applicationsStore: useApplicationsStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

const userLinks = wrapper => wrapper.find('aside nav, aside [aria-label="Users"]').findAll('a');
const userLink = (wrapper, username) => userLinks(wrapper).find(link => link.text().startsWith(username));
const card = (wrapper, name) => wrapper.findAll('[role="region"]').find(region => region.attributes('aria-label') === name);
const cardNames = wrapper => wrapper.findAll('[role="region"]').map(region => region.attributes('aria-label'));
const switches = region => region.findAllComponents({ name: 'FrToggleSwitch' });
const switchLabelled = (region, label) => switches(region).find(each => each.props('label') === label);
const switchStates = region => switches(region).map(each => [each.props('label'), each.props('modelValue'), each.props('disabled')]);

async function toggle(region, label) {
    await switchLabelled(region, label).find('input').trigger('click');
    await flushPromises();
}

describe('AuthorizationAdmin', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    describe('choosing a user', () => {
        it('loads the users and applications, and asks for a user before one is chosen', async () => {
            const { wrapper, usersStore, applicationsStore, accessStore } = await mountPage();

            expect(usersStore.fetchUsers).toHaveBeenCalledTimes(1);
            expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
            expect(usersStore.selectUser).not.toHaveBeenCalled();
            expect(accessStore.clearAccess).toHaveBeenCalled();
            expect(wrapper.text()).toContain('Choose a user to see and change their access');
        });

        it('lists every user as a link to their access, in an aside named Users', async () => {
            const { wrapper } = await mountPage();

            expect(wrapper.find('aside[aria-label="Users"]').exists()).toBe(true);
            expect(userLinks(wrapper).map(link => [link.text(), link.attributes('href')])).toEqual([
                ['aliceAlice Smith', '/admin/authorization/user-1'],
                ['bobBob Jones', '/admin/authorization/user-2'],
                ['carolCarol White', '/admin/authorization/user-3'],
            ]);
        });

        it.each([
            ['bo', ['bob']],
            ['WHITE', ['carol']],
            ['alice@', ['alice']],
        ])('narrows the users to those matching %j by username, name or email', async (filter, shown) => {
            const { wrapper } = await mountPage();

            await wrapper.findComponent({ name: 'FrTextField' }).setValue(filter);

            expect(userLinks(wrapper).map(link => link.text().split(/[A-Z]/)[0])).toEqual(shown);
        });

        it('says when no user matches the filter', async () => {
            const { wrapper } = await mountPage();

            await wrapper.findComponent({ name: 'FrTextField' }).setValue('nobody');

            expect(userLinks(wrapper)).toHaveLength(0);
            expect(wrapper.find('aside').text()).toContain('No user matches');
        });

        it('loads the user in the url, and marks their link as the current one', async () => {
            const { wrapper, usersStore, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });

            expect(usersStore.selectUser).toHaveBeenCalledWith('user-2');
            expect(accessStore.loadAccess).toHaveBeenCalledWith('user-2');
            expect(userLinks(wrapper).filter(link => link.attributes('aria-current')).map(link => link.text()))
                .toEqual(['bobBob Jones']);
        });

        it("loads another user once their link is followed", async () => {
            const { wrapper, router, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });

            await click(userLink(wrapper, 'alice'));
            // The link's navigation finishes a few ticks after the click
            await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/admin/authorization/user-1'));
            await flushPromises();

            expect(accessStore.loadAccess).toHaveBeenLastCalledWith('user-1');
            expect(card(wrapper, 'Access of alice').exists()).toBe(true);
        });

        it("shows nothing of the previous user while the next one's access loads", async () => {
            const { wrapper, router, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });
            let answer;
            accessStore.loadAccess.mockImplementation(() => new Promise(resolve => { answer = resolve; }));

            await router.push('/admin/authorization/user-1');
            await flushPromises();

            expect(cardNames(wrapper)).toEqual([]);
            answer();
        });

        it('shows why the users, applications, user or access could not be loaded', async () => {
            const { wrapper } = await mountPage({
                state: {
                    user: { usersLoadError: "Couldn't load the users: x" },
                    access: { accessLoadError: "Couldn't load the user's access: y" },
                },
            });

            const alerts = wrapper.findAllComponents({ name: 'FrAlert' }).map(alert => alert.text());
            expect(alerts).toEqual(["Couldn't load the users: x", "Couldn't load the user's access: y"]);
        });
    });

    describe("a user's access", () => {
        it('shows a card for each application the user has, with a switch for each of its roles', async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2' });

            expect(cardNames(wrapper)).toEqual(['Access of bob', 'Feral Authentication', 'Billing']);
            expect(switchStates(card(wrapper, 'Feral Authentication'))).toEqual([
                ['admin', false, false],
                ['users_read', true, false],
            ]);
            expect(switchStates(card(wrapper, 'Billing'))).toEqual([['invoices_read', false, false]]);
        });

        it("describes each role under its switch", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2' });

            expect(switchLabelled(card(wrapper, 'Billing'), 'invoices_read').props('description')).toBe('Reads invoices');
        });

        it('says when an application has no roles', async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2' });
            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue(harvest);
            await click(buttonLabelled(wrapper, 'Grant'));

            expect(card(wrapper, 'Harvest').text()).toContain('This application has no roles.');
        });

        it('says when the user has no access to any application', async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-1' });

            expect(cardNames(wrapper)).toEqual(['Access of alice']);
            expect(wrapper.text()).toContain("alice can't log in to any application yet.");
        });

        it('grants a role once its switch is turned on', async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });

            await toggle(card(wrapper, 'Billing'), 'invoices_read');

            expect(accessStore.grantRole).toHaveBeenCalledWith('user-2', invoicesRead);
            expect(switchLabelled(card(wrapper, 'Billing'), 'invoices_read').props('modelValue')).toBe(true);
        });

        it('removes a role once its switch is turned off', async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });

            await toggle(card(wrapper, 'Feral Authentication'), 'users_read');

            expect(accessStore.removeRole).toHaveBeenCalledWith('user-2', usersRead);
            expect(switchLabelled(card(wrapper, 'Feral Authentication'), 'users_read').props('modelValue')).toBe(false);
        });
    });

    describe('granting an application', () => {
        it('offers only the applications the user does not have', async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2' });

            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('options')).toEqual([harvest]);
        });

        it('cannot grant before an application is chosen', async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2' });

            expect(buttonLabelled(wrapper, 'Grant').attributes('disabled')).toBeDefined();
        });

        it("grants the chosen one, naming this service's application, then clears the choice", async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });
            const autocomplete = wrapper.findComponent({ name: 'FrAutocomplete' });

            await autocomplete.setValue(harvest);
            await click(buttonLabelled(wrapper, 'Grant'));

            expect(accessStore.grantApplication).toHaveBeenCalledWith('user-2', harvest, feralAuthentication);
            expect(cardNames(wrapper)).toContain('Harvest');
            expect(autocomplete.props('modelValue')).toBeNull();
        });

        it('keeps the choice when the grant fails', async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });
            accessStore.grantApplication.mockResolvedValue(false);
            const autocomplete = wrapper.findComponent({ name: 'FrAutocomplete' });

            await autocomplete.setValue(harvest);
            await click(buttonLabelled(wrapper, 'Grant'));

            expect(autocomplete.props('modelValue')).toEqual(harvest);
        });

        // Every login goes through it, so the store grants it alongside
        it("says granting gives this service's application too, to a user without it", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-1' });

            expect(card(wrapper, 'Access of alice').text())
                .toContain('Every login goes through Feral Authentication, so granting any application grants it too.');
        });

        it("says nothing of it to a user who has it", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2' });

            expect(card(wrapper, 'Access of bob').text()).not.toContain('Every login goes through');
        });
    });

    describe('removing access', () => {
        it('asks first, naming the user, the application, and what they lose', async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });

            await click(buttonLabelled(card(wrapper, 'Billing'), 'Remove access'));

            expect(dialogTitled('Remove access').text()).toContain(
                'bob loses access to Billing, and every role in it. Their sessions there end now.');
            expect(accessStore.removeApplication).not.toHaveBeenCalled();
        });

        it('removes it once confirmed', async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });
            await click(buttonLabelled(card(wrapper, 'Billing'), 'Remove access'));

            await click(buttonLabelled(dialogTitled('Remove access'), 'Remove access'));

            expect(accessStore.removeApplication).toHaveBeenCalledWith('user-2', expect.objectContaining({ applicationId: 'app-2' }));
            expect(cardNames(wrapper)).toEqual(['Access of bob', 'Feral Authentication']);
        });

        it('removes nothing when cancelled', async () => {
            const { wrapper, accessStore } = await mountPage({ path: '/admin/authorization/user-2' });
            await click(buttonLabelled(card(wrapper, 'Billing'), 'Remove access'));

            await click(buttonLabelled(dialogTitled('Remove access'), 'Cancel'));

            expect(accessStore.removeApplication).not.toHaveBeenCalled();
            expect(findDialog('Remove access')).toBeUndefined();
        });
    });

    // The service refuses these too: the page says why before the admin tries
    describe('an admin changing their own access', () => {
        it("cannot remove their own admin role, and is told why", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-3', actor: carol });

            const adminSwitch = switchLabelled(card(wrapper, 'Feral Authentication'), 'admin');
            expect(adminSwitch.props('disabled')).toBe(true);
            expect(adminSwitch.props('description')).toBe("You can't remove your own admin role");
        });

        it("may still change their other roles", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-3', actor: carol });

            expect(switchLabelled(card(wrapper, 'Feral Authentication'), 'users_read').props('disabled')).toBe(false);
        });

        it("cannot remove their own access to this service", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-3', actor: carol });

            expect(buttonLabelled(card(wrapper, 'Feral Authentication'), 'Remove access').attributes('disabled')).toBeDefined();
            expect(card(wrapper, 'Feral Authentication').findComponent({ name: 'FrTooltip' }).props('text'))
                .toBe("You can't remove your own access to this service");
        });

        it("may remove another admin's role and access", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-3', actor: alice });

            expect(switchLabelled(card(wrapper, 'Feral Authentication'), 'admin').props('disabled')).toBe(false);
            expect(buttonLabelled(card(wrapper, 'Feral Authentication'), 'Remove access').attributes('disabled')).toBeUndefined();
        });

        it("may grant the admin role to themself", async () => {
            const { wrapper } = await mountPage({ path: '/admin/authorization/user-2', actor: bob });

            expect(switchLabelled(card(wrapper, 'Feral Authentication'), 'admin').props('disabled')).toBe(false);
        });
    });
});
