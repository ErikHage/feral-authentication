import {
    expectCount, expectDisabled, expectEnabled, expectMessageShown, expectSelected, expectText, expectUrl, expectValue,
    expectVisible,
} from './assertions';
import { createDataTable } from './data-table';
import { messageSaying } from './messages';
import { chooseKey, chooseOption, selectField } from './select';
import { urlOf } from './urls';

/**
 * An application's details page, as Playwright sees it. Its path holds the
 * application's id, so it's reached from the applications page, not opened.
 * Under the details, its roles and its permissions are tables whose rows
 * are found by name. A permission's name has a colon and a role's can't, so
 * one never finds the other's row.
 *
 * The page has three tabs: Config, with the application and its keys;
 * Authorization, with its roles and permissions; and Users, with who has
 * the application. Each step that starts from the page opens its tab
 * first, as a person would, so a spec needn't.
 *
 * On Users, a row is found by its username, after searching for it: an
 * application such as this service's own can have more users than a page
 * shows.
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
    const permissions = createDataTable(page);
    // Both read Add; each is named for what it adds
    const addRoleButton = main.getByRole('button', { name: 'Add Role', exact: true });
    const addPermissionButton = main.getByRole('button', { name: 'Add Permission', exact: true });
    // A role's permissions are chips, which have no role of their own, so by class
    const permissionChipsOf = roleName => roles.row(roleName).getByRole('cell').nth(2).locator('.fr-chip');

    const userSearch = main.getByRole('textbox', { name: 'Search users', exact: true });
    const userRow = username => main.getByRole('row').filter({ has: page.getByText(username, { exact: true }) });
    const userAction = (username, name) => userRow(username).getByRole('button', { name, exact: true });
    // Chips have no role of their own, so by class: the username's Suspended, and the roles
    const suspendedChipOf = username => userRow(username).getByRole('cell').nth(0).locator('.fr-chip');
    const roleChipsOf = username => userRow(username).getByRole('cell').nth(2).locator('.fr-chip');
    const addUserField = selectField(page, main, 'Add a user');
    const addUserButton = main.getByRole('button', { name: 'Add', exact: true });

    async function searchForUser(username) {
        await userSearch.fill(username);
    }

    // Dialogs open outside main
    const removeUserDialog = page.getByRole('dialog').filter({ hasText: 'Remove access' });
    const rotateDialog = page.getByRole('dialog').filter({ hasText: 'Choose New Key' });
    const roleDialog = page.getByRole('dialog').filter({ hasText: /Add Role|Edit Role/ });
    const roleSaveButton = roleDialog.getByRole('button', { name: 'Save' });
    const roleNameField = roleDialog.getByRole('textbox', { name: 'Name', exact: true });
    const deleteRoleDialog = page.getByRole('dialog').filter({ hasText: 'Delete Role' });
    const rolePermissions = selectField(page, roleDialog, 'Permissions');
    const permissionDialog = page.getByRole('dialog').filter({ hasText: /Add Permission|Edit Permission/ });
    const permissionSaveButton = permissionDialog.getByRole('button', { name: 'Save' });
    const permissionNameField = permissionDialog.getByRole('textbox', { name: 'Name', exact: true });
    const permissionDescriptionField = permissionDialog.getByRole('textbox', { name: 'Description', exact: true });
    const deletePermissionDialog = page.getByRole('dialog').filter({ hasText: 'Delete Permission' });

    async function fillPermission({ name, description }) {
        await permissionNameField.fill(name);
        await permissionDescriptionField.fill(description);
    }

    // An option reads the permission's name, then its description, so finding
    // it is also the check that the select shows the description. A click
    // picks or unpicks it, and the menu stays open for the next, so Escape
    // closes it, and leaves the dialog open
    async function togglePermission({ name, description }) {
        await chooseOption(page, rolePermissions, `${name} ${description}`, { atEnd: true });
        await page.keyboard.press('Escape');
        await expectVisible(roleDialog, `choosing the permission ${name}`);
    }

    async function editRole(name) {
        await roles.showRow(name, `editing the role ${name}`);
        await roles.action(name, `Edit ${name}`).click();
    }

    async function fillRole({ name, description }) {
        await roleNameField.fill(name);
        await roleDialog.getByRole('textbox', { name: 'Description', exact: true }).fill(description);
    }
    const rotateSaveButton = rotateDialog.getByRole('button', { name: 'Save' });

    const openRotateDialog = () => main.getByRole('button', { name: 'Rotate Key' }).click();
    const chooseNewKey = key => chooseKey(page, selectField(page, rotateDialog, 'Key'), key);

    // Opens the tab, unless it is open already: a click on the open one changes nothing
    async function showTab(name) {
        const tab = main.getByRole('tab', { name, exact: true });
        if (await tab.getAttribute('aria-selected') !== 'true') {
            await tab.click();
        }
        await expectSelected(tab, `opening the ${name} tab`);
    }

    const steps = {
        /** Each key by its name, as a link; the Previous Key row shows only after a rotation. */
        async showsApplication({ applicationName, applicationUrl }, key, previousKey) {
            const what = `showing the details of ${applicationName}`;

            await expectUrl(page, new RegExp(`^${urlOf('admin/applications/')}[0-9a-f-]{36}(\\?tab=\\w+)?$`), what);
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

        /** A role just added, so holding no permissions. */
        async listsRole({ name, description }) {
            const what = `listing the role ${name}`;

            await roles.showRow(name, what);
            await expectText(roles.detailsIn(name), [name, description, ''], what);
        },

        /** The role is still listed, once. */
        async saysTheRoleNameIsTaken({ name }) {
            const what = `adding the role ${name} a second time`;

            await expectMessageShown(messageSaying(page,
                `Couldn't add the role ${name}: the application has a role of that name already, or this is the admin role`), what);
            await expectCount(roles.row(name), 1, what);
        },

        async changeRoleDescription({ name }, description) {
            await editRole(name);
            await roleDialog.getByRole('textbox', { name: 'Description', exact: true }).fill(description);
            await roleSaveButton.click();
        },

        async savesTheRoleDescription({ name }, description) {
            const what = `changing the description of ${name}`;

            await expectMessageShown(messageSaying(page, `Role ${name} saved`), what);
            await expectText(roles.detailsIn(name), [name, description, ''], what);
        },

        async addRoleHolding(role, permission) {
            await addRoleButton.click();
            await fillRole(role);
            await togglePermission(permission);
            await roleSaveButton.click();
        },

        async givePermissionToRole({ name }, permission) {
            await editRole(name);
            await togglePermission(permission);
            await roleSaveButton.click();
        },

        /** The Edit Role dialog says whose sessions taking a permission off ends. */
        async takePermissionOffRole({ name }, permission, applicationName) {
            await editRole(name);
            await expectVisible(roleDialog.getByText(
                `Taking a permission off ends the sessions in ${applicationName} of everyone who holds this role`,
                { exact: true }), `taking ${permission.name} off the role ${name}`);
            await togglePermission(permission);
            await roleSaveButton.click();
        },

        /**
         * The role's row shows these permission names, in order: the first
         * three, then "+N more", whose tooltip, on hover, names the rest.
         */
        async roleHolds({ name }, permissionNames) {
            const what = `the role ${name} holding ${permissionNames.join(', ') || 'no permissions'}`;
            const shown = permissionNames.slice(0, 3);
            const more = permissionNames.slice(3);

            await roles.showRow(name, what);
            await expectText(permissionChipsOf(name),
                more.length === 0 ? shown : [...shown, `+${more.length} more`], what);
            if (more.length > 0) {
                // Every row icon has a tooltip too, so this one is found as the chip names it
                const moreChip = permissionChipsOf(name).last();
                await moreChip.hover();
                const tooltip = page.locator(`[id="${await moreChip.getAttribute('aria-describedby')}"]`);
                await expectText(tooltip, more.join(', '), what);
            }
        },

        async addPermission(permission) {
            await addPermissionButton.click();
            await fillPermission(permission);
            await permissionSaveButton.click();
        },

        async openAddPermissionDialog() {
            await addPermissionButton.click();
        },

        /** In the open Add Permission dialog: typed, not saved. */
        fillPermission,

        /** The name field says what a permission name may be, and Save is disabled. */
        async refusesThePermissionName(name) {
            const what = `naming a permission ${name}`;

            await expectVisible(permissionDialog.getByText('An action and a resource, such as read:invoices: '
                + 'each lower case letters, digits and underscores, starting with a letter'), what);
            await expectDisabled(permissionSaveButton, what);
        },

        async listsPermission({ name, description }) {
            const what = `listing the permission ${name}`;

            await permissions.showRow(name, what);
            await expectText(permissions.detailsIn(name), [name, description], what);
        },

        /** The permission is still listed, once. */
        async saysThePermissionNameIsTaken({ name }) {
            const what = `adding the permission ${name} a second time`;

            await expectMessageShown(messageSaying(page,
                `Couldn't add the permission ${name}: the application has a permission of that name already`), what);
            await expectCount(permissions.row(name), 1, what);
        },

        /** The Edit Permission dialog shows the name as text, with no field to change it. */
        async changePermissionDescription({ name }, description) {
            const what = `editing the permission ${name}`;

            await permissions.showRow(name, what);
            await permissions.action(name, `Edit ${name}`).click();
            await expectText(permissionDialog.getByRole('group', { name: 'Name', exact: true }), name, what);
            await expectCount(permissionNameField, 0, what);
            await permissionDescriptionField.fill(description);
            await permissionSaveButton.click();
        },

        async savesThePermissionDescription({ name }, description) {
            const what = `changing the description of ${name}`;

            await expectMessageShown(messageSaying(page, `Permission ${name} saved`), what);
            await expectText(permissions.detailsIn(name), [name, description], what);
        },

        async deletePermission({ name }, applicationName) {
            await permissions.showRow(name, `deleting the permission ${name}`);
            await permissions.action(name, `Delete ${name}`).click();
            await expectText(deletePermissionDialog.getByText(/^Delete the permission/),
                `Delete the permission ${name}? Every role that holds it loses it, and the sessions in `
                + `${applicationName} of everyone who holds those roles end now. This cannot be undone.`,
                `confirming the deletion of ${name}`);
            await deletePermissionDialog.getByRole('button', { name: 'Delete' }).click();
        },

        /** After `deletePermission`: the row was there, so waiting for it to go is safe. */
        async noLongerListsPermission({ name }) {
            await expectCount(permissions.row(name), 0, `deleting the permission ${name}`);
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

    Object.assign(steps, {
        /**
         * Adds the user through Add a user, whose options read the username,
         * then the name, and waits for their row.
         */
        async addUser({ username, firstName, lastName }, applicationName) {
            const what = `adding ${username} to ${applicationName}`;

            await chooseOption(page, addUserField, `${username} ${firstName} ${lastName}`);
            await addUserButton.click();
            await searchForUser(username);
            await expectVisible(userRow(username), what);
        },

        /** The user's row: their roles' names, in order, and the Suspended chip, or none. */
        async listsUser(username, roleNames, suspended) {
            const what = `listing ${username} with the roles ${JSON.stringify(roleNames)}${suspended ? ', suspended' : ''}`;

            await searchForUser(username);
            await expectVisible(userRow(username), what);
            await expectText(roleChipsOf(username), roleNames, what);
            await expectText(suspendedChipOf(username), suspended ? ['Suspended'] : [], what);
        },

        async doesNotListUser(username) {
            await searchForUser(username);
            await expectCount(userRow(username), 0, `not listing ${username}`);
        },

        /** Through its confirmation, which says what the user loses. */
        async removeUser(username, applicationName) {
            const what = `removing ${username} from ${applicationName}`;

            await searchForUser(username);
            await userAction(username, `Remove ${username}`).click();
            await expectText(removeUserDialog.getByText(/loses access to/),
                `${username} loses access to ${applicationName}, and every role in it. Their sessions there end now.`, what);
            await removeUserDialog.getByRole('button', { name: 'Remove access', exact: true }).click();
            await expectCount(userRow(username), 0, what);
        },

        async openRolesOf(username) {
            await searchForUser(username);
            await userAction(username, `Change roles of ${username}`).click();
        },

        /** The user's Remove is disabled, and its tooltip, on hover, says why. */
        async locksRemovalOf(username, reason) {
            const what = `keeping ${username}'s access, as ${reason}`;
            const remove = userAction(username, `Remove ${username}`);

            await searchForUser(username);
            await expectDisabled(remove, what);
            // A disabled button takes no pointer events, so the tooltip's wrapper is hovered
            await remove.locator('xpath=..').hover();
            await expectVisible(page.getByRole('tooltip').filter({ hasText: reason }), what);
        },
    });

    const onTab = (name, step) => async (...args) => {
        await showTab(name);
        return step(...args);
    };
    for (const step of ['showsApplication', 'openKey', 'marksTheKeyExpired', 'doesNotMarkTheKeyExpired', 'rotateKey',
        'openRotateDialog', 'changeName']) {
        steps[step] = onTab('Config', steps[step]);
    }
    for (const step of ['addRole', 'openAddRoleDialog', 'listsRole', 'changeRoleDescription', 'deleteRole',
        'protectsTheAdminRole', 'addRoleHolding', 'givePermissionToRole', 'takePermissionOffRole', 'roleHolds',
        'addPermission', 'openAddPermissionDialog', 'listsPermission', 'changePermissionDescription',
        'deletePermission']) {
        steps[step] = onTab('Authorization', steps[step]);
    }
    for (const step of ['addUser', 'listsUser', 'doesNotListUser', 'removeUser', 'openRolesOf', 'locksRemovalOf']) {
        steps[step] = onTab('Users', steps[step]);
    }
    return steps;
}
