import { test } from '../../helpers/ui/ui-test';

// The application is made up: its URL is answered by the driver, not a real
// site, and the authorize page's driver plays its part in signing on.
//
// Opening an application needs a grant to it, so bob is granted the
// application and opens it, rather than the admin, whose grants would pile up
// with every run.

test.describe('Opening an application', () => {
    test.beforeEach(async ({
        loginPage, applicationPickerPage, keysAdminPage, applicationsAdminPage, usersAdminPage,
        authorizationAdminPage,
    }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToKeys();
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'redirect: callback');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToUsers();
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: game');
        await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: game');
        await authorizationAdminPage.appBar.logOut();
        await loginPage.checkIsShown();
    });

    // The application signs on itself, with PKCE; the portal session still
    // open means no second login
    test('goes to the application, whose sign-on then goes straight through', async ({
        loginPage, applicationPickerPage, authorizePage,
    }) => {
        await loginPage.logIn('user: bob');
        await applicationPickerPage.checkIsShown();

        await applicationPickerPage.openApplication('application: game');
        await applicationPickerPage.checkSentToApplication('application: game');

        await authorizePage.openFor('application: game', 'redirect: registered');
        await authorizePage.checkSentToApplicationWithCode('application: game');
    });
});
