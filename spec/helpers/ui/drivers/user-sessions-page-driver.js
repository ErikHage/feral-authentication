import { expectCount, expectUrl, expectVisible } from './assertions';
import { urlOf } from './urls';

// The id in the path is the service's, which a test never sees
const sessionsUrl = new RegExp(`^${urlOf('admin/users/').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^/]+/sessions$`);

/**
 * One user's sessions, for an admin, as Playwright sees it: a card per
 * session, as on the user's own sessions page, with End in place of Revoke.
 * Its path holds the user's id, so it's reached from the users page, not
 * opened.
 */
export function createUserSessionsPageDriver(page) {
    const main = page.getByRole('main');
    const cards = main.getByRole('region', { name: /^Session / });

    return {
        async isShownFor(username) {
            const what = `showing the sessions of ${username}`;

            await expectUrl(page, sessionsUrl, what);
            await expectVisible(main.getByRole('heading', { name: `Sessions of ${username}` }), what);
        },

        /** Ends the user's one session. */
        async endTheOnlySession(username) {
            await expectCount(cards, 1, `finding the one session of ${username}`);
            await cards.getByRole('button', { name: 'End' }).click();
        },

        /** After `endTheOnlySession`: the card was there, so waiting for it to go is safe. */
        async listsNoSessions(username) {
            const what = `ending the session of ${username}`;

            await expectCount(cards, 0, what);
            await expectVisible(main.getByText('No sessions', { exact: true }), what);
        },
    };
}
