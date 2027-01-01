import { test as base } from '@playwright/test';

import { guardNetwork } from './support/network-guard';
import { createWorld } from './world';
import { createApplicationDetailsPage } from './pages/application-details-page';
import { createApplicationPickerPage } from './pages/application-picker-page';
import { createApplicationsAdminPage } from './pages/applications-admin-page';
import { createAuthorizationAdminPage } from './pages/authorization-admin-page';
import { createAuthorizePage } from './pages/authorize-page';
import { createChangePasswordPage } from './pages/change-password-page';
import { createKeyDetailsPage } from './pages/key-details-page';
import { createKeysAdminPage } from './pages/keys-admin-page';
import { createLoginPage } from './pages/login-page';
import { createNotFoundPage } from './pages/not-found-page';
import { createProfilePage } from './pages/profile-page';
import { createSessionsPage } from './pages/sessions-page';
import { createUserSessionsPage } from './pages/user-sessions-page';
import { createAuditLogPage } from './pages/audit-log-page';
import { createUsersAdminPage } from './pages/users-admin-page';
import { createUserDetailsPage } from './pages/user-details-page';

/** A fixture for a page object, over the driver of the same name. */
const pageFixture = (name, createPage) => async ({ world }, use) => {
    await use(createPage(world, world.drivers[name]));
};

/**
 * The one thing a spec imports.
 *
 * Playwright's `test`, extended with a fixture per page object, so a spec
 * asks for the pages it uses by name: `async ({ loginPage }) => ...`.
 * Everything a spec can say lives behind these, so the layering is
 * checkable: any other import in spec/ui is a spec reaching past the pages.
 *
 * `expect` is deliberately not exported; assertions live in the drivers.
 */
export const test = base.extend({
    // Every test's browser reaches only the local app and service; see
    // support/network-guard.js
    context: async ({ context }, use) => {
        const guard = await guardNetwork(context);
        await use(context);
        guard.check();
    },

    // One world per test, shared by every page object in it, and cleaned up
    // when the test ends, so specs need no afterEach
    world: async ({ page }, use) => {
        const world = createWorld(page);
        await use(world);
        await world.cleanup();
    },

    loginPage: pageFixture('loginPage', createLoginPage),
    authorizePage: pageFixture('authorizePage', createAuthorizePage),
    changePasswordPage: pageFixture('changePasswordPage', createChangePasswordPage),
    notFoundPage: pageFixture('notFoundPage', createNotFoundPage),

    applicationPickerPage: pageFixture('applicationPickerPage', createApplicationPickerPage),
    profilePage: pageFixture('profilePage', createProfilePage),
    sessionsPage: pageFixture('sessionsPage', createSessionsPage),

    usersAdminPage: pageFixture('usersAdminPage', createUsersAdminPage),
    userDetailsPage: pageFixture('userDetailsPage', createUserDetailsPage),
    userSessionsPage: pageFixture('userSessionsPage', createUserSessionsPage),
    authorizationAdminPage: pageFixture('authorizationAdminPage', createAuthorizationAdminPage),
    keysAdminPage: pageFixture('keysAdminPage', createKeysAdminPage),
    keyDetailsPage: pageFixture('keyDetailsPage', createKeyDetailsPage),
    applicationsAdminPage: pageFixture('applicationsAdminPage', createApplicationsAdminPage),
    applicationDetailsPage: pageFixture('applicationDetailsPage', createApplicationDetailsPage),
    auditLogPage: pageFixture('auditLogPage', createAuditLogPage),

    // A second browser, with its own login, for a test that needs the same
    // user logged in twice. It shares the test's names; cleanup stays with
    // the first
    anotherDevice: async ({ browser, world }, use) => {
        const context = await browser.newContext();
        // A context made here doesn't take the config's actionTimeout, or
        // the test's network guard
        context.setDefaultTimeout(10_000);
        const guard = await guardNetwork(context);
        const device = world.onAnotherPage(await context.newPage());

        await use({
            loginPage: createLoginPage(device, device.drivers.loginPage),
            applicationPickerPage: createApplicationPickerPage(device, device.drivers.applicationPickerPage),
        });
        await context.close();
        guard.check();
    },
});
