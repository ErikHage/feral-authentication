import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled, fieldLabelled, fieldLabels, inputLabelled, typeInto } from '../../../helpers/fields';
import { dialogTitled, findDialog } from '../../../helpers/dialogs';
import { chipsOf, detailOf, detailsOf, groupOf } from '../../../helpers/details';
import { rowWith, tableHeaders, tableRows } from '../../../helpers/tables';
import { routerAt } from '../../../helpers/routers';
import ApplicationDetails from '@/views/admin/ApplicationDetails.vue';
import { useApplicationsStore, useKeysStore, useRolesStore } from '@/store';

const keys = [
    { keyId: 'key-1', keyName: 'first', algorithm: 'RS256', expiration: '2020-01-01T00:00:00.000Z' },
    { keyId: 'key-2', keyName: 'second', algorithm: 'EdDSA', expiration: '2999-01-01T00:00:00.000Z' },
    { keyId: 'key-3', keyName: 'third', algorithm: 'RS256', expiration: '2999-01-01T00:00:00.000Z' },
];
const rotated = {
    applicationId: 'app-1', applicationName: 'Feral', applicationUrl: 'https://feral.test',
    redirectUri: null, keyPairId: 'key-2', previousKeyPairId: 'key-1', isAuthenticationService: true,
};
const neverRotated = {
    applicationId: 'app-2', applicationName: 'Harvest', applicationUrl: 'https://harvest.test',
    redirectUri: 'https://harvest.test/callback', keyPairId: 'key-1', previousKeyPairId: null,
    isAuthenticationService: false,
};
const admin = { roleId: 'role-1', applicationId: 'app-1', name: 'admin', description: 'Administers this service' };
const usersRead = { roleId: 'role-2', applicationId: 'app-1', name: 'users_read', description: 'Reads users' };

async function mountDetails(applicationId = 'app-1', { state = {}, listedKeys = keys } = {}) {
    // Copies, so a test that changes a stored application can't change the next one's
    const pinia = createTestingPinia({
        initialState: {
            application: { applications: [{ ...rotated }, { ...neverRotated }], ...state },
            key: { availableKeys: listedKeys },
            role: { roles: [admin, usersRead] },
        },
    });
    const applicationsStore = useApplicationsStore(pinia);
    applicationsStore.selectApplication.mockImplementation(async id => {
        applicationsStore.selectedApplication = {
            applicationDetails: applicationsStore.applications.find(app => app.applicationId === id),
        };
    });

    const wrapper = mountWithPlugins(ApplicationDetails, {
        attachTo: document.body,
        global: { plugins: [pinia, await routerAt('/admin/applications/:id', `/admin/applications/${applicationId}`)] },
    });
    await flushPromises();

    return { wrapper, applicationsStore, keysStore: useKeysStore(pinia), rolesStore: useRolesStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

describe('ApplicationDetails', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("loads the keys and applications, then selects the one in the url and loads its roles", async () => {
        const { applicationsStore, keysStore, rolesStore } = await mountDetails('app-2');

        expect(keysStore.fetchKeys).toHaveBeenCalledTimes(1);
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
        expect(applicationsStore.selectApplication).toHaveBeenCalledWith('app-2');
        expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledWith('app-2');
    });

    it('loads no roles for an unknown application', async () => {
        const { rolesStore } = await mountDetails('app-9');

        expect(rolesStore.fetchRolesOfApplication).not.toHaveBeenCalled();
    });

    it('shows its id as text, and its name, landing page and redirect URI as fields to edit', async () => {
        const { wrapper } = await mountDetails('app-2');

        expect(detailOf(wrapper, 'Application Id')).toBe('app-2');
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

    describe('its keys', () => {
        // The key labelled `label` is its name, linked to its page, and any chip
        const linkOf = (wrapper, label) => groupOf(wrapper, label).find('a');

        it('names the current and previous keys, each linked to its page', async () => {
            const { wrapper } = await mountDetails();

            const keyLinks = ['Key', 'Previous Key'].map(label => [
                label, detailOf(wrapper, label), linkOf(wrapper, label).text(), linkOf(wrapper, label).attributes('href'),
            ]);
            expect(keyLinks).toEqual([
                ['Key', 'second', 'second', '/admin/keys/key-2'],
                ['Previous Key', 'first', 'first', '/admin/keys/key-1'],
            ]);
        });

        // The key page has those now
        it("shows no key's id or algorithm, nor a field for a key", async () => {
            const { wrapper } = await mountDetails();

            expect(fieldLabels(wrapper)).toEqual(['Application Name', 'Application Landing Page', 'Redirect URI']);
            expect(wrapper.text()).not.toContain('EdDSA');
        });

        it('shows no previous key for an application never rotated', async () => {
            const { wrapper } = await mountDetails('app-2');

            expect(detailsOf(wrapper).map(([label]) => label)).toEqual(['Application Id', 'Key']);
        });

        it('marks an expired key as expired, and no other', async () => {
            const { wrapper } = await mountDetails();

            expect(chipsOf(wrapper, 'Previous Key')).toEqual(['Expired']);
            expect(groupOf(wrapper, 'Previous Key').findComponent({ name: 'FrChip' }).props('color')).toBe('danger');
            expect(chipsOf(wrapper, 'Key')).toEqual([]);
        });

        it("shows by its id, with no link, a key the keys don't list", async () => {
            const { wrapper } = await mountDetails('app-1', { listedKeys: [keys[1]] });

            expect(detailOf(wrapper, 'Previous Key')).toBe('key-1');
            expect(linkOf(wrapper, 'Previous Key').exists()).toBe(false);
        });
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

    describe('roles', () => {
        async function openAddRole(wrapper) {
            await click(buttonLabelled(wrapper, 'Add'));
            return dialogTitled('Add Role');
        }

        it("lists the application's roles", async () => {
            const { wrapper } = await mountDetails();

            expect(tableHeaders(wrapper)).toEqual(['Name', 'Description', 'Actions']);
            expect(tableRows(wrapper)).toEqual([
                ['admin', 'Administers this service', ''],
                ['users_read', 'Reads users', ''],
            ]);
        });

        it("shows why the roles couldn't be loaded", async () => {
            const { wrapper } = await mountDetails('app-1', {});
            useRolesStore().rolesLoadError = "Couldn't load the roles: the service failed (500)";
            await flushPromises();

            expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the roles: the service failed (500)");
        });

        it('adds a role to the application, closes and reloads the roles', async () => {
            const { wrapper, rolesStore } = await mountDetails();
            rolesStore.addRole.mockResolvedValue(true);
            const dialog = await openAddRole(wrapper);
            await inputLabelled(dialog, 'Name').setValue('users_write');
            await inputLabelled(dialog, 'Description').setValue('Changes users');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(rolesStore.addRole).toHaveBeenCalledWith('app-1', { roleId: null, name: 'users_write', description: 'Changes users' });
            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(2);
            expect(findDialog('Add Role')).toBeUndefined();
        });

        it('keeps the dialog open, with what was typed, when the add fails', async () => {
            const { wrapper, rolesStore } = await mountDetails();
            rolesStore.addRole.mockResolvedValue(false);
            const dialog = await openAddRole(wrapper);
            await inputLabelled(dialog, 'Name').setValue('users_write');
            await inputLabelled(dialog, 'Description').setValue('Changes users');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(1);
            expect(inputLabelled(dialogTitled('Add Role'), 'Name').element.value).toBe('users_write');
        });

        // Tokens carry the name, and applications compare it in code
        it.each(['Users', 'users-read', '1users', 'users read'])(
            'refuses the name %j, saying what a name may be', async name => {
                const { wrapper, rolesStore } = await mountDetails();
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
            const { wrapper, rolesStore } = await mountDetails();
            rolesStore.updateRole.mockResolvedValue(true);
            await click(rowWith(wrapper, 'users_read').find('[aria-label="Edit users_read"]'));
            const dialog = dialogTitled('Edit Role');
            expect(inputLabelled(dialog, 'Name').element.value).toBe('users_read');
            await inputLabelled(dialog, 'Name').setValue('users_list');
            await flushPromises();

            await click(buttonLabelled(dialog, 'Save'));

            expect(rolesStore.updateRole).toHaveBeenCalledWith({ roleId: 'role-2', name: 'users_list', description: 'Reads users' });
            expect(findDialog('Edit Role')).toBeUndefined();
        });

        it("keeps this service's admin role from being renamed or deleted", async () => {
            const { wrapper } = await mountDetails();

            expect(rowWith(wrapper, 'admin').find('[aria-label="Delete admin"]').attributes('disabled')).toBeDefined();
            await click(rowWith(wrapper, 'admin').find('[aria-label="Edit admin"]'));
            const dialog = dialogTitled('Edit Role');
            expect(detailOf(dialog, 'Name')).toBe('admin');
            expect(() => fieldLabelled(dialog, 'Name')).toThrow('no field labelled "Name"');
            const description = dialog.find(`[id="${groupOf(dialog, 'Name').attributes('aria-describedby')}"]`);
            expect(description.text()).toBe('Every admin page needs this role, by this name');
        });

        it("lets another application's admin role be renamed and deleted", async () => {
            const { wrapper } = await mountDetails('app-2');

            expect(rowWith(wrapper, 'admin').find('[aria-label="Delete admin"]').attributes('disabled')).toBeUndefined();
            await click(rowWith(wrapper, 'admin').find('[aria-label="Edit admin"]'));
            expect(inputLabelled(dialogTitled('Edit Role'), 'Name').element.disabled).toBe(false);
        });

        it('deletes a role once confirmed, then reloads the roles', async () => {
            const { wrapper, rolesStore } = await mountDetails();
            rolesStore.deleteRole.mockResolvedValue(true);
            await click(rowWith(wrapper, 'users_read').find('[aria-label="Delete users_read"]'));
            const dialog = dialogTitled('Delete Role');
            expect(dialog.text()).toContain('their sessions in Feral end now');

            await click(buttonLabelled(dialog, 'Delete'));

            expect(rolesStore.deleteRole).toHaveBeenCalledWith(usersRead);
            expect(rolesStore.fetchRolesOfApplication).toHaveBeenCalledTimes(2);
        });

        it('deletes nothing when cancelled', async () => {
            const { wrapper, rolesStore } = await mountDetails();
            await click(rowWith(wrapper, 'users_read').find('[aria-label="Delete users_read"]'));

            await click(buttonLabelled(dialogTitled('Delete Role'), 'Cancel'));

            expect(rolesStore.deleteRole).not.toHaveBeenCalled();
            expect(findDialog('Delete Role')).toBeUndefined();
        });
    });

    describe('rotating the key', () => {
        it('offers every key but the current one', async () => {
            const { wrapper } = await mountDetails();

            await click(buttonLabelled(wrapper, 'Rotate Key'));

            expect(dialogTitled('Choose New Key').exists()).toBe(true);
            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('options').map(key => key.keyId))
                .toEqual(['key-1', 'key-3']);
        });

        it("describes each key it offers by its algorithm", async () => {
            const { wrapper } = await mountDetails();

            await click(buttonLabelled(wrapper, 'Rotate Key'));

            expect(wrapper.findComponent({ name: 'FrAutocomplete' }).props('optionDescription')).toBe('algorithm');
        });

        it('rotates to the chosen key, closes and reloads', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));
            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');

            await click(buttonLabelled(dialogTitled('Choose New Key'), 'Save'));

            expect(applicationsStore.rotateAuthenticationKey).toHaveBeenCalledWith('app-1', 'key-3');
            expect(applicationsStore.selectApplication).toHaveBeenCalledTimes(2);
            expect(findDialog('Choose New Key')).toBeUndefined();
        });

        it('keeps Save disabled until a key is chosen', async () => {
            const { wrapper } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));
            const save = () => buttonLabelled(dialogTitled('Choose New Key'), 'Save');
            expect(save().attributes('disabled')).toBeDefined();

            await wrapper.findComponent({ name: 'FrAutocomplete' }).setValue('key-3');
            await flushPromises();

            expect(save().attributes('disabled')).toBeUndefined();
        });

        it('rotates nothing when no key is chosen', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));

            await click(buttonLabelled(dialogTitled('Choose New Key'), 'Save'));

            expect(applicationsStore.rotateAuthenticationKey).not.toHaveBeenCalled();
        });

        it('rotates nothing when cancelled', async () => {
            const { wrapper, applicationsStore } = await mountDetails();
            await click(buttonLabelled(wrapper, 'Rotate Key'));

            await click(buttonLabelled(dialogTitled('Choose New Key'), 'Cancel'));

            expect(applicationsStore.rotateAuthenticationKey).not.toHaveBeenCalled();
            expect(findDialog('Choose New Key')).toBeUndefined();
        });
    });
});
