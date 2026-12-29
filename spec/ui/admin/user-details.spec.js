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
    });

    test('says there is no user with an unknown id', async ({ userDetailsPage }) => {
        await userDetailsPage.openUnknownUser();

        await userDetailsPage.checkSaysThereIsNoSuchUser();
    });
});
