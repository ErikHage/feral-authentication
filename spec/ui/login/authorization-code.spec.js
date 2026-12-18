import { test } from '../../helpers/ui/ui-test';

// The application is made up: the driver plays its part, makes its request,
// and redeems the code the browser comes back with.
//
// As in opening an application, bob signs in, so the admin's grants don't pile up.

test.describe('Signing in with PKCE', () => {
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

    // The sign-in carries the application's request through, whole
    test('sends a user back to the application with a code, once they log in', async ({ loginPage, authorizePage }) => {
        await authorizePage.openFor('application: game', 'redirect: registered');
        await loginPage.checkIsShown();

        await loginPage.logIn('user: bob');

        await authorizePage.checkSentToApplicationWithCode('application: game');
    });

    test('sends a logged-in user straight back to the application with a code', async ({
        loginPage, applicationPickerPage, authorizePage,
    }) => {
        await loginPage.logIn('user: bob');
        await applicationPickerPage.checkIsShown();

        await authorizePage.openFor('application: game', 'redirect: registered');

        await authorizePage.checkSentToApplicationWithCode('application: game');
    });

    // The service can't trust where the request would send the code, so the
    // browser goes nowhere
    test('stays, and says why, for a redirect URI the application did not register', async ({
        loginPage, applicationPickerPage, authorizePage,
    }) => {
        await loginPage.logIn('user: bob');
        await applicationPickerPage.checkIsShown();

        await authorizePage.openFor('application: game', 'redirect: other');

        await authorizePage.checkApplicationIsRejected();
    });
});
