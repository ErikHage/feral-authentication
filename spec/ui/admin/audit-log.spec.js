import { test } from '../../helpers/ui/ui-test';

test.describe('The audit log', () => {
    // Bob, a new user, suspended: two events of his, the newest in the log
    test.beforeEach(async ({ loginPage, applicationPickerPage, usersAdminPage, userDetailsPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToUsers();
        await usersAdminPage.addUser('user: bob');
        await usersAdminPage.checkUserIsListed('user: bob');
        await usersAdminPage.openDetails('user: bob');
        await userDetailsPage.suspendUser('user: bob');
        await userDetailsPage.checkUserIsSuspended('user: bob');
    });

    test("shows a user's events, newest first, from a click on their name", async ({ usersAdminPage, auditLogPage }) => {
        await usersAdminPage.nav.goToAuditLog();
        await auditLogPage.checkIsShown();

        await auditLogPage.filterByAction('action: User suspended');
        await auditLogPage.showOnlyEventsOf('user: bob');
        await auditLogPage.clearActionFilter();

        await auditLogPage.checkEventsOf('user: bob', 'by: admin', 'actions: User suspended, User created');
    });

    test('keeps its filters when reloaded', async ({ usersAdminPage, auditLogPage }) => {
        await usersAdminPage.nav.goToAuditLog();
        await auditLogPage.filterByAction('action: User suspended');
        await auditLogPage.showOnlyEventsOf('user: bob');
        await auditLogPage.clearActionFilter();

        await auditLogPage.reload();

        await auditLogPage.checkEventsOf('user: bob', 'by: admin', 'actions: User suspended, User created');
    });
});
