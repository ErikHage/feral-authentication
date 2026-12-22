import { parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { algorithm, application, key, redirect } from '../params';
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
         * Adds a new `application` through the Add dialog, with its first
         * `key`, which signs with the `algorithm`. With `redirect: callback`,
         * it gets a redirect URI, so its users can sign in with PKCE.
         */
        async addApplication(...args) {
            const params = parseDslArgs(args, {
                application: application(), key: key(), algorithm: algorithm(), redirect: redirect(),
            });

            await driver.addApplication(
                world.newApplication(params.application, { redirect: params.redirect }),
                world.newKey(params.key, params.algorithm));
        },

        /**
         * Types a new application `name` into the open Add dialog, without
         * creating it. Nothing is added, so nothing is cleaned up.
         */
        async typeApplicationName(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.typeApplicationName(world.newApplicationName(params.name));
        },

        /**
         * The open Add dialog offers a first key named after the application
         * called `name`, numbered 1, signing with EdDSA, and expiring two
         * years from today.
         */
        async checkOffersFirstKey(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.offersFirstKey(world.applicationNameCalled(params.name));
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

        /** Types the `application`'s name into the search field. */
        async searchFor(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.searchFor(world.applicationNamed(params.application).applicationName);
        },

        /** Types a search no application matches. No parameters. */
        async searchForNothing(...args) {
            parseDslArgs(args, {});

            await driver.searchForNothing();
        },

        /** Goes back in the browser's history. No parameters. */
        async goBack(...args) {
            parseDslArgs(args, {});

            await driver.goBack();
        },

        /** The table says no application matches. No parameters. */
        async checkNoApplicationMatches(...args) {
            parseDslArgs(args, {});

            await driver.showsNoApplicationMatches();
        },

        /** After a search: the `application`, listed before it, is left out. */
        async checkApplicationIsLeftOut(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.leavesOutApplication(world.applicationNamed(params.application).applicationName);
        },

        /** The search still holds the `application`'s name. */
        async checkSearchIsKept(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.keepsTheSearch(world.applicationNamed(params.application).applicationName);
        },

        /** Opens the `application`'s details page: one the test added, or an existing one by name. */
        async openDetails(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.openDetails(world.applicationNameOf(params.application));
        },
    };
}
