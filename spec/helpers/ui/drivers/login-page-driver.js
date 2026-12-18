import { expectMessageShown, expectUrl, expectValue, expectVisible } from './assertions';
import { messageSaying } from './messages';
import { createRoutedPageDriver } from './routed-page-driver';
import { urlOf } from './urls';

// For a URL to match literally inside a RegExp
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The login page, as Playwright sees it. */
export function createLoginPageDriver(page) {
    const usernameField = page.getByLabel('Username');
    const passwordField = page.getByLabel('Password');
    const submitButton = page.getByRole('button', { name: 'Submit' });
    // The message goes after 3s, well inside the assertion timeout
    const credentialsWrong = messageSaying(page, "Couldn't log in: the username or password is wrong");

    return {
        ...createRoutedPageDriver(page, {
            name: 'the login page',
            path: 'login',
            marker: main => main.getByRole('button', { name: 'Submit' }),
        }),

        /** Perhaps with the guard's note of the page to return to after logging in. */
        async isShown() {
            const what = 'showing the login page';

            await expectUrl(page, new RegExp(`^${escaped(urlOf('login'))}(\\?redirect=[^&]+)?$`), what);
            await expectVisible(submitButton, what);
        },

        async logIn(username, password) {
            await usernameField.fill(username);
            await passwordField.fill(password);
            await submitButton.click();
        },

        async saysTheUsernameOrPasswordIsWrong() {
            const what = 'logging in with the wrong password';

            await expectMessageShown(credentialsWrong, what);
            await expectUrl(page, urlOf('login'), what);
        },

        /** Ready to try again: the password is gone, and the username is still there. */
        async isReadyToTryAgainAs(username) {
            const what = 'after a refused login';

            await expectValue(passwordField, '', what);
            await expectValue(usernameField, username, what);
        },

        async goBack() {
            await page.goBack();
        },

        /** Shown in place of the applications page, to return there after logging in. */
        async isShownToReturnToTheApplicationsPage() {
            const what = 'going back to the applications page after logging out';

            await expectVisible(submitButton, what);
            await expectUrl(page, `${urlOf('login')}?redirect=/dashboard/applications`, what);
        },
    };
}
