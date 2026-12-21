import { expectDisabled, expectPressed, expectText, expectValue } from './assertions';
import { createDataTable } from './data-table';
import { createRoutedPageDriver } from './routed-page-driver';
import { localDateYearsOn } from './times';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The applications admin page, as Playwright sees it. Its table's rows are found by name. */
export function createApplicationsAdminPageDriver(page) {
    const main = page.getByRole('main');
    const addButton = main.getByRole('button', { name: 'Add', exact: true });
    const table = createDataTable(page);

    // Dialogs open outside main
    const dialog = page.getByRole('dialog').filter({ hasText: 'Add Application' });
    const nameField = dialog.getByRole('textbox', { name: 'Name', exact: true });
    const keyNameField = dialog.getByRole('textbox', { name: 'Key Name', exact: true });
    const expirationField = dialog.getByLabel('Key Expiration');
    // A segmented control: a group of buttons, the picked one pressed
    const algorithmButton = algorithm => dialog.getByRole('group', { name: 'Algorithm' })
        .getByRole('button', { name: algorithm, exact: true });

    return {
        ...createRoutedPageDriver(page, {
            name: 'the applications admin page',
            path: 'admin/applications',
            marker: main => main.getByText('Manage Applications', { exact: true }),
        }),

        /** With its first key: `expiration` as a datetime-local field takes it. */
        async addApplication({ applicationName, applicationUrl, redirectUri }, { keyName, algorithm, expiration }) {
            await addButton.click();
            await nameField.fill(applicationName);
            await dialog.getByLabel('Url').fill(applicationUrl);
            if (redirectUri) {
                await dialog.getByLabel('Redirect URI').fill(redirectUri);
            }
            await keyNameField.fill(keyName);
            await algorithmButton(algorithm).click();
            await expirationField.fill(expiration);
            await dialog.getByRole('button', { name: 'Create' }).click();
        },

        async openAddDialog() {
            await addButton.click();
        },

        async typeApplicationName(applicationName) {
            await nameField.fill(applicationName);
        },

        async cannotCreateAnEmptyApplication() {
            const what = 'creating an application from an empty form';

            await expectValue(nameField, '', what);
            await expectValue(dialog.getByLabel('Url'), '', what);
            await expectDisabled(dialog.getByRole('button', { name: 'Create' }), what);
        },

        /** Only the date of the expiration is checked: the minute can turn while the dialog is open. */
        async offersFirstKey(applicationName) {
            const what = `offering a first key for ${applicationName}`;
            const date = await localDateYearsOn(page, 2);

            await expectValue(keyNameField, `${applicationName} 1`, what);
            await expectPressed(algorithmButton('EdDSA'), what);
            await expectValue(expirationField, new RegExp(`^${date}T\\d{2}:\\d{2}$`), what);
        },

        /** A new application: a key id, and no previous one. */
        async listsNewApplication({ applicationName, applicationUrl }) {
            const what = `listing the application ${applicationName}`;

            await table.showRow(applicationName, what);
            await expectText(table.detailsIn(applicationName), [applicationName, applicationUrl, uuid, ''], what);
        },

        async openDetails(applicationName) {
            await table.showRow(applicationName, `opening the details of ${applicationName}`);
            await table.action(applicationName, `Edit ${applicationName}`).click();
        },
    };
}
