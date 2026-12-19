import { test } from '../../helpers/ui/ui-test';

test.describe('Applications admin page', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, keysAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToKeys();
        await keysAdminPage.generateKey('key: first', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: first');
    });

    test('adds an application', async ({ keysAdminPage, applicationsAdminPage }) => {
        await keysAdminPage.nav.goToApplications();

        await applicationsAdminPage.addApplication('application: game', 'key: first');

        await applicationsAdminPage.checkApplicationIsListed('application: game');
    });

    test('shows an application\'s details', async ({ keysAdminPage, applicationsAdminPage, applicationDetailsPage }) => {
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');

        await applicationsAdminPage.openDetails('application: game');

        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');
    });

    test('rotates an application\'s key', async ({ keysAdminPage, applicationsAdminPage, applicationDetailsPage }) => {
        await keysAdminPage.generateKey('key: second', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: second');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');

        await applicationDetailsPage.rotateKey('key: second');

        await applicationDetailsPage.checkShowsApplication('application: game', 'key: second', 'previousKey: first');
    });

    test('switches an application to EdDSA by rotating onto an EdDSA key', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await keysAdminPage.generateKey('key: second', 'algorithm: EdDSA');
        await keysAdminPage.checkKeyIsListed('key: second');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');

        await applicationDetailsPage.rotateKey('key: second');

        await applicationDetailsPage.checkShowsApplication('application: game', 'key: second', 'previousKey: first');
    });

    test("leads from an application's key to the key's details", async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage, keyDetailsPage,
    }) => {
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');

        await applicationDetailsPage.openKey('key: first');

        await keyDetailsPage.checkShowsKey('key: first');
    });

    test('marks an expired previous key as expired, and not the current one', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await keysAdminPage.generateExpiredKey('key: old', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: old');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: old');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.rotateKey('key: first');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first', 'previousKey: old');

        await applicationDetailsPage.checkKeyIsMarkedExpired('key: old');
        await applicationDetailsPage.checkKeyIsNotMarkedExpired('key: first');
    });

    test('adds an application signed with an EdDSA key', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await keysAdminPage.generateKey('key: second', 'algorithm: EdDSA');
        await keysAdminPage.checkKeyIsListed('key: second');
        await keysAdminPage.nav.goToApplications();

        await applicationsAdminPage.addApplication('application: game', 'key: second');

        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: second');
    });

    test('keeps the Rotate Key dialog\'s Save disabled until a key is chosen', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await keysAdminPage.generateKey('key: second', 'algorithm: RS256');
        await keysAdminPage.checkKeyIsListed('key: second');
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');
        await applicationDetailsPage.startRotatingKey();

        await applicationDetailsPage.checkCannotRotateYet();
        await applicationDetailsPage.chooseNewKey('key: second');
        await applicationDetailsPage.checkCanRotateTo('key: second');
    });

    test('keeps Save disabled while the name is empty', async ({
        keysAdminPage, applicationsAdminPage, applicationDetailsPage,
    }) => {
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');
        await applicationDetailsPage.changeName('name: renamed');

        await applicationDetailsPage.clearName();

        await applicationDetailsPage.checkCannotSave();
    });

    test('saves a new name', async ({ keysAdminPage, applicationsAdminPage, applicationDetailsPage }) => {
        await keysAdminPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: first');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkShowsApplication('application: game', 'key: first');
        await applicationDetailsPage.changeName('name: renamed');

        await applicationDetailsPage.save();

        await applicationDetailsPage.checkNameIsSaved('application: game', 'name: renamed');
    });
});

test.describe('Applications admin page, adding nothing', () => {
    // No key, and nothing is created
    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.checkIsShown();
    });

    test('keeps Create disabled until the form is filled', async ({ applicationsAdminPage }) => {
        await applicationsAdminPage.startAddingApplication();

        await applicationsAdminPage.checkCannotCreateYet();
    });
});
