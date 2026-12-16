import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { application, key, redirect } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/**
 * The applications admin page, in words. An application added here gets
 * made-up details, unique to the run, and is deleted when the test ends.
 */
export function createApplicationsAdminPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /**
         * Adds a new `application`, signed with the `key`, through the Add
         * dialog. With `redirect: callback`, it gets a redirect URI, so its
         * users can sign in with PKCE.
         */
        async addApplication(...args) {
            const params = parseDslArgs(args, { application: application(), key: key(), redirect: redirect() });

            await driver.addApplication(
                world.newApplication(params.application, { redirect: params.redirect }), world.keyNamed(params.key));
        },

        /** Opens the Add dialog, and leaves it empty. No parameters. */
        async startAddingApplication(...args) {
            parseDslArgs(args, {});

            await driver.openAddDialog();
        },

        /** Create stays disabled until the dialog is filled in. No parameters. */
        async checkCannotCreateYet(...args) {
            parseDslArgs(args, {});

            await driver.cannotCreateAnEmptyApplication();
        },

        /** The `application` is listed with its details. */
        async checkApplicationIsListed(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.listsNewApplication(world.applicationNamed(params.application));
        },

        /** Opens the `application`'s details page: one the test added, or an existing one by name. */
        async openDetails(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.openDetails(world.applicationNameOf(params.application));
        },
    };
}
