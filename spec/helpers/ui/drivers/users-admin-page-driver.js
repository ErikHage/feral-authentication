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

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The Username cell: the username, then a Suspended chip if they are
const usernameCell = username => new RegExp(`^${escaped(username)}(\\s*Suspended)?$`);
const suspendedUsername = username => new RegExp(`^${escaped(username)}\\s*Suspended$`);

/**
 * The users admin page, as Playwright sees it. Its table's rows are found by
 * username, with or without the Suspended chip after it. Editing, suspending
 * and deleting a user are on their own page.
 */
export function createUsersAdminPageDriver(page) {
    const main = page.getByRole('main');
    const addButton = main.getByRole('button', { name: 'Add', exact: true });
    const table = createDataTable(page, { keyCell: usernameCell });
    // Every cell but Actions, whose icons all lead to other pages, so are links, not buttons
    const detailsIn = username => table.row(username).getByRole('cell').filter({ hasNot: page.getByRole('link') });
    const filters = createListFilters(page, { path: 'admin/users', searchLabel: 'Search users', noMatch: 'No user matches' });

    // Dialogs open outside main
    const userDialog = page.getByRole('dialog').filter({ hasText: 'Add User' });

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

        async addUser({ firstName, lastName, email, username, password }, mustChangePassword) {
            await addButton.click();
            await userDialog.getByLabel('First Name').fill(firstName);
            await userDialog.getByLabel('Last Name').fill(lastName);
            await userDialog.getByLabel('Email').fill(email);
            await userDialog.getByLabel('Username').fill(username);
            // By role: the show-password button is labelled "Password…" too
            await userDialog.getByRole('textbox', { name: 'Password' }).fill(password);
            await userDialog.getByRole('checkbox', { name: 'Ask them to choose a new password at first sign-in' })
                .setChecked(mustChangePassword);
            await userDialog.getByRole('button', { name: 'Save' }).click();
            // The save reloads the list, which the service sends in no fixed order.
            // Until the new user is listed, that reload is still to come, and can
            // move a row found now onto another page from under the next click
            await table.showRow(username, `adding the user ${username}`);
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

        /** A user who isn't suspended, so no chip follows their username, and may or may not have logged in. */
        async listsUser({ firstName, lastName, email, username }) {
            const what = `listing the user ${username}`;

            await table.showRow(username, what);
            await expectText(detailsIn(username), [firstName, lastName, username, email, neverOrATime], what);
        },

        /** A suspended user: the Suspended chip follows their username. */
        async listsUserAsSuspended({ firstName, lastName, email, username }) {
            const what = `listing the user ${username} as suspended`;

            await table.showRow(username, what);
            await expectText(detailsIn(username),
                [firstName, lastName, suspendedUsername(username), email, neverOrATime], what);
            await expectVisible(table.row(username).getByText('Suspended', { exact: true }), what);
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

        /**
         * After a delete on the user's page, which comes back here: the service's
         * message, then no row. The row was there, so waiting for it to go is safe.
         */
        async noLongerListsUser(username) {
            const what = `deleting the user ${username}`;

            await expectMessageShown(messageSaying(page, 'User deleted successfully.'), what);
            await expectCount(table.row(username), 0, what);
        },
    };
}
