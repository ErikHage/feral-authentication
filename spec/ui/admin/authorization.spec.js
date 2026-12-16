import { test } from '../../helpers/ui/ui-test';

test.describe('Authorization admin page', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, usersAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
    });

    test("opens a user's access from the users page", async ({ usersAdminPage, authorizationAdminPage }) => {
        await usersAdminPage.manageAccess('user: bob');

        await authorizationAdminPage.checkShowsUser('user: bob');
    });

    test('grants an application to a user', async ({ usersAdminPage, authorizationAdminPage }) => {
        await usersAdminPage.nav.goToAuthorization();

        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');

        await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: Feral Authentication');
    });

    test('removes a user\'s access to an application', async ({ usersAdminPage, authorizationAdminPage }) => {
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
        await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: Feral Authentication');

        await authorizationAdminPage.removeAccess('user: bob', 'application: Feral Authentication');

        await authorizationAdminPage.checkUserLacksApplication('user: bob', 'application: Feral Authentication');
    });

    test('grants and removes a role within an application', async ({ usersAdminPage, authorizationAdminPage }) => {
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');

        await authorizationAdminPage.grantRole('user: bob', 'role: admin', 'application: Feral Authentication');
        await authorizationAdminPage.checkUserHasRole('user: bob', 'role: admin', 'application: Feral Authentication');

        await authorizationAdminPage.removeRole('user: bob', 'role: admin', 'application: Feral Authentication');
        await authorizationAdminPage.checkUserLacksRole('user: bob', 'role: admin', 'application: Feral Authentication');
    });

    test.describe('with an application of the test\'s own', () => {
        test.beforeEach(async ({ usersAdminPage, keysAdminPage, applicationsAdminPage }) => {
            await usersAdminPage.nav.goToKeys();
            await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
            await keysAdminPage.checkKeyIsListed('key: signing');
            await keysAdminPage.nav.goToApplications();
            await applicationsAdminPage.addApplication('application: game', 'key: signing');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
        });

        // Every login goes through it, so access to any other application needs it too
        test('grants this service\'s application with a user\'s first', async ({
            applicationsAdminPage, authorizationAdminPage,
        }) => {
            await applicationsAdminPage.nav.goToAuthorization();

            await authorizationAdminPage.grantApplication('user: bob', 'application: game');

            await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: game');
            await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: Feral Authentication');
        });

        test('grants a role the application was given', async ({
            applicationsAdminPage, applicationDetailsPage, authorizationAdminPage,
        }) => {
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.addRole('application: game', 'role: player');
            await applicationDetailsPage.checkRoleIsListed('role: player');
            await applicationDetailsPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: bob', 'application: game');

            await authorizationAdminPage.grantRole('user: bob', 'role: player');

            await authorizationAdminPage.checkUserHasRole('user: bob', 'role: player');
        });

        // Deleting the application deletes the admin's grant with it
        test("offers the next user to log in none of the previous user's applications", async ({
            applicationsAdminPage, authorizationAdminPage, loginPage, applicationPickerPage,
        }) => {
            await applicationsAdminPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: admin', 'application: game');
            await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
            await authorizationAdminPage.nav.goToMyApplications();
            await applicationPickerPage.checkOffersApplication('application: game');
            await applicationPickerPage.appBar.logOut();
            await loginPage.checkIsShown();

            // In the same running app: no reload since the admin logged out
            await loginPage.logIn('user: bob');

            await applicationPickerPage.checkOffersOnly('application: Feral Authentication');
        });
    });

    // The service refuses these too; the page says why before an admin tries
    test.describe("an admin's own access", () => {
        test('keeps them from removing their own admin role and access', async ({
            usersAdminPage, authorizationAdminPage,
        }) => {
            await usersAdminPage.nav.goToAuthorization();

            await authorizationAdminPage.checkOwnAdminAccessIsLocked('user: admin', 'application: Feral Authentication');
        });

        test("lets them change another admin's", async ({ usersAdminPage, authorizationAdminPage }) => {
            await usersAdminPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
            await authorizationAdminPage.grantRole('user: bob', 'role: admin', 'application: Feral Authentication');

            await authorizationAdminPage.checkAdminAccessIsOpen('user: bob', 'application: Feral Authentication');
        });
    });

    test('lets a user granted the admin role into the admin pages', async ({
        usersAdminPage, authorizationAdminPage, loginPage, applicationPickerPage,
    }) => {
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
        await authorizationAdminPage.grantRole('user: bob', 'role: admin', 'application: Feral Authentication');
        await authorizationAdminPage.appBar.logOut();
        await loginPage.checkIsShown();

        await loginPage.logIn('user: bob');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();

        await usersAdminPage.checkUserIsListed('user: bob');
    });

    test.describe('for a user without the admin role', () => {
        test.beforeEach(async ({ usersAdminPage, authorizationAdminPage, loginPage, applicationPickerPage }) => {
            await usersAdminPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
            await authorizationAdminPage.appBar.logOut();
            await loginPage.checkIsShown();
            await loginPage.logIn('user: bob');
            await applicationPickerPage.checkIsShown();
        });

        test('offers the applications granted to them', async ({ applicationPickerPage }) => {
            await applicationPickerPage.checkOffersApplication('application: Feral Authentication');
        });

        test('shows them their profile', async ({ applicationPickerPage, profilePage }) => {
            await applicationPickerPage.nav.goToProfile();

            await profilePage.checkShowsUserWithoutAdminRole('user: bob');
        });

        test('lists their sessions', async ({ applicationPickerPage, sessionsPage }) => {
            await applicationPickerPage.nav.goToSessions();

            await sessionsPage.checkListsCurrentSession();
        });
    });
});
