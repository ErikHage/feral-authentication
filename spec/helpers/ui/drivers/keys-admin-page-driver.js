import { expectCount, expectEventually, expectText, expectThat, expectVisible } from './assertions';
import { createDataTable } from './data-table';
import { createRoutedPageDriver } from './routed-page-driver';
import { chooseOption, selectField } from './select';
import { localTimeAsShown } from './times';

/** The keys admin page, as Playwright sees it. Its table's rows are found by key name. */
export function createKeysAdminPageDriver(page) {
    const table = createDataTable(page);
    // Key Id, Key Name, Application (a link), Algorithm and Expiration, then the Actions, whose details button is a link
    const applicationOf = keyName => table.detailsIn(keyName).nth(2);
    const algorithmOf = keyName => table.detailsIn(keyName).nth(3);
    const expirationCellOf = keyName => table.detailsIn(keyName).nth(4);
    // The rows of the table's body, without the headings' row, each found by its Key Name cell
    const listedNames = () => page.getByRole('main').getByRole('table').getByRole('rowgroup').nth(1)
        .getByRole('row').filter({ has: page.getByRole('cell') })
        .evaluateAll(rows => rows.map(row => row.cells[1]?.textContent.trim() ?? ''));
    // Each filter group is named for what it filters; each chip in it is a button, pressed when picked
    const chipIn = (group, label) => page.getByRole('main').getByRole('group', { name: group, exact: true })
        .getByRole('button', { name: label, exact: true });
    // The time alone, without the Expired chip beside it
    const expirationOf = keyName => expirationCellOf(keyName).locator('span').first();
    const expiredChipOf = keyName => expirationCellOf(keyName).getByText('Expired', { exact: true });

    return {
        ...createRoutedPageDriver(page, {
            name: 'the keys admin page',
            path: 'admin/keys',
            marker: main => main.getByText('Manage Keys', { exact: true }),
        }),

        async listsKey({ keyName }) {
            const what = `listing the key ${keyName}`;

            await table.showRow(keyName, what);
            await expectVisible(table.row(keyName), what);
        },

        async listsTheApplication({ keyName }, applicationName) {
            const what = `listing the key ${keyName} as ${applicationName}'s`;

            await table.showRow(keyName, what);
            await expectVisible(applicationOf(keyName).getByRole('link', { name: applicationName, exact: true }), what);
        },

        async filterByName(keyName) {
            await page.getByRole('main').getByRole('textbox', { name: 'Name', exact: true }).fill(keyName);
        },

        async filterByApplication(applicationName) {
            await chooseOption(page, selectField(page, page.getByRole('main'), 'Application'), applicationName);
        },

        async filterByAlgorithm(algorithm) {
            await chipIn('Algorithm', algorithm).click();
        },

        async filterByExpiry(expiry) {
            await chipIn('Expiry', expiry).click();
        },

        /** In any order: the service lists in none. An empty list reads as one row, saying so. */
        async listsOnly(keys) {
            const expected = keys.map(({ keyName }) => keyName).sort();

            await expectEventually(
                async () => JSON.stringify((await listedNames()).sort()) === JSON.stringify(expected),
                `only ${expected.join(', ')} listed`, `listing only ${expected.join(', ')}`);
        },

        async listsTheAlgorithm({ keyName, algorithm }) {
            const what = `listing the algorithm of the key ${keyName}`;

            await table.showRow(keyName, what);
            await expectText(algorithmOf(keyName), algorithm, what);
        },

        /**
         * The table lists the expiration entered in local time as the same
         * local time, after its trip to the service and back in UTC.
         */
        async listsTheExpirationAsEntered({ keyName, expiration }) {
            const what = `listing the expiration of the key ${keyName}`;
            const { asShown, offsetMinutes } = await localTimeAsShown(page, expiration);

            expectThat(offsetMinutes !== 0, 'a browser timezone off UTC, or a wrong shift is invisible',
                'UTC', what);
            await table.showRow(keyName, what);
            await expectText(expirationOf(keyName), asShown, what);
        },

        async marksTheKeyExpired({ keyName }) {
            const what = `marking the key ${keyName} expired`;

            await table.showRow(keyName, what);
            await expectVisible(expiredChipOf(keyName), what);
        },

        async doesNotMarkTheKeyExpired({ keyName }) {
            const what = `leaving the key ${keyName} unmarked, as it hasn't expired`;

            await table.showRow(keyName, what);
            await expectVisible(expirationOf(keyName), what);
            await expectCount(expiredChipOf(keyName), 0, what);
        },

        async openDetails({ keyName }) {
            await table.showRow(keyName, `opening the details of the key ${keyName}`);
            await table.row(keyName).getByRole('link', { name: `Details of ${keyName}`, exact: true }).click();
        },
    };
}
