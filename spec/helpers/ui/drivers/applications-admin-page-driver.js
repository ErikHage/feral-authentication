import { expectDisabled, expectText, expectValue } from './assertions';
import { createDataTable } from './data-table';
import { createRoutedPageDriver } from './routed-page-driver';
import { chooseKey, selectField } from './select';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The applications admin page, as Playwright sees it. Its table's rows are found by name. */
export function createApplicationsAdminPageDriver(page) {
    const main = page.getByRole('main');
    const addButton = main.getByRole('button', { name: 'Add', exact: true });
    const table = createDataTable(page);

    // Dialogs open outside main
    const dialog = page.getByRole('dialog').filter({ hasText: 'Add Application' });

    return {
        ...createRoutedPageDriver(page, {
            name: 'the applications admin page',
            path: 'admin/applications',
            marker: main => main.getByText('Manage Applications', { exact: true }),
        }),

        async addApplication({ applicationName, applicationUrl, redirectUri }, key) {
            await addButton.click();
            await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(applicationName);
            await dialog.getByLabel('Url').fill(applicationUrl);
            if (redirectUri) {
                await dialog.getByLabel('Redirect URI').fill(redirectUri);
            }
            await chooseKey(page, selectField(page, dialog, 'Key'), key);
            await dialog.getByRole('button', { name: 'Create' }).click();
        },

        async openAddDialog() {
            await addButton.click();
        },

        async cannotCreateAnEmptyApplication() {
            const what = 'creating an application from an empty form';

            await expectValue(dialog.getByRole('textbox', { name: 'Name', exact: true }), '', what);
            await expectValue(dialog.getByLabel('Url'), '', what);
            await expectDisabled(dialog.getByRole('button', { name: 'Create' }), what);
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
