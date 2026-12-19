import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { application } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/** The logged-in user's sessions page, in words. */
export function createSessionsPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /**
         * The session this browser is logged in with is starred, and can't be
         * revoked. No parameters.
         */
        async checkMarksCurrentSession(...args) {
            parseDslArgs(args, {});

            await driver.marksTheCurrentSession();
        },

        /** Revokes the one session from another device. No parameters. */
        async revokeRemoteSession(...args) {
            parseDslArgs(args, {});

            await driver.revokeTheRemoteSession();
        },

        /** After `revokeRemoteSession`: it's no longer listed. No parameters. */
        async checkRemoteSessionIsRevoked(...args) {
            parseDslArgs(args, {});

            await driver.noLongerListsARemoteSession();
        },

        /** The current session has no roles, which it says in words. No parameters. */
        async checkCurrentSessionHasNoRoles(...args) {
            parseDslArgs(args, {});

            await driver.showsNoRolesForTheCurrentSession();
        },

        /**
         * The current session, made by logging in, shows its expiration as
         * text, and names no device. No parameters.
         */
        async checkCurrentSessionShowsItsExpiration(...args) {
            parseDslArgs(args, {});

            await driver.showsTheCurrentSessionsExpiration();
        },

        /** The current session names the `application` it's for. */
        async checkShowsApplication(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.showsTheApplication(world.applicationNameOf(params.application));
        },

        /** A user without the admin role is shown the session they're logged in with. No parameters. */
        async checkListsCurrentSession(...args) {
            parseDslArgs(args, {});

            await driver.marksTheCurrentSession();
        },
    };
}
