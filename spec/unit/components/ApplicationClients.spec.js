import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../helpers/mount';
import { buttonLabelled } from '../../helpers/fields';
import { dialogTitled, findDialog } from '../../helpers/dialogs';
import { rowWith, tableHeaders, tableRows } from '../../helpers/tables';
import ApplicationClients from '@/components/ApplicationClients.vue';
import { useClientsStore } from '@/store';

const applicationNamed = (applicationId, applicationName) => ({ applicationId, applicationName });
const feral = { ...applicationNamed('app-1', 'Feral'), isAuthenticationService: true };
const harvest = applicationNamed('app-2', 'Harvest');
const chronicle = applicationNamed('app-3', 'Chronicle');
const roleNamed = (roleId, name, description) => ({ roleId, name, description });
const admin = roleNamed('role-1', 'admin', 'Administers this service');
const userReader = roleNamed('role-2', 'user_reader', 'Reads the directory of users');
const auditor = roleNamed('role-3', 'auditor', 'Reads the audit log');
const clientOf = ({ applicationId, applicationName }, roles = []) => ({
    clientId: applicationId, clientName: applicationName, roles,
});

function mountClients(clients = [clientOf(chronicle, [userReader])], roles = [admin, auditor, userReader]) {
    const pinia = createTestingPinia({
        initialState: {
            application: { applications: [feral, harvest, chronicle] }, role: { roles }, client: { clients },
        },
    });
    const wrapper = mountWithPlugins(ApplicationClients, {
        attachTo: document.body, props: { application: feral }, global: { plugins: [pinia] },
    });
    return { wrapper, store: useClientsStore(pinia) };
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

const autocomplete = wrapper => wrapper.findComponent({ name: 'FrAutocomplete' });

async function choose(wrapper, application) {
    autocomplete(wrapper).vm.$emit('update:modelValue', application);
    await flushPromises();
}

async function openRoles(wrapper, name) {
    await click(rowWith(wrapper, name).find(`[aria-label="Change roles of ${name}"]`));
    return dialogTitled(`Roles of ${name}`);
}

const checkboxes = dialog => dialog.findAll('input[type="checkbox"]');

describe('ApplicationClients', () => {
    it('lists each client with its roles', () => {
        const { wrapper } = mountClients([clientOf(chronicle, [auditor, userReader]), clientOf(harvest)]);

        expect(tableHeaders(wrapper)).toEqual(['Name', 'Roles', 'Actions']);
        expect(tableRows(wrapper)).toEqual([['Chronicle', 'auditoruser_reader', ''], ['Harvest', '', '']]);
        expect(rowWith(wrapper, 'Chronicle').findAll('.fr-chip').map(chip => chip.text())).toEqual(['auditor', 'user_reader']);
    });

    it('says so when there are none', () => {
        const { wrapper } = mountClients([]);

        expect(wrapper.text()).toContain('No application can call Feral as itself yet');
    });

    it("offers to add every application but this one and those that are clients", () => {
        const { wrapper } = mountClients();

        expect(autocomplete(wrapper).props('options')).toEqual([harvest]);
    });

    it('adds the application chosen, and clears the choice', async () => {
        const { wrapper, store } = mountClients();
        store.addClient.mockResolvedValue(true);
        expect(buttonLabelled(wrapper, 'Add').attributes('disabled')).toBeDefined();
        await choose(wrapper, harvest);

        await click(buttonLabelled(wrapper, 'Add'));

        expect(store.addClient).toHaveBeenCalledWith('app-1', { clientId: 'app-2', clientName: 'Harvest' });
        expect(autocomplete(wrapper).props('modelValue')).toBeNull();
    });

    it('keeps the choice when adding fails', async () => {
        const { wrapper, store } = mountClients();
        store.addClient.mockResolvedValue(false);
        await choose(wrapper, harvest);

        await click(buttonLabelled(wrapper, 'Add'));

        expect(autocomplete(wrapper).props('modelValue')).toEqual(harvest);
    });

    it('offers every role but admin, each with its description, those held ticked', async () => {
        const { wrapper } = mountClients();

        const dialog = await openRoles(wrapper, 'Chronicle');

        expect(checkboxes(dialog).map(box => box.element.checked)).toEqual([false, true]);
        expect(dialog.text()).toContain('Reads the audit log');
        expect(dialog.text()).toContain('Reads the directory of users');
        expect(dialog.text()).not.toContain('Administers this service');
    });

    it('saves the roles ticked, and closes', async () => {
        const { wrapper, store } = mountClients();
        store.setRolesOfClient.mockResolvedValue(true);
        const dialog = await openRoles(wrapper, 'Chronicle');
        await checkboxes(dialog)[0].setValue(true);
        await checkboxes(dialog)[1].setValue(false);

        await click(buttonLabelled(dialog, 'Save'));

        expect(store.setRolesOfClient).toHaveBeenCalledWith('app-1', clientOf(chronicle, [userReader]), ['role-3']);
        expect(findDialog('Roles of Chronicle')).toBeUndefined();
    });

    it('keeps the dialog open when the save fails', async () => {
        const { wrapper, store } = mountClients();
        store.setRolesOfClient.mockResolvedValue(false);

        await click(buttonLabelled(await openRoles(wrapper, 'Chronicle'), 'Save'));

        expect(findDialog('Roles of Chronicle')).toBeDefined();
    });

    it('forgets the ticks of a dialog that was cancelled', async () => {
        const { wrapper, store } = mountClients();
        const dialog = await openRoles(wrapper, 'Chronicle');
        await checkboxes(dialog)[0].setValue(true);
        await click(buttonLabelled(dialog, 'Cancel'));

        expect(checkboxes(await openRoles(wrapper, 'Chronicle')).map(box => box.element.checked)).toEqual([false, true]);
        expect(store.setRolesOfClient).not.toHaveBeenCalled();
    });

    it('says where to add a role when there is only admin', async () => {
        const { wrapper } = mountClients([clientOf(chronicle)], [admin]);

        expect((await openRoles(wrapper, 'Chronicle')).text())
            .toContain('Feral has no role a client can have. Add one on the Authorization tab.');
    });

    it('removes a client once confirmed, saying what it loses', async () => {
        const { wrapper, store } = mountClients();
        await click(rowWith(wrapper, 'Chronicle').find('[aria-label="Remove Chronicle"]'));
        const dialog = dialogTitled('Remove client');
        expect(dialog.text()).toContain('Chronicle can no longer call Feral as itself, and loses every role in it. '
            + 'Its tokens stop working now.');

        await click(buttonLabelled(dialog, 'Remove client'));

        expect(store.removeClient).toHaveBeenCalledWith('app-1', clientOf(chronicle, [userReader]));
    });

    it('removes nothing when cancelled', async () => {
        const { wrapper, store } = mountClients();
        await click(rowWith(wrapper, 'Chronicle').find('[aria-label="Remove Chronicle"]'));

        await click(buttonLabelled(dialogTitled('Remove client'), 'Cancel'));

        expect(store.removeClient).not.toHaveBeenCalled();
    });
});
