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
 * each text in a group its label names, then the names as fields, and its
 * actions as icon buttons named for the user. Its path holds the user's id,
 * so it's reached from the users page, not opened; an unknown id is opened,
 * to see the page say so.
 */
export function createUserDetailsPageDriver(page) {
    const main = page.getByRole('main');
    const heading = main.getByRole('heading', { name: 'User Details' });
    // Each detail is a group named by its label, as a screen reader finds it
    const detail = label => main.getByRole('group', { name: label, exact: true });
    const field = label => main.getByRole('textbox', { name: label, exact: true });
    const saveButton = main.getByRole('button', { name: 'Save', exact: true });
    const action = (name, username) => main.getByRole('button', { name: `${name} ${username}`, exact: true });

    // Dialogs open outside main
    const suspendDialog = page.getByRole('dialog').filter({ hasText: 'Suspend User' });
    const deleteDialog = page.getByRole('dialog').filter({ hasText: 'Delete User' });
    const resetDialog = page.getByRole('dialog', { name: 'Reset Password', exact: true });
    const resetField = label => resetDialog.getByRole('textbox', { name: label, exact: true });

    /** After a suspension or reinstatement: the service's message, then the status and the action it offers now. */
    async function showsSuspension(username, suspended, message, what) {
        await expectMessageShown(messageSaying(page, message), what);
        await expectText(detail('Status'), suspended ? 'Suspended' : 'Active', what);
        await expectVisible(action(suspended ? 'Reinstate' : 'Suspend', username), what);
    }

    /** A button the admin can't use on themself: off, and its tooltip says why. */
    async function isOffSaying(button, reason, what) {
        await expectDisabled(button, what);
        // A disabled button takes no pointer events, so the tooltip's wrapper is hovered. Every
        // icon has a tooltip, so this one is found by what it says
        await button.locator('..').hover();
        await expectVisible(page.getByRole('tooltip').filter({ hasText: reason }), what);
    }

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

        async resetPassword({ username }, newPassword, mustChangePassword) {
            await action('Reset password of', username).click();
            await expectText(resetDialog.getByRole('cell'), username, `confirming the password reset of ${username}`);
            await resetField('New Password').fill(newPassword);
            await resetField('Confirm New Password').fill(newPassword);
            await resetDialog.getByRole('checkbox', { name: 'Ask them to choose a new password at next sign-in' })
                .setChecked(mustChangePassword);
            await resetDialog.getByRole('button', { name: 'Reset', exact: true }).click();
        },

        async showsThePasswordReset({ username }) {
            const what = `resetting the password of ${username}`;

            await expectMessageShown(messageSaying(page, 'Password reset.'), what);
            await expectCount(resetDialog, 0, `${what}, which closes the dialog`);
        },

        /** Beside their status, a chip says when they must choose a new password. */
        async showsWhetherThePasswordMustChange({ username }, mustChange) {
            const what = `showing whether ${username} must choose a new password (${mustChange ? 'yes' : 'no'})`;

            await expectCount(detail('Status').getByText('Must change password', { exact: true }), mustChange ? 1 : 0, what);
        },

        async suspendUser({ username }) {
            await action('Suspend', username).click();
            await expectText(suspendDialog.getByRole('cell'), username, `confirming the suspension of ${username}`);
            await suspendDialog.getByRole('button', { name: 'Suspend', exact: true }).click();
        },

        async showsTheUserSuspended({ username }) {
            await showsSuspension(username, true, 'User suspended.', `suspending the user ${username}`);
        },

        /** Reinstating asks nothing first. */
        async reinstateUser({ username }) {
            await action('Reinstate', username).click();
        },

        async showsTheUserReinstated({ username }) {
            await showsSuspension(username, false, 'User reinstated.', `reinstating the user ${username}`);
        },

        /** Confirms in the Delete dialog; the page then goes back to the users. */
        async deleteUser({ username }) {
            await action('Delete', username).click();
            await expectText(deleteDialog.getByRole('cell'), username, `confirming the deletion of ${username}`);
            await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
        },

        async cannotSuspendOrDeleteThemself({ username }) {
            const what = `looking at their own page, as ${username}`;

            await expectVisible(heading, what);
            await isOffSaying(action('Suspend', username), "You can't suspend yourself", what);
            await page.mouse.move(0, 0);
            await isOffSaying(action('Delete', username), "You can't delete yourself", what);
        },

        async cannotResetTheirOwnPassword({ username }) {
            const what = `looking at their own page, as ${username}`;

            await expectVisible(heading, what);
            await isOffSaying(action('Reset password of', username), 'Change yours on your Profile', what);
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
