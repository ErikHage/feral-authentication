import { test } from '../../helpers/ui/ui-test';

/**
 * An application's client secrets, on its Config tab: what it proves itself
 * with when it calls this service as itself, with no user.
 */
test.describe("An application's client secrets", () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
        await applicationsAdminPage.openDetails('application: game');
    });

    test('shows a new secret once, to copy, then lists it by name', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addClientSecret('secret: main');

        await applicationDetailsPage.checkClientSecretIsShownToCopy('secret: main');
        await applicationDetailsPage.closeShownClientSecret('secret: main');

        await applicationDetailsPage.checkClientSecretIsShownNowhere('secret: main');
        await applicationDetailsPage.checkClientSecretIsListed('secret: main', 'used: never');
    });

    // It can't be shown again, so only Done closes it
    test('keeps a new secret on screen through a stray click or Escape', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addClientSecret('secret: main');

        await applicationDetailsPage.clickAwayFromShownClientSecret();

        await applicationDetailsPage.checkClientSecretIsShownToCopy('secret: main');
    });

    test('refuses a second secret of the same name', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addClientSecret('secret: main');
        await applicationDetailsPage.closeShownClientSecret('secret: main');

        await applicationDetailsPage.addClientSecretAgain('secret: main');

        await applicationDetailsPage.checkDuplicateClientSecretIsRejected('secret: main');
    });

    test('deletes a secret once confirmed, and only that one', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.addClientSecret('secret: old');
        await applicationDetailsPage.closeShownClientSecret('secret: old');
        await applicationDetailsPage.addClientSecret('secret: new');
        await applicationDetailsPage.closeShownClientSecret('secret: new');

        await applicationDetailsPage.deleteClientSecret('secret: old');

        await applicationDetailsPage.checkClientSecretIsNotListed('secret: old');
        await applicationDetailsPage.checkClientSecretIsListed('secret: new', 'used: never');
    });

    // They share the Config tab with the application's own form
    test('keeps an unsaved change to the application while a secret is added', async ({ applicationDetailsPage }) => {
        await applicationDetailsPage.changeName('name: renamed');

        await applicationDetailsPage.addClientSecret('secret: main');
        await applicationDetailsPage.closeShownClientSecret('secret: main');
        await applicationDetailsPage.save();

        await applicationDetailsPage.checkNameIsSaved('application: game', 'name: renamed');
    });
});
