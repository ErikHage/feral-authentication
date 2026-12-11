import { test } from '../../helpers/ui/ui-test';

test.describe('Route guard and logout', () => {
    test("sends a visitor at the app's root to the login page", async ({ applicationPickerPage, loginPage }) => {
        await applicationPickerPage.openAppRoot();

        await loginPage.checkIsShown();
        await loginPage.appBar.checkOffersOnlyTheThemeMenu();
        await loginPage.nav.checkIsAbsent();
    });

    test('sends a visitor who is not logged in from an admin page to the login page', async ({
        usersAdminPage, loginPage,
    }) => {
        await usersAdminPage.open();

        await loginPage.checkIsShown();
    });

    test('returns a visitor to the page they asked for once they log in', async ({
        usersAdminPage, loginPage,
    }) => {
        await usersAdminPage.open();
        await loginPage.checkIsShown();

        await loginPage.logIn('user: admin');

        await usersAdminPage.checkIsShown();
    });

    test('logs the admin out', async ({ loginPage, applicationPickerPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();

        await applicationPickerPage.appBar.logOut();

        await loginPage.checkIsShown();
        await loginPage.appBar.checkOffersOnlyTheThemeMenu();
        await loginPage.nav.checkIsAbsent();
    });

    test('applies again once the admin logs out', async ({ loginPage, applicationPickerPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.appBar.logOut();
        await loginPage.checkIsShown();

        // Back to the applications page, within the app: no reload to reset it
        await loginPage.goBack();

        await loginPage.checkIsShownAfterGoingBack();
    });

    test('keeps a logged-in admin on the page they reload', async ({
        loginPage, applicationPickerPage, usersAdminPage,
    }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.checkIsShown();

        await usersAdminPage.reload();

        await usersAdminPage.checkIsShownAfterReload();
    });
});
