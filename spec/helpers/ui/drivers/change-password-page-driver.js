import { expectMessageShown, expectUrl, expectVisible } from './assertions';
import { messageSaying } from './messages';
import { createRoutedPageDriver } from './routed-page-driver';
import { urlOf } from './urls';

// For a URL to match literally inside a RegExp
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The page where a user chooses the new password an admin asked for, as Playwright sees it. */
export function createChangePasswordPageDriver(page) {
    const main = page.getByRole('main');
    const heading = main.getByRole('heading', { name: 'Choose a New Password' });
    const field = label => main.getByRole('textbox', { name: label, exact: true });

    return {
        ...createRoutedPageDriver(page, {
            name: 'the change-password page',
            path: 'change-password',
            marker: () => heading,
        }),

        /** With the guard's note of the page to go on to. */
        async isShown() {
            const what = 'showing the change-password page';

            await expectUrl(page, new RegExp(`^${escaped(urlOf('change-password'))}(\\?redirect=[^&]+)?$`), what);
            await expectVisible(heading, what);
        },

        async choosePassword(currentPassword, newPassword) {
            await field('Current Password').fill(currentPassword);
            await field('New Password').fill(newPassword);
            await field('Confirm New Password').fill(newPassword);
            await main.getByRole('button', { name: 'Change', exact: true }).click();
        },

        async saysThePasswordChanged() {
            await expectMessageShown(messageSaying(page, 'Password changed. Your other sessions have ended.'),
                'choosing a new password');
        },

        async logOut() {
            await main.getByRole('button', { name: 'Log out', exact: true }).click();
        },
    };
}
