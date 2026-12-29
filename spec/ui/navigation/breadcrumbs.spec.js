import { test } from '../../helpers/ui/ui-test';

test.describe('Breadcrumbs', () => {
    test.beforeEach(async ({ loginPage, applicationPickerPage }) => {
        await loginPage.open();
        await loginPage.logIn('user: admin');
        await applicationPickerPage.checkIsShown();
    });

    test("lead from the page's section to the page", async ({ applicationPickerPage, sessionsPage }) => {
        await applicationPickerPage.nav.goToSessions();
        await sessionsPage.checkIsShown();

        await sessionsPage.breadcrumbs.checkLeadsToPage('section: User', 'page: Sessions');
    });

    test("return to the section's first page", async ({ applicationPickerPage, keysAdminPage, usersAdminPage }) => {
        await applicationPickerPage.nav.goToKeys();
        await keysAdminPage.checkIsShown();

        await keysAdminPage.breadcrumbs.goToSection('section: Admin');

        await usersAdminPage.checkIsShown();
    });

    test.describe('on an application', () => {
        test.beforeEach(async ({ applicationPickerPage, applicationsAdminPage, applicationDetailsPage }) => {
            await applicationPickerPage.nav.goToApplications();
            await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
            await applicationsAdminPage.openDetails('application: game');
            await applicationDetailsPage.checkShowsApplication('application: game');
        });

        test('lead from Applications to the application', async ({ applicationDetailsPage }) => {
            await applicationDetailsPage.breadcrumbs.checkLeadsToApplication('application: game');
        });

        test('return to the application list', async ({ applicationDetailsPage, applicationsAdminPage }) => {
            await applicationDetailsPage.breadcrumbs.goToApplications();

            await applicationsAdminPage.checkIsShown();
        });
    });

    test.describe('on a key', () => {
        test.beforeEach(async ({ applicationPickerPage, applicationsAdminPage, keysAdminPage, keyDetailsPage }) => {
            await applicationPickerPage.nav.goToApplications();
            await applicationsAdminPage.addApplication('application: game', 'key: first', 'algorithm: RS256');
            await applicationsAdminPage.checkApplicationIsListed('application: game');
            await applicationsAdminPage.nav.goToKeys();
            await keysAdminPage.openDetails('key: first');
            await keyDetailsPage.checkShowsKey('key: first');
        });

        test('lead from Keys to the key', async ({ keyDetailsPage }) => {
            await keyDetailsPage.breadcrumbs.checkLeadsToKey('key: first');
        });

        test('return to the key list', async ({ keyDetailsPage, keysAdminPage }) => {
            await keyDetailsPage.breadcrumbs.goToKeys();

            await keysAdminPage.checkIsShown();
        });
    });

    test.describe('on a user', () => {
        test.beforeEach(async ({ applicationPickerPage, usersAdminPage, userDetailsPage }) => {
            await applicationPickerPage.nav.goToUsers();
            await usersAdminPage.addUser('user: bob');
            await usersAdminPage.checkUserIsListed('user: bob');
            await usersAdminPage.openDetails('user: bob');
            await userDetailsPage.checkShowsUser('user: bob');
        });

        test('lead from Users to the user', async ({ userDetailsPage }) => {
            await userDetailsPage.breadcrumbs.checkLeadsToUser('user: bob');
        });

        test('return to the user list', async ({ userDetailsPage, usersAdminPage }) => {
            await userDetailsPage.breadcrumbs.goToUsers();

            await usersAdminPage.checkIsShown();
        });
    });

    test.describe('on a phone', () => {
        test.use({ viewport: { width: 390, height: 844 } });

        test('show the page alone', async ({ applicationPickerPage, sessionsPage }) => {
            await applicationPickerPage.nav.goToSessions();
            await sessionsPage.checkIsShown();

            await sessionsPage.breadcrumbs.checkShowsOnlyPage('page: Sessions');
        });
    });
});
