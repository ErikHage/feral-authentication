import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { application, key, status } from '../params';
import { shellComponents } from './routed-page';

/**
 * One key pair's details page, in words. It's reached from the keys page,
 * through `keysAdminPage.openDetails`, or from an application's page,
 * through `applicationDetailsPage.openKey`.
 */
export function createKeyDetailsPage(world, driver) {
    return {
        ...shellComponents(world),

        /**
         * The page shows the `key`: its name, algorithm and expiration, as
         * generated, and its public key.
         */
        async checkShowsKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.showsKey(world.keyNamed(params.key));
        },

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

        /** The key belongs to the `application`, and its part there is `status`. */
        async checkBelongsTo(...args) {
            const params = parseDslArgs(args, { application: application(), status: status() });

            await driver.belongsTo(world.applicationNameOf(params.application), params.status);
        },

        /** Opens the `application`'s details page, through the link to it. */
        async openApplication(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.openApplication(world.applicationNameOf(params.application));
        },

        /** Goes to the page of a key id the service doesn't have. No parameters. */
        async openUnknownKey(...args) {
            parseDslArgs(args, {});

            await driver.openUnknownKey();
        },

        /** After `openUnknownKey`: the page says there's no key with that id. No parameters. */
        async checkSaysThereIsNoSuchKey(...args) {
            parseDslArgs(args, {});

            await driver.saysThereIsNoSuchKey();
        },
    };
}
