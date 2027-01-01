import { defineStore } from 'pinia';

import authenticationApi from '@/api/authentication-api';
import rolesApi from "@/api/roles-api";
import permissionsApi from "@/api/permissions-api";
import accessApi from "@/api/access-api";
import clientSecretsApi from "@/api/client-secrets-api";
import clientsApi from "@/api/clients-api";
import usersApi from "@/api/users-api";
import sessionsApi from "@/api/sessions-api";
import keysApi from "@/api/keys-api";
import applicationsApi from "@/api/applications-api";
import auditApi from "@/api/audit-api";

import storageUtils from "@/utils/storage-utils";
import jwtUtils from "@/utils/jwt-utils";

import { failureMessage } from "./alerts";
import { clearNotifications, notify } from "./notifications";

export const PASSWORD_CHANGED = 'Password changed. Your other sessions have ended.';

export const useAuthenticationStore = defineStore('authentication', {
    actions: {
        async authenticate(username, password) {
            try {
                this.loading = true;
                const { token, mustChangePassword } = await authenticationApi.login(username, password);
                storageUtils.setTokenInLocalStorage(token);
                this.token = token;
                this.mustChangePassword = mustChangePassword;
                this.isAuthenticated = true;
                this.showAppBar = true;
                this.loading = false;
                // The login page says so, once it has left for a page in FrAppShell
            } catch (err) {
                this.isAuthenticated = false;
                this.loading = false;
                notify('error', failureMessage(err, "Couldn't log in", {
                    401: 'the username or password is wrong',
                    // An unknown username
                    404: 'the username or password is wrong',
                    // Nothing can be signed. The service's README says how to recover
                    409: "this application's signing key has expired",
                }));
            }
        },
        /**
         * Returns a warning when the service couldn't end the session, for the
         * caller to give once it has left the page, since the frame changes then
         * and its toasts go with it.
         */
        async logout() {
            // The last user's messages go
            clearNotifications();
            let warning = null;
            try {
                await authenticationApi.logout(this.token);
            } catch (err) {
                // A 401: the token had expired, so the session was over anyway
                if (err.status !== 401) {
                    console.log(err);
                    warning = failureMessage(err, "Logged out here, but the service couldn't end the session");
                }
            }
            this.clearToken();
            this.showAppBar = false;
            this.loading = false;
            this.isAuthenticated = false;
            this.mustChangePassword = false;
            // So the next user to log in, without a reload, sees none of this one's data
            resetDataStores();
            return warning;
        },
        tokenPresent() {
            return this.token !== null;
        },
        async verifyToken() {
            this.isAuthenticated = await authenticationApi.verifyToken(this.token);
        },
        // A token stored by an earlier visit counts once the service accepts it
        async restoreSession() {
            if (this.isAuthenticated || !this.tokenPresent()) {
                return;
            }
            try {
                await this.verifyToken();
            } catch {
                this.isAuthenticated = false;
            }
            if (!this.isAuthenticated) {
                this.clearToken();
                this.showAppBar = false;
                return;
            }
            await this.loadMustChangePassword();
        },
        // Not in the token, which would still say so after the change, so read it on a reload.
        // When it can't be read, the service still keeps them out of every other application
        async loadMustChangePassword() {
            try {
                const user = await usersApi.fetchCurrentUser(this.token);
                this.mustChangePassword = user.mustChangePassword;
            } catch (err) {
                console.log(err);
                this.mustChangePassword = false;
            }
        },
        // The service said so, though the portal hadn't known
        passwordMustChange() {
            this.mustChangePassword = true;
        },
        // Their own change clears it, at the service and here
        passwordChanged() {
            this.mustChangePassword = false;
        },
        clearToken() {
            storageUtils.clearTokenFromStorage();
            this.token = null;
        },
        // The service no longer accepts the token, so this visit is logged out
        endExpiredSession() {
            this.clearToken();
            this.isAuthenticated = false;
            this.showAppBar = false;
            this.mustChangePassword = false;
        },
    },
    state: () => {
        return {
            // Kept in localStorage too, so a reload can restore the session
            token: storageUtils.tryToLoadTokenFromStorage(),
            isAuthenticated: false,
            // An admin set the password and asked for a new one: the guard allows nothing else until then
            mustChangePassword: false,
            loading: false,
            showAppBar: storageUtils.tryToLoadTokenFromStorage() !== null,
        };
    },
    getters: {
        actor(state) {
            return jwtUtils.parseActorToken(state.token);
        },
    },
});

// The roles of one application at a time: its details page manages them
export const useRolesStore = defineStore('role', {
    actions: {
        async fetchRolesOfApplication(applicationId) {
            try {
                this.loading = true;
                this.rolesLoadError = null;
                this.roles = await rolesApi.fetchRolesOfApplication(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId);
            } catch (err) {
                console.log(err);
                this.rolesLoadError = failureMessage(err, "Couldn't load the roles");
            }
            this.loading = false;
        },
        // The role added, with its id, or null if it wasn't
        async addRole(applicationId, role) {
            try {
                const added = await rolesApi.addRole(storageUtils.tryToLoadTokenFromStorage(), applicationId, role);
                notify('success', `Role ${role.name} added`);
                return added;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't add the role ${role.name}`, roleRefusals));
                return null;
            }
        },
        // These two resolve to whether they saved
        async updateRole(role) {
            try {
                await rolesApi.updateRole(storageUtils.tryToLoadTokenFromStorage(), role);
                notify('success', `Role ${role.name} saved`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't save the role ${role.name}`, roleRefusals));
                return false;
            }
        },
        async deleteRole(role) {
            try {
                await rolesApi.deleteRole(storageUtils.tryToLoadTokenFromStorage(), role.roleId);
                notify('success', `Role ${role.name} deleted`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't delete the role ${role.name}`, {
                    409: 'the admin role of this service cannot be deleted',
                }));
                return false;
            }
        },
    },
    state: () => {
        return {
            roles: [],
            loading: false,
            rolesLoadError: null,
        };
    },
});

export const usePermissionsStore = defineStore('permission', {
    actions: {
        async fetchPermissionsOfApplication(applicationId) {
            try {
                this.loading = true;
                this.permissionsLoadError = null;
                this.permissions = await permissionsApi.fetchPermissionsOfApplication(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId);
            } catch (err) {
                console.log(err);
                this.permissionsLoadError = failureMessage(err, "Couldn't load the permissions");
            }
            this.loading = false;
        },
        // Each of these resolves to whether it saved
        async addPermission(applicationId, permission) {
            try {
                await permissionsApi.addPermission(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId, permission);
                notify('success', `Permission ${permission.name} added`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't add the permission ${permission.name}`, {
                    400: 'a permission name is an action and a resource, such as read:invoices',
                    409: 'the application has a permission of that name already',
                }));
                return false;
            }
        },
        async updatePermission(permission) {
            try {
                await permissionsApi.updatePermission(storageUtils.tryToLoadTokenFromStorage(), permission);
                notify('success', `Permission ${permission.name} saved`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't save the permission ${permission.name}`));
                return false;
            }
        },
        async deletePermission(permission) {
            try {
                await permissionsApi.deletePermission(storageUtils.tryToLoadTokenFromStorage(), permission.permissionId);
                notify('success', `Permission ${permission.name} deleted`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't delete the permission ${permission.name}`));
                return false;
            }
        },
        /**
         * Gives the role each of `permissionIds` it lacks, and takes off each
         * it holds that isn't there. Stops at the first refusal, so the role
         * may be left part way: the reload after shows where.
         */
        async setPermissionsOfRole(role, held, permissionIds) {
            const token = storageUtils.tryToLoadTokenFromStorage();
            const heldIds = held.map(permission => permission.permissionId);
            try {
                for (const permissionId of permissionIds.filter(id => !heldIds.includes(id))) {
                    await permissionsApi.addPermissionToRole(token, role.roleId, permissionId);
                }
                for (const permissionId of heldIds.filter(id => !permissionIds.includes(id))) {
                    await permissionsApi.removePermissionFromRole(token, role.roleId, permissionId);
                }
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't change the permissions of the role ${role.name}`));
                return false;
            }
        },
    },
    state: () => {
        return {
            permissions: [],
            loading: false,
            permissionsLoadError: null,
        };
    },
});

// Why the service refuses a role's name
const roleRefusals = {
    400: 'a role name is lower case letters, digits and underscores, starting with a letter',
    409: 'the application has a role of that name already, or this is the admin role',
};

// Each store's latest selectUser, so an earlier, slower one can't overwrite
// the user chosen after it
const latestSelections = new WeakMap();

function startSelection(store) {
    const selection = (latestSelections.get(store) ?? 0) + 1;
    latestSelections.set(store, selection);
    return selection;
}

const isLatestSelection = (store, selection) => latestSelections.get(store) === selection;

export const useUsersStore = defineStore('user', {
    actions: {
        async fetchUsers() {
            try {
                this.loading = true;
                this.usersLoadError = null;
                this.users = await usersApi.fetchUsers(storageUtils.tryToLoadTokenFromStorage());
            } catch (err) {
                console.log(err);
                this.usersLoadError = failureMessage(err, "Couldn't load the users");
            }
            this.loading = false;
        },
        // The Users page's list, apart from `users`, which the pickers elsewhere need whole.
        // While the filters change, only the latest request's list is shown
        async fetchShownUsers(filters) {
            const request = ++this.shownUsersRequests;
            try {
                this.shownUsersLoading = true;
                this.shownUsersLoadError = null;
                const users = await usersApi.fetchUsers(storageUtils.tryToLoadTokenFromStorage(), filters);
                if (request !== this.shownUsersRequests) {
                    return;
                }
                this.shownUsers = users;
            } catch (err) {
                if (request !== this.shownUsersRequests) {
                    return;
                }
                console.log(err);
                this.shownUsersLoadError = failureMessage(err, "Couldn't load the users");
            }
            this.shownUsersLoading = false;
        },
        // `user.mustChangePassword` asks them to choose their own password when they first sign in
        async addUser(user) {
            try {
                await usersApi.addUser(storageUtils.tryToLoadTokenFromStorage(), user);
                notify('success', 'User added successfully!');
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't add the user"));
            }
        },
        // Resolves to whether it saved
        async updateUser(userDetails) {
            try {
                await usersApi.updateUser(storageUtils.tryToLoadTokenFromStorage(), userDetails);
                notify('success', 'User updated successfully!');
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't update the user"));
                return false;
            }
        },
        // Resolves to whether it deleted
        async deleteUser(userId) {
            try {
                await usersApi.deleteUser(storageUtils.tryToLoadTokenFromStorage(), userId);
                notify('success', 'User deleted successfully.');
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't delete the user", {
                    409: 'they are the last admin',
                }));
                return false;
            }
        },
        async suspendUser(userId) {
            try {
                await usersApi.suspendUser(storageUtils.tryToLoadTokenFromStorage(), userId);
                notify('success', 'User suspended.');
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't suspend the user", {
                    409: 'they are the last admin',
                }));
            }
        },
        // Resolves to whether it reset. The page checks the password's rules first
        async resetPassword({ userId, password, mustChangePassword }) {
            try {
                await usersApi.resetPassword(
                    storageUtils.tryToLoadTokenFromStorage(), userId, password, mustChangePassword);
                notify('success', 'Password reset.');
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't reset the password"));
                return false;
            }
        },
        async reinstateUser(userId) {
            try {
                await usersApi.reinstateUser(storageUtils.tryToLoadTokenFromStorage(), userId);
                notify('success', 'User reinstated.');
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't reinstate the user"));
            }
        },
        // The User Details page's user, fresh from the service. An unknown id is no failure to
        // load: the page says there's no such user. Another user's page starts empty, but a
        // reload of the same user keeps it shown, so the page doesn't blink
        async fetchUserDetails(userId) {
            if (this.userDetails?.userId !== userId) {
                this.userDetails = null;
            }
            this.userDetailsLoadError = null;
            this.userNotFound = false;
            try {
                this.userDetails = await usersApi.fetchUser(storageUtils.tryToLoadTokenFromStorage(), userId);
            } catch (err) {
                console.log(err);
                this.userDetails = null;
                if (err.response?.status === 404) {
                    this.userNotFound = true;
                } else {
                    this.userDetailsLoadError = failureMessage(err, "Couldn't load the user");
                }
            }
        },
        async selectUser(userId) {
            const selection = startSelection(this);
            try {
                const userDetails = this.users.find(user => user.userId === userId)
                    ?? await usersApi.fetchUser(storageUtils.tryToLoadTokenFromStorage(), userId);
                if (!isLatestSelection(this, selection)) {
                    return;
                }
                this.selectedUser = { details: userDetails };
                this.selectedUserLoadError = null;
            } catch (err) {
                console.log(err);
                if (!isLatestSelection(this, selection)) {
                    return;
                }
                this.selectedUser = null;
                this.selectedUserLoadError = failureMessage(err, "Couldn't load the user");
            }
        },
        // The logged-in user, for their profile: no admin role needed
        async loadCurrentUser() {
            try {
                const token = storageUtils.tryToLoadTokenFromStorage();
                this.currentUserLoadError = null;
                const details = await usersApi.fetchCurrentUser(token);
                const { applications } = await accessApi.fetchCurrentAccess(token);
                this.currentUser = { details, applications };
            } catch (err) {
                console.log(err);
                this.currentUser = null;
                this.currentUserLoadError = failureMessage(err, "Couldn't load your profile");
            }
        },
        // Resolves to whether it saved
        async updateCurrentUser(names) {
            try {
                await usersApi.updateCurrentUser(storageUtils.tryToLoadTokenFromStorage(), names);
                notify('success', 'User updated successfully!');
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't save your details"));
                return false;
            }
        },
        // Resolves to whether it changed. The page checks the rules first, so a
        // 400 is the current password. A page about to change frames says so itself
        // once it has, as the toast would go with the old frame
        async changeOwnPassword(passwords, { announce = true } = {}) {
            try {
                await usersApi.changeOwnPassword(storageUtils.tryToLoadTokenFromStorage(), passwords);
                if (announce) {
                    notify('success', PASSWORD_CHANGED);
                }
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't change your password",
                    { 400: 'the current password is wrong' }));
                return false;
            }
        },
        clearSelectedUser() {
            // A selection still loading is dropped too
            startSelection(this);
            this.selectedUser = null;
            this.selectedUserLoadError = null;
        },
    },
    state: () => {
        return {
            users: [],
            shownUsers: [],
            shownUsersLoading: false,
            shownUsersLoadError: null,
            shownUsersRequests: 0,
            selectedUser: null,
            userDetails: null,
            userDetailsLoadError: null,
            userNotFound: false,
            currentUser: null,
            loading: false,
            usersLoadError: null,
            selectedUserLoadError: null,
            currentUserLoadError: null,
        };
    }
});

// One user's access, for the authorization page: the applications they may
// log in to, their roles in each, and every role each of those applications
// has, held or not
export const useAccessStore = defineStore('access', {
    actions: {
        async loadAccess(userId) {
            const selection = startSelection(this);
            try {
                const token = storageUtils.tryToLoadTokenFromStorage();
                const access = await accessApi.fetchAccess(token, userId);
                const roles = await Promise.all(access.applications.map(
                    application => rolesApi.fetchRolesOfApplication(token, application.applicationId)));
                if (!isLatestSelection(this, selection)) {
                    return;
                }
                this.access = access;
                this.rolesByApplication = Object.fromEntries(access.applications.map(
                    (application, index) => [application.applicationId, roles[index]]));
                this.accessLoadError = null;
            } catch (err) {
                console.log(err);
                if (!isLatestSelection(this, selection)) {
                    return;
                }
                this.access = null;
                this.rolesByApplication = {};
                this.accessLoadError = failureMessage(err, "Couldn't load the user's access");
            }
        },
        clearAccess() {
            // A load still running is dropped too
            startSelection(this);
            this.access = null;
            this.rolesByApplication = {};
            this.accessLoadError = null;
        },
        hasApplication(applicationId) {
            return this.access?.applications.some(each => each.applicationId === applicationId) ?? false;
        },
        /**
         * Every login goes through this service's own application, so a user
         * without access to it gets it too. Resolves to whether it saved
         */
        async grantApplication(userId, application, authenticationService) {
            const token = storageUtils.tryToLoadTokenFromStorage();
            try {
                const alsoGrant = authenticationService
                    && application.applicationId !== authenticationService.applicationId
                    && !(await this.userHasApplication(token, userId, authenticationService.applicationId));
                if (alsoGrant) {
                    await accessApi.grantApplication(token, userId, authenticationService.applicationId);
                }
                await accessApi.grantApplication(token, userId, application.applicationId);
                notify('success', alsoGrant
                    ? `Granted ${application.applicationName}, and ${authenticationService.applicationName}, which every login goes through`
                    : `Granted ${application.applicationName}`);
                return await this.reloadAfterChange(userId);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't grant ${application.applicationName}`));
                // A first grant may have gone through
                await this.reloadAfterChange(userId);
                return false;
            }
        },
        async removeApplication(userId, application) {
            try {
                await accessApi.removeApplication(storageUtils.tryToLoadTokenFromStorage(), userId, application.applicationId);
                notify('success', `Removed access to ${application.applicationName}`);
                return await this.reloadAfterChange(userId);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't remove access to ${application.applicationName}`, {
                    409: 'that would leave no admin, or end your own access',
                }));
                return false;
            }
        },
        async grantRole(userId, role) {
            try {
                await accessApi.grantRole(storageUtils.tryToLoadTokenFromStorage(), userId, role.roleId);
                notify('success', `Granted the role ${role.name}`);
                return await this.reloadAfterChange(userId);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't grant the role ${role.name}`, {
                    409: 'the user has no access to its application',
                }));
                return false;
            }
        },
        async removeRole(userId, role) {
            try {
                await accessApi.removeRole(storageUtils.tryToLoadTokenFromStorage(), userId, role.roleId);
                notify('success', `Removed the role ${role.name}`);
                return await this.reloadAfterChange(userId);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't remove the role ${role.name}`, {
                    409: 'that would leave no admin, or remove your own admin role',
                }));
                return false;
            }
        },
        // From the access shown, when it is this user's; otherwise read, as the
        // Users tab of an application adds users nobody has chosen here
        async userHasApplication(token, userId, applicationId) {
            if (this.access?.userId === userId) {
                return this.hasApplication(applicationId);
            }
            const access = await accessApi.fetchAccess(token, userId);
            return access.applications.some(each => each.applicationId === applicationId);
        },
        // Shows what was saved, unless another user was chosen meanwhile
        async reloadAfterChange(userId) {
            if (this.access?.userId === userId) {
                await this.loadAccess(userId);
            }
            return true;
        },
    },
    state: () => {
        return {
            access: null,
            rolesByApplication: {},
            accessLoadError: null,
        };
    },
});

// An application's users, for its Users tab. Adding and removing are the
// access store's grant and removal, as on the Authorization page, then a reload
export const useApplicationUsersStore = defineStore('applicationUser', {
    actions: {
        async fetchUsersOfApplication(applicationId) {
            try {
                this.loading = true;
                this.applicationUsersLoadError = null;
                this.applicationUsers = await accessApi.fetchUsersOfApplication(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId);
            } catch (err) {
                console.log(err);
                this.applicationUsersLoadError = failureMessage(err, "Couldn't load the application's users");
            }
            this.loading = false;
        },
        // Reloads either way: a first grant, of the authentication service, may have gone through
        async addUser(user, application, authenticationService) {
            const added = await useAccessStore().grantApplication(user.userId, application, authenticationService);
            await this.fetchUsersOfApplication(application.applicationId);
            return added;
        },
        async removeUser(user, application) {
            const removed = await useAccessStore().removeApplication(user.userId, application);
            if (removed) {
                await this.fetchUsersOfApplication(application.applicationId);
            }
            return removed;
        },
    },
    state: () => {
        return {
            applicationUsers: [],
            loading: false,
            applicationUsersLoadError: null,
        };
    },
});

// An application's client secrets. Never the secrets themselves: the reply
// that makes one goes to its caller, and isn't kept here
export const useClientSecretsStore = defineStore('clientSecret', {
    actions: {
        async fetchSecretsOfApplication(applicationId) {
            try {
                this.loading = true;
                this.secretsLoadError = null;
                this.secrets = await clientSecretsApi.fetchSecretsOfApplication(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId);
            } catch (err) {
                console.log(err);
                this.secretsLoadError = failureMessage(err, "Couldn't load the client secrets");
            }
            this.loading = false;
        },
        // The secret added, with the `secret` itself, or null if it wasn't
        async addSecret(applicationId, name) {
            try {
                const added = await clientSecretsApi.addSecret(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId, name);
                notify('success', `Client secret ${name} added`);
                return added;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't add the client secret ${name}`, {
                    409: 'the application has a client secret of that name already',
                }));
                return null;
            }
        },
        // Resolves to whether it was deleted
        async deleteSecret({ applicationId, secretId, name }) {
            try {
                await clientSecretsApi.deleteSecret(storageUtils.tryToLoadTokenFromStorage(), applicationId, secretId);
                notify('success', `Client secret ${name} deleted`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't delete the client secret ${name}`));
                return false;
            }
        },
    },
    state: () => {
        return {
            secrets: [],
            loading: false,
            secretsLoadError: null,
        };
    },
});

// The clients of this service's own application, for its Clients tab. A
// client is { clientId, clientName, roles }
export const useClientsStore = defineStore('client', {
    actions: {
        async fetchClientsOfApplication(applicationId) {
            try {
                this.loading = true;
                this.clientsLoadError = null;
                this.clients = await clientsApi.fetchClientsOfApplication(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId);
            } catch (err) {
                console.log(err);
                this.clientsLoadError = failureMessage(err, "Couldn't load the clients");
            }
            this.loading = false;
        },
        // Each of these resolves to whether it saved, and reloads the list if so
        async addClient(applicationId, { clientId, clientName }) {
            try {
                await clientsApi.addClient(storageUtils.tryToLoadTokenFromStorage(), applicationId, clientId);
                notify('success', `Added the client ${clientName}`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't add the client ${clientName}`, {
                    409: "only this service's own application can have clients",
                }));
                return false;
            }
            await this.fetchClientsOfApplication(applicationId);
            return true;
        },
        async removeClient(applicationId, { clientId, clientName }) {
            try {
                await clientsApi.removeClient(storageUtils.tryToLoadTokenFromStorage(), applicationId, clientId);
                notify('success', `Removed the client ${clientName}`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't remove the client ${clientName}`));
                return false;
            }
            await this.fetchClientsOfApplication(applicationId);
            return true;
        },
        /**
         * Gives the client each of `roleIds` it lacks, and takes off each it
         * holds that isn't there. Stops at the first refusal, so it may be
         * left part way: the list reloads either way, to show where.
         */
        async setRolesOfClient(applicationId, { clientId, clientName, roles }, roleIds) {
            const token = storageUtils.tryToLoadTokenFromStorage();
            const heldIds = roles.map(role => role.roleId);
            let saved = true;
            try {
                for (const roleId of roleIds.filter(id => !heldIds.includes(id))) {
                    await clientsApi.grantRole(token, applicationId, clientId, roleId);
                }
                for (const roleId of heldIds.filter(id => !roleIds.includes(id))) {
                    await clientsApi.removeRole(token, applicationId, clientId, roleId);
                }
                notify('success', `Roles of ${clientName} saved`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't change the roles of ${clientName}`, {
                    409: 'it is no longer a client, or that is the admin role, which no client can have',
                }));
                saved = false;
            }
            await this.fetchClientsOfApplication(applicationId);
            return saved;
        },
    },
    state: () => {
        return {
            clients: [],
            loading: false,
            clientsLoadError: null,
        };
    },
});

export const useSessionsStore = defineStore('session', {
    actions: {
        async fetchUserSessions() {
            try {
                this.loading = true;
                this.sessionsLoadError = null;
                this.sessions = await sessionsApi.fetchSessionsForCurrentUser(storageUtils.tryToLoadTokenFromStorage());
            } catch (err) {
                console.log(err);
                this.sessionsLoadError = failureMessage(err, "Couldn't load your sessions");
            }
            this.loading = false;
        },
        async deleteSessionById(sessionId) {
            try {
                await sessionsApi.deleteSessionById(storageUtils.tryToLoadTokenFromStorage(), sessionId);
                notify('success', `Session ${sessionId} revoked`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't revoke the session"));
            }
        },
        // For an admin: another user's sessions, kept apart from the admin's own
        async fetchSessionsOfUser(userId) {
            try {
                this.userSessionsLoadError = null;
                this.userSessions = await sessionsApi.fetchSessionsOfUser(storageUtils.tryToLoadTokenFromStorage(), userId);
            } catch (err) {
                console.log(err);
                this.userSessions = [];
                this.userSessionsLoadError = failureMessage(err, "Couldn't load the user's sessions");
            }
        },
        async endSessionOfUser(sessionId) {
            try {
                await sessionsApi.deleteAnySessionById(storageUtils.tryToLoadTokenFromStorage(), sessionId);
                notify('success', `Session ${sessionId} ended`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, "Couldn't end the session"));
            }
        },
    },
    state: () => {
        return {
            sessions: [],
            loading: false,
            sessionsLoadError: null,
            userSessions: [],
            userSessionsLoadError: null,
        };
    },
});

export const useKeysStore = defineStore('key', {
    actions: {
        async fetchKeys() {
            try {
                this.loading = true;
                this.keysLoadError = null;
                const keys = await keysApi.fetchKeys(storageUtils.tryToLoadTokenFromStorage());
                // A service from before EdDSA sends no algorithm, and its keys are all RSA
                this.availableKeys = keys.map(key => ({ ...key, algorithm: key.algorithm ?? 'RS256' }));
            } catch (err) {
                console.log(err);
                this.keysLoadError = failureMessage(err, "Couldn't load the keys");
            }
            this.loading = false;
        },
        // An unknown id is no failure to load: the page says there's no such key
        async fetchKey(keyId) {
            this.keyDetails = null;
            this.keyDetailsLoadError = null;
            this.keyNotFound = false;
            try {
                this.keyDetails = await keysApi.fetchKey(storageUtils.tryToLoadTokenFromStorage(), keyId);
            } catch (err) {
                console.log(err);
                if (err.response?.status === 404) {
                    this.keyNotFound = true;
                } else {
                    this.keyDetailsLoadError = failureMessage(err, "Couldn't load the key");
                }
            }
        },
        // A key pair of the application's own. Resolves to whether it was generated
        async generateKey(applicationId, key) {
            try {
                this.loading = true;
                await keysApi.generateKey(storageUtils.tryToLoadTokenFromStorage(), applicationId, key);
                notify('success', `Key ${key.keyName} generated`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't generate the key ${key.keyName}`, generationRefusals));
                return false;
            } finally {
                this.loading = false;
            }
        },
        // Resolves to whether it was deleted
        async deleteKey(key) {
            try {
                await keysApi.deleteKey(storageUtils.tryToLoadTokenFromStorage(), key.keyId);
                notify('success', `Key ${key.keyName} deleted`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't delete the key ${key.keyName}`, keyDeletionRefusals));
                return false;
            }
        },
        async selectKey(keyId) {
            console.log('selecting key with id', keyId);
            console.log('this.availableKeys', this.availableKeys);
            const keyDetails = this.availableKeys.find(key => key.keyId === keyId);
            console.log('found key', keyDetails);

            this.selectedKey = {
                keyDetails,
            };
        },
    },
    state: () => {
        return {
            availableKeys: [],
            loading: false,
            keysLoadError: null,
            // The key the key details page shows, read by its id
            keyDetails: null,
            keyDetailsLoadError: null,
            keyNotFound: false,
        };
    },
});

export const useApplicationsStore = defineStore('application', {
    actions: {
        async fetchApplications() {
            try {
                this.loading = true;
                this.applicationsLoadError = null;
                this.applications = await applicationsApi.fetchApplications(storageUtils.tryToLoadTokenFromStorage());
            } catch (err) {
                console.log(err);
                this.applicationsLoadError = failureMessage(err, "Couldn't load the applications");
            }
            this.loading = false;
        },
        // The Applications page's list, apart from `applications`, which other pages need whole.
        // While the search changes, only the latest request's list is shown
        async fetchShownApplications(filters) {
            const request = ++this.shownApplicationsRequests;
            try {
                this.shownApplicationsLoading = true;
                this.shownApplicationsLoadError = null;
                const applications = await applicationsApi.fetchApplications(storageUtils.tryToLoadTokenFromStorage(), filters);
                if (request !== this.shownApplicationsRequests) {
                    return;
                }
                this.shownApplications = applications;
            } catch (err) {
                if (request !== this.shownApplicationsRequests) {
                    return;
                }
                console.log(err);
                this.shownApplicationsLoadError = failureMessage(err, "Couldn't load the applications");
            }
            this.shownApplicationsLoading = false;
        },
        async selectApplication(applicationId) {
            console.log(this.applications);
            const applicationDetails = this.applications.find(
                application => application.applicationId === applicationId);

            this.selectedApplication = {
                applicationDetails,
                // TODO key details
            };
        },
        async createApplication(application) {
            try {
                this.loading = true;
                await applicationsApi.createApplication(storageUtils.tryToLoadTokenFromStorage(), application);
                notify('success', `Application ${application.applicationName} created`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err,
                    `Couldn't create the application ${application.applicationName}`, applicationCreationRefusals));
            }
            this.loading = false;
        },
        // Resolves to whether it saved
        async updateApplication(application) {
            try {
                await applicationsApi.updateApplication(storageUtils.tryToLoadTokenFromStorage(), application);
                notify('success', `Application ${application.applicationName} saved`);
                return true;
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err,
                    `Couldn't save the application ${application.applicationName}`, applicationRefusals));
                return false;
            }
        },
        // Signs with the key from now on: one of the application's own
        async rotateAuthenticationKey(applicationId, key) {
            try {
                await applicationsApi.rotateAuthenticationKey(
                    storageUtils.tryToLoadTokenFromStorage(), applicationId, key.keyId);
                notify('success', `${key.keyName} is the current key`);
            } catch (err) {
                console.log(err);
                notify('error', failureMessage(err, `Couldn't make ${key.keyName} the current key`, rotationRefusals));
            }
        },
        async fetchApplicationsForCurrentUser() {
            try {
                this.loading = true;
                this.userApplicationsLoadError = null;
                this.userAllowedApplications = await applicationsApi.fetchApplicationsForUser(storageUtils.tryToLoadTokenFromStorage());
            } catch (err) {
                console.log(err);
                this.userApplicationsLoadError = failureMessage(err, "Couldn't load your applications");
            }
            this.loading = false;
        },
    },
    state: () => {
        return {
            applications: [],
            shownApplications: [],
            shownApplicationsLoading: false,
            shownApplicationsLoadError: null,
            shownApplicationsRequests: 0,
            userAllowedApplications: [],
            selectedApplication: null,
            loading: false,
            applicationsLoadError: null,
            userApplicationsLoadError: null,
        };
    },
});

export const useAuditStore = defineStore('audit', {
    actions: {
        // The newest page for the filters, in place of what was shown
        async fetchEvents(filters) {
            await this.load(filters, null);
        },
        // The page after the last one shown, added below it
        async fetchMoreEvents(filters) {
            if (this.nextCursor) {
                await this.load(filters, this.nextCursor);
            }
        },
        async load(filters, cursor) {
            // A filter changed while a page was on its way: only the latest request's page is shown
            const request = ++this.requests;
            try {
                this.loading = true;
                this.auditLoadError = null;
                const page = await auditApi.fetchEvents(storageUtils.tryToLoadTokenFromStorage(), filters, cursor ?? undefined);
                if (request !== this.requests) {
                    return;
                }
                this.events = cursor ? [...this.events, ...page.events] : page.events;
                this.nextCursor = page.nextCursor;
            } catch (err) {
                if (request !== this.requests) {
                    return;
                }
                console.log(err);
                this.auditLoadError = failureMessage(err, "Couldn't load the audit log");
            }
            this.loading = false;
        },
    },
    state: () => {
        return {
            events: [],
            nextCursor: null,
            loading: false,
            auditLoadError: null,
            requests: 0,
        };
    },
});

// Why the service refuses an application
const applicationRefusals = {
    400: 'the redirect URI must be a full https URL, or http on localhost, with no #fragment',
    409: 'another application has that name',
};
// Creating one makes its first key too, whose expiration the field checks: so only from a page left open
const applicationCreationRefusals = {
    ...applicationRefusals,
    400: `${applicationRefusals[400]}, and the key's expiration must not have passed`,
};

// The Keys tab offers only the application's own keys, so these come only from a list gone stale
const rotationRefusals = {
    404: "the key isn't one of this application's",
    409: 'the key has expired',
};
const generationRefusals = {
    400: 'the expiration has passed',
    404: "the application wasn't found",
    409: 'the application has a key with that name already',
};
const keyDeletionRefusals = {
    409: 'its application signs with it, or still verifies with it',
};

function resetDataStores() {
    for (const useStore of [
        useRolesStore, usePermissionsStore, useUsersStore, useAccessStore, useApplicationUsersStore,
        useClientSecretsStore, useClientsStore, useSessionsStore, useKeysStore, useApplicationsStore, useAuditStore,
    ]) {
        useStore().$reset();
    }
}
