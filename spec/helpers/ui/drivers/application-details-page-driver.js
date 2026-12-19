import {
    expectCount, expectDisabled, expectEnabled, expectMessageShown, expectText, expectUrl, expectValue, expectVisible,
} from './assertions';
import { createDataTable } from './data-table';
import { messageSaying } from './messages';
import { chooseKey, selectField } from './select';
import { urlOf } from './urls';

/**
 * An application's details page, as Playwright sees it. Its path holds the
 * application's id, so it's reached from the applications page, not opened.
 * Under the details, its roles are a table whose rows are found by name.
 */
export function createApplicationDetailsPageDriver(page) {
    const main = page.getByRole('main');
    const heading = main.getByRole('heading', { name: 'Application Details' });
    // By its accessible name, which leaves out a required field's hidden "*"
    const field = label => main.getByRole('textbox', { name: label, exact: true });
    const saveButton = main.getByRole('button', { name: 'Save' });
    // The message under the field labelled `label`: the field names it in aria-describedby
    const messageUnder = async (label, message) => {
        const ids = (await field(label).getAttribute('aria-describedby')).split(' ');
        return page.locator(ids.map(id => `[id="${id}"]`).join(', ')).filter({ hasText: message });
    };

    // A key's row: its label, the key's name as a link to its page, and any Expired chip
    const keyRow = label => main.getByRole('group', { name: label, exact: true });
    const keyLink = (label, keyName) => keyRow(label).getByRole('link', { name: keyName, exact: true });
    const rowOfKey = keyName => main.getByRole('group')
        .filter({ has: page.getByRole('link', { name: keyName, exact: true }) });
    const expiredChipOf = keyName => rowOfKey(keyName).getByText('Expired', { exact: true });

    const roles = createDataTable(page);
    const addRoleButton = main.getByRole('button', { name: 'Add', exact: true });

    // Dialogs open outside main
    const rotateDialog = page.getByRole('dialog').filter({ hasText: 'Choose New Key' });
    const roleDialog = page.getByRole('dialog').filter({ hasText: /Add Role|Edit Role/ });
    const roleSaveButton = roleDialog.getByRole('button', { name: 'Save' });
    const roleNameField = roleDialog.getByRole('textbox', { name: 'Name', exact: true });
    const deleteRoleDialog = page.getByRole('dialog').filter({ hasText: 'Delete Role' });

    async function fillRole({ name, description }) {
        await roleNameField.fill(name);
        await roleDialog.getByRole('textbox', { name: 'Description', exact: true }).fill(description);
    }
    const rotateSaveButton = rotateDialog.getByRole('button', { name: 'Save' });

    const openRotateDialog = () => main.getByRole('button', { name: 'Rotate Key' }).click();
    const chooseNewKey = key => chooseKey(page, selectField(page, rotateDialog, 'Key'), key);

    return {
        /** Each key by its name, as a link; the Previous Key row shows only after a rotation. */
        async showsApplication({ applicationName, applicationUrl }, key, previousKey) {
            const what = `showing the details of ${applicationName}`;

            await expectUrl(page, new RegExp(`^${urlOf('admin/applications/')}[0-9a-f-]{36}$`), what);
            await expectVisible(heading, what);
            await expectValue(field('Application Name'), applicationName, what);
            await expectValue(field('Application Landing Page'), applicationUrl, what);
            await expectVisible(keyLink('Key', key.keyName), what);
            if (previousKey === undefined) {
                await expectCount(keyRow('Previous Key'), 0, what);
            } else {
                await expectVisible(keyLink('Previous Key', previousKey.keyName), what);
            }
        },

        async openKey({ keyName }) {
            await rowOfKey(keyName).getByRole('link', { name: keyName, exact: true }).click();
        },

        async marksTheKeyExpired({ keyName }) {
            await expectVisible(expiredChipOf(keyName), `marking the key ${keyName} expired`);
        },

        async doesNotMarkTheKeyExpired({ keyName }) {
            const what = `leaving the key ${keyName} unmarked, as it hasn't expired`;

            await expectVisible(rowOfKey(keyName), what);
            await expectCount(expiredChipOf(keyName), 0, what);
        },

        async rotateKey(key) {
            await openRotateDialog();
            await chooseNewKey(key);
            await rotateSaveButton.click();
        },

        openRotateDialog,

        chooseNewKey,

        async cannotRotateWithoutAKey() {
            const what = 'rotating to no key';

            await expectVisible(rotateDialog, what);
            await expectDisabled(rotateSaveButton, what);
        },

        async canRotate({ keyName }) {
            await expectEnabled(rotateSaveButton, `rotating to ${keyName}`);
        },

        async addRole(role) {
            await addRoleButton.click();
            await fillRole(role);
            await roleSaveButton.click();
        },

        async openAddRoleDialog() {
            await addRoleButton.click();
        },

        /** In the open Add Role dialog: typed, not saved. */
        fillRole,

        async cannotSaveAnEmptyRole() {
            const what = 'saving a role from an empty form';

            await expectValue(roleNameField, '', what);
            await expectDisabled(roleSaveButton, what);
        },

        /** The name field says what a role name may be, and Save is disabled. */
        async refusesTheRoleName(name) {
            const what = `naming a role ${name}`;

            await expectVisible(
                roleDialog.getByText('Lower case letters, digits and underscores, starting with a letter'), what);
            await expectDisabled(roleSaveButton, what);
        },

        async listsRole({ name, description }) {
            const what = `listing the role ${name}`;

            await roles.showRow(name, what);
            await expectText(roles.detailsIn(name), [name, description], what);
        },

        /** The role is still listed, once. */
        async saysTheRoleNameIsTaken({ name }) {
            const what = `adding the role ${name} a second time`;

            await expectMessageShown(messageSaying(page,
                `Couldn't add the role ${name}: the application has a role of that name already, or this is the admin role`), what);
            await expectCount(roles.row(name), 1, what);
        },

        async changeRoleDescription({ name }, description) {
            await roles.showRow(name, `editing the role ${name}`);
            await roles.action(name, `Edit ${name}`).click();
            await roleDialog.getByRole('textbox', { name: 'Description', exact: true }).fill(description);
            await roleSaveButton.click();
        },

        async savesTheRoleDescription({ name }, description) {
            const what = `changing the description of ${name}`;

            await expectMessageShown(messageSaying(page, `Role ${name} saved`), what);
            await expectText(roles.detailsIn(name), [name, description], what);
        },

        async deleteRole({ name }, applicationName) {
            await roles.showRow(name, `deleting the role ${name}`);
            await roles.action(name, `Delete ${name}`).click();
            await expectText(deleteRoleDialog.getByText(/^Delete the role/),
                `Delete the role ${name}? Everyone who holds it loses it, and their sessions in ${applicationName} `
                + 'end now. This cannot be undone.', `confirming the deletion of ${name}`);
            await deleteRoleDialog.getByRole('button', { name: 'Delete' }).click();
        },

        /** After `deleteRole`: the row was there, so waiting for it to go is safe. */
        async noLongerListsRole({ name }) {
            await expectCount(roles.row(name), 0, `deleting the role ${name}`);
        },

        /** This service's admin role: delete is disabled, and the Edit dialog shows its name as text. */
        async protectsTheAdminRole() {
            const what = "keeping this service's admin role";

            await roles.showRow('admin', what);
            await expectDisabled(roles.action('admin', 'Delete admin'), what);
            await roles.action('admin', 'Edit admin').click();
            await expectText(roleDialog.getByRole('group', { name: 'Name', exact: true }), 'admin', what);
            await expectCount(roleNameField, 0, what);
        },

        async changeName(applicationName) {
            await field('Application Name').fill(applicationName);
        },

        async save() {
            await saveButton.click();
        },

        async cannotSaveAnEmptyName() {
            const what = 'saving an empty application name';

            await expectVisible(await messageUnder('Application Name', 'This field is required'), what);
            await expectDisabled(saveButton, what);
        },

        /**
         * The page says so, then shows the name as reloaded from the service.
         * Save is enabled until the reload, so it being disabled is the sign
         * the field now shows the saved name, not the typed one.
         */
        async savesTheName({ applicationName }, newName) {
            const what = `renaming ${applicationName} to ${newName}`;

            await expectMessageShown(messageSaying(page, `Application ${newName} saved`), what);
            await expectDisabled(saveButton, what);
            await expectValue(field('Application Name'), newName, what);
        },
    };
}
