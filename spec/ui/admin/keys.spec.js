import { test } from '../../helpers/ui/ui-test';

test.describe('Keys admin page', () => {
    // Off UTC, so a second shift of the expiration shows (backlog A1); New
    // York is UTC-4 on the expiration's date
    test.use({ timezoneId: 'America/New_York' });

    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.checkIsShown();
    });

    test("lists an application's key", async ({ applicationsAdminPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');

        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.checkKeyIsListed('key: signing');
    });

    test('lists an RS256 key as RS256', async ({ applicationsAdminPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.checkAlgorithmIsListed('key: signing');
    });

    test('lists an EdDSA key as EdDSA', async ({ applicationsAdminPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: EdDSA');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.checkAlgorithmIsListed('key: signing');
    });

    test('lists a key\'s expiration as entered', async ({ applicationsAdminPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.checkExpirationIsAsEntered('key: signing');
    });

    test('marks a key past its expiration as expired', async ({ applicationsAdminPage, applicationDetailsPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.generateExpiredKey('key: old', 'algorithm: RS256');
        await applicationDetailsPage.checkKeyIsListed('key: old', 'status: unused');
        await applicationDetailsPage.nav.goToKeys();

        await keysAdminPage.checkKeyIsMarkedExpired('key: old');
    });

    test('leaves a key that has not expired unmarked', async ({ applicationsAdminPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.checkKeyIsNotMarkedExpired('key: signing');
    });
});
