import { parseDslArgs } from '@feral-auth/ts-simple-dsl';

import { application, requestedRedirect } from '../params';

/**
 * Where an application sends its user to sign in with PKCE, in words. The
 * application is made up: the driver plays its part, making the request and
 * redeeming the code the browser comes back with.
 */
export function createAuthorizePage(world, driver) {
    return {
        /**
         * Opens the page as the `application` would send its user there, with
         * a new verifier's challenge and a new state. `redirect: registered`
         * gives the redirect URI the application has, `other` one it doesn't.
         */
        async openFor(...args) {
            const params = parseDslArgs(args, { application: application(), redirect: requestedRedirect() });
            const { applicationUrl, redirectUri } = world.applicationNamed(params.application);
            const clientId = await world.applicationIdOf(params.application);
            const requested = params.redirect === 'registered' ? redirectUri : `${applicationUrl}elsewhere`;

            world.nameSignInRequest(params.application,
                await driver.openFor({ clientId, redirectUri: requested, applicationUrl }));
        },

        /**
         * The browser is back at the `application`'s redirect URI with a code
         * and its state, and the code redeems, with the verifier, for a token.
         */
        async checkSentToApplicationWithCode(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.sentBackWithACodeThatRedeems(world.signInRequestOf(params.application));
        },

        /** The page says the application can't sign the user in, and the browser stays. No parameters. */
        async checkApplicationIsRejected(...args) {
            parseDslArgs(args, {});

            await driver.saysTheApplicationCantSignIn();
        },
    };
}
