import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { algorithm, key } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/**
 * The keys admin page, in words. A key generated here gets a made-up name,
 * unique to the run, and is deleted when the test ends.
 */
export function createKeysAdminPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /** Generates a new `key`, signing with the `algorithm`, through the Generate dialog. */
        async generateKey(...args) {
            const params = parseDslArgs(args, { key: key(), algorithm: algorithm() });

            await driver.generateKey(world.newKey(params.key, params.algorithm));
        },

        /** The `key` is listed. */
        async checkKeyIsListed(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.listsKey(world.keyNamed(params.key));
        },

        /** The `key` is listed with the algorithm it was generated with. */
        async checkAlgorithmIsListed(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.listsTheAlgorithm(world.keyNamed(params.key));
        },

        /** The `key`'s expiration is listed as the moment that was entered, in UTC. */
        async checkExpirationIsAsEntered(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.listsTheExpirationAsEntered(world.keyNamed(params.key));
        },

        /** Opens the Generate dialog, and leaves it empty. No parameters. */
        async startGeneratingKey(...args) {
            parseDslArgs(args, {});

            await driver.openGenerateDialog();
        },

        /** Generate stays disabled until the dialog is filled in. No parameters. */
        async checkCannotGenerateYet(...args) {
            parseDslArgs(args, {});

            await driver.cannotGenerateFromAnEmptyForm();
        },

        /** In the open Generate dialog, the `algorithm` is the one picked. */
        async checkAlgorithmIsPicked(...args) {
            const params = parseDslArgs(args, { algorithm: algorithm() });

            await driver.picksTheAlgorithm(params.algorithm);
        },
    };
}
