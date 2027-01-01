import { parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { mustChange, user } from '../params';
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

        /** Follows the `user`'s Details button to their details. `user: admin` is the one logged in. */
        async openDetails(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.openDetails(world.credentialsFor(params.user).username);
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

        /**
         * Adds a new `user`, with made-up details, through the Add dialog, and
         * waits until they are listed. `mustChange: yes` asks them to choose
         * their own password when they first log in; left out, it's `no`.
         */
        async addUser(...args) {
            const params = parseDslArgs(args, { user: user(), mustChange: mustChange() });

            await driver.addUser(world.newUser(params.user), params.mustChange === 'yes');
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

        /** Types the `user`'s username into the search field. */
        async searchFor(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.searchFor(world.userNamed(params.user).username);
        },

        /** Types a search no user matches. No parameters. */
        async searchForNoOne(...args) {
            parseDslArgs(args, {});

            await driver.searchForNoOne();
        },

        /** Picks the `status` chip: `Active` or `Suspended`. */
        async showOnly(...args) {
            const params = parseDslArgs(args, { status: required().allowedValues('Active', 'Suspended') });

            await driver.showOnly(params.status);
        },

        /** Goes back in the browser's history. No parameters. */
        async goBack(...args) {
            parseDslArgs(args, {});

            await driver.goBack();
        },

        /** The table says no user matches. No parameters. */
        async checkNoUserMatches(...args) {
            parseDslArgs(args, {});

            await driver.showsNoUserMatches();
        },

        /** After a filter: the `user`, listed before it, is left out. */
        async checkUserIsLeftOut(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.leavesOutUser(world.userNamed(params.user).username);
        },

        /** The search still holds the `user`'s username, and the `status` chip is still picked. */
        async checkFiltersAreKept(...args) {
            const params = parseDslArgs(args, {
                user: user(),
                status: required().allowedValues('Active', 'Suspended'),
            });

            await driver.keepsTheFilters(world.userNamed(params.user).username, params.status);
        },

        /** The suspended `user` is listed, with the Suspended chip after their username. */
        async checkUserIsListedAsSuspended(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.listsUserAsSuspended(world.userNamed(params.user));
        },

        /** After `userDetailsPage.deleteUser`, which comes back here: the `user` is no longer listed. */
        async checkUserIsDeleted(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.noLongerListsUser(world.userNamed(params.user).username);
        },
    };
}
