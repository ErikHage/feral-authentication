import { optional, parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import {
    algorithm, application, client, key, lasts, parseLasts, permission, permissions, role, roles, secret, status, suspended,
    used, user,
} from '../params';
import { shellComponents } from './routed-page';

// Never saved, so it needs no cleanup; the prefix still marks it as the suite's if it were
const OVERLONG_ROLE_NAME = 'ui_overlong_'.padEnd(256, 'x');

/**
 * An application's details page, in words. It's reached from the
 * applications page, through `applicationsAdminPage.openDetails`. The role
 * and permission steps that add one name the `application` shown, whose it is.
 */
export function createApplicationDetailsPage(world, driver) {
    return {
        ...shellComponents(world),

        /** The page shows the `application`, on its Config tab: its name and landing page. */
        async checkShowsApplication(...args) {
            const params = parseDslArgs(args, { application: application() });

            await driver.showsApplication(world.applicationNamed(params.application));
        },

        /**
         * Generates a new `key` for the application shown, signing with the
         * `algorithm`, through its Keys tab's Generate dialog. It goes with
         * the application.
         */
        async generateKey(...args) {
            const params = parseDslArgs(args, { key: key(), algorithm: algorithm() });

            await driver.generateKey(world.newKey(params.key, params.algorithm));
        },

        /**
         * As `generateKey`, for a key that `lasts` so long from now. A
         * test that waits it out, with `waitForKeyToExpire`, makes it
         * current or checks it first.
         */
        async generateKeyLasting(...args) {
            const params = parseDslArgs(args, { key: key(), algorithm: algorithm(), lasts: lasts() });
            const expiration = await driver.timeFromNow(parseLasts(params.lasts));

            await driver.generateKey(world.newKeyExpiring(params.key, params.algorithm, expiration));
        },

        /**
         * Waits until the `key` has expired, then reloads the page, which
         * goes by the time it loaded.
         */
        async waitForKeyToExpire(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.waitsOutKey(world.keyNamed(params.key));
        },

        /**
         * As `generateKey`, for a key that has expired. The service refuses
         * an expiration that has passed, so it lasts 3 seconds, and this
         * waits that out.
         */
        async generateExpiredKey(...args) {
            const params = parseDslArgs(args, { key: key(), algorithm: algorithm() });
            const expiredKey = world.newKeyExpiring(params.key, params.algorithm,
                await driver.timeFromNow({ seconds: 3 }));

            await driver.generateKey(expiredKey);
            await driver.listsKey(expiredKey, 'unused');
            await driver.waitsOutKey(expiredKey);
        },

        /** Types the `expiration`, as a datetime-local field takes it, into the open Generate dialog, without generating. */
        async typeKeyExpiration(...args) {
            const params = parseDslArgs(args, { expiration: required() });

            await driver.fillKeyExpiration(params.expiration);
        },

        /** After `typeKeyExpiration`: the dialog says the expiration must be later than now, and won't generate. No parameters. */
        async checkKeyExpirationIsRejected(...args) {
            parseDslArgs(args, {});

            await driver.refusesTheKeyExpiration();
        },

        /** Opens the Keys tab's Generate dialog, and leaves it as it opens. No parameters. */
        async startGeneratingKey(...args) {
            parseDslArgs(args, {});

            await driver.openGenerateDialog();
        },

        /**
         * The open Generate dialog offers a key named after the
         * `application`, with the `number` after it, signing with EdDSA, and
         * expiring two years from today.
         */
        async checkOffersKey(...args) {
            const params = parseDslArgs(args, { application: application(), number: required() });

            await driver.offersKey(world.applicationNamed(params.application), params.number);
        },

        /** The Keys tab lists the `key`, with its algorithm and its `status`. */
        async checkKeyIsListed(...args) {
            const params = parseDslArgs(args, { key: key(), status: status() });

            await driver.listsKey(world.keyNamed(params.key), params.status);
        },

        /** The Keys tab doesn't list the `key`. */
        async checkKeyIsNotListed(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.doesNotListKey(world.keyNamed(params.key));
        },

        /** Opens the `key`'s details page, by its name on the Keys tab. */
        async openKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.openKey(world.keyNamed(params.key));
        },

        /** The `key` is marked Expired on the Keys tab, beside its expiration. */
        async checkKeyIsMarkedExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.marksTheKeyExpired(world.keyNamed(params.key));
        },

        /** The `key` has no Expired mark on the Keys tab. */
        async checkKeyIsNotMarkedExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.doesNotMarkTheKeyExpired(world.keyNamed(params.key));
        },

        /** Signs the application's tokens with the `key` from now on, through Make current, confirmed. */
        async makeKeyCurrent(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.makeKeyCurrent(world.keyNamed(params.key));
        },

        /** Deletes the `key` through its Delete, confirmed. */
        async deleteKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.deleteKey(world.keyNamed(params.key));
        },

        /** The `key`'s Make current is disabled, and says it has expired, so it can't sign. */
        async checkCannotMakeKeyCurrent(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.locksRotationTo(world.keyNamed(params.key));
        },

        /**
         * Above the tabs, the page warns that the current `key` expires
         * within 30 days, and its expiration is marked Expires soon.
         */
        async checkWarnsCurrentKeyExpiresSoon(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.warnsTheCurrentKeyExpiresSoon(world.keyNamed(params.key));
        },

        /** Above the tabs, the page says the current `key` has expired, and that logins fail until another is made current. */
        async checkWarnsCurrentKeyExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.warnsTheCurrentKeyExpired(world.keyNamed(params.key));
        },

        /**
         * The `key`'s Delete is disabled, and says until when it verifies
         * tokens: it is the previous key, within the hour after the rotation.
         */
        async checkCannotDeleteKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.locksDeletionOf(world.keyNamed(params.key));
        },

        /**
         * Adds a new `role` to the `application` through the Add Role dialog.
         * Its name starts with the alias, and is unique to the run.
         */
        async addRole(...args) {
            const params = parseDslArgs(args, { application: application(), role: role() });

            await driver.addRole(world.newRole(params.role, world.applicationNameOf(params.application)));
        },

        /** Adds the `role` again, under the same name. */
        async addRoleAgain(...args) {
            const params = parseDslArgs(args, { role: role() });

            await driver.addRole(world.roleNamed(params.role));
        },

        /**
         * Tries to add a role whose name has one character more than the service's 255. The
         * dialog checks only the name's pattern, so the service is what refuses it. No parameters.
         */
        async addRoleWithOverlongName(...args) {
            parseDslArgs(args, {});

            await driver.addRole({ name: OVERLONG_ROLE_NAME, description: 'A role with a name too long to keep' });
        },

        /** After `addRoleWithOverlongName`: the message gives the service's reason. No parameters. */
        async checkOverlongRoleNameIsRejected(...args) {
            parseDslArgs(args, {});

            await driver.saysTheRoleNameIsTooLong(OVERLONG_ROLE_NAME);
        },

        /** Opens the Add Role dialog, and leaves it empty. No parameters. */
        async startAddingRole(...args) {
            parseDslArgs(args, {});

            await driver.openAddRoleDialog();
        },

        /** Types the role `name`, exactly as given, into the open Add Role dialog, without saving. */
        async typeRoleName(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.fillRole({ name: params.name, description: 'A role with a name to check' });
        },

        /** The Add Role dialog's Save stays disabled until it is filled in. No parameters. */
        async checkCannotSaveRoleYet(...args) {
            parseDslArgs(args, {});

            await driver.cannotSaveAnEmptyRole();
        },

        /** After `typeRoleName`: the dialog says what a role name may be, and won't save. */
        async checkRoleNameIsRejected(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.refusesTheRoleName(params.name);
        },

        /** The `role` is listed with its name and description. */
        async checkRoleIsListed(...args) {
            const params = parseDslArgs(args, { role: role() });

            await driver.listsRole(world.roleNamed(params.role));
        },

        /** After `addRoleAgain`: the second `role` was refused, as the application has one of that name. */
        async checkDuplicateRoleIsRejected(...args) {
            const params = parseDslArgs(args, { role: role() });

            await driver.saysTheRoleNameIsTaken(world.roleNamed(params.role));
        },

        /** Gives the `role` a new `description` through the Edit Role dialog. */
        async changeRoleDescription(...args) {
            const params = parseDslArgs(args, { role: role(), description: required() });

            await driver.changeRoleDescription(world.roleNamed(params.role), params.description);
        },

        /** After `changeRoleDescription`: the `role` is listed with the new `description`. */
        async checkRoleDescriptionIsSaved(...args) {
            const params = parseDslArgs(args, { role: role(), description: required() });

            await driver.savesTheRoleDescription(world.roleNamed(params.role), params.description);
        },

        /** Deletes the `role`, confirming in the Delete Role dialog, which names what it ends. */
        async deleteRole(...args) {
            const params = parseDslArgs(args, { role: role() });
            const details = world.roleNamed(params.role);

            await driver.deleteRole(details, details.applicationName);
        },

        /** After `deleteRole`: the `role` is no longer listed. */
        async checkRoleIsDeleted(...args) {
            const params = parseDslArgs(args, { role: role() });

            await driver.noLongerListsRole(world.roleNamed(params.role));
        },

        /**
         * Adds a new `role` to the `application`, holding the `permission`,
         * chosen in the Add Role dialog.
         */
        async addRoleHolding(...args) {
            const params = parseDslArgs(args, { application: application(), role: role(), permission: permission() });

            await driver.addRoleHolding(
                world.newRole(params.role, world.applicationNameOf(params.application)),
                world.permissionNamed(params.permission));
        },

        /** Gives the `role` the `permission`, chosen in the Edit Role dialog. */
        async givePermissionToRole(...args) {
            const params = parseDslArgs(args, { role: role(), permission: permission() });

            await driver.givePermissionToRole(world.roleNamed(params.role), world.permissionNamed(params.permission));
        },

        /**
         * Takes the `permission` off the `role` in the Edit Role dialog, which
         * says whose sessions that ends.
         */
        async takePermissionOffRole(...args) {
            const params = parseDslArgs(args, { role: role(), permission: permission() });
            const details = world.roleNamed(params.role);

            await driver.takePermissionOffRole(
                details, world.permissionNamed(params.permission), details.applicationName);
        },

        /** The `role` is listed holding exactly the `permissions`: aliases separated by commas, or `none`. */
        async checkRoleHolds(...args) {
            const params = parseDslArgs(args, { role: role(), permissions: permissions() });
            const names = params.permissions === 'none' ? []
                : params.permissions.split(',').map(alias => world.permissionNamed(alias.trim()).name).sort();

            await driver.roleHolds(world.roleNamed(params.role), names);
        },

        /**
         * Adds a new `permission` to the `application` through the Add
         * Permission dialog. Its name starts with the alias, and is unique to the run.
         */
        async addPermission(...args) {
            const params = parseDslArgs(args, { application: application(), permission: permission() });

            await driver.addPermission(
                world.newPermission(params.permission, world.applicationNameOf(params.application)));
        },

        /** Adds the `permission` again, under the same name. */
        async addPermissionAgain(...args) {
            const params = parseDslArgs(args, { permission: permission() });

            await driver.addPermission(world.permissionNamed(params.permission));
        },

        /** Opens the Add Permission dialog, and types the `name`, exactly as given, without saving. */
        async typePermissionName(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.openAddPermissionDialog();
            await driver.fillPermission({ name: params.name, description: 'A permission with a name to check' });
        },

        /** After `typePermissionName`: the dialog says what a permission name may be, and won't save. */
        async checkPermissionNameIsRejected(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.refusesThePermissionName(params.name);
        },

        /** The `permission` is listed with its name and description. */
        async checkPermissionIsListed(...args) {
            const params = parseDslArgs(args, { permission: permission() });

            await driver.listsPermission(world.permissionNamed(params.permission));
        },

        /** After `addPermissionAgain`: the second was refused, as the application has one of that name. */
        async checkDuplicatePermissionIsRejected(...args) {
            const params = parseDslArgs(args, { permission: permission() });

            await driver.saysThePermissionNameIsTaken(world.permissionNamed(params.permission));
        },

        /**
         * Gives the `permission` a new `description` through the Edit
         * Permission dialog, which shows its name as text that can't change.
         */
        async changePermissionDescription(...args) {
            const params = parseDslArgs(args, { permission: permission(), description: required() });

            await driver.changePermissionDescription(world.permissionNamed(params.permission), params.description);
        },

        /** After `changePermissionDescription`: listed under the same name, with the new `description`. */
        async checkPermissionDescriptionIsSaved(...args) {
            const params = parseDslArgs(args, { permission: permission(), description: required() });

            await driver.savesThePermissionDescription(world.permissionNamed(params.permission), params.description);
        },

        /** Deletes the `permission`, confirming in the Delete Permission dialog, which names what it ends. */
        async deletePermission(...args) {
            const params = parseDslArgs(args, { permission: permission() });
            const details = world.permissionNamed(params.permission);

            await driver.deletePermission(details, details.applicationName);
        },

        /** After `deletePermission`: the `permission` is no longer listed. */
        async checkPermissionIsDeleted(...args) {
            const params = parseDslArgs(args, { permission: permission() });

            await driver.noLongerListsPermission(world.permissionNamed(params.permission));
        },

        /**
         * On this service's own application: its `admin` role can't be
         * deleted or renamed. No parameters.
         */
        async checkAdminRoleIsProtected(...args) {
            parseDslArgs(args, {});

            await driver.protectsTheAdminRole();
        },

        /**
         * Adds the `user` to the `application` shown, on its Users tab. A user
         * without access to this service gets that too.
         */
        async addUser(...args) {
            const params = parseDslArgs(args, { application: application(), user: user() });

            await driver.addUser(world.userNamed(params.user), world.applicationNameOf(params.application));
        },

        /**
         * The `user` is listed on the Users tab with exactly the `roles`, by
         * alias or, with `application`, as named, and marked suspended or not.
         */
        async checkUserIsListed(...args) {
            const params = parseDslArgs(args, {
                user: user(), roles: roles(), suspended: suspended(), application: optional(),
            });
            const applicationName = params.application === undefined
                ? undefined : world.applicationNameOf(params.application);
            const names = params.roles === 'none' ? []
                : params.roles.split(',').map(each => world.roleOf(each.trim(), applicationName).name).sort();

            await driver.listsUser(world.credentialsFor(params.user).username, names, params.suspended === 'yes');
        },

        /** After `removeUser`: the `user` is no longer on the Users tab. */
        async checkUserIsNotListed(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.doesNotListUser(world.credentialsFor(params.user).username);
        },

        /** Takes the `user`'s access to the `application` shown, once confirmed. */
        async removeUser(...args) {
            const params = parseDslArgs(args, { application: application(), user: user() });

            await driver.removeUser(
                world.credentialsFor(params.user).username, world.applicationNameOf(params.application));
        },

        /** Opens the `user`'s Authorization page, where their roles are changed. */
        async openRolesOf(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.openRolesOf(world.credentialsFor(params.user).username);
        },

        /**
         * On this service's own Users tab, the logged-in admin, the `user`,
         * can't remove their own access, and the page says why.
         */
        async checkOwnAccessIsLocked(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.locksRemovalOf(
                world.credentialsFor(params.user).username, "You can't remove your own access to this service");
        },

        /**
         * Adds a new client `secret` to the application shown, on its
         * Config tab, and leaves the dialog that shows it open. Its name
         * starts with the alias, and is unique to the run.
         */
        async addClientSecret(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            world.rememberClientSecret(params.secret,
                await driver.addClientSecret(world.newClientSecret(params.secret)));
        },

        /** Tries to add another client secret under the `secret`'s name. */
        async addClientSecretAgain(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.submitClientSecret(world.clientSecretNamed(params.secret));
        },

        /** After `addClientSecretAgain`: refused, as the application has one of that name, with the dialog left open. */
        async checkDuplicateClientSecretIsRejected(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.saysTheClientSecretNameIsTaken(world.clientSecretNamed(params.secret));
        },

        /** After `addClientSecret`: the dialog shows the `secret`, and its button copies it. */
        async checkClientSecretIsShownToCopy(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.showsClientSecretToCopy(world.clientSecretNamed(params.secret));
        },

        /** After `addClientSecret`: clicks outside the dialog, then presses Escape. No parameters. */
        async clickAwayFromShownClientSecret(...args) {
            parseDslArgs(args, {});

            await driver.clickAwayFromShownClientSecret();
        },

        /** After `addClientSecret`: closes the dialog that shows the `secret`, with Done. */
        async closeShownClientSecret(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.closeShownClientSecret(world.clientSecretNamed(params.secret));
        },

        /** After `closeShownClientSecret`: the page no longer has the `secret` itself anywhere. */
        async checkClientSecretIsShownNowhere(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.showsClientSecretNowhere(world.clientSecretNamed(params.secret));
        },

        /** The Config tab lists the `secret` by name, as `used` never or, with when, yes. */
        async checkClientSecretIsListed(...args) {
            const params = parseDslArgs(args, { secret: secret(), used: used() });

            await driver.listsClientSecret(world.clientSecretNamed(params.secret), params.used === 'yes');
        },

        /** After `deleteClientSecret`: the `secret` is no longer listed. */
        async checkClientSecretIsNotListed(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.doesNotListClientSecret(world.clientSecretNamed(params.secret));
        },

        /** Deletes the `secret`, once confirmed. */
        async deleteClientSecret(...args) {
            const params = parseDslArgs(args, { secret: secret() });

            await driver.deleteClientSecret(world.clientSecretNamed(params.secret));
        },

        /** Adds the `client` on the Clients tab of this service's own application. */
        async addClient(...args) {
            const params = parseDslArgs(args, { client: client() });

            await driver.addClient(world.applicationNamed(params.client));
        },

        /** The Clients tab lists the `client` with exactly the `roles`: aliases separated by commas, or `none`. */
        async checkClientIsListed(...args) {
            const params = parseDslArgs(args, { client: client(), roles: roles() });
            const names = params.roles === 'none' ? []
                : params.roles.split(',').map(alias => world.roleNamed(alias.trim()).name).sort();

            await driver.listsClient(world.applicationNamed(params.client), names);
        },

        /** After `removeClient`: the `client` is no longer on the Clients tab. */
        async checkClientIsNotListed(...args) {
            const params = parseDslArgs(args, { client: client() });

            await driver.doesNotListClient(world.applicationNamed(params.client));
        },

        /**
         * Gives the `client` the `role`, by alias or, with `application`,
         * as named, in its roles dialog.
         */
        async giveRoleToClient(...args) {
            const params = parseDslArgs(args, { client: client(), role: role(), application: optional() });

            await driver.setRoleOfClient(
                world.applicationNamed(params.client), world.roleOf(params.role, params.application), true);
        },

        /** Takes the `role` off the `client` in its roles dialog. */
        async takeRoleOffClient(...args) {
            const params = parseDslArgs(args, { client: client(), role: role() });

            await driver.setRoleOfClient(world.applicationNamed(params.client), world.roleNamed(params.role), false);
        },

        /** The `client`'s roles dialog offers roles, but not `admin`. */
        async checkClientIsNotOfferedAdminRole(...args) {
            const params = parseDslArgs(args, { client: client() });

            await driver.doesNotOfferTheAdminRoleTo(world.applicationNamed(params.client));
        },

        /** Takes the `client`'s access to this service, once confirmed. */
        async removeClient(...args) {
            const params = parseDslArgs(args, { client: client() });

            await driver.removeClient(world.applicationNamed(params.client));
        },

        /** The application shown has no Clients tab. No parameters. */
        async checkHasNoClientsTab(...args) {
            parseDslArgs(args, {});

            await driver.hasNoClientsTab();
        },

        /**
         * Plays the `client`: gets a token of its own with the `secret`, and
         * reads the user directory with it.
         */
        async checkClientReadsDirectory(...args) {
            const params = parseDslArgs(args, { client: client(), secret: secret() });

            await driver.clientReadsDirectory(world.applicationNamed(params.client), {
                clientId: await world.applicationIdOf(params.client),
                secret: world.clientSecretNamed(params.secret).secret,
            });
        },

        /** Plays the `client`: the service no longer takes the `secret`. */
        async checkClientSecretIsRejected(...args) {
            const params = parseDslArgs(args, { client: client(), secret: secret() });

            await driver.clientSecretIsRejected(world.applicationNamed(params.client), {
                clientId: await world.applicationIdOf(params.client),
                secret: world.clientSecretNamed(params.secret).secret,
            });
        },

        /** Types a new name, called `name`, without saving. */
        async changeName(...args) {
            const params = parseDslArgs(args, { name: required() });

            await driver.changeName(world.newApplicationName(params.name));
        },

        /** Empties the name, without saving. No parameters. */
        async clearName(...args) {
            parseDslArgs(args, {});

            await driver.changeName('');
        },

        /** Presses Save. No parameters. */
        async save(...args) {
            parseDslArgs(args, {});

            await driver.save();
        },

        /** The name is required, and Save is disabled. No parameters. */
        async checkCannotSave(...args) {
            parseDslArgs(args, {});

            await driver.cannotSaveAnEmptyName();
        },

        /** After `save`: the `application` now has the new name called `name`. */
        async checkNameIsSaved(...args) {
            const params = parseDslArgs(args, { application: application(), name: required() });

            await driver.savesTheName(world.applicationNamed(params.application), world.applicationNameCalled(params.name));
        },
    };
}
