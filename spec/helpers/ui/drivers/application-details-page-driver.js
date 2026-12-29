import { askForClientToken, readDirectory } from '../support/service-client';
import {
    expectChecked, expectCount, expectDisabled, expectEventually, expectMessageShown, expectOpaque, expectPressed,
    expectSelected, expectText, expectThat, expectUrl, expectValue, expectVisible,
} from './assertions';
import { createDataTable } from './data-table';
import { messageSaying } from './messages';
import { chooseOption, selectField } from './select';
import { localDateYearsOn, localTimeSecondsOn, waitUntilPast } from './times';
import { urlOf } from './urls';

/**
 * An application's details page, as Playwright sees it. Its path holds the
 * application's id, so it's reached from the applications page, not opened.
 * Under the details, its roles and its permissions are tables whose rows
 * are found by name. A permission's name has a colon and a role's can't, so
 * one never finds the other's row.
 *
 * The page has four tabs: Config, with the application and its client
 * secrets; Keys, with its key pairs, whose rows are found by key name;
 * Authorization, with its roles and permissions; and Users, with who has the
 * application. This service's own application has a fifth, Clients, with the
 * applications that may call it. Each step that starts from the page opens
 * its tab first, as a person would, so a spec needn't.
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

    // Name, as a link to its page; Algorithm; Expiration, with any Expired chip; Status; then Actions
    const keys = createDataTable(page);
    const keyCell = (keyName, index) => keys.row(keyName).getByRole('cell').nth(index);
    const expiredChipOf = keyName => keyCell(keyName, 2).getByText('Expired', { exact: true });
    const expiresSoonChipOf = keyName => keyCell(keyName, 2).getByText('Expires soon', { exact: true });
    // Above the tabs. An alert has no role of its own while it isn't read out, so by class
    const keyAlert = main.locator('.fr-alert');
    const statusAsShown = { Current: 'Current', Previous: 'Previous', unused: '' };
    const generateButton = main.getByRole('button', { name: 'Generate', exact: true });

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

    // Name; Created; Last used; then Actions
    const clientSecrets = createDataTable(page);
    const addClientSecretDialog = page.getByRole('dialog').filter({ hasText: 'Add Client Secret' });
    const newClientSecretDialog = page.getByRole('dialog').filter({ hasText: 'New Client Secret' });
    const shownClientSecret = newClientSecretDialog.getByRole('group', { name: 'Secret', exact: true });
    const deleteClientSecretDialog = page.getByRole('dialog').filter({ hasText: 'Delete Client Secret' });
    // Re-declared, not imported: what the service makes
    const clientSecretPattern = /feral_cs_[\w-]{43}/;

    // Name; Roles; then Actions
    const clients = createDataTable(page);
    const clientRoleChipsOf = name => clients.row(name).getByRole('cell').nth(1).locator('.fr-chip');
    const addClientField = selectField(page, main, 'Add a client');
    const clientRolesDialog = page.getByRole('dialog').filter({ hasText: /^Roles of / });
    const removeClientDialog = page.getByRole('dialog').filter({ hasText: 'Remove client' });

    async function openClientRoles(name) {
        await clients.showRow(name, `opening the roles of the client ${name}`);
        await clients.action(name, `Change roles of ${name}`).click();
    }

    async function searchForUser(username) {
        await userSearch.fill(username);
    }

    // Dialogs open outside main
    const removeUserDialog = page.getByRole('dialog').filter({ hasText: 'Remove access' });
    const generateDialog = page.getByRole('dialog').filter({ hasText: 'Generate Key' });
    const keyNameField = generateDialog.getByRole('textbox', { name: 'Key Name', exact: true });
    const expirationField = generateDialog.getByLabel('Expiration Date');
    // A segmented control: a group of buttons, the picked one pressed
    const algorithmButton = algorithm => generateDialog.getByRole('group', { name: 'Algorithm' })
        .getByRole('button', { name: algorithm, exact: true });
    const makeCurrentDialog = page.getByRole('dialog').filter({ hasText: 'Make Current' });
    const deleteKeyDialog = page.getByRole('dialog').filter({ hasText: 'Delete Key' });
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

    // Opens the tab, unless it is open already: a click on the open one changes nothing
    async function showTab(name) {
        const tab = main.getByRole('tab', { name, exact: true });
        if (await tab.getAttribute('aria-selected') !== 'true') {
            await tab.click();
        }
        await expectSelected(tab, `opening the ${name} tab`);
    }

    const steps = {
        async showsApplication({ applicationName, applicationUrl }) {
            const what = `showing the details of ${applicationName}`;

            await expectUrl(page, new RegExp(`^${urlOf('admin/applications/')}[0-9a-f-]{36}(\\?tab=\\w+)?$`), what);
            await expectVisible(heading, what);
            await expectValue(field('Application Name'), applicationName, what);
            await expectValue(field('Application Landing Page'), applicationUrl, what);
        },

        /** `expiration` as a datetime-local field takes it. */
        async generateKey({ keyName, algorithm, expiration }) {
            await generateButton.click();
            await keyNameField.fill(keyName);
            await algorithmButton(algorithm).click();
            await expirationField.fill(expiration);
            await generateDialog.getByRole('button', { name: 'Generate', exact: true }).click();
        },

        async openGenerateDialog() {
            await generateButton.click();
        },

        /** `{ seconds }` from now, as the Generate dialog's expiration takes it, in the browser's time zone. */
        async timeFromNow({ seconds }) {
            return localTimeSecondsOn(page, seconds);
        },

        /** In the open Generate dialog: typed, not generated. */
        async fillKeyExpiration(expiration) {
            await expirationField.fill(expiration);
        },

        async refusesTheKeyExpiration() {
            const what = 'generating a key whose expiration has passed';

            await expectVisible(generateDialog.getByText('Must be later than now'), what);
            await expectDisabled(generateDialog.getByRole('button', { name: 'Generate', exact: true }), what);
        },

        /** The page goes by when it loaded, so it reloads once the expiration has passed. */
        async waitsOutKey({ keyName, expiration }) {
            await waitUntilPast(page, expiration);
            await page.reload();
            await keys.showRow(keyName, `waiting for the key ${keyName} to expire`);
        },

        /** Only the date of the expiration is checked: the minute can turn while the dialog is open. */
        async offersKey({ applicationName }, number) {
            const what = `offering key ${number} of ${applicationName}`;
            const date = await localDateYearsOn(page, 2);

            await expectValue(keyNameField, `${applicationName} ${number}`, what);
            await expectPressed(algorithmButton('EdDSA'), what);
            await expectValue(expirationField, new RegExp(`^${date}T\\d{2}:\\d{2}$`), what);
        },

        /** `status` is Current, Previous or unused, which shows as nothing. */
        async listsKey({ keyName, algorithm }, status) {
            const what = `listing the key ${keyName}, ${status}`;

            await keys.showRow(keyName, what);
            await expectText(keyCell(keyName, 0), keyName, what);
            await expectText(keyCell(keyName, 1), algorithm, what);
            await expectText(keyCell(keyName, 3), statusAsShown[status], what);
        },

        /** Right after the step that removed it, while the page shows the change. */
        async doesNotListKey({ keyName }) {
            await expectCount(keys.row(keyName), 0, `no longer listing the key ${keyName}`);
        },

        async openKey({ keyName }) {
            await keys.showRow(keyName, `opening the key ${keyName}`);
            await keyCell(keyName, 0).getByRole('link', { name: keyName, exact: true }).click();
        },

        async marksTheKeyExpired({ keyName }) {
            const what = `marking the key ${keyName} expired`;

            await keys.showRow(keyName, what);
            await expectVisible(expiredChipOf(keyName), what);
        },

        async doesNotMarkTheKeyExpired({ keyName }) {
            const what = `leaving the key ${keyName} unmarked, as it hasn't expired`;

            await keys.showRow(keyName, what);
            await expectVisible(keyCell(keyName, 2), what);
            await expectCount(expiredChipOf(keyName), 0, what);
        },

        async makeKeyCurrent({ keyName }) {
            await keys.showRow(keyName, `making the key ${keyName} current`);
            await keys.action(keyName, `Make ${keyName} current`).click();
            await makeCurrentDialog.getByRole('button', { name: 'Make current', exact: true }).click();
        },

        async deleteKey({ keyName }) {
            await keys.showRow(keyName, `deleting the key ${keyName}`);
            await keys.action(keyName, `Delete ${keyName}`).click();
            await deleteKeyDialog.getByRole('button', { name: 'Delete', exact: true }).click();
        },

        /** The key's Make current is disabled, and its tooltip, on hover, says why. */
        async locksRotationTo({ keyName }) {
            const what = `keeping the expired key ${keyName} from being made current`;
            const makeCurrent = keys.action(keyName, `Make ${keyName} current`);

            await keys.showRow(keyName, what);
            await expectDisabled(makeCurrent, what);
            // A disabled button takes no pointer events, so the tooltip's wrapper is hovered
            await makeCurrent.locator('xpath=..').hover();
            await expectVisible(page.getByRole('tooltip').filter({ hasText: "Expired: it can't sign" }), what);
        },

        async warnsTheCurrentKeyExpiresSoon({ keyName }) {
            const what = `warning that the current key ${keyName} expires soon`;

            await expectVisible(keyAlert.filter({ hasText: 'The current key expires soon' })
                .filter({ hasText: `${keyName} expires on` })
                .filter({ hasText: 'Generate a key and make it current before then.' }), what);
            await keys.showRow(keyName, what);
            await expectVisible(expiresSoonChipOf(keyName), what);
        },

        async warnsTheCurrentKeyExpired({ keyName }) {
            const what = `saying the current key ${keyName} has expired`;

            await expectVisible(keyAlert.filter({ hasText: 'The current key has expired' })
                .filter({ hasText: `${keyName} expired on` })
                .filter({ hasText: "fail until a key that hasn't expired is made current." }), what);
        },

        /** The key's Delete is disabled, and its tooltip, on hover, says why. */
        async locksDeletionOf({ keyName }) {
            const what = `keeping the key ${keyName}, which still verifies tokens`;
            const remove = keys.action(keyName, `Delete ${keyName}`);

            await keys.showRow(keyName, what);
            await expectDisabled(remove, what);
            // A disabled button takes no pointer events, so the tooltip's wrapper is hovered
            await remove.locator('xpath=..').hover();
            await expectVisible(page.getByRole('tooltip')
                .filter({ hasText: /^Verifies tokens signed before the rotation until .+/ }), what);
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

        // The service's own words: the dialog's pattern check let the name through
        async saysTheRoleNameIsTooLong(name) {
            const what = 'adding a role with a 256-character name';

            await expectMessageShown(messageSaying(page,
                `Couldn't add the role ${name}: name must be at most 255 characters`), what);
            await expectCount(roles.row(name), 0, what);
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

    Object.assign(steps, {
        /** Fills in and saves the Add Client Secret dialog. */
        async submitClientSecret({ name }) {
            await main.getByRole('button', { name: 'Add Client Secret', exact: true }).click();
            await addClientSecretDialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
            await addClientSecretDialog.getByRole('button', { name: 'Add', exact: true }).click();
        },

        /** Adds the secret, and returns it as the dialog then shows it. */
        async addClientSecret(secret) {
            await steps.submitClientSecret(secret);
            await expectText(shownClientSecret, clientSecretPattern, `showing the new client secret ${secret.name}`);
            return clientSecretPattern.exec(await shownClientSecret.textContent())[0];
        },

        /** The Copy button shows with no hover, and puts the secret on the clipboard. Only Done closes the dialog. */
        async showsClientSecretToCopy({ name, secret }) {
            const what = `showing the client secret ${name} to copy`;
            const copyButton = shownClientSecret.getByRole('button');

            await expectVisible(newClientSecretDialog.getByText(secret, { exact: true }), what);
            await expectVisible(newClientSecretDialog.getByText(/won't be shown again/), what);
            await expectCount(newClientSecretDialog.getByRole('button', { name: 'Cancel', exact: true }), 0, what);
            // The last click, on Add, may have left the mouse over the secret
            await page.mouse.move(0, 0);
            await expectOpaque(copyButton, what);
            await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
            await copyButton.click();
            await expectEventually(async () => await page.evaluate(() => navigator.clipboard.readText()) === secret,
                'the clipboard to hold the secret', what);
        },

        async clickAwayFromShownClientSecret() {
            await page.mouse.click(5, 5);
            await page.keyboard.press('Escape');
        },

        async closeShownClientSecret({ name }) {
            await newClientSecretDialog.getByRole('button', { name: 'Done', exact: true }).click();
            await expectCount(newClientSecretDialog, 0, `closing the new client secret ${name}`);
        },

        /** Right after the step that closed it. */
        async showsClientSecretNowhere({ name, secret }) {
            await expectCount(page.getByText(secret), 0, `no longer showing the client secret ${name}`);
        },

        /** The dialog stays open, with the name to change, and the secret there is stays listed, once. */
        async saysTheClientSecretNameIsTaken({ name }) {
            const what = `adding a client secret called ${name} a second time`;

            await expectMessageShown(messageSaying(page,
                `Couldn't add the client secret ${name}: the application has a client secret of that name already`), what);
            await expectValue(addClientSecretDialog.getByRole('textbox', { name: 'Name', exact: true }), name, what);
            // Behind the open dialog the page has no roles to find, so by text
            await expectCount(page.locator('main td').getByText(name, { exact: true }), 1, what);
        },

        async listsClientSecret({ name }, used) {
            const what = `listing the client secret ${name}, ${used ? 'used' : 'never used'}`;
            // As formatDateTime writes a time today: "Dec 26, 2026, 2:05 PM"
            const time = /^\w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s[AP]M$/;

            await clientSecrets.showRow(name, what);
            await expectText(clientSecrets.detailsIn(name), [name, time, used ? time : 'Never'], what);
        },

        /** Right after the step that deleted it. */
        async doesNotListClientSecret({ name }) {
            await expectCount(clientSecrets.row(name), 0, `no longer listing the client secret ${name}`);
        },

        /** Through its confirmation, which says what stops. */
        async deleteClientSecret({ name }) {
            const what = `deleting the client secret ${name}`;

            await clientSecrets.showRow(name, what);
            await clientSecrets.action(name, `Delete ${name}`).click();
            await expectVisible(deleteClientSecretDialog.getByText(new RegExp(`^Delete the client secret ${name}\\?`)), what);
            await deleteClientSecretDialog.getByRole('button', { name: 'Delete', exact: true }).click();
            await expectCount(clientSecrets.row(name), 0, what);
        },

        /** Adds the application through Add a client, and waits for its row. */
        async addClient({ applicationName }) {
            await chooseOption(page, addClientField, applicationName);
            await addUserButton.click();
            await clients.showRow(applicationName, `adding the client ${applicationName}`);
        },

        async listsClient({ applicationName }, roleNames) {
            const what = `listing the client ${applicationName} with the roles ${JSON.stringify(roleNames)}`;

            await clients.showRow(applicationName, what);
            await expectText(clientRoleChipsOf(applicationName), roleNames, what);
        },

        /** Right after the step that removed it. */
        async doesNotListClient({ applicationName }) {
            await expectCount(clients.row(applicationName), 0, `no longer listing the client ${applicationName}`);
        },

        /** Ticks or unticks the role in the client's roles dialog, and saves. */
        async setRoleOfClient({ applicationName }, { name }, held) {
            const what = `${held ? 'giving' : 'taking'} the client ${applicationName} the role ${name}`;
            const checkbox = clientRolesDialog.getByRole('checkbox', { name, exact: true });

            await openClientRoles(applicationName);
            await expectChecked(checkbox, !held, what);
            await checkbox.click();
            await clientRolesDialog.getByRole('button', { name: 'Save', exact: true }).click();
            await expectCount(clientRolesDialog, 0, what);
        },

        /** The seeded user_reader is offered, so the roles are in by the time admin is looked for. */
        async doesNotOfferTheAdminRoleTo({ applicationName }) {
            const what = `offering roles to the client ${applicationName}`;

            await openClientRoles(applicationName);
            await expectVisible(clientRolesDialog.getByRole('checkbox', { name: 'user_reader', exact: true }), what);
            await expectCount(clientRolesDialog.getByRole('checkbox', { name: 'admin', exact: true }), 0, what);
        },

        /** Through its confirmation, which says what the client loses. */
        async removeClient({ applicationName }) {
            const what = `removing the client ${applicationName}`;

            await clients.showRow(applicationName, what);
            await clients.action(applicationName, `Remove ${applicationName}`).click();
            await expectVisible(removeClientDialog.getByText(
                new RegExp(`^${applicationName} can no longer call .+ as itself, and loses every role in it\\.`)), what);
            await removeClientDialog.getByRole('button', { name: 'Remove client', exact: true }).click();
            await expectCount(clients.row(applicationName), 0, what);
        },

        /** Once the page shows the application, whose other tabs are there. */
        async hasNoClientsTab() {
            const what = 'keeping the Clients tab to this service';

            await expectVisible(main.getByRole('tab', { name: 'Users', exact: true }), what);
            await expectCount(main.getByRole('tab', { name: 'Clients', exact: true }), 0, what);
        },

        async clientReadsDirectory({ applicationName }, credentials) {
            const what = `${applicationName} reading the user directory as itself`;
            const replied = reply => `${reply.status ?? reply.error} ${JSON.stringify(reply.body)?.slice(0, 200)}`;

            const token = await askForClientToken(credentials);
            // Without its body, which would put the token in the report
            expectThat(token.status === 200 && typeof token.body?.access_token === 'string',
                'a token for its secret (200)', token.status ?? token.error, what);
            const directory = await readDirectory(token.body.access_token);
            expectThat(directory.status === 200 && Array.isArray(directory.body) && directory.body.length > 0,
                'the users (200)', replied(directory), what);
        },

        async clientSecretIsRejected({ applicationName }, credentials) {
            const reply = await askForClientToken(credentials);

            expectThat(reply.status === 401 && reply.body?.error === 'invalid_client',
                '401 invalid_client', `${reply.status ?? reply.error} ${reply.body?.error}`,
                `${applicationName} asking for a token with a deleted secret`);
        },
    });

    const onTab = (name, step) => async (...args) => {
        await showTab(name);
        return step(...args);
    };
    for (const step of ['showsApplication', 'changeName', 'submitClientSecret', 'listsClientSecret',
        'doesNotListClientSecret', 'deleteClientSecret']) {
        steps[step] = onTab('Config', steps[step]);
    }
    for (const step of ['generateKey', 'openGenerateDialog', 'listsKey', 'doesNotListKey', 'openKey', 'marksTheKeyExpired',
        'doesNotMarkTheKeyExpired', 'makeKeyCurrent', 'deleteKey', 'locksDeletionOf']) {
        steps[step] = onTab('Keys', steps[step]);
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
    for (const step of ['addClient', 'listsClient', 'doesNotListClient', 'setRoleOfClient',
        'doesNotOfferTheAdminRoleTo', 'removeClient']) {
        steps[step] = onTab('Clients', steps[step]);
    }
    return steps;
}
