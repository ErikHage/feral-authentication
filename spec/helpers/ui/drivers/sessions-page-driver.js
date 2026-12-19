import {
    expectCount, expectDisabled, expectText, expectVisible,
} from './assertions';
import { createRoutedPageDriver } from './routed-page-driver';

/**
 * The logged-in user's sessions page, as Playwright sees it: a card per
 * session, named by its id, titled by its application, and marked "This
 * session" on the one the browser is using. Each detail is a group named by
 * its label, holding the value as text.
 */
export function createSessionsPageDriver(page) {
    const main = page.getByRole('main');
    const cards = main.getByRole('region', { name: /^Session / });
    // Relative to the page, as a filter's `has` looks inside each card
    const thisSession = page.getByText('This session', { exact: true });
    const currentSession = cards.filter({ has: thisSession });
    const remoteSessions = cards.filter({ hasNot: thisSession });
    const revoke = card => card.getByRole('button', { name: 'Revoke' });
    const detail = (card, label) => card.getByRole('group', { name: label, exact: true });
    // The card's title is no heading, so it goes by the card's class for it
    const titleOf = card => card.locator('.v-card-title');
    const subtitleOf = card => card.locator('.v-card-subtitle');

    return {
        ...createRoutedPageDriver(page, {
            name: 'the sessions page',
            path: 'dashboard/sessions',
            marker: main => main.getByRole('heading', { name: 'Active Sessions' }),
        }),

        async marksTheCurrentSession() {
            const what = 'marking the current session';

            await expectCount(currentSession, 1, what);
            await expectDisabled(revoke(currentSession), what);
        },

        /** The one session from another device. */
        async revokeTheRemoteSession() {
            await expectCount(remoteSessions, 1, 'finding the session from another device');
            await revoke(remoteSessions).click();
        },

        /** After `revokeTheRemoteSession`: the card was there, so waiting for it to go is safe. */
        async noLongerListsARemoteSession() {
            await expectCount(remoteSessions, 0, 'revoking the session from another device');
        },

        async showsTheApplication(applicationName) {
            const what = "naming the current session's application";

            await expectCount(currentSession, 1, what);
            await expectText(titleOf(currentSession), applicationName, what);
        },

        async showsNoRolesForTheCurrentSession() {
            const what = 'saying the current session has no roles';

            await expectCount(currentSession, 1, what);
            await expectText(detail(currentSession, 'Authorization'), 'No roles', what);
            // Said in words, not as a chip, which would read as a role. A chip has no role of its own, so by class
            await expectCount(detail(currentSession, 'Authorization').locator('.fr-chip'), 0, what);
        },

        /**
         * A session made by logging in, with no sign-in: its own expiration,
         * as text, under no device. Nothing on the card can be typed into.
         */
        async showsTheCurrentSessionsExpiration() {
            const what = "showing the current session's expiration as text";

            await expectCount(currentSession, 1, what);
            // A date and a time, as the browser writes them: a digit, and a colon between the hour and minutes
            await expectText(detail(currentSession, 'Expiration'), /\d.*\d:\d\d/, what);
            await expectCount(subtitleOf(currentSession), 0, what);
            await expectCount(currentSession.getByRole('textbox'), 0, what);
        },
    };
}
