import { test } from '../../helpers/ui/ui-test';

test.describe('Keys admin page', () => {
    // Off UTC, so a second shift of the expiration shows (backlog A1); New
    // York is UTC-4 on the expiration's date
    test.use({ timezoneId: 'America/New_York' });

    test.beforeEach(async ({ loginPage, applicationPickerPage, keysAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToKeys();
        await keysAdminPage.checkIsShown();
    });

    test('generates a key', async ({ keysAdminPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');

        await keysAdminPage.checkKeyIsListed('key: signing');
    });

    test('generates an RS256 key, listed as RS256', async ({ keysAdminPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.checkAlgorithmIsListed('key: signing');
    });

    test('generates an EdDSA key, listed as EdDSA', async ({ keysAdminPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: EdDSA');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.checkAlgorithmIsListed('key: signing');
    });

    test('lists a key\'s expiration as entered', async ({ keysAdminPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.checkExpirationIsAsEntered('key: signing');
    });

    test('marks a key past its expiration as expired', async ({ keysAdminPage }) => {
        await keysAdminPage.generateExpiredKey('key: old', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: old');

        await keysAdminPage.checkKeyIsMarkedExpired('key: old');
    });

    test('leaves a key that has not expired unmarked', async ({ keysAdminPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.checkKeyIsNotMarkedExpired('key: signing');
    });

    test('keeps Generate disabled until the form is filled', async ({ keysAdminPage }) => {
        await keysAdminPage.startGeneratingKey();

        await keysAdminPage.checkCannotGenerateYet();
    });

    test('picks RS256 for a new key until another is chosen', async ({ keysAdminPage }) => {
        await keysAdminPage.startGeneratingKey();

        await keysAdminPage.checkAlgorithmIsPicked('algorithm: RS256');
    });
});
