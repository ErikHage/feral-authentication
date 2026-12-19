import {
    expectCount, expectDisabled, expectPressed, expectText, expectThat, expectValue, expectVisible,
} from './assertions';
import { createDataTable } from './data-table';
import { createRoutedPageDriver } from './routed-page-driver';
import { localTimeAsShown } from './times';

/** The keys admin page, as Playwright sees it. Its table's rows are found by key name. */
export function createKeysAdminPageDriver(page) {
    const main = page.getByRole('main');
    const generateButton = main.getByRole('button', { name: 'Generate' });
    const table = createDataTable(page);
    // Key Id, Key Name, Algorithm and Expiration, then the Actions, whose details button is a link
    const algorithmOf = keyName => table.detailsIn(keyName).nth(2);
    const expirationCellOf = keyName => table.detailsIn(keyName).nth(3);
    // The time alone, without the Expired chip beside it
    const expirationOf = keyName => expirationCellOf(keyName).locator('span').first();
    const expiredChipOf = keyName => expirationCellOf(keyName).getByText('Expired', { exact: true });

    // Dialogs open outside main
    const dialog = page.getByRole('dialog').filter({ hasText: 'Generate Key' });
    const nameField = dialog.getByLabel('Key Name');
    const expirationField = dialog.getByLabel('Expiration Date');
    // A segmented control: a group of buttons, the picked one pressed
    const algorithmButton = algorithm => dialog.getByRole('group', { name: 'Algorithm' })
        .getByRole('button', { name: algorithm, exact: true });

    return {
        ...createRoutedPageDriver(page, {
            name: 'the keys admin page',
            path: 'admin/keys',
            marker: main => main.getByText('Manage Keys', { exact: true }),
        }),

        /** `expiration` as a datetime-local field takes it, e.g. 2030-06-01T10:00. */
        async generateKey({ keyName, expiration, algorithm }) {
            await generateButton.click();
            await nameField.fill(keyName);
            await expirationField.fill(expiration);
            await algorithmButton(algorithm).click();
            await dialog.getByRole('button', { name: 'Generate' }).click();
        },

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

        async openGenerateDialog() {
            await generateButton.click();
        },

        async cannotGenerateFromAnEmptyForm() {
            const what = 'generating a key from an empty form';

            await expectValue(nameField, '', what);
            await expectValue(expirationField, '', what);
            await expectDisabled(dialog.getByRole('button', { name: 'Generate' }), what);
        },

        async picksTheAlgorithm(algorithm) {
            await expectPressed(algorithmButton(algorithm), `picking ${algorithm} for a new key`);
        },
    };
}
