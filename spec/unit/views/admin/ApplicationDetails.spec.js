import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, fieldLabels, inputLabelled, typeInto } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import { detailOf, detailsOf, groupOf } from '../../../helpers/details';
import { rowWith, tableHeaders, tableRows, tableTitled } from '../../../helpers/tables';
import { routerAt } from '../../../helpers/routers';
import ApplicationDetails from '@/views/admin/ApplicationDetails.vue';
import {
    useApplicationsStore, useApplicationUsersStore, useAuthenticationStore, useClientSecretsStore, useClientsStore, useKeysStore,
    usePermissionsStore, useRolesStore,
} from '@/store';

// Feral's three, then Harvest's one
const keys = [
    { keyId: 'key-1', applicationId: 'app-1', keyName: 'first', algorithm: 'RS256', expiration: '2999-01-01T00:00:00.000Z' },
    { keyId: 'key-2', applicationId: 'app-1', keyName: 'second', algorithm: 'EdDSA', expiration: '2999-01-01T00:00:00.000Z' },
    { keyId: 'key-3', applicationId: 'app-1', keyName: 'third', algorithm: 'RS256', expiration: '2999-01-01T00:00:00.000Z' },
    { keyId: 'key-4', applicationId: 'app-2', keyName: 'harvest', algorithm: 'EdDSA', expiration: '2999-01-01T00:00:00.000Z' },
];
const rotated = {
    applicationId: 'app-1', applicationName: 'Feral', applicationUrl: 'https://feral.test',
    redirectUri: null, keyPairId: 'key-2', previousKeyPairId: 'key-1', isAuthenticationService: true,
    // Half an hour before the keys tests' clock, so first is within its hour
    keyRotatedAt: '2026-12-21T15:00:45.000Z',
};
const neverRotated = {
    applicationId: 'app-2', applicationName: 'Harvest', applicationUrl: 'https://harvest.test',
    redirectUri: 'https://harvest.test/callback', keyPairId: 'key-4', previousKeyPairId: null,
    isAuthenticationService: false,
};
const readUsers = { permissionId: 'perm-1', applicationId: 'app-1', name: 'read:users', description: 'Lists users' };
const writeUsers = { permissionId: 'perm-2', applicationId: 'app-1', name: 'write:users', description: 'Changes users' };
const held = ({ permissionId, name, description }) => ({ permissionId, name, description });
const admin = {
    roleId: 'role-1', applicationId: 'app-1', name: 'admin', description: 'Administers this service',
    permissions: [held(readUsers), held(writeUsers)],
};
const usersRead = {
    roleId: 'role-2', applicationId: 'app-1', name: 'users_read', description: 'Reads users', permissions: [],
};
// Users as the users list has them, and as an application's users list has them
const userNamed = (userId, username, firstName, lastName) => ({ userId, username, firstName, lastName, email: `${username}@test` });
const alice = userNamed('user-1', 'alice', 'Alice', 'Smith');
const bob = userNamed('user-2', 'bob', 'Bob', 'Jones');
const carol = userNamed('user-3', 'carol', 'Carol', 'Reyes');
const withAccess = ({ userId, username, firstName, lastName }, roles = [], isSuspended = false) => ({
    userId, username, firstName, lastName, isSuspended,
    roles: roles.map(({ roleId, name, description }) => ({ roleId, name, description })),
});

// `tab` puts ?tab= in the url, as choosing a tab does; without it the page opens on Config
async function mountDetails(applicationId = 'app-1', {
    state = {}, listedKeys = keys, tab, applicationUsers = [], actorId = 'user-9', clientSecret = {}, client = {},
} = {}) {
    // Copies, so a test that changes a stored application can't change the next one's
    const pinia = createTestingPinia({
        initialState: {
            application: { applications: [{ ...rotated }, { ...neverRotated }], ...state },
            key: { availableKeys: listedKeys },
            role: { roles: [admin, usersRead] },
            permission: { permissions: [readUsers, writeUsers] },
            user: { users: [alice, bob, carol] },
            applicationUser: { applicationUsers },
            clientSecret,
            client,
        },
    });
    // A getter, which the testing pinia lets a spec set
    useAuthenticationStore(pinia).actor = { userId: actorId };
    const applicationsStore = useApplicationsStore(pinia);
    applicationsStore.selectApplication.mockImplementation(async id => {
        applicationsStore.selectedApplication = {
            applicationDetails: applicationsStore.applications.find(app => app.applicationId === id),
        };
    });

    const router = await routerAt('/admin/applications/:id',
        `/admin/applications/${applicationId}${tab === undefined ? '' : `?tab=${tab}`}`);
    const wrapper = mountWithPlugins(ApplicationDetails, {
        attachTo: document.body,
        global: { plugins: [pinia, router] },
    });
    await flushPromises();

    return {
        wrapper, router, applicationsStore, keysStore: useKeysStore(pinia), rolesStore: useRolesStore(pinia),
        permissionsStore: usePermissionsStore(pinia), applicationUsersStore: useApplicationUsersStore(pinia),
        clientSecretsStore: useClientSecretsStore(pinia), clientsStore: useClientsStore(pinia),
    };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

// The FrSelect labelled `label`. Its menu renders outside the dialog, so a
// choice is made as the select reports one, through its v-model
function selectLabelled(wrapper, label) {
    const select = wrapper.findAllComponents({ name: 'FrSelect' }).find(each => each.props('label') === label);

    if (!select) {
        throw new Error(`no select labelled "${label}"`);
    }
    return select;
}

async function chooseInSelect(wrapper, label, values) {
    selectLabelled(wrapper, label).vm.$emit('update:modelValue', values);
    await flushPromises();
}

describe('ApplicationDetails', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("loads the keys and applications, then selects the one in the url and loads its roles and permissions", async () => {
        const { applicationsStore, keysStore, rolesStore, permissionsStore } = await mountDetails('app-2');

        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(1);
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
        expect(applicationsStore.selectApplication).toHaveBeenCalledWith('app-2');
        expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledWith('app-2');
        expect(permissionsStore.fetchPermissionsOfApplication).toHaveBeenCalledWith('app-2');
    });

    it('loads no roles or permissions for an unknown application', async () => {
        const { rolesStore, permissionsStore } = await mountDetails('app-9');

        expect(rolesStore.fetchRolesOfApplication).not.toHaveBeenCalled();
        expect(permissionsStore.fetchPermissionsOfApplication).not.toHaveBeenCalled();
    });

    it("loads the application's client secrets, and its clients only when it is this service's own", async () => {
        const feral = await mountDetails('app-1');
        expect(feral.clientSecretsStore.fetchSecretsOfApplication).toHaveBeenCalledWith('app-1');
        expect(feral.clientsStore.fetchClientsOfApplication).toHaveBeenCalledWith('app-1');

        const harvest = await mountDetails('app-2');
        expect(harvest.clientSecretsStore.fetchSecretsOfApplication).toHaveBeenCalledWith('app-2');
        expect(harvest.clientsStore.fetchClientsOfApplication).not.toHaveBeenCalled();
    });

    // The clients' error stays in the store after this service's own page
    it("shows why the client secrets or the clients couldn't be loaded, the clients only where they show", async () => {
        const failed = {
            clientSecret: { secretsLoadError: "Couldn't load the client secrets: the service failed (500)" },
            client: { clientsLoadError: "Couldn't load the clients: the service failed (500)" },
        };
        const { wrapper } = await mountDetails('app-1', failed);
        expect(wrapper.text()).toContain("Couldn't load the client secrets: the service failed (500)");
        expect(wrapper.text()).toContain("Couldn't load the clients: the service failed (500)");

        const { wrapper: other } = await mountDetails('app-2', failed);
        expect(other.text()).toContain("Couldn't load the client secrets: the service failed (500)");
        expect(other.text()).not.toContain("Couldn't load the clients");
    });

    it('shows its id as text to copy, and its name, landing page and redirect URI as fields to edit', async () => {
        const { wrapper } = await mountDetails('app-2');

        expect(detailOf(wrapper, 'Application Id')).toBe('app-2');
        // Among other details, so its copy button shows on hover
        expect(groupOf(wrapper, 'Application Id').findComponent({ name: 'FrCopyField' }).props())
            .toMatchObject({ text: 'app-2', showButton: 'hover' });
        const fields = fieldLabels(wrapper)
            .map(label => [label, inputLabelled(wrapper, label).element.value, inputLabelled(wrapper, label).element.disabled]);
        expect(fields).toEqual([
            ['Application Name', 'Harvest', false],
            ['Application Landing Page', 'https://harvest.test', false],
            ['Redirect URI', 'https://harvest.test/callback', false],
        ]);
    });

    it('shows an empty redirect URI for an application with sign-in with PKCE off', async () => {
        const { wrapper } = await mountDetails();

        expect(inputLabelled(wrapper, 'Redirect URI').element.value).toBe('');
    });

    // They are on the Keys tab
    it('shows no keys on Config', async () => {
        const { wrapper } = await mountDetails();

        expect(detailsOf(wrapper).map(([label]) => label)).toEqual(['Application Id']);
        expect(wrapper.text()).not.toContain('second');
        expect(() => buttonLabelled(wrapper, 'Rotate Key')).toThrow();
    });

    it("shows why the applications couldn't be loaded", async () => {
        const { wrapper } = await mountDetails('app-1', {
            state: { applicationsLoadError: "Couldn't load the applications: the service failed (500)" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the applications: the service failed (500)");
    });

    it('reloads when Reset is pressed', async () => {
        const { wrapper, applicationsStore, keysStore } = await mountDetails();

        await click(buttonLabelled(wrapper, 'Reset'));

        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(2);
        expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
    });

    it('puts back the saved details when Reset is pressed', async () => {
        const { wrapper } = await mountDetails();
        await typeInto(wrapper, 'Application Name', 'Feral 2');

        await click(buttonLabelled(wrapper, 'Reset'));

        expect(inputLabelled(wrapper, 'Application Name').element.value).toBe('Feral');
    });

    describe('saving', () => {
        it('is not possible before anything is changed', async () => {
            const { wrapper } = await mountDetails();

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('is possible once a valid change is typed', async () => {
            const { wrapper } = await mountDetails();

            await typeInto(wrapper, 'Application Name', 'Feral 2');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeUndefined();
        });

        it('is not possible once the change is typed back as it was', async () => {
            const { wrapper } = await mountDetails();
            await typeInto(wrapper, 'Application Name', 'Feral 2');

            await typeInto(wrapper, 'Application Name', 'Feral');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it.each([
            ['Application Name', 'This field is required'],
            ['Application Landing Page', 'This field is required'],
        ])('is not possible with an empty %s', async (label, message) => {
            const { wrapper } = await mountDetails();

            await typeInto(wrapper, label, '');

            expect(fieldLabelled(wrapper, label).text()).toContain(message);
            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('saves the changes, then reloads', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            applicationsStore.updateApplication.mockResolvedValue(true);
            await typeInto(wrapper, 'Application Name', 'Feral 2');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(applicationsStore.updateApplication).toHaveBeenCalledWith({ ...rotated, applicationName: 'Feral 2' });
            expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
        });

        it('saves a new redirect URI', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            applicationsStore.updateApplication.mockResolvedValue(true);
            await typeInto(wrapper, 'Redirect URI', 'https://feral.test/callback');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(applicationsStore.updateApplication).toHaveBeenCalledWith({
                ...rotated, redirectUri: 'https://feral.test/callback',
            });
        });

        // Which turns sign-in with PKCE off
        it('saves a cleared redirect URI', async () => {
            const { wrapper, applicationsStore } = await mountDetails('app-2');
            applicationsStore.updateApplication.mockResolvedValue(true);
            await typeInto(wrapper, 'Redirect URI', '');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(applicationsStore.updateApplication).toHaveBeenCalledWith({ ...neverRotated, redirectUri: '' });
        });

        // The field gives an empty string where the service gave null
        it('is not possible once a redirect URI is typed into an empty field and cleared again', async () => {
            const { wrapper } = await mountDetails();
            await typeInto(wrapper, 'Redirect URI', 'https://feral.test/callback');

            await typeInto(wrapper, 'Redirect URI', '');

            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeDefined();
        });

        it('keeps the change when the save fails', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            applicationsStore.updateApplication.mockResolvedValue(false);
            await typeInto(wrapper, 'Application Name', 'Feral 2');

            await click(buttonLabelled(wrapper, 'Save'));

            expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(1);
            expect(inputLabelled(wrapper, 'Application Name').element.value).toBe('Feral 2');
            expect(buttonLabelled(wrapper, 'Save').attributes('disabled')).toBeUndefined();
        });

        it('keeps the stored application as it is until saved', async () => {
            const { wrapper, applicationsStore } = await mountDetails();

            await typeInto(wrapper, 'Application Name', 'Feral 2');

            expect(applicationsStore.applications[0].applicationName).toBe('Feral');
        });
    });

    describe('tabs', () => {
        const tabNames = wrapper => wrapper.findAll('[role="tab"]').map(each => each.text());
        const selectedTab = wrapper => wrapper.find('[role="tab"][aria-selected="true"]').text();

        it('opens on Config, with the application and its client secrets', async () => {
            const { wrapper } = await mountDetails('app-2');

            expect(tabNames(wrapper)).toEqual(['Config', 'Keys', 'Authorization', 'Users']);
            expect(selectedTab(wrapper)).toBe('Config');
            expect(inputLabelled(wrapper, 'Application Name').element.value).toBe('Harvest');
            expect(wrapper.findAllComponents({ name: 'FrDataTable' }).map(table => table.props('title')))
                .toEqual(['Client secrets']);
        });

        // No other application can have clients
        it("adds Clients for this service's own application, and for no other", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'clients' });
            expect(tabNames(wrapper)).toEqual(['Config', 'Keys', 'Authorization', 'Users', 'Clients']);
            expect(selectedTab(wrapper)).toBe('Clients');
            expect(wrapper.findComponent({ name: 'ApplicationClients' }).props('application'))
                .toMatchObject({ applicationId: 'app-1' });

            const { wrapper: other } = await mountDetails('app-2', { tab: 'clients' });
            expect(selectedTab(other)).toBe('Config');
            expect(other.findComponent({ name: 'ApplicationClients' }).exists()).toBe(false);
        });

        it('shows the roles and permissions on Authorization, and not the application', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });

            expect(selectedTab(wrapper)).toBe('Authorization');
            expect(wrapper.findAllComponents({ name: 'FrDataTable' }).map(table => table.props('title')))
                .toEqual(['Roles', 'Permissions']);
            expect(() => inputLabelled(wrapper, 'Application Name')).toThrow();
        });

        it('keeps the tab chosen in the url', async () => {
            const { wrapper, router } = await mountDetails();

            await click(wrapper.findAll('[role="tab"]').find(each => each.text() === 'Authorization'));

            // The router settles a navigation a tick after the click
            await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({ tab: 'authorization' }));
            expect(selectedTab(wrapper)).toBe('Authorization');
        });

        it('opens on Config for a tab it has no such tab for', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'billing' });

            expect(selectedTab(wrapper)).toBe('Config');
        });
    });

    describe('roles', () => {
        async function openAddRole(wrapper) {
            await click(buttonLabelled(tableTitled(wrapper, 'Roles'), 'Add'));
            return dialogTitled('Add Role');
        }

        it("lists the application's roles, each with its permissions", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });
            const roles = tableTitled(wrapper, 'Roles');

            expect(tableHeaders(roles)).toEqual(['Name', 'Description', 'Permissions', 'Actions']);
            // A cell's text runs its chips together, so they are read one by one too
            expect(tableRows(roles)).toEqual([
                ['admin', 'Administers this service', 'read:userswrite:users', ''],
                ['users_read', 'Reads users', '', ''],
            ]);
            expect(rowWith(roles, 'admin').findAll('.fr-chip').map(chip => chip.text()))
                .toEqual(['read:users', 'write:users']);
        });

        describe('a role with many permissions', () => {
            const permissionsNamed = (...names) => names.map((name, i) => (
                { permissionId: `perm-${name}`, name, description: `Permission ${i}` }));
            const chipsIn = row => row.findAll('.fr-chip').map(chip => chip.text());

            async function withRole(rolesStore, permissions) {
                rolesStore.roles = [{ ...usersRead, permissions }];
                await flushPromises();
            }

            it('shows the first three, and how many more, with the rest in a tooltip', async () => {
                const { wrapper, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
                await withRole(rolesStore, permissionsNamed('a:one', 'b:two', 'c:three', 'd:four', 'e:five'));
                const row = rowWith(tableTitled(wrapper, 'Roles'), 'users_read');

                expect(chipsIn(row)).toEqual(['a:one', 'b:two', 'c:three', '+2 more']);
                const tooltip = row.findComponent({ name: 'FrTooltip' });
                expect(tooltip.props('text')).toBe('d:four, e:five');
                // So the tooltip opens from the keyboard too
                expect(tooltip.find('.fr-chip').attributes('tabindex')).toBe('0');
            });

            it('shows three as they are, with no more to tell', async () => {
                const { wrapper, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
                await withRole(rolesStore, permissionsNamed('a:one', 'b:two', 'c:three'));
                const row = rowWith(tableTitled(wrapper, 'Roles'), 'users_read');

                expect(chipsIn(row)).toEqual(['a:one', 'b:two', 'c:three']);
                expect(row.findAllComponents({ name: 'FrTooltip' }).filter(each => each.find('.fr-chip').exists()))
                    .toHaveLength(0);
            });
        });

        it("shows why the roles couldn't be loaded", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });
            useRolesStore().rolesLoadError = "Couldn't load the roles: the service failed (500)";
            await flushPromises();

            expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the roles: the service failed (500)");
        });

        it('adds a role to the application, gives it the permissions chosen, closes and reloads the roles', async () => {
            const { wrapper, rolesStore, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            const added = { roleId: 'role-3', applicationId: 'app-1', name: 'users_write', description: 'Changes users' };
            rolesStore.addRole.mockResolvedValue(added);
            const dialog = await openAddRole(wrapper);
            await inputLabelled(dialog, 'Name').setValue('users_write');
            await inputLabelled(dialog, 'Description').setValue('Changes users');
            await chooseInSelect(dialog, 'Permissions', ['perm-2']);

            await click(buttonLabelled(dialog, 'Save'));

            expect(rolesStore.addRole).toHaveBeenCalledWith('app-1', {
                roleId: null, name: 'users_write', description: 'Changes users', permissionIds: ['perm-2'],
            });
            expect(permissionsStore.setPermissionsOfRole).toHaveBeenCalledWith(added, [], ['perm-2']);
            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(2);
            expect(findDialog('Add Role')).toBeUndefined();
        });

        it('offers the application\'s permissions in the role dialog, each with its description', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });
            const dialog = await openAddRole(wrapper);

            const select = selectLabelled(dialog, 'Permissions');

            expect(select.props('options')).toEqual([readUsers, writeUsers]);
            expect(select.props('optionLabel')).toBe('name');
            expect(select.props('optionDescription')).toBe('description');
            expect(select.props('multiple')).toBe(true);
        });

        it('keeps the dialog open, with what was typed, when the add fails', async () => {
            const { wrapper, rolesStore, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            rolesStore.addRole.mockResolvedValue(null);
            const dialog = await openAddRole(wrapper);
            await inputLabelled(dialog, 'Name').setValue('users_write');
            await inputLabelled(dialog, 'Description').setValue('Changes users');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(1);
            expect(permissionsStore.setPermissionsOfRole).not.toHaveBeenCalled();
            expect(inputLabelled(dialogTitled('Add Role'), 'Name').element.value).toBe('users_write');
        });

        // Tokens carry the name, and applications compare it in code
        it.each(['Users', 'users-read', '1users', 'users read'])(
            'refuses the name %j, saying what a name may be', async name => {
                const { wrapper, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
                const dialog = await openAddRole(wrapper);
                await inputLabelled(dialog, 'Name').setValue(name);
                await inputLabelled(dialog, 'Description').setValue('Something');
                await flushPromises();

                await click(buttonLabelled(dialog, 'Save'));

                expect(fieldLabelled(dialog, 'Name').text())
                    .toContain('Lower case letters, digits and underscores, starting with a letter');
                expect(rolesStore.addRole).not.toHaveBeenCalled();
            });

        it("edits a role's name and description", async () => {
            const { wrapper, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
            rolesStore.updateRole.mockResolvedValue(true);
            await click(rowWith(wrapper, 'users_read').find('[aria-label="Edit users_read"]'));
            const dialog = dialogTitled('Edit Role');
            expect(inputLabelled(dialog, 'Name').element.value).toBe('users_read');
            await inputLabelled(dialog, 'Name').setValue('users_list');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(rolesStore.updateRole).toHaveBeenCalledWith({
                roleId: 'role-2', name: 'users_list', description: 'Reads users', permissionIds: [],
            });
            expect(findDialog('Edit Role')).toBeUndefined();
        });

        it("changes a role's permissions from those it holds to those chosen, and says what taking one off ends", async () => {
            const { wrapper, rolesStore, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            rolesStore.updateRole.mockResolvedValue(true);
            await click(rowWith(tableTitled(wrapper, 'Roles'), 'admin').find('[aria-label="Edit admin"]'));
            const dialog = dialogTitled('Edit Role');
            expect(selectLabelled(dialog, 'Permissions').props('modelValue')).toEqual(['perm-1', 'perm-2']);
            expect(fieldLabelled(dialog, 'Permissions').text())
                .toContain('Taking a permission off ends the sessions in Feral of everyone who holds this role');
            await chooseInSelect(dialog, 'Permissions', ['perm-1']);

            await click(buttonLabelled(dialog, 'Save'));

            const saved = { roleId: 'role-1', name: 'admin', description: 'Administers this service', permissionIds: ['perm-1'] };
            expect(rolesStore.updateRole).toHaveBeenCalledWith(saved);
            expect(permissionsStore.setPermissionsOfRole).toHaveBeenCalledWith(saved, admin.permissions, ['perm-1']);
            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(2);
        });

        it("changes no permissions when the role isn't saved", async () => {
            const { wrapper, rolesStore, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            rolesStore.updateRole.mockResolvedValue(false);
            await click(rowWith(tableTitled(wrapper, 'Roles'), 'admin').find('[aria-label="Edit admin"]'));
            const dialog = dialogTitled('Edit Role');
            await chooseInSelect(dialog, 'Permissions', []);

            await click(buttonLabelled(dialog, 'Save'));

            expect(permissionsStore.setPermissionsOfRole).not.toHaveBeenCalled();
            expect(dialogTitled('Edit Role')).toBeDefined();
        });

        it("keeps this service's admin role from being renamed or deleted", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });

            expect(rowWith(wrapper, 'admin').find('[aria-label="Delete admin"]').attributes('disabled')).toBeDefined();
            await click(rowWith(wrapper, 'admin').find('[aria-label="Edit admin"]'));
            const dialog = dialogTitled('Edit Role');
            expect(detailOf(dialog, 'Name')).toBe('admin');
            expect(() => fieldLabelled(dialog, 'Name')).toThrow('no field labelled "Name"');
            const description = dialog.find(`[id="${groupOf(dialog, 'Name').attributes('aria-describedby')}"]`);
            expect(description.text()).toBe('Every admin page needs this role, by this name');
        });

        it("lets another application's admin role be renamed and deleted", async () => {
            const { wrapper } = await mountDetails('app-2', { tab: 'authorization' });

            expect(rowWith(wrapper, 'admin').find('[aria-label="Delete admin"]').attributes('disabled')).toBeUndefined();
            await click(rowWith(wrapper, 'admin').find('[aria-label="Edit admin"]'));
            expect(inputLabelled(dialogTitled('Edit Role'), 'Name').element.disabled).toBe(false);
        });

        it('deletes a role once confirmed, then reloads the roles', async () => {
            const { wrapper, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
            rolesStore.deleteRole.mockResolvedValue(true);
            await click(rowWith(wrapper, 'users_read').find('[aria-label="Delete users_read"]'));
            const dialog = dialogTitled('Delete Role');
            expect(dialog.text()).toContain('their sessions in Feral end now');

            await click(buttonLabelled(dialog, 'Delete'));

            expect(rolesStore.deleteRole).toHaveBeenCalledWith(usersRead);
            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(2);
        });

        it('deletes nothing when cancelled', async () => {
            const { wrapper, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
            await click(rowWith(wrapper, 'users_read').find('[aria-label="Delete users_read"]'));

            await click(buttonLabelled(dialogTitled('Delete Role'), 'Cancel'));

            expect(rolesStore.deleteRole).not.toHaveBeenCalled();
            expect(findDialog('Delete Role')).toBeUndefined();
        });
    });

    describe('permissions', () => {
        async function openAddPermission(wrapper) {
            await click(buttonLabelled(tableTitled(wrapper, 'Permissions'), 'Add'));
            return dialogTitled('Add Permission');
        }

        it("lists the application's permissions", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });
            const permissions = tableTitled(wrapper, 'Permissions');

            expect(tableHeaders(permissions)).toEqual(['Name', 'Description', 'Actions']);
            expect(tableRows(permissions)).toEqual([
                ['read:users', 'Lists users', ''],
                ['write:users', 'Changes users', ''],
            ]);
        });

        it("shows why the permissions couldn't be loaded", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'authorization' });
            usePermissionsStore().permissionsLoadError = "Couldn't load the permissions: the service failed (500)";
            await flushPromises();

            expect(wrapper.findComponent({ name: 'FrAlert' }).text())
                .toContain("Couldn't load the permissions: the service failed (500)");
        });

        it('adds a permission to the application, closes and reloads the permissions', async () => {
            const { wrapper, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            permissionsStore.addPermission.mockResolvedValue(true);
            const dialog = await openAddPermission(wrapper);
            await inputLabelled(dialog, 'Name').setValue('delete:users');
            await inputLabelled(dialog, 'Description').setValue('Removes users');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(permissionsStore.addPermission).toHaveBeenCalledWith('app-1', {
                permissionId: null, name: 'delete:users', description: 'Removes users',
            });
            expect(permissionsStore.fetchPermissionsOfApplication).toHaveBeenCalledTimes(2);
            expect(findDialog('Add Permission')).toBeUndefined();
        });

        it('keeps the dialog open, with what was typed, when the add fails', async () => {
            const { wrapper, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            permissionsStore.addPermission.mockResolvedValue(false);
            const dialog = await openAddPermission(wrapper);
            await inputLabelled(dialog, 'Name').setValue('read:users');
            await inputLabelled(dialog, 'Description').setValue('Lists users');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(permissionsStore.fetchPermissionsOfApplication).toHaveBeenCalledTimes(1);
            expect(inputLabelled(dialogTitled('Add Permission'), 'Name').element.value).toBe('read:users');
        });

        // Tokens carry the name, and applications compare it in code
        it.each(['users', 'Read:users', 'read:users:all', 'read:2fa', 'read-all:users', ':users'])(
            'refuses the name %j, saying what a name may be', async name => {
                const { wrapper, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
                const dialog = await openAddPermission(wrapper);
                await inputLabelled(dialog, 'Name').setValue(name);
                await inputLabelled(dialog, 'Description').setValue('Something');
                await flushPromises();

                await click(buttonLabelled(dialog, 'Save'));

                expect(fieldLabelled(dialog, 'Name').text()).toContain('An action and a resource, such as read:invoices');
                expect(permissionsStore.addPermission).not.toHaveBeenCalled();
            });

        it("shows a permission's name as text, which can't change, and saves its description", async () => {
            const { wrapper, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            permissionsStore.updatePermission.mockResolvedValue(true);
            await click(rowWith(tableTitled(wrapper, 'Permissions'), 'read:users').find('[aria-label="Edit read:users"]'));
            const dialog = dialogTitled('Edit Permission');
            expect(detailOf(dialog, 'Name')).toBe('read:users');
            expect(() => fieldLabelled(dialog, 'Name')).toThrow('no field labelled "Name"');
            await inputLabelled(dialog, 'Description').setValue('Lists every user');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(permissionsStore.updatePermission).toHaveBeenCalledWith({
                permissionId: 'perm-1', name: 'read:users', description: 'Lists every user',
            });
            expect(permissionsStore.fetchPermissionsOfApplication).toHaveBeenCalledTimes(2);
            expect(findDialog('Edit Permission')).toBeUndefined();
        });

        it('deletes a permission once confirmed, saying what it ends, then reloads the permissions and roles', async () => {
            const { wrapper, permissionsStore, rolesStore } = await mountDetails('app-1', { tab: 'authorization' });
            permissionsStore.deletePermission.mockResolvedValue(true);
            await click(rowWith(tableTitled(wrapper, 'Permissions'), 'read:users').find('[aria-label="Delete read:users"]'));
            const dialog = dialogTitled('Delete Permission');
            expect(dialog.text()).toContain('Delete the permission read:users? Every role that holds it loses it, '
                + 'and the sessions in Feral of everyone who holds those roles end now. This cannot be undone.');

            await click(buttonLabelled(dialog, 'Delete'));

            expect(permissionsStore.deletePermission).toHaveBeenCalledWith(readUsers);
            expect(permissionsStore.fetchPermissionsOfApplication).toHaveBeenCalledTimes(2);
            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(2);
        });

        it('deletes nothing when cancelled', async () => {
            const { wrapper, permissionsStore } = await mountDetails('app-1', { tab: 'authorization' });
            await click(rowWith(tableTitled(wrapper, 'Permissions'), 'read:users').find('[aria-label="Delete read:users"]'));

            await click(buttonLabelled(dialogTitled('Delete Permission'), 'Cancel'));

            expect(permissionsStore.deletePermission).not.toHaveBeenCalled();
            expect(findDialog('Delete Permission')).toBeUndefined();
        });
    });

    describe('keys', () => {
        // It has no heading, the tab naming it, so by the name it gives assistive tech
        const keysTable = wrapper => wrapper.findAllComponents({ name: 'FrDataTable' })
            .find(each => each.props('label') === 'Keys');
        const actionOf = (wrapper, keyName, label) => rowWith(keysTable(wrapper), keyName).find(`[aria-label="${label}"]`);
        const tooltipOf = (wrapper, keyName, label) => rowWith(keysTable(wrapper), keyName)
            .findAllComponents({ name: 'FrTooltip' })
            .find(tooltip => tooltip.find(`[aria-label="${label}"]`).exists())
            .props('text');

        beforeEach(() => {
            // Only the clock, which a new key's expiration is counted from
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date('2026-12-21T15:30:45.000Z'));
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        // vitest.config.js runs every spec in America/New_York
        it("lists the application's own keys, with what each does, and no other application's", async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

            expect(tableHeaders(keysTable(wrapper))).toEqual(['Name', 'Algorithm', 'Expiration', 'Status', 'Actions']);
            expect(tableRows(keysTable(wrapper))).toEqual([
                ['first', 'RS256', 'Dec 31, 2998, 7:00 PM', 'Previous', ''],
                ['second', 'EdDSA', 'Dec 31, 2998, 7:00 PM', 'Current', ''],
                ['third', 'RS256', 'Dec 31, 2998, 7:00 PM', '', ''],
            ]);
        });

        it('links each key by its name to its page', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

            expect(rowWith(keysTable(wrapper), 'third').find('a').attributes('href')).toBe('/admin/keys/key-3');
        });

        // Feral's keys, and one more it has no use for, which expired
        const stale = { keyId: 'key-5', applicationId: 'app-1', keyName: 'stale', algorithm: 'RS256', expiration: '2020-01-01T00:00:00.000Z' };
        // Feral's keys, with the current one, second, expiring at this time
        const currentExpiring = expiration => keys.map(key => (key.keyId === 'key-2' ? { ...key, expiration } : key));
        const alertOf = wrapper => wrapper.findComponent({ name: 'FrAlert' });

        it('marks an expired key as expired, and no other', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys', listedKeys: [...keys, stale] });

            expect(rowWith(keysTable(wrapper), 'stale').findAll('.fr-chip').map(chip => chip.text())).toEqual(['Expired']);
            expect(rowWith(keysTable(wrapper), 'stale').findComponent({ name: 'FrChip' }).props('color')).toBe('danger');
            expect(rowWith(keysTable(wrapper), 'second').findAll('.fr-chip')).toHaveLength(0);
        });

        // The service refuses it: it can't sign
        it('keeps an expired key from being made current, and says why, but lets it be deleted', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys', listedKeys: [...keys, stale] });

            expect(actionOf(wrapper, 'stale', 'Make stale current').attributes('disabled')).toBeDefined();
            expect(tooltipOf(wrapper, 'stale', 'Make stale current')).toBe("Expired: it can't sign");
            expect(actionOf(wrapper, 'stale', 'Delete stale').attributes('disabled')).toBeUndefined();
        });

        it('warns of nothing while the current key has more than 30 days left', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

            expect(alertOf(wrapper).exists()).toBe(false);
        });

        // Above the tabs, so on the Config tab too
        it('warns, on every tab, that the current key expires within 30 days, and marks it', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'config', listedKeys: currentExpiring('2027-01-10T19:00:00.000Z') });

            expect(alertOf(wrapper).props()).toMatchObject({
                color: 'warning',
                title: 'The current key expires soon',
                text: 'second expires on Jan 10, 2027, 2:00 PM, in 20d 3h. Generate a key and make it current before then.',
            });
        });

        it('marks the current key that expires within 30 days, and no other key', async () => {
            const soon = '2027-01-10T19:00:00.000Z';
            const listedKeys = currentExpiring(soon).map(key => (key.keyId === 'key-3' ? { ...key, expiration: soon } : key));
            const { wrapper } = await mountDetails('app-1', { tab: 'keys', listedKeys });

            expect(rowWith(keysTable(wrapper), 'second').findAll('.fr-chip').map(chip => chip.text())).toEqual(['Expires soon']);
            expect(rowWith(keysTable(wrapper), 'second').findComponent({ name: 'FrChip' }).props('color')).toBe('warning');
            expect(rowWith(keysTable(wrapper), 'third').findAll('.fr-chip')).toHaveLength(0);
        });

        it('says that logins fail once the current key has expired', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys', listedKeys: currentExpiring('2026-12-01T19:00:00.000Z') });

            expect(alertOf(wrapper).props()).toMatchObject({
                color: 'danger',
                title: 'The current key has expired',
                text: "second expired on Dec 1, 2026, 2:00 PM. Logins to Feral fail until a key that hasn't expired is made current.",
            });
        });

        it('refuses an expiration that has passed when generating a key', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });
            await click(buttonLabelled(keysTable(wrapper), 'Generate'));
            const expirationField = wrapper.findAllComponents({ name: 'FrTextField' })
                .find(field => field.props('label') === 'Expiration Date');

            expect(expirationField.props('rules').map(rule => rule('2026-12-21T10:30'))).toEqual(['Must be later than now']);
            expect(expirationField.props('rules').map(rule => rule('2026-12-21T10:31'))).toEqual([true]);
        });

        it('says so when the application has no keys listed', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys', listedKeys: [keys[3]] });

            expect(tableRows(keysTable(wrapper))).toEqual([['No keys yet']]);
        });

        it('offers nothing to do with the current key, which signs', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

            expect(rowWith(keysTable(wrapper), 'second').findAll('button')).toHaveLength(0);
        });

        it('keeps the previous key from being deleted, and says why', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

            expect(actionOf(wrapper, 'first', 'Delete first').attributes('disabled')).toBeDefined();
            expect(tooltipOf(wrapper, 'first', 'Delete first')).toBe('Verifies tokens signed before the rotation until Dec 21, 2026, 11:00 AM');
            expect(actionOf(wrapper, 'first', 'Make first current').attributes('disabled')).toBeUndefined();
        });

        // The service lets it go once nothing it signed can still be live
        it('shows the previous key as unused once its hour is up, and lets it be deleted', async () => {
            const { wrapper } = await mountDetails('app-1', {
                tab: 'keys', state: { applications: [{ ...rotated, keyRotatedAt: '2026-12-21T14:30:45.000Z' }, neverRotated] },
            });

            expect(rowWith(keysTable(wrapper), 'first').findAll('td')[3].text()).toBe('');
            expect(actionOf(wrapper, 'first', 'Delete first').attributes('disabled')).toBeUndefined();
            expect(tooltipOf(wrapper, 'first', 'Delete first')).toBe('Delete');
        });

        it('lets a key that is in no use be made current or deleted', async () => {
            const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

            expect(actionOf(wrapper, 'third', 'Make third current').attributes('disabled')).toBeUndefined();
            expect(actionOf(wrapper, 'third', 'Delete third').attributes('disabled')).toBeUndefined();
            expect(tooltipOf(wrapper, 'third', 'Delete third')).toBe('Delete');
        });

        describe('generating one', () => {
            async function openGenerate(wrapper) {
                await click(buttonLabelled(keysTable(wrapper), 'Generate'));
                return dialogTitled('Generate Key');
            }

            it("offers an EdDSA key named after the application, numbered on from its keys, that expires two years on", async () => {
                const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

                const dialog = await openGenerate(wrapper);

                expect(inputLabelled(dialog, 'Key Name').element.value).toBe('Feral 4');
                expect(['EdDSA', 'RS256'].map(algorithm => buttonLabelled(dialog, algorithm).attributes('aria-pressed')))
                    .toEqual(['true', 'false']);
                expect(inputLabelled(dialog, 'Expiration Date').element.value).toBe('2028-12-21T10:30');
            });

            it("generates the application's key as chosen, closes and reloads the keys", async () => {
                const { wrapper, keysStore } = await mountDetails('app-1', { tab: 'keys' });
                keysStore.generateKey.mockResolvedValue(true);
                const dialog = await openGenerate(wrapper);
                await inputLabelled(dialog, 'Key Name').setValue('signing');
                await click(buttonLabelled(dialog, 'RS256'));
                await inputLabelled(dialog, 'Expiration Date').setValue('2030-06-01T10:00');
                await flushPromises();

                await click(buttonLabelled(dialog, 'Generate'));

                expect(keysStore.generateKey).toHaveBeenCalledWith('app-1',
                    { keyName: 'signing', algorithm: 'RS256', expiration: '2030-06-01T10:00' });
                expect(keysStore.fetchKeys).toHaveBeenCalledTimes(2);
                expect(findDialog('Generate Key')).toBeUndefined();
            });

            it('keeps the dialog open, with what was chosen, when generating fails', async () => {
                const { wrapper, keysStore } = await mountDetails('app-1', { tab: 'keys' });
                keysStore.generateKey.mockResolvedValue(false);
                const dialog = await openGenerate(wrapper);
                await inputLabelled(dialog, 'Key Name').setValue('signing');
                await flushPromises();

                await click(buttonLabelled(dialog, 'Generate'));

                expect(inputLabelled(dialogTitled('Generate Key'), 'Key Name').element.value).toBe('signing');
                expect(keysStore.fetchKeys).toHaveBeenCalledTimes(1);
            });

            it('keeps Generate disabled while the name is empty', async () => {
                const { wrapper, keysStore } = await mountDetails('app-1', { tab: 'keys' });
                const dialog = await openGenerate(wrapper);

                await inputLabelled(dialog, 'Key Name').setValue('');
                await flushPromises();
                expect(buttonLabelled(dialog, 'Generate').attributes('disabled')).toBeDefined();
                await click(buttonLabelled(dialog, 'Generate'));

                expect(keysStore.generateKey).not.toHaveBeenCalled();
            });

            it('generates nothing when cancelled', async () => {
                const { wrapper, keysStore } = await mountDetails('app-1', { tab: 'keys' });
                const dialog = await openGenerate(wrapper);

                await click(buttonLabelled(dialog, 'Cancel'));

                expect(keysStore.generateKey).not.toHaveBeenCalled();
                expect(findDialog('Generate Key')).toBeUndefined();
            });
        });

        describe('making one current', () => {
            it('says which key keeps verifying and which stops, and once confirmed, rotates to the key and reloads', async () => {
                const { wrapper, applicationsStore } = await mountDetails('app-1', { tab: 'keys' });
                await click(actionOf(wrapper, 'third', 'Make third current'));
                const dialog = dialogTitled('Make Current');
                expect(dialog.text()).toContain("Sign Feral's tokens with third from now on? "
                    + 'Tokens signed with second keep verifying for an hour. Tokens signed with first stop verifying now.');

                await click(buttonLabelled(dialog, 'Make current'));

                expect(applicationsStore.rotateAuthenticationKey).toHaveBeenCalledWith('app-1', expect.objectContaining({ keyId: 'key-3' }));
                expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
            });

            // Rotating back: the previous key changes places with the current one, and none stops
            it('says no key stops verifying when the previous key is made current', async () => {
                const { wrapper } = await mountDetails('app-1', { tab: 'keys' });

                await click(actionOf(wrapper, 'first', 'Make first current'));

                expect(dialogTitled('Make Current').text()).toContain(
                    "Sign Feral's tokens with first from now on? Tokens signed with second keep verifying for an hour.");
                expect(dialogTitled('Make Current').text()).not.toContain('stop verifying');
            });

            // Nothing it signed still verifies
            it('says nothing of the previous key once its hour is up', async () => {
                const { wrapper } = await mountDetails('app-1', {
                    tab: 'keys', state: { applications: [{ ...rotated, keyRotatedAt: '2026-12-21T14:30:00.000Z' }, neverRotated] },
                });

                await click(actionOf(wrapper, 'third', 'Make third current'));

                expect(dialogTitled('Make Current').text()).toContain(
                    "Sign Feral's tokens with third from now on? Tokens signed with second keep verifying for an hour.");
                expect(dialogTitled('Make Current').text()).not.toContain('stop verifying');
            });

            it('makes nothing current when cancelled', async () => {
                const { wrapper, applicationsStore } = await mountDetails('app-1', { tab: 'keys' });
                await click(actionOf(wrapper, 'third', 'Make third current'));

                await click(buttonLabelled(dialogTitled('Make Current'), 'Cancel'));

                expect(applicationsStore.rotateAuthenticationKey).not.toHaveBeenCalled();
                expect(findDialog('Make Current')).toBeUndefined();
            });
        });

        describe('deleting one', () => {
            it('deletes the key once confirmed, then reloads the keys', async () => {
                const { wrapper, keysStore } = await mountDetails('app-1', { tab: 'keys' });
                keysStore.deleteKey.mockResolvedValue(true);
                await click(actionOf(wrapper, 'third', 'Delete third'));
                const dialog = dialogTitled('Delete Key');
                expect(dialog.text()).toContain('Delete the key third? This cannot be undone.');

                await click(buttonLabelled(dialog, 'Delete'));

                expect(keysStore.deleteKey).toHaveBeenCalledWith(expect.objectContaining({ keyId: 'key-3' }));
                expect(keysStore.fetchKeys).toHaveBeenCalledTimes(2);
            });

            it('deletes nothing when cancelled', async () => {
                const { wrapper, keysStore } = await mountDetails('app-1', { tab: 'keys' });
                await click(actionOf(wrapper, 'third', 'Delete third'));

                await click(buttonLabelled(dialogTitled('Delete Key'), 'Cancel'));

                expect(keysStore.deleteKey).not.toHaveBeenCalled();
                expect(findDialog('Delete Key')).toBeUndefined();
            });
        });
    });

    describe('users', () => {
        // It has no heading, the tab naming it, so by the name it gives assistive tech
        const usersTable = wrapper => wrapper.findAllComponents({ name: 'FrDataTable' })
            .find(each => each.props('label') === 'Users');
        // The username cell carries a Suspended chip too, so rows are found by name
        const removeButton = (wrapper, name, username) => rowWith(usersTable(wrapper), name).find(`[aria-label="Remove ${username}"]`);
        const removeTooltip = (wrapper, name, username) => rowWith(usersTable(wrapper), name)
            .findAllComponents({ name: 'FrTooltip' })
            .find(tooltip => tooltip.find(`[aria-label="Remove ${username}"]`).exists())
            .props('text');
        const addAutocomplete = wrapper => wrapper.findAllComponents({ name: 'FrAutocomplete' })
            .find(each => each.props('label') === 'Add a user');

        it('lists who has the application, with their names, roles and any suspension', async () => {
            const { wrapper } = await mountDetails('app-2', {
                tab: 'users', applicationUsers: [withAccess(alice, [admin, usersRead]), withAccess(bob, [], true)],
            });

            expect(tableHeaders(usersTable(wrapper))).toEqual(['Username', 'Name', 'Roles', 'Actions']);
            expect(tableRows(usersTable(wrapper))).toEqual([
                ['alice', 'Alice Smith', 'adminusers_read', ''],
                ['bobSuspended', 'Bob Jones', '', ''],
            ]);
            expect(rowWith(usersTable(wrapper), 'Bob Jones').findAll('.fr-chip').map(chip => chip.text())).toEqual(['Suspended']);
            expect(rowWith(usersTable(wrapper), 'Alice Smith').findAll('.fr-chip').map(chip => chip.text()))
                .toEqual(['admin', 'users_read']);
        });

        it("shows a user's first three roles, and how many more, with the rest in a tooltip", async () => {
            const roles = ['a', 'b', 'c', 'd'].map((name, i) => ({ roleId: `role-${name}`, name, description: `Role ${i}` }));
            const { wrapper } = await mountDetails('app-2', { tab: 'users', applicationUsers: [withAccess(alice, roles)] });
            const row = rowWith(usersTable(wrapper), 'Alice Smith');

            expect(row.findAll('.fr-chip').map(chip => chip.text())).toEqual(['a', 'b', 'c', '+1 more']);
            expect(row.findAllComponents({ name: 'FrTooltip' })[0].props('text')).toBe('d');
        });

        it('says so when no one has the application, and when no one matches the search', async () => {
            const { wrapper } = await mountDetails('app-2', { tab: 'users' });
            expect(usersTable(wrapper).text()).toContain('No one has access yet');

            const { wrapper: searched } = await mountDetails('app-2', { tab: 'users', applicationUsers: [withAccess(alice)] });
            await typeInto(searched, 'Search users', 'zed');
            expect(usersTable(searched).props('search')).toBe('zed');
            expect(usersTable(searched).text()).toContain('No user matches');
        });

        it('searches by name as well as username', async () => {
            const { wrapper } = await mountDetails('app-2', {
                tab: 'users', applicationUsers: [withAccess(alice), withAccess(bob)],
            });

            await typeInto(wrapper, 'Search users', 'Jones');

            expect(tableRows(usersTable(wrapper)).map(row => row[0])).toEqual(['bob']);
        });

        it('offers to add only the users without access, with their names', async () => {
            const { wrapper } = await mountDetails('app-2', { tab: 'users', applicationUsers: [withAccess(alice)] });

            expect(addAutocomplete(wrapper).props('options').map(user => [user.username, user.name]))
                .toEqual([['bob', 'Bob Jones'], ['carol', 'Carol Reyes']]);
        });

        it('adds the chosen user, with the authentication service to grant too, and clears the choice', async () => {
            const { wrapper, applicationUsersStore } = await mountDetails('app-2', { tab: 'users' });
            applicationUsersStore.addUser.mockResolvedValue(true);
            const add = buttonLabelled(wrapper, 'Add');
            expect(add.attributes('disabled')).toBeDefined();

            addAutocomplete(wrapper).vm.$emit('update:modelValue', { ...bob, name: 'Bob Jones' });
            await flushPromises();
            await click(add);

            expect(applicationUsersStore.addUser).toHaveBeenCalledWith(
                { ...bob, name: 'Bob Jones' },
                expect.objectContaining({ applicationId: 'app-2' }),
                expect.objectContaining({ applicationId: 'app-1' }),
            );
            expect(addAutocomplete(wrapper).props('modelValue')).toBeNull();
        });

        it('keeps the choice when adding fails', async () => {
            const { wrapper, applicationUsersStore } = await mountDetails('app-2', { tab: 'users' });
            applicationUsersStore.addUser.mockResolvedValue(false);
            addAutocomplete(wrapper).vm.$emit('update:modelValue', { ...bob, name: 'Bob Jones' });
            await flushPromises();

            await click(buttonLabelled(wrapper, 'Add'));

            expect(addAutocomplete(wrapper).props('modelValue')).toEqual({ ...bob, name: 'Bob Jones' });
        });

        it('removes a user once confirmed, saying what they lose', async () => {
            const { wrapper, applicationUsersStore } = await mountDetails('app-2', {
                tab: 'users', applicationUsers: [withAccess(alice), withAccess(bob)],
            });
            applicationUsersStore.removeUser.mockResolvedValue(true);
            await click(removeButton(wrapper, 'Bob Jones', 'bob'));
            const dialog = dialogTitled('Remove access');
            expect(dialog.text()).toContain('bob loses access to Harvest, and every role in it. Their sessions there end now.');

            await click(buttonLabelled(dialog, 'Remove access'));

            expect(applicationUsersStore.removeUser).toHaveBeenCalledWith(
                expect.objectContaining({ userId: 'user-2' }), expect.objectContaining({ applicationId: 'app-2' }));
        });

        it('removes no one when the removal is cancelled', async () => {
            const { wrapper, applicationUsersStore } = await mountDetails('app-2', {
                tab: 'users', applicationUsers: [withAccess(bob)],
            });
            await click(removeButton(wrapper, 'Bob Jones', 'bob'));

            await click(buttonLabelled(dialogTitled('Remove access'), 'Cancel'));

            expect(applicationUsersStore.removeUser).not.toHaveBeenCalled();
            expect(findDialog('Remove access')).toBeUndefined();
        });

        it("opens the user's Authorization page to change their roles", async () => {
            const { wrapper, router } = await mountDetails('app-2', { tab: 'users', applicationUsers: [withAccess(bob)] });

            await click(rowWith(usersTable(wrapper), 'Bob Jones').find('[aria-label="Change roles of bob"]'));

            await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/admin/authorization/user-2'));
        });

        describe("on the authentication service's own tab", () => {
            it("keeps an admin from removing their own access, and says why", async () => {
                const { wrapper } = await mountDetails('app-1', {
                    tab: 'users', actorId: 'user-1', applicationUsers: [withAccess(alice, [admin]), withAccess(bob, [admin])],
                });

                expect(removeButton(wrapper, 'Alice Smith', 'alice').attributes('disabled')).toBeDefined();
                expect(removeTooltip(wrapper, 'Alice Smith', 'alice')).toBe("You can't remove your own access to this service");
                expect(removeButton(wrapper, 'Bob Jones', 'bob').attributes('disabled')).toBeUndefined();
                expect(removeTooltip(wrapper, 'Bob Jones', 'bob')).toBe('Remove');
            });

            it('keeps the last admin who is not suspended, and says why', async () => {
                const { wrapper } = await mountDetails('app-1', {
                    tab: 'users',
                    applicationUsers: [withAccess(alice, [admin]), withAccess(bob, [admin], true), withAccess(carol, [usersRead])],
                });

                expect(removeButton(wrapper, 'Alice Smith', 'alice').attributes('disabled')).toBeDefined();
                expect(removeTooltip(wrapper, 'Alice Smith', 'alice')).toBe("The last admin can't lose access to this service");
                // The suspended admin may go: alice is left
                expect(removeButton(wrapper, 'Bob Jones', 'bob').attributes('disabled')).toBeUndefined();
                expect(removeButton(wrapper, 'Carol Reyes', 'carol').attributes('disabled')).toBeUndefined();
            });

            it('lets either of two admins who are not suspended go', async () => {
                const { wrapper } = await mountDetails('app-1', {
                    tab: 'users', applicationUsers: [withAccess(alice, [admin]), withAccess(bob, [admin])],
                });

                expect(removeButton(wrapper, 'Alice Smith', 'alice').attributes('disabled')).toBeUndefined();
                expect(removeButton(wrapper, 'Bob Jones', 'bob').attributes('disabled')).toBeUndefined();
            });
        });

        it("keeps no one on another application's tab, whatever their roles", async () => {
            const { wrapper } = await mountDetails('app-2', {
                tab: 'users', actorId: 'user-1', applicationUsers: [withAccess(alice, [admin])],
            });

            expect(removeButton(wrapper, 'Alice Smith', 'alice').attributes('disabled')).toBeUndefined();
        });
    });
});
