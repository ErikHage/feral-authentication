import { createHash, randomBytes } from 'node:crypto';

import { redeemCode, logout } from '../support/service-client';
import { expectThat, expectUrl, expectVisible } from './assertions';
import { openPath, urlOf } from './urls';

// For a URL to match literally inside a RegExp
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const base64url = bytes => bytes.toString('base64url');

/** The page an application sends its user to, to sign in with PKCE, as Playwright sees it. */
export function createAuthorizePageDriver(page) {
    const refusal = page.getByText("This application can't sign you in");

    return {
        /**
         * Plays the application: makes a verifier, its S256 challenge and a
         * state, answers for the application's made-up URL with an empty
         * page, and opens /authorize with the request. Returns the request,
         * verifier included, to check what comes back.
         */
        async openFor({ clientId, redirectUri, applicationUrl }) {
            const verifier = base64url(randomBytes(32));
            const request = {
                clientId,
                redirectUri,
                verifier,
                state: base64url(randomBytes(12)),
            };
            const query = new URLSearchParams({
                response_type: 'code',
                client_id: clientId,
                redirect_uri: redirectUri,
                code_challenge: base64url(createHash('sha256').update(verifier).digest()),
                code_challenge_method: 'S256',
                state: request.state,
            });

            await page.route(`${applicationUrl}**`, route => route.fulfill({
                contentType: 'text/html',
                body: '<!doctype html><title>A made-up application</title>',
            }));
            await openPath(page, `authorize?${query}`);
            return request;
        },

        async sentBackWithACodeThatRedeems(request) {
            const what = `signing in to the application with redirect URI ${request.redirectUri}`;

            await expectUrl(page, new RegExp(`^${escaped(request.redirectUri)}\\?`), what);
            const answer = new URL(page.url()).searchParams;
            expectThat(answer.get('state') === request.state, `the state ${request.state}`,
                answer.get('state'), what);
            expectThat(answer.has('code') && !answer.has('error'), 'a code, and no error',
                page.url(), what);

            const redeemed = await redeemCode({ ...request, code: answer.get('code') });
            expectThat(redeemed.status === 200 && typeof redeemed.body?.access_token === 'string',
                'the code to redeem for a token (200)', `${redeemed.status ?? redeemed.error} ${JSON.stringify(redeemed.body)}`,
                `${what}, then redeeming its code`);
            // The session the token is for, so none is left behind
            await logout(redeemed.body.access_token);
        },

        async saysTheApplicationCantSignIn() {
            const what = 'refusing an application that asks for another redirect URI';

            await expectVisible(refusal, what);
            await expectUrl(page, new RegExp(`^${escaped(urlOf('authorize'))}\\?`), what);
        },
    };
}
