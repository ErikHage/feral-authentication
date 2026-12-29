import { parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { user } from '../params';
import { shellComponents } from './routed-page';

/**
 * One user's details page, in words. It's reached from the users page,
 * through `usersAdminPage.openDetails`.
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
