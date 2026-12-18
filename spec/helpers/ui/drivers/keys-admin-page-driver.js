import { expectDisabled, expectPressed, expectText, expectThat, expectValue, expectVisible } from './assertions';
import { createDataTable } from './data-table';
import { createRoutedPageDriver } from './routed-page-driver';

/** The keys admin page, as Playwright sees it. Its table's rows are found by key name. */
export function createKeysAdminPageDriver(page) {
    const main = page.getByRole('main');
    const generateButton = main.getByRole('button', { name: 'Generate' });
    const table = createDataTable(page);
    // Key Id, Key Name, Algorithm and Expiration
    const algorithmOf = keyName => table.detailsIn(keyName).nth(2);
    const expirationOf = keyName => table.detailsIn(keyName).nth(3);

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
            // The browser's own writing of the local time, re-declared from the
            // app's, and its offset
            const { asShown, offsetMinutes } = await page.evaluate(local => {
                const date = new Date(local);
                const asShown = new Intl.DateTimeFormat(navigator.language, { dateStyle: 'medium', timeStyle: 'short' })
                    .format(date)
                    .replace(/\u202f/g, ' ');
                return { asShown, offsetMinutes: date.getTimezoneOffset() };
            }, expiration);

            expectThat(offsetMinutes !== 0, 'a browser timezone off UTC, or a wrong shift is invisible',
                'UTC', what);
            await table.showRow(keyName, what);
            await expectText(expirationOf(keyName), asShown, what);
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
