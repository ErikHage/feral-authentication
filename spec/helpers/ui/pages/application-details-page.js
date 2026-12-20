import { optional, parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { application, key, permission, permissions, role, roles, suspended, user } from '../params';
import { shellComponents } from './routed-page';

/**
 * An application's details page, in words. It's reached from the
 * applications page, through `applicationsAdminPage.openDetails`. The role
 * and permission steps that add one name the `application` shown, whose it is.
 */
export function createApplicationDetailsPage(world, driver) {
    return {
        ...shellComponents(world),

        /**
         * The page shows the `application`, signed with the `key`, and
         * after a rotation, the optional `previousKey`: each by its name,
         * linked to its page.
         */
        async checkShowsApplication(...args) {
            const params = parseDslArgs(args, { application: application(), key: key(), previousKey: optional() });

            await driver.showsApplication(
                world.applicationNamed(params.application),
                world.keyNamed(params.key),
                params.previousKey === undefined ? undefined : world.keyNamed(params.previousKey));
        },

        /** Opens the `key`'s details page, by its name, the current key or the previous one. */
        async openKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.openKey(world.keyNamed(params.key));
        },

        /** The `key`, current or previous, is marked Expired beside its name. */
        async checkKeyIsMarkedExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.marksTheKeyExpired(world.keyNamed(params.key));
        },

        /** The `key`, current or previous, has no Expired mark beside its name. */
        async checkKeyIsNotMarkedExpired(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.doesNotMarkTheKeyExpired(world.keyNamed(params.key));
        },

        /** Rotates the application to the `key`, through the Rotate Key dialog. */
        async rotateKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.rotateKey(world.keyNamed(params.key));
        },

        /** Opens the Rotate Key dialog, choosing nothing. No parameters. */
        async startRotatingKey(...args) {
            parseDslArgs(args, {});

            await driver.openRotateDialog();
        },

        /** Chooses the `key` in the open Rotate Key dialog, without saving. */
        async chooseNewKey(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.chooseNewKey(world.keyNamed(params.key));
        },

        /** The Rotate Key dialog's Save stays disabled until a key is chosen. No parameters. */
        async checkCannotRotateYet(...args) {
            parseDslArgs(args, {});

            await driver.cannotRotateWithoutAKey();
        },

        /** Once the `key` is chosen, the Rotate Key dialog's Save is enabled. */
        async checkCanRotateTo(...args) {
            const params = parseDslArgs(args, { key: key() });

            await driver.canRotate(world.keyNamed(params.key));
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
