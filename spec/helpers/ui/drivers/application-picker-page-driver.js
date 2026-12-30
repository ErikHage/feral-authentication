import { expectCount, expectEventually, expectUrl, expectVisible } from './assertions';
import { createRoutedPageDriver } from './routed-page-driver';
import { openPath, portalUrl, urlOf } from './urls';

/** The applications page, where a login lands, as Playwright sees it. */
export function createApplicationPickerPageDriver(page, serviceCalls) {
    const main = page.getByRole('main');
    // Each application is a card titled with its name, over its logo
    const card = name => main.getByText(name, { exact: true });
    // FrImage nests the picture, named Logo too, in a figure of that name:
    // the innermost is one per card
    const logos = main.getByRole('img', { name: 'Logo' }).filter({ hasNot: page.getByRole('img') });
    // The list loaded since the last logout: the next user's, not one loaded
    // for the user before. Not since the last login, which may not be
    // answered yet when a driver first looks
    const listAnsweredSinceLogout = () => serviceCalls.wereAnsweredAfter(
        { method: 'POST', path: /\/logout$/, status: 204 },
        { method: 'GET', path: /\/users\/current\/applications$/, status: 200 },
    );

    return {
        ...createRoutedPageDriver(page, {
            name: 'the applications page',
            path: 'dashboard/applications',
            marker: main => main.getByRole('heading', { name: 'Available Applications' }),
        }),

        /** Goes to `/dashboard`, which has no page of its own. */
        async openArea() {
            await openPath(page, 'dashboard');
        },

        /** Goes to the app's root, `/`, which has no page of its own. */
        async openAppRoot() {
            await openPath(page, '');
        },

        async offersApplication(name) {
            const what = `offering ${name}`;

            await expectUrl(page, urlOf('dashboard/applications'), what);
            await expectVisible(card(name), what);
        },

        /**
         * Offers only `names`, for a user who logs in after someone else
         * logged out, without a reload: their own list, and nothing left of
         * the previous user's.
         */
        async offersOnly(names) {
            const what = `offering only ${names.join(', ')} to the user who logged in next`;

            await expectEventually(listAnsweredSinceLogout, 'the service to answer the list of applications', what);
            await expectUrl(page, urlOf('dashboard/applications'), what);
            for (const name of names) {
                await expectVisible(card(name), what);
            }
            await expectCount(logos, names.length, what);
        },

        /** Answers for the made-up `applicationUrl` with an empty page, and clicks the card's link. */
        async openApplication(name, applicationUrl) {
            await page.route(`${applicationUrl}**`, route => route.fulfill({
                contentType: 'text/html',
                body: '<!doctype html><title>A made-up application</title>',
            }));
            await main.getByRole('link', { name: `Open ${name}`, exact: true }).click();
        },

        /**
         * At `applicationUrl` with the portal as `iss`, and nothing else: no
         * single sign-on ticket. The `iss` tells the application the portal
         * sent the user, so it signs on for whoever is signed in here now.
         */
        async sentToApplication(applicationUrl) {
            const expected = new URL(applicationUrl);
            expected.searchParams.set('iss', portalUrl);

            await expectUrl(page, expected.toString(), `opening ${applicationUrl} from the applications page`);
        },
    };
}
