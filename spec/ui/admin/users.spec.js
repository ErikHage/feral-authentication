import { test } from '../../helpers/ui/ui-test';

test.describe('Users admin page', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, usersAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.checkIsShown();
    });

    test('adds a user', async ({ usersAdminPage }) => {
        await usersAdminPage.addUser('user: bob');

        await usersAdminPage.checkUserIsListed('user: bob');
    });

    test('deletes a user', async ({ usersAdminPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');

        await usersAdminPage.deleteUser('user: bob');

        await usersAdminPage.checkUserIsDeleted('user: bob');
    });

    test('renames a user', async ({ usersAdminPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');

        await usersAdminPage.renameUser('user: bob', 'firstName: Robert');

        await usersAdminPage.checkUserIsRenamed('user: bob', 'firstName: Robert');
    });

    test('suspends a user, who can then no longer log in', async ({
        usersAdminPage, authorizationAdminPage, loginPage,
    }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.nav.goToAuthorization();
        await authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication');
        await authorizationAdminPage.nav.goToUsers();

        await usersAdminPage.suspendUser('user: bob');
        await usersAdminPage.checkUserIsSuspended('user: bob');

        // His password is right: he has access, so only the suspension refuses him
        await usersAdminPage.appBar.logOut();
        await loginPage.checkIsShown();
        await loginPage.logIn('user: bob');
        await loginPage.checkLoginIsRejected();
    });

    test('reinstates a suspended user', async ({ usersAdminPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.suspendUser('user: bob');
        await usersAdminPage.checkUserIsSuspended('user: bob');

        await usersAdminPage.reinstateUser('user: bob');

        await usersAdminPage.checkUserIsReinstated('user: bob');
    });

    test('keeps Save disabled until the form is filled', async ({ usersAdminPage }) => {
        await usersAdminPage.startAddingUser();

        await usersAdminPage.checkCannotSaveYet();
    });

    test('searches the users by username', async ({ usersAdminPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.addUser('user: carol');
        await usersAdminPage.checkUserIsListed('user: carol');

        await usersAdminPage.searchFor('user: bob');

        await usersAdminPage.checkUserIsLeftOut('user: carol');
        await usersAdminPage.checkUserIsListed('user: bob');
    });

    test('says when no user matches the search', async ({ usersAdminPage }) => {
        await usersAdminPage.searchForNoOne();

        await usersAdminPage.checkNoUserMatches();
    });

    test('shows only the users in the status picked', async ({ usersAdminPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.addUser('user: carol');
        await usersAdminPage.suspendUser('user: bob');
        await usersAdminPage.checkUserIsSuspended('user: bob');
        await usersAdminPage.checkUserIsListed('user: carol');

        await usersAdminPage.showOnly('status: Active');
        await usersAdminPage.checkUserIsLeftOut('user: bob');
        await usersAdminPage.checkUserIsListed('user: carol');

        await usersAdminPage.showOnly('status: Suspended');
        await usersAdminPage.checkUserIsLeftOut('user: carol');
    });

    test('keeps the filters on a trip to a user\'s sessions and back', async ({ usersAdminPage, userSessionsPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.addUser('user: carol');
        await usersAdminPage.checkUserIsListed('user: carol');
        await usersAdminPage.searchFor('user: bob');
        await usersAdminPage.showOnly('status: Active');
        await usersAdminPage.checkUserIsLeftOut('user: carol');

        await usersAdminPage.openSessions('user: bob');
        await userSessionsPage.checkIsShown('user: bob');
        await usersAdminPage.goBack();

        await usersAdminPage.checkFiltersAreKept('user: bob', 'status: Active');
        await usersAdminPage.checkUserIsLeftOut('user: carol');
        await usersAdminPage.checkUserIsListed('user: bob');
    });
});
