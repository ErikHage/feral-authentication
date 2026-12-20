import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { action, actions, user } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/**
 * The audit log, in words. The log is the dev database's, kept across runs,
 * so a test finds its own events by filtering to a user it added.
 */
export function createAuditLogPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /** Chooses `action`, in words as the Action filter lists it, such as User suspended. */
        async filterByAction(...args) {
            const params = parseDslArgs(args, { action: action() });

            await driver.filterByAction(params.action);
        },

        /** Clears the Action filter. No parameters. */
        async clearActionFilter(...args) {
            parseDslArgs(args, {});

            await driver.clearActionFilter();
        },

        /** Clicks the label of an event about `user`, so only that user's events show. */
        async showOnlyEventsOf(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showOnlyEventsOf(world.userNamed(params.user).username);
        },

        /**
         * After `showOnlyEventsOf`: the log is filtered to `user`, and lists
         * `actions`, comma-separated and newest first, each made by `by`.
         */
        async checkEventsOf(...args) {
            const params = parseDslArgs(args, { user: user(), by: user(), actions: actions() });

            await driver.listsEventsOf(world.userNamed(params.user).username,
                world.credentialsFor(params.by).username, params.actions.split(',').map(each => each.trim()));
        },
    };
}
