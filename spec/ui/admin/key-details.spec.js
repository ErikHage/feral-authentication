import { test } from '../../helpers/ui/ui-test';

test.describe('Key details page', () => {
    // Off UTC, so a shifted expiration shows
    test.use({ timezoneId: 'America/New_York' });

    test.beforeEach(async ({ loginPage, applicationPickerPage, keysAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToKeys();
        await keysAdminPage.checkIsShown();
    });

    test("shows a key's details, from the keys page", async ({ keysAdminPage, keyDetailsPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: EdDSA');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.openDetails('key: signing');

        await keyDetailsPage.checkShowsKey('key: signing');
        await keyDetailsPage.checkKeyIsNotMarkedExpired('key: signing');
    });

    test('shows an RS256 key\'s details', async ({ keysAdminPage, keyDetailsPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.openDetails('key: signing');

        await keyDetailsPage.checkShowsKey('key: signing');
    });

    test('marks a key past its expiration as expired', async ({ keysAdminPage, keyDetailsPage }) => {
        await keysAdminPage.generateExpiredKey('key: old', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: old');

        await keysAdminPage.openDetails('key: old');

        await keyDetailsPage.checkShowsKey('key: old');
        await keyDetailsPage.checkKeyIsMarkedExpired('key: old');
    });

    test('says when no application uses the key', async ({ keysAdminPage, keyDetailsPage }) => {
        await keysAdminPage.generateKey('key: signing', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.openDetails('key: signing');

        await keyDetailsPage.checkShowsKey('key: signing');
        await keyDetailsPage.checkNoApplicationIsListed();
    });

    test('lists the applications that sign with the key, and that were rotated off it', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage, keyDetailsPage,
    }) => {
        await keysAdminPage.generateKey('key: first', 'algorithm: RS256');
        await keysAdminPage.generateKey('key: second', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: second');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.addApplication('application: shop', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: shop');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.rotateKey('key: second');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: second', 'previousKey: first');

        await applicationDetailsPage.openKey('key: first');

        await keyDetailsPage.checkShowsKey('key: first');
        await keyDetailsPage.checkApplicationIsListed('application: game', 'use: Previous');
        await keyDetailsPage.checkApplicationIsListed('application: shop', 'use: Current');
    });

    test('leads to an application that uses the key', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage, keyDetailsPage,
    }) => {
        await keysAdminPage.generateKey('key: first', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: first');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();
        await keysAdminPage.openDetails('key: first');
        await keyDetailsPage.checkApplicationIsListed('application: game', 'use: Current');

        await keyDetailsPage.openApplication('application: game');

        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');
    });

    test('says there is no key with an unknown id', async ({ keyDetailsPage }) => {
        await keyDetailsPage.openUnknownKey();

        await keyDetailsPage.checkSaysThereIsNoSuchKey();
    });
});
