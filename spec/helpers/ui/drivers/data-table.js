import { selectField } from './select';

/**
 * The admin pages' tables, as Playwright sees them: a Vuetify data table in
 * `main`, with an Actions column of icons. A row is found by a cell that
 * reads `key` exactly: a username, or a role's scope.
 *
 * Not a page driver: page drivers build one to share its locators.
 */
export function createDataTable(page) {
    const main = page.getByRole('main');

    // The table pages at 10 rows, and the service lists in no particular order.
    // FrDataTable shows its footer, with the rows-per-page picker, only when the
    // rows don't fit on one page
    const rowsPerPage = selectField(page, main, 'Items per page:');
    const rowsPerPageValue = main.getByRole('combobox', { name: 'Items per page:' });
    const firstRow = main.getByRole('row').filter({ has: page.getByRole('cell') }).first();

    const row = key => main.getByRole('row')
        .filter({ has: page.getByRole('cell', { name: key, exact: true }) });

    return {
        row,

        /** Every cell but Actions, the one with buttons in it. */
        detailsIn: key => row(key).getByRole('cell').filter({ hasNot: page.getByRole('button') }),

        /** An Actions icon, by its name: "Edit alice", "Delete feral/admin". */
        action: (key, name) => row(key).getByRole('button', { name, exact: true }),

        /** Shows every row on one page, so no row is out of sight on another. */
        async showAllRows() {
            // Once the rows are in, the footer is there only if they need more than one page
            await firstRow.waitFor();
            if (await rowsPerPageValue.count() === 0) {
                return;
            }
            // The input holds the shown option's title
            if (await rowsPerPageValue.inputValue() !== 'All') {
                await rowsPerPage.click();
                // Picked without moving the pointer: the option can sit where a toast
                // shows, at the foot of the page, and a pointer over a toast pauses
                // it and restarts its time, holding up the messages behind it
                await page.getByRole('option', { name: 'All' }).dispatchEvent('click');
            }
        },
    };
}
