import { test } from '../../helpers/ui/ui-test';

test.describe("A user's sessions, for an admin", () => {
    // Bob, a new user, logged in on another device: his only session
    test.beforeEach(async ({
        loginPage, applicationPickerPage, usersAdminPage, authorizationAdminPage, anotherDevice,
    }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
        await anotherDevice.loginPage.open();
        await anotherDevice.loginPage.logIn('user: bob');
        await anotherDevice.applicationPickerPage.checkIsShown();
    });

    test("ends a user's session from their row on the users page", async ({ usersAdminPage, userSessionsPage }) => {
        await usersAdminPage.nav.goToUsers();
        await usersAdminPage.openSessions('user: bob');
        await userSessionsPage.checkIsShown('user: bob');

        await userSessionsPage.endOnlySession('user: bob');

        await userSessionsPage.checkNoSessions('user: bob');
    });
});
