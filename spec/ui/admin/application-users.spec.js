import { test } from '../../helpers/ui/ui-test';

/**
 * An application's Users tab: who has the application, with their roles
 * there, and adding and removing them. Roles are changed on the user's
 * Authorization page, which a row opens.
 */
test.describe("An application's users", () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, usersAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
    });

    test.describe('of an application of the test\'s own', () => {
        test.beforeEach(async ({ usersAdminPage, keysAdminPage, applicationsAdminPage }) => {
            await usersAdminPage.nav.goToKeys();
            await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
            await keysAdminPage.checkKeyIsListed('key: signing');
            await keysAdminPage.nav.goToApplications();
            await applicationsAdminPage.addApplication('application: game', 'key: signing');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
            await applicationsAdminPage.openDetails('application: game');
        });

        test('adds a user, who has no roles there yet', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.addUser('application: game', 'user: bob');

            await applicationDetailsPage.checkUserIsListed('user: bob', 'roles: none', 'suspended: no');
        });

        // Every login goes through it. The Authorization page last showed
        // someone who has it, which mustn't count for the user added
        test('gives a user added this service too', async ({
            applicationDetailsPage, authorizationAdminPage, applicationsAdminPage,
        }) => {
            await applicationDetailsPage.nav.goToAuthorization();
            await authorizationAdminPage.chooseUser('user: admin');
            await authorizationAdminPage.checkUserHasApplication('user: admin', 'application: Feral Authentication');
            await authorizationAdminPage.nav.goToApplications();
            await applicationsAdminPage.openDetails('application: game');

            await applicationDetailsPage.addUser('application: game', 'user: bob');

            await applicationDetailsPage.nav.goToAuthorization();
            await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: Feral Authentication');
        });

        test("lists a user's roles, changed on their Authorization page", async ({
            applicationDetailsPage, authorizationAdminPage, applicationsAdminPage,
        }) => {
            await applicationDetailsPage.addRole('application: game', 'role: player');
            await applicationDetailsPage.checkRoleIsListed('role: player');
            await applicationDetailsPage.addUser('application: game', 'user: bob');

            await applicationDetailsPage.openRolesOf('user: bob');
            await authorizationAdminPage.checkShowsUser('user: bob');
            await authorizationAdminPage.grantRole('user: bob', 'role: player');
            await authorizationAdminPage.nav.goToApplications();
            await applicationsAdminPage.openDetails('application: game');

            await applicationDetailsPage.checkUserIsListed('user: bob', 'roles: player', 'suspended: no');
        });

        // A suspended user's access is kept, and comes back with them
        test('marks a suspended user', async ({ applicationDetailsPage, usersAdminPage, applicationsAdminPage }) => {
            await applicationDetailsPage.addUser('application: game', 'user: bob');
            await applicationDetailsPage.nav.goToUsers();
            await usersAdminPage.suspendUser('user: bob');
            await usersAdminPage.checkUserIsSuspended('user: bob');
            await usersAdminPage.nav.goToApplications();

            await applicationsAdminPage.openDetails('application: game');

            await applicationDetailsPage.checkUserIsListed('user: bob', 'roles: none', 'suspended: yes');
        });

        test('removes a user once confirmed, and only them', async ({ applicationDetailsPage, usersAdminPage, applicationsAdminPage }) => {
            await applicationDetailsPage.nav.goToUsers();
            await usersAdminPage.addUser('user: carol');
            await usersAdminPage.checkUserIsListed('user: carol');
            await usersAdminPage.nav.goToApplications();
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.addUser('application: game', 'user: bob');
            await applicationDetailsPage.addUser('application: game', 'user: carol');

            await applicationDetailsPage.removeUser('application: game', 'user: bob');

            await applicationDetailsPage.checkUserIsNotListed('user: bob');
            await applicationDetailsPage.checkUserIsListed('user: carol', 'roles: none', 'suspended: no');
        });
    });

    // The service refuses it too; the tab says why before an admin tries
    test("keeps an admin from removing their own access to this service", async ({
        usersAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await usersAdminPage.nav.goToApplications();
        await applicationsAdminPage.openDetails('application: Feral Authentication');

        await applicationDetailsPage.checkOwnAccessIsLocked('user: admin');
    });
});
