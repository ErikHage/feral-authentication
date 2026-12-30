import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { application } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

/** The applications page, where a login lands, in words. */
export function createApplicationPickerPage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /**
         * Goes to the dashboard's own URL, `/dashboard`, which opens this, its
         * first page. `checkIsShown` checks it did. No parameters.
         */
        async openArea(...args) {
            parseDslArgs(args, {});

            await driver.openArea();
        },

        /**
         * Goes to the app's root, `/`, which has no page of its own: it opens
         * this, by way of the login page for a visitor. No parameters.
         */
        async openAppRoot(...args) {
            parseDslArgs(args, {});

            await driver.openAppRoot();
        },

        /** The logged-in user is offered the `application`, granted to them. */
        async checkOffersApplication(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.offersApplication(world.applicationNameOf(params.application));
        },

        /**
         * The user who logged in after another logged out is offered only
         * the `application`, their one: none of the previous user's.
         */
        async checkOffersOnly(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.offersOnly([world.applicationNameOf(params.application)]);
        },

        /**
         * Opens the `application`, one the test added, from its card. Its URL
         * is made up, so the driver answers for it with an empty page.
         */
        async openApplication(...args) {
            const params = parseDslArgs(args, { application: application() });
            const { applicationName, applicationUrl } = world.applicationNamed(params.application);

            await driver.openApplication(applicationName, applicationUrl);
        },

        /**
         * The browser is at the `application`'s own URL, in this tab, with
         * only the portal's `iss` added: no ticket to sign on with. The
         * application signs on itself, for whoever is signed in here.
         */
        async checkSentToApplication(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.sentToApplication(world.applicationNamed(params.application).applicationUrl);
        },
    };
}
