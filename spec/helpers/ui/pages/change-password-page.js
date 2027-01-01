import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { user } from '../params';
import { routedPageSteps } from './routed-page';

/**
 * Where a user an admin asked to choose a new password is sent, in words,
 * before anything else. Outside the app shell, so it has no bar or nav.
 */
export function createChangePasswordPage(world, driver) {
    return {
        ...routedPageSteps(driver),

        /**
         * Chooses a new password for `user`, who is logged in here, from the
         * one they have, and presses Change. A later login presents the new one.
         */
        async choosePassword(...args) {
            const params = parseDslArgs(args, { user: user() });
            const { password } = world.credentialsFor(params.user);
            const newPassword = `${password}-own`;

            await driver.choosePassword(password, newPassword);
            world.rememberPassword(params.user, newPassword);
        },

        /** After `choosePassword`: the page it went on to says the password changed. No parameters. */
        async checkPasswordIsChanged(...args) {
            parseDslArgs(args, {});

            await driver.saysThePasswordChanged();
        },

        /** Logs out, the one other way on from here. No parameters. */
        async logOut(...args) {
            parseDslArgs(args, {});

            await driver.logOut();
        },
    };
}
