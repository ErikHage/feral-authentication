import { randomUUID } from 'node:crypto';

import { admin } from './setup/config';
import { createDrivers } from './drivers/drivers';
import {
    deleteApplication, deletePermission, deleteRole, deleteUser, listApplications, listPermissionsOfApplication,
    listRoles, listUsers, login, logout,
} from './support/service-client';

const suffix = () => randomUUID().slice(0, 8);
const failed = reply => reply.error !== undefined || reply.status >= 300;
const capitalized = word => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * How cleanup finds and deletes each kind of thing a test adds: none of them
 * has an id the test can see, so each is looked up in its list first.
 *
 * Deleting a user, a role or an application deletes its grants with it, and
 * deleting a role or a permission takes the permission off the role. The
 * service refuses to delete an application that still has roles or
 * permissions, so they go before their application: they were added after
 * it, and cleanup deletes newest first.
 *
 * Key pairs are not here: each is one of a test application's, and goes
 * with it.
 */
const kinds = {
    user: {
        list: listUsers,
        matches: (user, listed) => listed.username === user.username,
        remove: (token, listed) => deleteUser(token, listed.userId),
        describe: user => `the user ${user.username}`,
    },
    role: {
        list: listRoles,
        // Its name is unique to the run, whichever application it is in
        matches: (role, listed) => listed.name === role.name,
        remove: (token, listed) => deleteRole(token, listed.roleId),
        describe: role => `the role ${role.name}`,
    },
    permission: {
        // There is no list of every permission, so every application's, one by one
        list: async token => {
            const applications = await listApplications(token);
            if (!Array.isArray(applications.body)) {
                return applications;
            }
            const permissions = [];
            for (const { applicationId } of applications.body) {
                const reply = await listPermissionsOfApplication(token, applicationId);
                permissions.push(...(Array.isArray(reply.body) ? reply.body : []));
            }
            return { status: 200, body: permissions };
        },
        // Its name is unique to the run, whichever application it is in
        matches: (permission, listed) => listed.name === permission.name,
        remove: (token, listed) => deletePermission(token, listed.permissionId),
        describe: permission => `the permission ${permission.name}`,
    },
    application: {
        list: listApplications,
        // By URL, which no test changes, so a renamed application is found too
        matches: (application, listed) => listed.applicationUrl === application.applicationUrl,
        remove: (token, listed) => deleteApplication(token, listed.applicationId),
        describe: application => `the application ${application.applicationName}`,
    },
};

/**
 * Deletes what a test added, in the order given, over the API, as the
 * admin. Best effort: something the test already deleted is skipped, and a
 * failure is reported but never thrown, so it can't hide the test's own
 * result.
 */
async function deleteAll(added) {
    const remaining = () => added.map(({ kind, details }) => kinds[kind].describe(details)).join(', ');

    const session = await login(admin.username, admin.password);
    const token = session.body?.token;
    if (!token) {
        console.warn(`cleanup: couldn't log in as the admin, so these remain: ${remaining()}`);
        return;
    }

    const listed = {};
    for (const { kind, details } of added) {
        if (listed[kind] === undefined) {
            const reply = await kinds[kind].list(token);
            listed[kind] = Array.isArray(reply.body) ? reply.body : [];
        }
        const found = listed[kind].find(each => kinds[kind].matches(details, each));
        if (found) {
            const deleted = await kinds[kind].remove(token, found);
            if (failed(deleted)) {
                console.warn(`cleanup: couldn't delete ${kinds[kind].describe(details)}: ${deleted.status ?? deleted.error}`);
            }
        }
    }

    await logout(token);
}

/**
 * What a spec has named so far, plus the drivers for this test.
 *
 * Page and component objects are stateless; a user named on one page logs
 * in on another, so the names live here. `admin` is reserved: it resolves
 * to the account in .env.ui.
 *
 * One world per test, built over Playwright's `page`. Another device in the
 * same test (`onAnotherPage`) gets its own drivers, over the same names.
 */
export function createWorld(page, names = {
    usersByAlias: new Map(),
    rolesByAlias: new Map(),
    permissionsByAlias: new Map(),
    keysByAlias: new Map(),
    clientSecretsByAlias: new Map(),
    applicationsByAlias: new Map(),
    applicationNamesByAlias: new Map(),
    // The latest sign-in request each application's page made, by its alias
    signInRequestsByAlias: new Map(),
    // Newest first, the order cleanup deletes in
    added: [],
}) {
    const {
        usersByAlias, rolesByAlias, permissionsByAlias, keysByAlias, clientSecretsByAlias, applicationsByAlias,
        applicationNamesByAlias, signInRequestsByAlias, added,
    } = names;

    function named(known, alias, what, step) {
        const value = known.get(alias);
        if (value === undefined) {
            throw new Error(`no ${what} called "${alias}" in this test -- add one first with ${step}('${what}: ${alias}')`);
        }
        return { ...value };
    }

    function remember(kind, known, alias, details) {
        if (known.has(alias) || (kind === 'user' && alias === 'admin')) {
            throw new Error(`there is already a ${kind} called "${alias}" in this test`);
        }
        known.set(alias, details);
        added.unshift({ kind, details });
        return { ...details };
    }

    const userNamed = alias => named(usersByAlias, alias, 'user', 'usersAdminPage.addUser');
    const roleNamed = alias => named(rolesByAlias, alias, 'role', 'applicationDetailsPage.addRole');
    const permissionNamed = alias => named(
        permissionsByAlias, alias, 'permission', 'applicationDetailsPage.addPermission');
    const keyNamed = alias => named(keysByAlias, alias, 'key', 'applicationDetailsPage.generateKey');

    const clientSecretNamed = alias => named(
        clientSecretsByAlias, alias, 'secret', 'applicationDetailsPage.addClientSecret');

    // A key pair is deleted with its application, so it is named but not added for cleanup
    function nameKey(alias, details) {
        if (keysByAlias.has(alias)) {
            throw new Error(`there is already a key called "${alias}" in this test`);
        }
        keysByAlias.set(alias, details);
        return { ...details };
    }
    const applicationNamed = alias => named(
        applicationsByAlias, alias, 'application', 'applicationsAdminPage.addApplication');

    return {
        /** So a page object can be handed the driver it drives. */
        drivers: createDrivers(page),

        /**
         * This world's names, with drivers over `otherPage`, for another
         * device in the same test. Cleanup stays with this world.
         */
        onAnotherPage(otherPage) {
            const { cleanup, ...rest } = createWorld(otherPage, names);
            return rest;
        },

        /**
         * Makes up the details of a new user called `alias`, unique to this
         * run, and remembers them. From here on cleanup deletes any user with
         * that username, so name the user before the step that adds it.
         */
        newUser(alias) {
            const username = `ui-${alias}-${suffix()}`;
            return remember('user', usersByAlias, alias, {
                username,
                // As long as the service's shortest, 12 characters, and more
                password: `password-${suffix()}`,
                firstName: capitalized(alias),
                lastName: 'Tester',
                email: `${username}@example.test`,
            });
        },

        userNamed,

        /**
         * The `alias`'s password, from here on: once they've changed it, a
         * later login has to present the new one. Cleanup goes by username,
         * so it is unaffected.
         */
        rememberPassword(alias, password) {
            usersByAlias.set(alias, { ...userNamed(alias), password });
        },

        /**
         * As `newUser`, for a role of the application listed as
         * `applicationName`. Its name is `ui_<alias>_<random>`, so `alias`
         * must be a role name itself: lower case letters, digits and
         * underscores, starting with a letter.
         */
        newRole(alias, applicationName) {
            if (!/^[a-z][a-z0-9_]*$/.test(alias)) {
                throw new Error(`"${alias}" can't start a role name: use lower case letters, digits and underscores`);
            }
            return remember('role', rolesByAlias, alias, {
                name: `ui_${alias}_${suffix()}`,
                description: `Added by the UI tests as ${alias}`,
                applicationName,
            });
        },

        roleNamed,

        /**
         * As `newRole`, for a permission. Its name is
         * `ui_<alias>:things_<random>`, an action and a resource, so `alias`
         * must start an action: lower case letters, digits and underscores,
         * starting with a letter.
         */
        newPermission(alias, applicationName) {
            if (!/^[a-z][a-z0-9_]*$/.test(alias)) {
                throw new Error(`"${alias}" can't start a permission name: use lower case letters, digits and underscores`);
            }
            return remember('permission', permissionsByAlias, alias, {
                name: `ui_${alias}:things_${suffix()}`,
                description: `Added by the UI tests as ${alias}`,
                applicationName,
            });
        },

        permissionNamed,

        /**
         * A role the test added, by alias; or else an existing role, named
         * as it is, of the application listed as `applicationName`, which
         * the step must then give.
         */
        roleOf(nameOrAlias, applicationName) {
            if (rolesByAlias.has(nameOrAlias)) {
                return roleNamed(nameOrAlias);
            }
            if (applicationName === undefined) {
                throw new Error(`no role called "${nameOrAlias}" in this test -- add one first with `
                    + `applicationDetailsPage.addRole('role: ${nameOrAlias}'), or name its application `
                    + `to use an existing one ('application: Feral Authentication')`);
            }
            return { name: nameOrAlias, applicationName };
        },

        /**
         * Makes up a key pair called `alias` that signs with `algorithm`,
         * unique to this run. Its expiration is fixed, in the browser's
         * local time, as typed into the page. It belongs to an application
         * the test adds, so it goes when that application does.
         */
        newKey(alias, algorithm) {
            return nameKey(alias, {
                keyName: `ui-${alias}-${suffix()}`,
                expiration: '2030-06-01T10:00',
                algorithm,
            });
        },

        /**
         * As `newKey`, expiring at `expiration`, in the browser's local
         * time as typed into the page, to the second if it gives seconds.
         */
        newKeyExpiring(alias, algorithm, expiration) {
            return nameKey(alias, {
                keyName: `ui-${alias}-${suffix()}`,
                expiration,
                algorithm,
            });
        },

        keyNamed,

        /**
         * Makes up the name of a client secret called `alias`, unique to
         * this run. It belongs to an application the test adds, so it goes
         * when that application does.
         */
        newClientSecret(alias) {
            if (clientSecretsByAlias.has(alias)) {
                throw new Error(`there is already a client secret called "${alias}" in this test`);
            }
            clientSecretsByAlias.set(alias, { name: `ui-${alias}-${suffix()}` });
            return clientSecretNamed(alias);
        },

        /** The secret itself, which the page shows once, for the test to present later. */
        rememberClientSecret(alias, secret) {
            clientSecretsByAlias.set(alias, { ...clientSecretNamed(alias), secret });
        },

        /** `{ name, secret }` */
        clientSecretNamed,

        /**
         * As `newUser`, for an application. With `redirect: 'callback'`, it
         * has a redirect URI under its URL, which turns sign-in with PKCE on.
         */
        newApplication(alias, { redirect } = {}) {
            const applicationName = `ui-${alias}-${suffix()}`;
            // Made up: a driver answers for it, when the browser goes there
            const applicationUrl = `https://${applicationName}.example.test/`;
            return remember('application', applicationsByAlias, alias, {
                applicationName,
                applicationUrl,
                redirectUri: redirect === 'callback' ? `${applicationUrl}callback` : null,
            });
        },

        applicationNamed,

        /**
         * A new name for an application, called `alias`, unique to this run
         * as `newApplication`'s are, since application names are unique.
         */
        newApplicationName(alias) {
            if (applicationNamesByAlias.has(alias)) {
                throw new Error(`there is already an application name called "${alias}" in this test`);
            }
            const applicationName = `ui-${alias}-${suffix()}`;
            applicationNamesByAlias.set(alias, { applicationName });
            return applicationName;
        },

        applicationNameCalled: alias => named(
            applicationNamesByAlias, alias, 'application name', 'applicationDetailsPage.changeName').applicationName,

        /** An application the test added, by alias, or else an existing one by its listed name. */
        applicationNameOf(nameOrAlias) {
            return applicationsByAlias.has(nameOrAlias)
                ? applicationsByAlias.get(nameOrAlias).applicationName
                : nameOrAlias;
        },

        /**
         * The id the service gave the application called `alias`, which no
         * page shows outside its details. Looked up over the API, as the
         * admin.
         */
        async applicationIdOf(alias) {
            const { applicationName } = applicationNamed(alias);
            const session = await login(admin.username, admin.password);
            const token = session.body?.token;
            const listed = token ? await listApplications(token) : session;
            if (token) {
                await logout(token);
            }
            const found = Array.isArray(listed.body)
                ? listed.body.find(application => application.applicationName === applicationName)
                : undefined;
            if (!found) {
                throw new Error(`couldn't find the application ${applicationName} over the API: ${listed.status ?? listed.error}`);
            }
            return found.applicationId;
        },

        /**
         * Remembers the sign-in request the `alias` application's page just
         * made, with the verifier only that page knows, to check its answer.
         */
        nameSignInRequest(alias, request) {
            signInRequestsByAlias.set(alias, request);
        },

        signInRequestOf: alias => named(
            signInRequestsByAlias, alias, 'application', 'authorizePage.openFor'),

        /** The username and password behind `user: <name>`. */
        credentialsFor(name) {
            if (name === 'admin') {
                return { ...admin };
            }
            const { username, password } = userNamed(name);
            return { username, password };
        },

        /** Deletes what this test named, newest first, and forgets it. */
        async cleanup() {
            const toDelete = added.splice(0, added.length);
            usersByAlias.clear();
            rolesByAlias.clear();
            permissionsByAlias.clear();
            keysByAlias.clear();
            clientSecretsByAlias.clear();
            applicationsByAlias.clear();
            applicationNamesByAlias.clear();
            signInRequestsByAlias.clear();

            if (toDelete.length > 0) {
                await deleteAll(toDelete);
            }
        },
    };
}
