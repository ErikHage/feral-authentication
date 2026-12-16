import { test } from '../../helpers/ui/ui-test';

// Roles belong to an application, and are kept on its details page
test.describe("An application's roles", () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
    });

    test.describe('on an application of the test\'s own', () => {
        test.beforeEach(async ({ applicationPickerPage, keysAdminPage, applicationsAdminPage, applicationDetailsPage }) => {
            await applicationPickerPage.nav.goToKeys();
            await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
            await keysAdminPage.checkKeyIsListed('key: signing');
            await keysAdminPage.nav.goToApplications();
            await applicationsAdminPage.addApplication('application: game', 'key: signing');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.checkShowsApplication('application: game', 'key: signing');
        });

        test('adds a role', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addRole('application: game', 'role: player');

            await applicationDetailsPage.checkRoleIsListed('role: player');
        });

        test("changes a role's description", async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addRole('application: game', 'role: player');
            await applicationDetailsPage.checkRoleIsListed('role: player');

            await applicationDetailsPage.changeRoleDescription('role: player', 'description: Plays the game');

            await applicationDetailsPage.checkRoleDescriptionIsSaved('role: player', 'description: Plays the game');
        });

        test('deletes a role', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addRole('application: game', 'role: player');
            await applicationDetailsPage.checkRoleIsListed('role: player');

            await applicationDetailsPage.deleteRole('role: player');

            await applicationDetailsPage.checkRoleIsDeleted('role: player');
        });

        test('rejects a second role of the same name', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addRole('application: game', 'role: player');
            await applicationDetailsPage.checkRoleIsListed('role: player');

            await applicationDetailsPage.addRoleAgain('role: player');

            await applicationDetailsPage.checkDuplicateRoleIsRejected('role: player');
        });

        test('keeps Save disabled until the form is filled', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.startAddingRole();

            await applicationDetailsPage.checkCannotSaveRoleYet();
        });

        // Tokens carry the name, and applications compare it in code
        test('rejects a name that is not lower case letters, digits and underscores', async ({
            applicationDetailsPage,
        }) => {
            await applicationDetailsPage.startAddingRole();

            await applicationDetailsPage.typeRoleName('name: Users-Read');

            await applicationDetailsPage.checkRoleNameIsRejected('name: Users-Read');
        });
    });

    test("keeps this service's admin role from being deleted or renamed", async ({
        applicationPickerPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.openDetails('application: Feral Authentication');

        await applicationDetailsPage.checkAdminRoleIsProtected();
    });
});
