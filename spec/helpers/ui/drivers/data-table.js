import { expectEventually } from './assertions';
import { selectField } from './select';

/**
 * The admin pages' tables, as Playwright sees them: a Vuetify data table in
 * `main`, with an Actions column of icons. A row is found by a cell that
 * reads `key` exactly: a username, or a role's name. A page whose key cell
 * can hold more, such as a chip after the username, says how that cell
 * reads with `keyCell`, a key to the cell's name.
 *
 * Not a page driver: page drivers build one to share its locators.
 */
export function createDataTable(page, { keyCell = key => key } = {}) {
    const main = page.getByRole('main');

    // The table pages at 10 rows, and the service lists in no particular order.
    // FrDataTable shows its footer, with the rows-per-page picker, only when the
    // rows don't fit on one page
    const rowsPerPage = selectField(page, main, 'Items per page:');
    const rowsPerPageValue = main.getByRole('combobox', { name: 'Items per page:' });

    const row = key => main.getByRole('row')
        .filter({ has: page.getByRole('cell', { name: keyCell(key), exact: true }) });

    return {
        row,

        /** Every cell but Actions, the one with buttons in it. */
        detailsIn: key => row(key).getByRole('cell').filter({ hasNot: page.getByRole('button') }),

        /** An Actions icon button, by its name: "Edit alice", "Delete admin". */
        action: (key, name) => row(key).getByRole('button', { name, exact: true }),

        /**
         * Waits for the row whose cell reads `key`, showing every row on one page if
         * it isn't on this one. The table pages at 10 rows, and a reload can cross
         * that after the first rows show: after a save, the old rows are in before
         * the new ones. So the footer is looked for until the row is there, not
         * once. "All" holds across later reloads.
         */
        async showRow(key, what) {
            await expectEventually(async () => {
                if (await row(key).count() > 0) {
                    return true;
                }
                if (await rowsPerPageValue.count() > 0
                    && await rowsPerPageValue.inputValue({ timeout: 1000 }) !== 'All') {
                    await rowsPerPage.click();
                    // Picked without moving the pointer: the option can sit where a toast
                    // shows, at the foot of the page, and a pointer over a toast pauses
                    // it and restarts its time, holding up the messages behind it
                    await page.getByRole('option', { name: 'All' }).dispatchEvent('click');
                }
                return false;
            }, `a row with a cell reading "${key}", every row on one page`, what);
        },
    };
}
