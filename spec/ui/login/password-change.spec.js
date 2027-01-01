import { test } from '../../helpers/ui/ui-test';

// An admin who chooses a user's password may ask them to choose their own.
// Until they do, the portal shows them nothing else, and signs them in to no
// application.

test.describe('Choosing a password an admin asked for', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, usersAdminPage, authorizationAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.addUser('user: bob', 'mustChange: yes');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
        await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: Feral Authentication');
    });

    test('shows the admin that the user must choose one', async ({
        authorizationAdminPage, usersAdminPage, userDetailsPage,
    }) => {
        await authorizationAdminPage.nav.goToUsers();

        await usersAdminPage.openDetails('user: bob');

        await userDetailsPage.checkPasswordMustChange('user: bob', 'required: yes');
    });

    test.describe('once the admin has logged out', () => {
        test.beforeEach(async ({ authorizationAdminPage, loginPage }) => {
            await authorizationAdminPage.appBar.logOut();
            await loginPage.checkIsShown();
        });

        test('asks for it at login, then opens My Applications, and asks no more', async ({
            loginPage, changePasswordPage, applicationPickerPage,
        }) => {
            await loginPage.logIn('user: bob');
            await changePasswordPage.checkIsShown();

            await changePasswordPage.choosePassword('user: bob');

            await applicationPickerPage.checkIsShown();
            await changePasswordPage.checkPasswordIsChanged();
            await applicationPickerPage.appBar.logOut();
            await loginPage.checkIsShown();
            await loginPage.logIn('user: bob');
            await applicationPickerPage.checkIsShown();
        });

        // A reload reads it from the service, since the token doesn't say
        test('keeps them there until they choose one, over another page and a reload', async ({
            loginPage, changePasswordPage, profilePage,
        }) => {
            await loginPage.logIn('user: bob');
            await changePasswordPage.checkIsShown();

            await profilePage.open();
            await changePasswordPage.checkIsShown();
            await changePasswordPage.reload();
            await changePasswordPage.checkIsShown();
        });

        test('lets them log out instead', async ({ loginPage, changePasswordPage }) => {
            await loginPage.logIn('user: bob');
            await changePasswordPage.checkIsShown();

            await changePasswordPage.logOut();

            await loginPage.checkIsShown();
        });
    });

    // The application's request waits while they choose it
    test('signs them in to an application once they have chosen it', async ({
        authorizationAdminPage, applicationsAdminPage, loginPage, authorizePage, changePasswordPage,
    }) => {
        await authorizationAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256', 'redirect: callback');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: game');
        await authorizationAdminPage.checkUserHasApplication('user: bob', 'application: game');
        await authorizationAdminPage.appBar.logOut();
        await loginPage.checkIsShown();

        await authorizePage.openFor('application: game', 'redirect: registered');
        await loginPage.checkIsShown();
        await loginPage.logIn('user: bob');
        await changePasswordPage.checkIsShown();
        await changePasswordPage.choosePassword('user: bob');

        await authorizePage.checkSentToApplicationWithCode('application: game');
    });
});
