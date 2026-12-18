import { parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { user } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/**
 * The users admin page, in words. A user added here gets made-up details,
 * unique to the run, and is deleted over the API when the test ends.
 */
export function createUsersAdminPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /**
         * Goes to the admin area's own URL, `/admin`, which opens this, its
         * first page. `checkIsShown` checks it did. No parameters.
         */
        async openArea(...args) {
            parseDslArgs(args, {});

            await driver.openArea();
        },

        /** Follows the `user`'s Manage access button to their access. */
        async manageAccess(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.manageAccess(world.userNamed(params.user).username);
        },

        /** Follows the `user`'s Sessions button to their sessions. */
        async openSessions(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.openSessions(world.userNamed(params.user).username);
        },

        /** Adds a new `user`, with made-up details, through the Add dialog. */
        async addUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.addUser(world.newUser(params.user));
        },

        /** Opens the Add dialog, and leaves it empty. No parameters. */
        async startAddingUser(...args) {
            parseDslArgs(args, {});

            await driver.openAddDialog();
        },

        /** Save stays disabled until the dialog is filled in. No parameters. */
        async checkCannotSaveYet(...args) {
            parseDslArgs(args, {});

            await driver.cannotSaveAnEmptyUser();
        },

        /** The `user` is listed with their details. */
        async checkUserIsListed(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.listsUser(world.userNamed(params.user));
        },

        /** Changes the `user`'s `firstName` through the Edit dialog. */
        async renameUser(...args) {
            const params = parseDslArgs(args, { user: user(), firstName: required() });

            await driver.renameUser(world.userNamed(params.user).username, params.firstName);
        },

        /** The `user` is listed under their new `firstName`. */
        async checkUserIsRenamed(...args) {
            const params = parseDslArgs(args, { user: user(), firstName: required() });

            await driver.listsTheUserRenamed(world.userNamed(params.user).username, params.firstName);
        },

        /** Suspends the `user`, confirming in the Suspend dialog. */
        async suspendUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.suspendUser(world.userNamed(params.user).username);
        },

        /** After `suspendUser`: the `user` is listed as suspended, and may be reinstated. */
        async checkUserIsSuspended(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.listsUserAsSuspended(world.userNamed(params.user));
        },

        /** Reinstates the suspended `user`. */
        async reinstateUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.reinstateUser(world.userNamed(params.user).username);
        },

        /** After `reinstateUser`: the `user` is listed as not suspended, and may be suspended again. */
        async checkUserIsReinstated(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.listsUserAsReinstated(world.userNamed(params.user));
        },

        /** Deletes the `user`, confirming in the Delete dialog. */
        async deleteUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.deleteUser(world.userNamed(params.user).username);
        },

        /** After `deleteUser`: the `user` is no longer listed. */
        async checkUserIsDeleted(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.noLongerListsUser(world.userNamed(params.user).username);
        },
    };
}
