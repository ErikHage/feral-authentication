import { expectEventually, expectText, expectUrl, expectVisible } from './assertions';
import { createRoutedPageDriver } from './routed-page-driver';
import { chooseOption, selectField } from './select';
import { urlOf } from './urls';

// Re-declared, not imported: the address a filtered view can be linked by
const filteredToUserUrl = new RegExp(
    `^${urlOf('admin/audit-log').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\?(.+&)?targetType=user&targetId=[0-9a-f-]{36}(&.*)?$`);

/**
 * The audit log, as Playwright sees it: a table of events, newest first,
 * with When, Who, Action, Target and Details, and filters above it.
 */
export function createAuditLogPageDriver(page) {
    const main = page.getByRole('main');
    const table = main.getByRole('table', { name: 'Audit events, newest first' });
    const rows = table.locator('tbody tr');
    const column = n => rows.locator(`td:nth-child(${n})`);
    const actionField = selectField(page, main, 'Action');

    return {
        ...createRoutedPageDriver(page, {
            name: 'the audit log',
            path: 'admin/audit-log',
            marker: main => main.getByRole('table', { name: 'Audit events, newest first' }),
        }),

        async filterByAction(action) {
            await chooseOption(page, actionField, action);
        },

        // Done once the address has no action, so a reload straight after keeps the rest
        async clearActionFilter() {
            await actionField.getByRole('button', { name: /^Clear/ }).click();
            await expectEventually(() => !new URL(page.url()).searchParams.has('action'),
                'the address to hold no action', 'clearing the Action filter');
        },

        async showOnlyEventsOf(username) {
            await main.getByRole('button', { name: `Show only the events of ${username}`, exact: true }).first().click();
        },

        async listsEventsOf(username, actorUsername, actions) {
            const what = `listing the events of ${username}`;

            await expectUrl(page, filteredToUserUrl, what);
            await expectVisible(main.getByText(`User: ${username}`, { exact: true }), what);
            await expectText(column(3), actions, what);
            await expectText(column(2), actions.map(() => actorUsername), what);
            await expectText(column(4), actions.map(() => `${username}User`), what);
        },
    };
}
