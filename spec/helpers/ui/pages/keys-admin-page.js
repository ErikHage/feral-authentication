import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { key } from '../params';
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
