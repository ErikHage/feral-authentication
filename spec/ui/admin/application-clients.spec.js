import { test } from '../../helpers/ui/ui-test';

/**
 * The Clients tab of this service's own application: the applications that
 * may call this service as themselves, with their roles here.
 */
test.describe("This service's clients", () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage, applicationsAdminPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
        await applicationPickerPage.nav.goToApplications();
        await applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256');
        await applicationsAdminPage.checkApplicationIsListed('application: game');
    });

    test('adds a client, which has no roles yet', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.openDetails('application: Feral Authentication');

        await applicationDetailsPage.addClient('client: game');

        await applicationDetailsPage.checkClientIsListed('client: game', 'roles: none');
    });

    test('gives a client a role, and takes it off again', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.openDetails('application: Feral Authentication');
        await applicationDetailsPage.addRole('application: Feral Authentication', 'role: reader');
        await applicationDetailsPage.checkRoleIsListed('role: reader');
        await applicationDetailsPage.addRole('application: Feral Authentication', 'role: writer');
        await applicationDetailsPage.checkRoleIsListed('role: writer');
        await applicationDetailsPage.addClient('client: game');

        await applicationDetailsPage.giveRoleToClient('client: game', 'role: reader');
        await applicationDetailsPage.checkClientIsListed('client: game', 'roles: reader');
        await applicationDetailsPage.giveRoleToClient('client: game', 'role: writer');
        await applicationDetailsPage.checkClientIsListed('client: game', 'roles: reader, writer');

        await applicationDetailsPage.takeRoleOffClient('client: game', 'role: reader');
        await applicationDetailsPage.checkClientIsListed('client: game', 'roles: writer');
    });

    // The service refuses it: no admin endpoint takes a client
    test("doesn't offer a client the admin role", async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.openDetails('application: Feral Authentication');
        await applicationDetailsPage.addClient('client: game');

        await applicationDetailsPage.checkClientIsNotOfferedAdminRole('client: game');
    });

    test('removes a client once confirmed, and only that one', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.addApplication('application: shop', 'key: other', 'algorithm: EdDSA');
        await applicationsAdminPage.checkApplicationIsListed('application: shop');
        await applicationsAdminPage.openDetails('application: Feral Authentication');
        await applicationDetailsPage.addClient('client: game');
        await applicationDetailsPage.addClient('client: shop');

        await applicationDetailsPage.removeClient('client: game');

        await applicationDetailsPage.checkClientIsNotListed('client: game');
        await applicationDetailsPage.checkClientIsListed('client: shop', 'roles: none');
    });

    test('only this service has clients', async ({ applicationsAdminPage, applicationDetailsPage }) => {
        await applicationsAdminPage.openDetails('application: game');

        await applicationDetailsPage.checkHasNoClientsTab();
    });

    // All an admin does for an application that wants to know who the users are
    test('lets an application read the user directory with its secret, until the secret is deleted', async ({
        applicationsAdminPage, applicationDetailsPage,
    }) => {
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.addClientSecret('secret: main');
        await applicationDetailsPage.checkClientSecretIsShownToCopy('secret: main');
        await applicationDetailsPage.closeShownClientSecret('secret: main');
        await applicationDetailsPage.nav.goToApplications();
        await applicationsAdminPage.openDetails('application: Feral Authentication');
        await applicationDetailsPage.addClient('client: game');
        await applicationDetailsPage.giveRoleToClient(
            'client: game', 'role: user_reader', 'application: Feral Authentication');

        await applicationDetailsPage.checkClientReadsDirectory('client: game', 'secret: main');

        await applicationDetailsPage.nav.goToApplications();
        await applicationsAdminPage.openDetails('application: game');
        await applicationDetailsPage.checkClientSecretIsListed('secret: main', 'used: yes');
        await applicationDetailsPage.deleteClientSecret('secret: main');
        await applicationDetailsPage.checkClientSecretIsRejected('client: game', 'secret: main');
    });
});
