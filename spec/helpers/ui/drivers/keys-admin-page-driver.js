import { expectCount, expectText, expectThat, expectVisible } from './assertions';
import { createDataTable } from './data-table';
import { createRoutedPageDriver } from './routed-page-driver';
import { localTimeAsShown } from './times';

/** The keys admin page, as Playwright sees it. Its table's rows are found by key name. */
export function createKeysAdminPageDriver(page) {
    const table = createDataTable(page);
    // Key Id, Key Name, Algorithm and Expiration, then the Actions, whose details button is a link
    const algorithmOf = keyName => table.detailsIn(keyName).nth(2);
    const expirationCellOf = keyName => table.detailsIn(keyName).nth(3);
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
