import { test } from '../../helpers/ui/ui-test';

test.describe('Applications admin page', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.checkIsShown();
    });

    test('adds an application', async ({ applicationsAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');

        await applicationsAdminPage.checkApplicationIsListed('application: game');
    });

    test('shows an application\'s details', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');

        await applicationsAdminPage.openDetails('application: game');

        await applicationDetailsPage.checkShowsApplication('application: game');
    });

    test('keeps Save disabled while the name is empty', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game');
        await applicationDetailsPage.changeName('name: renamed');

        await applicationDetailsPage.clearName();

        await applicationDetailsPage.checkCannotSave();
    });

    test('saves a new name', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game');
        await applicationDetailsPage.changeName('name: renamed');

        await applicationDetailsPage.save();

        await applicationDetailsPage.checkNameIsSaved('application: game', 'name: renamed');
    });

    test('keeps Create disabled until the form is filled', async ({ applicationsAdminPage }) => {
        await applicationsAdminPage.startAddingApplication();

        await applicationsAdminPage.checkCannotCreateYet();
    });

    test('offers a first key named after the application', async ({ applicationsAdminPage }) => {
        await applicationsAdminPage.startAddingApplication();

        await applicationsAdminPage.typeApplicationName('name: game');

        await applicationsAdminPage.checkOffersFirstKey('name: game');
    });

    test('searches the applications by name', async ({ applicationsAdminPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.addApplication('application: chess', 'key: second', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: chess');

        await applicationsAdminPage.searchFor('application: game');

        await applicationsAdminPage.checkApplicationIsLeftOut('application: chess');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
    });

    test('says when no application matches the search', async ({ applicationsAdminPage }) => {
        await applicationsAdminPage.searchForNothing();

        await applicationsAdminPage.checkNoApplicationMatches();
    });

    test('keeps the search on a trip to an application\'s details and back', async ({
        applicationsAdminPage, applicationDetailsPage,
    }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.addApplication('application: chess', 'key: second', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: chess');
        await applicationsAdminPage.searchFor('application: game');
        await applicationsAdminPage.checkApplicationIsLeftOut('application: chess');

        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game');
        await applicationsAdminPage.goBack();

        await applicationsAdminPage.checkSearchIsKept('application: game');
        await applicationsAdminPage.checkApplicationIsLeftOut('application: chess');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
    });

    test('keeps the search on the way back by the Applications crumb', async ({
        applicationsAdminPage, applicationDetailsPage,
    }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.addApplication('application: chess', 'key: second', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: chess');
        await applicationsAdminPage.searchFor('application: game');
        await applicationsAdminPage.checkApplicationIsLeftOut('application: chess');

        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game');
        await applicationDetailsPage.breadcrumbs.goToApplications();

        await applicationsAdminPage.checkSearchIsKept('application: game');
        await applicationsAdminPage.checkApplicationIsLeftOut('application: chess');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
    });
});

test.describe("An application's keys", () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.checkIsShown();
    });

    test('lists the key it was added with as the current one', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');

        await applicationsAdminPage.openDetails('application: game');

        await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Current');
    });

    test('lists a first key that signs with EdDSA as EdDSA', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: EdDSA');
        await applicationsAdminPage.checkApplicationIsListed('application: game');

        await applicationsAdminPage.openDetails('application: game');

        await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Current');
    });

    test.describe('once the application is added', () => {
        test.beforeEach(async ({ applicationsAdminPage, applicationDetailsPage }) => {
            await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Current');
        });

        test('generates a key, which signs nothing yet', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: EdDSA');

            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: unused');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Current');
        });

        test('offers a new key named after the application, numbered on', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.startGeneratingKey();

            await applicationDetailsPage.checkOffersKey('application: game', 'number: 2');
        });

        test('makes a generated key current, keeping the old one to verify', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: RS256');
            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: unused');

            await applicationDetailsPage.makeKeyCurrent('key: second');

            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: Current');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Previous');
        });

        test('switches the application to EdDSA by making an EdDSA key current', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: EdDSA');
            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: unused');

            await applicationDetailsPage.makeKeyCurrent('key: second');

            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: Current');
        });

        test('drops the previous key from use when another is made current', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: RS256');
            await applicationDetailsPage.generateKey('key: third', 'algorithm: RS256');
            await applicationDetailsPage.makeKeyCurrent('key: second');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Previous');

            await applicationDetailsPage.makeKeyCurrent('key: third');

            await applicationDetailsPage.checkKeyIsListed('key: third', 'status: Current');
            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: Previous');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: unused');
        });

        test('keeps the previous key from being deleted, and says why', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: RS256');
            await applicationDetailsPage.makeKeyCurrent('key: second');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Previous');

            await applicationDetailsPage.checkCannotDeleteKey('key: first');
        });

        test('deletes a key that signs nothing', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKey('key: second', 'algorithm: RS256');
            await applicationDetailsPage.checkKeyIsListed('key: second', 'status: unused');

            await applicationDetailsPage.deleteKey('key: second');

            await applicationDetailsPage.checkKeyIsNotListed('key: second');
            await applicationDetailsPage.checkKeyIsListed('key: first', 'status: Current');
        });

        test('marks a key past its expiration as expired, and not the current one', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateExpiredKey('key: old', 'algorithm: RS256');
            await applicationDetailsPage.checkKeyIsListed('key: old', 'status: unused');

            await applicationDetailsPage.checkKeyIsMarkedExpired('key: old');
            await applicationDetailsPage.checkKeyIsNotMarkedExpired('key: first');
        });

        test("keeps an expired key from being made current, as it can't sign", async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateExpiredKey('key: old', 'algorithm: RS256');

            await applicationDetailsPage.checkCannotMakeKeyCurrent('key: old');
        });

        test('refuses to generate a key whose expiration has passed', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.startGeneratingKey();

            await applicationDetailsPage.typeKeyExpiration('expiration: 2020-06-01T10:00');

            await applicationDetailsPage.checkKeyExpirationIsRejected();
        });

        test('warns when the current key expires within 30 days', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKeyLasting('key: soon', 'algorithm: EdDSA', 'lasts: 10 days');

            await applicationDetailsPage.makeKeyCurrent('key: soon');

            await applicationDetailsPage.checkKeyIsListed('key: soon', 'status: Current');
            await applicationDetailsPage.checkWarnsCurrentKeyExpiresSoon('key: soon');
        });

        test('says logins fail once the current key has expired', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.generateKeyLasting('key: brief', 'algorithm: EdDSA', 'lasts: 5 seconds');
            await applicationDetailsPage.makeKeyCurrent('key: brief');
            await applicationDetailsPage.checkKeyIsListed('key: brief', 'status: Current');

            await applicationDetailsPage.waitForKeyToExpire('key: brief');

            await applicationDetailsPage.checkWarnsCurrentKeyExpired('key: brief');
        });

        test("leads from a key to the key's details", async ({ applicationDetailsPage, keyDetailsPage }) => {
            await applicationDetailsPage.openKey('key: first');

            await keyDetailsPage.checkShowsKey('key: first');
        });
    });

});
