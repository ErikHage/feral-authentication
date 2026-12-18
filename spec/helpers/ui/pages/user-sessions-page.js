import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { user } from '../params';

/** One user's sessions, for an admin, in words. */
export function createUserSessionsPage(world, driver) {
    return {
        /** Shows the sessions of `user`. */
        async checkIsShown(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.isShownFor(world.userNamed(params.user).username);
        },

        /** Ends the one session `user` has. */
        async endOnlySession(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.endTheOnlySession(world.userNamed(params.user).username);
        },

        /** After `endOnlySession`: `user` has none left. */
        async checkNoSessions(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.listsNoSessions(world.userNamed(params.user).username);
        },
    };
}
