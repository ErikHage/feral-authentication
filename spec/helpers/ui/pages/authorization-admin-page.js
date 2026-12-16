import { optional, parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { application, role, user } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/**
 * The authorization admin page, in words. Each change step chooses the user
 * first, and saves at once.
 *
 * A role step names a role the test added, by alias; or an existing one by
 * its name, with the `application` it belongs to, e.g. `'role: admin',
 * 'application: Feral Authentication'`.
 */
export function createAuthorizationAdminPage(world, driver) {
    const usernameOf = alias => world.credentialsFor(alias).username;
    const roleParams = () => ({ user: user(), role: role(), application: optional() });
    const roleOf = params => world.roleOf(
        params.role, params.application === undefined ? undefined : world.applicationNameOf(params.application));

    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /** Chooses the `user` from the list beside their access. */
        async chooseUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.chooseUser(usernameOf(params.user));
        },

        /** Reached from the users page's Manage access: the page shows the `user`'s access. */
        async checkShowsUser(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showsUser(usernameOf(params.user));
        },

        /** Gives the `user` access to the `application`, through Grant an application. */
        async grantApplication(...args) {
            const params = parseDslArgs(args, { user: user(), application: application() });

            await driver.grantApplication(usernameOf(params.user), world.applicationNameOf(params.application));
        },

        /** Removes the `user`'s access to the `application`, confirming in the Remove access dialog. */
        async removeAccess(...args) {
            const params = parseDslArgs(args, { user: user(), application: application() });

            await driver.removeAccess(usernameOf(params.user), world.applicationNameOf(params.application));
        },

        /** Gives the `user` the `role`, by its switch. The user has its application already. */
        async grantRole(...args) {
            const params = parseDslArgs(args, roleParams());

            await driver.grantRole(usernameOf(params.user), roleOf(params));
        },

        /** Takes the `role` from the `user`, by its switch. */
        async removeRole(...args) {
            const params = parseDslArgs(args, roleParams());

            await driver.removeRole(usernameOf(params.user), roleOf(params));
        },

        /** Opening the page afresh shows the `user` with access to the `application`. */
        async checkUserHasApplication(...args) {
            const params = parseDslArgs(args, { user: user(), application: application() });

            await driver.showsApplication(usernameOf(params.user), world.applicationNameOf(params.application));
        },

        /** Opening the page afresh shows the `user` without access to the `application`. */
        async checkUserLacksApplication(...args) {
            const params = parseDslArgs(args, { user: user(), application: application() });

            await driver.showsNoAccessTo(usernameOf(params.user), world.applicationNameOf(params.application));
        },

        /** Opening the page afresh shows the `user` holding the `role`. */
        async checkUserHasRole(...args) {
            const params = parseDslArgs(args, roleParams());

            await driver.showsRole(usernameOf(params.user), roleOf(params), true);
        },

        /** Opening the page afresh shows the `user` not holding the `role`. */
        async checkUserLacksRole(...args) {
            const params = parseDslArgs(args, roleParams());

            await driver.showsRole(usernameOf(params.user), roleOf(params), false);
        },

        /**
         * On the logged-in admin's own access, the `user`: their admin role
         * and their access to the `application`, this service's, are
         * locked, saying why.
         */
        async checkOwnAdminAccessIsLocked(...args) {
            const params = parseDslArgs(args, { user: user(), application: application() });

            await driver.locksOwnAdminAccess(usernameOf(params.user), world.applicationNameOf(params.application));
        },

        /** Another admin, the `user`: their admin role and access to the `application` can be changed. */
        async checkAdminAccessIsOpen(...args) {
            const params = parseDslArgs(args, { user: user(), application: application() });

            await driver.leavesAdminAccessOpen(usernameOf(params.user), world.applicationNameOf(params.application));
        },
    };
}
