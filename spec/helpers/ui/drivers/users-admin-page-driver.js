import {
    expectCount, expectDisabled, expectMessageShown, expectText, expectValue, expectVisible,
} from './assertions';
import { createDataTable } from './data-table';
import { createListFilters } from './list-filters';
import { messageSaying } from './messages';
import { createRoutedPageDriver } from './routed-page-driver';
import { openPath } from './urls';

// The Last Login column: an em dash until the user first logs in, then a local
// time as en-US writes it, Playwright's default locale: "Dec 18, 2026, 1:05 PM"
const neverOrATime = /^(—|[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M)$/;

/** The users admin page, as Playwright sees it. Its table's rows are found by username. */
export function createUsersAdminPageDriver(page) {
    const main = page.getByRole('main');
    const addButton = main.getByRole('button', { name: 'Add', exact: true });
    const table = createDataTable(page);
    const filters = createListFilters(page, { path: 'admin/users', searchLabel: 'Search users', noMatch: 'No user matches' });

    // Dialogs open outside main
    const userDialog = page.getByRole('dialog').filter({ hasText: /Add User|Edit User/ });
    const deleteDialog = page.getByRole('dialog').filter({ hasText: 'Delete User' });
    const suspendDialog = page.getByRole('dialog').filter({ hasText: 'Suspend User' });

    /** After a suspension or reinstatement: the service's message, then the row as it reads now. */
    async function listsUserWithSuspension({ firstName, lastName, email, username }, suspended, message, what) {
        await expectMessageShown(messageSaying(page, message), what);
        await table.showRow(username, what);
        await expectText(table.detailsIn(username),
            [firstName, lastName, username, email, neverOrATime, suspended ? 'Y' : 'N'], what);
        await expectVisible(table.action(username, `${suspended ? 'Reinstate' : 'Suspend'} ${username}`), what);
    }

    return {
        ...createRoutedPageDriver(page, {
            name: 'the users admin page',
            path: 'admin/users',
            marker: main => main.getByRole('textbox', { name: 'Search users', exact: true }),
        }),

        /** Goes to `/admin`, which has no page of its own. */
        async openArea() {
            await openPath(page, 'admin');
        },

        async openDetails(username) {
            await table.showRow(username, `opening the details of ${username}`);
            await table.row(username).getByRole('link', { name: `Details of ${username}`, exact: true }).click();
        },

        async manageAccess(username) {
            await table.showRow(username, `managing the access of ${username}`);
            // A link, as it leads to another page
            await table.row(username).getByRole('link', { name: `Manage access of ${username}`, exact: true }).click();
        },

        async openSessions(username) {
            await table.showRow(username, `opening the sessions of ${username}`);
            await table.row(username).getByRole('link', { name: `Sessions of ${username}`, exact: true }).click();
        },

        async addUser({ firstName, lastName, email, username, password }) {
            await addButton.click();
            await userDialog.getByLabel('First Name').fill(firstName);
            await userDialog.getByLabel('Last Name').fill(lastName);
            await userDialog.getByLabel('Email').fill(email);
            await userDialog.getByLabel('Username').fill(username);
            // By role: the show-password button is labelled "Password…" too
            await userDialog.getByRole('textbox', { name: 'Password' }).fill(password);
            await userDialog.getByRole('button', { name: 'Save' }).click();
        },

        async openAddDialog() {
            await addButton.click();
        },

        async cannotSaveAnEmptyUser() {
            const what = 'saving a user from an empty form';

            await expectValue(userDialog.getByLabel('First Name'), '', what);
            await expectValue(userDialog.getByRole('textbox', { name: 'Password' }), '', what);
            await expectDisabled(userDialog.getByRole('button', { name: 'Save' }), what);
        },

        /** A user who isn't suspended, and may or may not have logged in. */
        async listsUser({ firstName, lastName, email, username }) {
            const what = `listing the user ${username}`;

            await table.showRow(username, what);
            await expectText(table.detailsIn(username), [firstName, lastName, username, email, neverOrATime, 'N'], what);
        },

        async renameUser(username, firstName) {
            await table.showRow(username, `renaming ${username}`);
            await table.action(username, `Edit ${username}`).click();
            await userDialog.getByLabel('First Name').fill(firstName);
            await userDialog.getByRole('button', { name: 'Save' }).click();
        },

        async listsTheUserRenamed(username, newFirstName) {
            const what = `renaming ${username} to ${newFirstName}`;

            await expectMessageShown(messageSaying(page, 'User updated successfully!'), what);
            await expectText(table.detailsIn(username).first(), newFirstName, what);
        },

        async deleteUser(username) {
            await table.showRow(username, `deleting ${username}`);
            await table.action(username, `Delete ${username}`).click();
            await expectText(deleteDialog.getByRole('cell'), username, `confirming the deletion of ${username}`);
            await deleteDialog.getByRole('button', { name: 'Delete' }).click();
        },

        async suspendUser(username) {
            await table.showRow(username, `suspending ${username}`);
            await table.action(username, `Suspend ${username}`).click();
            await expectText(suspendDialog.getByRole('cell'), username, `confirming the suspension of ${username}`);
            await suspendDialog.getByRole('button', { name: 'Suspend' }).click();
        },

        async listsUserAsSuspended(user) {
            await listsUserWithSuspension(user, true, 'User suspended.', `suspending the user ${user.username}`);
        },

        /** Reinstating asks nothing first. */
        async reinstateUser(username) {
            await table.showRow(username, `reinstating ${username}`);
            await table.action(username, `Reinstate ${username}`).click();
        },

        async listsUserAsReinstated(user) {
            await listsUserWithSuspension(user, false, 'User reinstated.', `reinstating the user ${user.username}`);
        },

        async searchFor(username) {
            await filters.search(username);
        },

        // Matches nobody: the suite's users are named after their test, not this
        async searchForNoOne() {
            await filters.search('no user has this name');
        },

        async showOnly(status) {
            await filters.pickStatus(status);
        },

        async goBack() {
            await filters.goBack();
        },

        async showsNoUserMatches() {
            await filters.showsNoMatch('searching for a user no one is called');
        },

        /** The row was listed before the filter, so waiting for it to go is safe. */
        async leavesOutUser(username) {
            await expectCount(table.row(username), 0, `filtering out the user ${username}`);
        },

        async keepsTheFilters(username, status) {
            const what = `coming back to the users filtered by ${username}`;

            await filters.searchIsKept(username, what);
            await filters.statusIsPicked(status, what);
        },

        /** After `deleteUser`: the row was there, so waiting for it to go is safe. */
        async noLongerListsUser(username) {
            const what = `deleting the user ${username}`;

            await expectCount(table.row(username), 0, what);
        },
    };
}
