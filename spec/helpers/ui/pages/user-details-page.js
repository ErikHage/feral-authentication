import { parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { user } from '../params';
import { shellComponents } from './routed-page';

/**
 * One user's details page, in words. It's reached from the users page,
 * through `usersAdminPage.openDetails`. Resetting a user's password,
 * suspending, reinstating and deleting them happen here.
 */
export function createUserDetailsPage(world, driver) {
    return {
        ...shellComponents(world),

        /**
         * The page shows the `user`, who isn't suspended: their id, username
         * and email as text, and their names in fields to edit.
         */
        async checkShowsUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showsUser(world.userNamed(params.user));
        },

        /** The `user`'s id, the one in the page's URL, can be copied with its button. */
        async checkUserIdCanBeCopied(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.copiesUserId(world.userNamed(params.user));
        },

        /** Types the `user`'s new `firstName` and saves it. */
        async renameUser(...args) {
            const params = parseDslArgs(args, { user: user(), firstName: required() });

            // The page is the user's already; naming them says whose, and fails for an unknown alias
            world.userNamed(params.user);
            await driver.renameUser(params.firstName);
        },

        /** The `user` is saved under their new `firstName`, and nothing is left to save. */
        async checkUserIsRenamed(...args) {
            const params = parseDslArgs(args, { user: user(), firstName: required() });

            await driver.showsTheUserRenamed(world.userNamed(params.user), params.firstName);
        },

        /**
         * Resets the `user`'s password to a new one the step makes up, in the
         * Reset Password dialog, and presses Reset. A later login presents the
         * new one.
         */
        async resetPassword(...args) {
            const params = parseDslArgs(args, { user: user() });
            const { password } = world.credentialsFor(params.user);
            const newPassword = `${password}-reset`;

            await driver.resetPassword(world.userNamed(params.user), newPassword);
            world.rememberPassword(params.user, newPassword);
        },

        /** After `resetPassword`: the page says the `user`'s password was reset, and the dialog closed. */
        async checkPasswordIsReset(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showsThePasswordReset(world.userNamed(params.user));
        },

        /** Suspends the `user`, confirming in the Suspend dialog. */
        async suspendUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.suspendUser(world.userNamed(params.user));
        },

        /** After `suspendUser`: the `user`'s status is Suspended, and they may be reinstated. */
        async checkUserIsSuspended(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showsTheUserSuspended(world.userNamed(params.user));
        },

        /** Reinstates the suspended `user`. */
        async reinstateUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.reinstateUser(world.userNamed(params.user));
        },

        /** After `reinstateUser`: the `user`'s status is Active, and they may be suspended again. */
        async checkUserIsReinstated(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showsTheUserReinstated(world.userNamed(params.user));
        },

        /**
         * Deletes the `user`, confirming in the Delete dialog. The page goes
         * back to the users, where `usersAdminPage.checkUserIsDeleted` follows.
         */
        async deleteUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.deleteUser(world.userNamed(params.user));
        },

        /**
         * On their own page, the logged-in `user`: Suspend and Delete are off,
         * each tooltip saying why.
         */
        async checkCannotSuspendOrDeleteThemself(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.cannotSuspendOrDeleteThemself(world.credentialsFor(params.user));
        },

        /**
         * On their own page, the logged-in `user`: Reset password is off, its
         * tooltip pointing to their Profile.
         */
        async checkCannotResetTheirOwnPassword(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.cannotResetTheirOwnPassword(world.credentialsFor(params.user));
        },

        /** Goes to the page of a user id the service doesn't have. No parameters. */
        async openUnknownUser(...args) {
            parseDslArgs(args, {});

            await driver.openUnknownUser();
        },

        /** After `openUnknownUser`: the page says there's no user with that id. No parameters. */
        async checkSaysThereIsNoSuchUser(...args) {
            parseDslArgs(args, {});

            await driver.saysThereIsNoSuchUser();
        },
    };
}
