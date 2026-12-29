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

    test('shows only the users in the status picked', async ({ usersAdminPage, userDetailsPage }) => {
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.addUser('user: carol');
        await usersAdminPage.openDetails('user: bob');
        await userDetailsPage.suspendUser('user: bob');
        await userDetailsPage.checkUserIsSuspended('user: bob');
        await userDetailsPage.breadcrumbs.goToUsers();
        await usersAdminPage.checkUserIsListedAsSuspended('user: bob');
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
