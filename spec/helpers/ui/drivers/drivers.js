import { createAppBarDriver } from './app-bar-driver';
import { createApplicationDetailsPageDriver } from './application-details-page-driver';
import { createApplicationPickerPageDriver } from './application-picker-page-driver';
import { createApplicationsAdminPageDriver } from './applications-admin-page-driver';
import { createAuthorizationAdminPageDriver } from './authorization-admin-page-driver';
import { createAuthorizePageDriver } from './authorize-page-driver';
import { createBreadcrumbsDriver } from './breadcrumbs-driver';
import { createChangePasswordPageDriver } from './change-password-page-driver';
import { createKeyDetailsPageDriver } from './key-details-page-driver';
import { createKeysAdminPageDriver } from './keys-admin-page-driver';
import { createLoginPageDriver } from './login-page-driver';
import { createNavDriver } from './nav-driver';
import { createNotFoundPageDriver } from './not-found-page-driver';
import { createProfilePageDriver } from './profile-page-driver';
import { recordServiceCalls } from './service-calls';
import { createSessionsPageDriver } from './sessions-page-driver';
import { createUserSessionsPageDriver } from './user-sessions-page-driver';
import { createAuditLogPageDriver } from './audit-log-page-driver';
import { createUsersAdminPageDriver } from './users-admin-page-driver';
import { createUserDetailsPageDriver } from './user-details-page-driver';

/**
 * Builds each driver once per test, over Playwright's `page`.
 */
export function createDrivers(page) {
    // Before anything loads, so no call goes unrecorded
    const serviceCalls = recordServiceCalls(page);

    return {
        appBar: createAppBarDriver(page),
        breadcrumbs: createBreadcrumbsDriver(page),
        nav: createNavDriver(page),

        loginPage: createLoginPageDriver(page),
        authorizePage: createAuthorizePageDriver(page),
        changePasswordPage: createChangePasswordPageDriver(page),
        notFoundPage: createNotFoundPageDriver(page),

        applicationPickerPage: createApplicationPickerPageDriver(page, serviceCalls),
        profilePage: createProfilePageDriver(page),
        sessionsPage: createSessionsPageDriver(page),

        usersAdminPage: createUsersAdminPageDriver(page),
        userDetailsPage: createUserDetailsPageDriver(page),
        userSessionsPage: createUserSessionsPageDriver(page),
        authorizationAdminPage: createAuthorizationAdminPageDriver(page, serviceCalls),
        keysAdminPage: createKeysAdminPageDriver(page),
        auditLogPage: createAuditLogPageDriver(page),
        keyDetailsPage: createKeyDetailsPageDriver(page),
        applicationsAdminPage: createApplicationsAdminPageDriver(page),
        applicationDetailsPage: createApplicationDetailsPageDriver(page),
    };
}
