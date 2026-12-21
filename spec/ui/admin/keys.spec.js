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

    test("lists each key with its application", async ({ applicationsAdminPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.addApplication('application: chess', 'key: moves', 'algorithm: EdDSA');
        await applicationsAdminPage.checkApplicationIsListed('application: chess');

        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.checkApplicationIsListed('key: signing', 'application: game');
        await keysAdminPage.checkApplicationIsListed('key: moves', 'application: chess');
    });

    test.describe('filtered', () => {
        // Two applications of the test's own, so a filter that lets everything through shows
        test.beforeEach(async ({ applicationsAdminPage, applicationDetailsPage }) => {
            await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
            await applicationsAdminPage.addApplication('application: chess', 'key: moves', 'algorithm: EdDSA');
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.generateKey('key: second', 'algorithm: EdDSA');
            await applicationDetailsPage.generateExpiredKey('key: old', 'algorithm: RS256');
            await applicationDetailsPage.checkKeyIsListed('key: old', 'status: unused');
            await applicationDetailsPage.nav.goToKeys();
        });

        test('by name, shows only the key of that name', async ({ keysAdminPage }) => {
            await keysAdminPage.filterByName('key: second');

            await keysAdminPage.checkListsOnly('keys: second');
        });

        test("by application, shows only that application's keys", async ({ keysAdminPage }) => {
            await keysAdminPage.filterByApplication('application: game');

            await keysAdminPage.checkListsOnly('keys: signing, second, old');
        });

        test('by algorithm, shows only the keys that sign with it', async ({ keysAdminPage }) => {
            await keysAdminPage.filterByApplication('application: game');

            await keysAdminPage.filterByAlgorithm('algorithm: EdDSA');

            await keysAdminPage.checkListsOnly('keys: second');
        });

        test('by expiry, shows only the expired keys, or only the others', async ({ keysAdminPage }) => {
            await keysAdminPage.filterByApplication('application: game');

            await keysAdminPage.filterByExpiry('expiry: Expired');
            await keysAdminPage.checkListsOnly('keys: old');

            await keysAdminPage.filterByExpiry('expiry: Not expired');
            await keysAdminPage.checkListsOnly('keys: signing, second');
        });
    });

    // Only a current key: soon, which game signs with, and later, which nothing does, both expire within 30 days
    test('by expiry, shows only the current keys that expire soon', async ({ applicationsAdminPage, applicationDetailsPage, keysAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.generateKeyLasting('key: soon', 'algorithm: EdDSA', 'lasts: 10 days');
        await applicationDetailsPage.generateKeyLasting('key: later', 'algorithm: EdDSA', 'lasts: 20 days');
        await applicationDetailsPage.makeKeyCurrent('key: soon');
        await applicationDetailsPage.checkKeyIsListed('key: soon', 'status: Current');
        await applicationDetailsPage.nav.goToKeys();
        await keysAdminPage.filterByApplication('application: game');

        await keysAdminPage.filterByExpiry('expiry: Expires soon');

        await keysAdminPage.checkListsOnly('keys: soon');
    });
});
