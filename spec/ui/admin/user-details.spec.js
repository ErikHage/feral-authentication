import { test } from '../../helpers/ui/ui-test';

test.describe('User details page', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, usersAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.checkIsShown();
    });

    test.describe('of a user the test adds', () => {
        test.beforeEach(async ({ usersAdminPage }) => {
            await usersAdminPage.addUser('user: bob');
            await usersAdminPage.checkUserIsListed('user: bob');
        });

        test("shows a user's details, from the users page", async ({ usersAdminPage, userDetailsPage }) => {
            await usersAdminPage.openDetails('user: bob');

            await userDetailsPage.checkShowsUser('user: bob');
        });

        test("copies a user's id", async ({ usersAdminPage, userDetailsPage }) => {
            await usersAdminPage.openDetails('user: bob');

            await userDetailsPage.checkUserIdCanBeCopied('user: bob');
        });

        test('renames a user', async ({ usersAdminPage, userDetailsPage }) => {
            await usersAdminPage.openDetails('user: bob');
            await userDetailsPage.checkShowsUser('user: bob');

            await userDetailsPage.renameUser('user: bob', 'firstName: Robert');

            await userDetailsPage.checkUserIsRenamed('user: bob', 'firstName: Robert');
        });

        test('suspends a user, who can then no longer log in', async ({
            usersAdminPage, userDetailsPage, authorizationAdminPage, loginPage,
        }) => {
            await usersAdminPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
            await authorizationAdminPage.nav.goToUsers();
            await usersAdminPage.openDetails('user: bob');

            await userDetailsPage.suspendUser('user: bob');
            await userDetailsPage.checkUserIsSuspended('user: bob');

            // His password is right: he has access, so only the suspension refuses him
            await userDetailsPage.appBar.logOut();
            await loginPage.checkIsShown();
            await loginPage.logIn('user: bob');
            await loginPage.checkLoginIsRejected();
        });

        test("resets a user's password, which their next login takes", async ({
            usersAdminPage, userDetailsPage, authorizationAdminPage, loginPage, applicationPickerPage,
        }) => {
            await usersAdminPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
            await authorizationAdminPage.nav.goToUsers();
            await usersAdminPage.openDetails('user: bob');

            await userDetailsPage.resetPassword('user: bob');
            await userDetailsPage.checkPasswordIsReset('user: bob');

            await userDetailsPage.appBar.logOut();
            await loginPage.checkIsShown();
            await loginPage.logIn('user: bob');
            await applicationPickerPage.checkIsShown();
        });

        test("resets a user's password asking them to choose their own, which their next login asks for", async ({
            usersAdminPage, userDetailsPage, authorizationAdminPage, loginPage, changePasswordPage,
        }) => {
            await usersAdminPage.nav.goToAuthorization();
            await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
            await authorizationAdminPage.nav.goToUsers();
            await usersAdminPage.openDetails('user: bob');
            await userDetailsPage.checkPasswordMustChange('user: bob', 'required: no');

            await userDetailsPage.resetPassword('user: bob', 'mustChange: yes');
            await userDetailsPage.checkPasswordIsReset('user: bob');
            await userDetailsPage.checkPasswordMustChange('user: bob', 'required: yes');

            await userDetailsPage.appBar.logOut();
            await loginPage.checkIsShown();
            await loginPage.logIn('user: bob');
            await changePasswordPage.checkIsShown();
        });

        test('reinstates a suspended user', async ({ usersAdminPage, userDetailsPage }) => {
            await usersAdminPage.openDetails('user: bob');
            await userDetailsPage.suspendUser('user: bob');
            await userDetailsPage.checkUserIsSuspended('user: bob');

            await userDetailsPage.reinstateUser('user: bob');

            await userDetailsPage.checkUserIsReinstated('user: bob');
        });

        test('deletes a user, then goes back to the users', async ({ usersAdminPage, userDetailsPage }) => {
            await usersAdminPage.openDetails('user: bob');
            await userDetailsPage.checkShowsUser('user: bob');

            await userDetailsPage.deleteUser('user: bob');

            await usersAdminPage.checkIsShown();
            await usersAdminPage.checkUserIsDeleted('user: bob');
        });
    });

    // The service would let them, and lock them out
    test("won't let an admin suspend or delete themself", async ({ usersAdminPage, userDetailsPage }) => {
        await usersAdminPage.openDetails('user: admin');

        await userDetailsPage.checkCannotSuspendOrDeleteThemself('user: admin');
    });

    // It would end every session of theirs, this one too
    test("won't let an admin reset their own password", async ({ usersAdminPage, userDetailsPage }) => {
        await usersAdminPage.openDetails('user: admin');

        await userDetailsPage.checkCannotResetTheirOwnPassword('user: admin');
    });

    test('says there is no user with an unknown id', async ({ userDetailsPage }) => {
        await userDetailsPage.openUnknownUser();

        await userDetailsPage.checkSaysThereIsNoSuchUser();
    });
});
