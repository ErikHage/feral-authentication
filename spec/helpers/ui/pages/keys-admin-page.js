import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { algorithm, application, expiry, key, keys } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/**
 * The keys admin page, in words: every application's keys. Nothing is
 * generated here; a key the test names is made with its application, or on
 * that application's Keys tab.
 */
export function createKeysAdminPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /** The `key` is marked Expired, beside its expiration. */
        async checkKeyIsMarkedExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.marksTheKeyExpired(world.keyNamed(params.key));
        },

        /** The `key`'s expiration has no Expired mark beside it. */
        async checkKeyIsNotMarkedExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.doesNotMarkTheKeyExpired(world.keyNamed(params.key));
        },

        /** Opens the `key`'s details page, through its Details button. */
        async openDetails(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.openDetails(world.keyNamed(params.key));
        },

        /** The `key` is listed. */
        async checkKeyIsListed(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.listsKey(world.keyNamed(params.key));
        },

        /** The `key` is listed with the `application` it belongs to, linked to its page. */
        async checkApplicationIsListed(...args) {
            const params = parseDslArgs(args, { key: key(), application: application() });

            await driver.listsTheApplication(world.keyNamed(params.key), world.applicationNameOf(params.application));
        },

        /** Types the `key`'s name into the Name filter. */
        async filterByName(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.filterByName(world.keyNamed(params.key).keyName);
        },

        /** Chooses the `application` in the Application filter. */
        async filterByApplication(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.filterByApplication(world.applicationNameOf(params.application));
        },

        /** Picks the `algorithm` in the Algorithm filter, in place of any other. */
        async filterByAlgorithm(...args) {
            const params = parseDslArgs(args, { algorithm: algorithm() });

            await driver.filterByAlgorithm(params.algorithm);
        },

        /** Picks the `expiry`, Expired, Expires soon or Not expired, in the Expiry filter, in place of the other. */
        async filterByExpiry(...args) {
            const params = parseDslArgs(args, { expiry: expiry() });

            await driver.filterByExpiry(params.expiry);
        },

        /**
         * The list shows the `keys` and no others. Live data has keys a test
         * didn't make, so it is checked after the filters have narrowed the
         * list to the test's own.
         */
        async checkListsOnly(...args) {
            const params = parseDslArgs(args, { keys: keys() });

            await driver.listsOnly(params.keys.split(',').map(alias => world.keyNamed(alias.trim())));
        },

        /** The `key` is listed with the algorithm it was made with. */
        async checkAlgorithmIsListed(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.listsTheAlgorithm(world.keyNamed(params.key));
        },

        /** The `key`'s expiration is listed as the local time that was entered. */
        async checkExpirationIsAsEntered(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.listsTheExpirationAsEntered(world.keyNamed(params.key));
        },
    };
}
