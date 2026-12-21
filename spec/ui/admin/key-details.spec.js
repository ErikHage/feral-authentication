import { test } from '../../helpers/ui/ui-test';

test.describe('Key details page', () => {
    // Off UTC, so a shifted expiration shows
    test.use({ timezoneId: 'America/New_York' });

    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.checkIsShown();
    });

    test("shows a key's details, from the keys page", async ({ applicationsAdminPage, keysAdminPage, keyDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: EdDSA');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();
        await keysAdminPage.checkKeyIsListed('key: signing');

        await keysAdminPage.openDetails('key: signing');

        await keyDetailsPage.checkShowsKey('key: signing');
        await keyDetailsPage.checkKeyIsNotMarkedExpired('key: signing');
    });

    test('shows an RS256 key\'s details', async ({ applicationsAdminPage, keysAdminPage, keyDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.nav.goToKeys();

        await keysAdminPage.openDetails('key: signing');

        await keyDetailsPage.checkShowsKey('key: signing');
    });

    test.describe('of a key the test generates', () => {
        test.beforeEach(async ({ applicationsAdminPage, applicationDetailsPage }) => {
            await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Current');
        });

        test('marks a key past its expiration as expired', async ({ applicationDetailsPage, keyDetailsPage }) => {
            await applicationDetailsPage.generateExpiredKey('key: old', 'algorithm: RS256');
            await applicationDetailsPage.checkKeyIsListed('key: old', 'status: unused');

            await applicationDetailsPage.openKey('key: old');

            await keyDetailsPage.checkShowsKey('key: old');
            await keyDetailsPage.checkKeyIsMarkedExpired('key: old');
        });

        test('says a key its application signs nothing with is not in use', async ({ applicationDetailsPage, keyDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: RS256');
            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: unused');

            await applicationDetailsPage.openKey('key: second');

            await keyDetailsPage.checkShowsKey('key: second');
            await keyDetailsPage.checkBelongsTo('application: game', 'status: unused');
        });

        test('says a key its application was rotated off is its previous one', async ({ applicationDetailsPage, keyDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: RS256');
            await applicationDetailsPage.makeKeyCurrent('key: second');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Previous');

            await applicationDetailsPage.openKey('key: first');

            await keyDetailsPage.checkShowsKey('key: first');
            await keyDetailsPage.checkBelongsTo('application: game', 'status: Previous');
        });

        test('leads to the application the key belongs to', async ({
            applicationDetailsPage, keysAdminPage, keyDetailsPage,
        }) => {
            await applicationDetailsPage.nav.goToKeys();
            await keysAdminPage.openDetails('key: first');
            await keyDetailsPage.checkBelongsTo('application: game', 'status: Current');

            await keyDetailsPage.openApplication('application: game');

            await applicationDetailsPage.checkShowsApplication('application: game');
        });
    });

    test('says there is no key with an unknown id', async ({ keyDetailsPage }) => {
        await keyDetailsPage.openUnknownKey();

        await keyDetailsPage.checkSaysThereIsNoSuchKey();
    });
});
