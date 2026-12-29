import {
    expectCount, expectDisabled, expectEventually, expectMessageShown, expectText, expectUrl, expectValue, expectVisible,
} from './assertions';
import { messageSaying } from './messages';
import { openPath, urlOf } from './urls';

// The id in the path is the service's, which a test never sees
const userUrl = new RegExp(`^${urlOf('admin/users/').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^/]+)$`);

// An id no user has: the service answers 404 for it
const unknownUserPath = 'admin/users/ui-no-such-user';

/**
 * One user's details page, as Playwright sees it: what can't be changed,
 * each text in a group its label names, then the names as fields. Its path
 * holds the user's id, so it's reached from the users page, not opened; an
 * unknown id is opened, to see the page say so.
 */
export function createUserDetailsPageDriver(page) {
    const main = page.getByRole('main');
    const heading = main.getByRole('heading', { name: 'User Details' });
    // Each detail is a group named by its label, as a screen reader finds it
    const detail = label => main.getByRole('group', { name: label, exact: true });
    const field = label => main.getByRole('textbox', { name: label, exact: true });
    const saveButton = main.getByRole('button', { name: 'Save', exact: true });

    // The id the page is at, once it's there
    async function shownUserId(what) {
        await expectUrl(page, userUrl, what);
        return userUrl.exec(page.url())[1];
    }

    return {
        async showsUser({ username, email, firstName, lastName }) {
            const what = `showing the details of the user ${username}`;

            const userId = await shownUserId(what);
            await expectVisible(heading, what);
            await expectText(detail('User Id'), userId, what);
            await expectText(detail('Username'), username, what);
            await expectText(detail('Email'), email, what);
            await expectText(detail('Status'), 'Active', what);
            await expectValue(field('First Name'), firstName, what);
            await expectValue(field('Last Name'), lastName, what);
        },

        /** The copy button shows on hover, and copies the whole id. */
        async copiesUserId({ username }) {
            const what = `copying the id of the user ${username}`;

            const userId = await shownUserId(what);
            await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
            await detail('User Id').hover();
            await detail('User Id').getByRole('button', { name: 'Copy to clipboard', exact: true }).click();
            await expectEventually(async () => await page.evaluate(() => navigator.clipboard.readText()) === userId,
                'the clipboard to hold the user id', what);
        },

        async renameUser(firstName) {
            await field('First Name').fill(firstName);
            await saveButton.click();
        },

        /** After `renameUser`: the service's message, then the field as the page reloaded it. */
        async showsTheUserRenamed({ username }, firstName) {
            const what = `renaming the user ${username} to ${firstName}`;

            await expectMessageShown(messageSaying(page, 'User updated successfully!'), what);
            await expectValue(field('First Name'), firstName, what);
            // Once reloaded, there's nothing left to save
            await expectDisabled(saveButton, what);
        },

        async openUnknownUser() {
            await openPath(page, unknownUserPath);
        },

        async saysThereIsNoSuchUser() {
            const what = 'opening the page of a user who does not exist';

            await expectUrl(page, urlOf(unknownUserPath), what);
            await expectVisible(heading, what);
            await expectVisible(main.getByText('No user with this id', { exact: true }), what);
            await expectCount(detail('Username'), 0, what);
        },
    };
}
