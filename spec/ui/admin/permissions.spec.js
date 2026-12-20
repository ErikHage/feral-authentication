import { test } from '../../helpers/ui/ui-test';

// Permissions belong to an application, and are kept on its details page,
// beside the roles that hold them
test.describe("An application's permissions", () => {
    test.beforeEach(async ({
        loginPage, applicationPickerPage, keysAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToKeys();
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: signing');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: signing');
    });

    test('adds a permission', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addPermission('application: game', 'permission: play');

        await applicationDetailsPage.checkPermissionIsListed('permission: play');
    });

    // Tokens carry the name, and applications compare it in code
    test("changes a permission's description, and never its name", async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addPermission('application: game', 'permission: play');
        await applicationDetailsPage.checkPermissionIsListed('permission: play');

        await applicationDetailsPage.changePermissionDescription('permission: play', 'description: Plays the game');

        await applicationDetailsPage.checkPermissionDescriptionIsSaved('permission: play', 'description: Plays the game');
    });

    test('deletes a permission', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addPermission('application: game', 'permission: play');
        await applicationDetailsPage.checkPermissionIsListed('permission: play');

        await applicationDetailsPage.deletePermission('permission: play');

        await applicationDetailsPage.checkPermissionIsDeleted('permission: play');
    });

    test('rejects a second permission of the same name', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addPermission('application: game', 'permission: play');
        await applicationDetailsPage.checkPermissionIsListed('permission: play');

        await applicationDetailsPage.addPermissionAgain('permission: play');

        await applicationDetailsPage.checkDuplicatePermissionIsRejected('permission: play');
    });

    test('rejects a name that is not an action and a resource', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.typePermissionName('name: play');

        await applicationDetailsPage.checkPermissionNameIsRejected('name: play');
    });

    test.describe('held by roles', () => {
        test('gives a role a permission', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addPermission('application: game', 'permission: play');
            await applicationDetailsPage.addPermission('application: game', 'permission: watch');
            await applicationDetailsPage.addRole('application: game', 'role: player');
            await applicationDetailsPage.checkRoleIsListed('role: player');

            await applicationDetailsPage.givePermissionToRole('role: player', 'permission: play');
            await applicationDetailsPage.givePermissionToRole('role: player', 'permission: watch');

            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: play, watch');
        });

        // A long row would crowd the table
        test("shows a role's first three permissions, and names the rest on hover", async ({
            applicationDetailsPage,
        }) => {
            for (const alias of ['play', 'watch', 'pause', 'quit']) {
                await applicationDetailsPage.addPermission('application: game', `permission: ${alias}`);
                await applicationDetailsPage.checkPermissionIsListed(`permission: ${alias}`);
            }
            await applicationDetailsPage.addRoleHolding('application: game', 'role: player', 'permission: play');
            await applicationDetailsPage.givePermissionToRole('role: player', 'permission: watch');
            await applicationDetailsPage.givePermissionToRole('role: player', 'permission: pause');

            await applicationDetailsPage.givePermissionToRole('role: player', 'permission: quit');

            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: play, watch, pause, quit');
        });

        test('adds a role that holds a permission', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addPermission('application: game', 'permission: play');
            await applicationDetailsPage.checkPermissionIsListed('permission: play');

            await applicationDetailsPage.addRoleHolding('application: game', 'role: player', 'permission: play');

            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: play');
        });

        test('takes a permission off a role, saying whose sessions that ends', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addPermission('application: game', 'permission: play');
            await applicationDetailsPage.addRoleHolding('application: game', 'role: player', 'permission: play');
            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: play');

            await applicationDetailsPage.takePermissionOffRole('role: player', 'permission: play');

            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: none');
        });

        test('takes a deleted permission off the roles that held it', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addPermission('application: game', 'permission: play');
            await applicationDetailsPage.addPermission('application: game', 'permission: watch');
            await applicationDetailsPage.addRoleHolding('application: game', 'role: player', 'permission: play');
            await applicationDetailsPage.givePermissionToRole('role: player', 'permission: watch');
            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: play, watch');

            await applicationDetailsPage.deletePermission('permission: play');

            await applicationDetailsPage.checkRoleHolds('role: player', 'permissions: watch');
        });
    });
});
