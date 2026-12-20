import { optional, parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { application, user } from '../params';
import { shellComponents, routedPageSteps } from './routed-page';

// The ways a step can name a new password the page won't take
const brokenRule = () => required().allowedValues('too short', 'same as current', 'mismatched');

/** The logged-in user's profile page, in words. */
export function createProfilePage(world, driver) {
    return {
        ...shellComponents(world),
        ...routedPageSteps(driver),

        /**
         * The page shows the `user`'s details, with an optional `firstName`
         * they've since saved.
         */
        async checkShowsUser(...args) {
            const params = parseDslArgs(args, { user: user(), firstName: optional() });
            const details = world.userNamed(params.user);

            await driver.showsUser({ ...details, firstName: params.firstName ?? details.firstName });
        },

        /** Types a new `firstName`, without saving. */
        async changeFirstName(...args) {
            const params = parseDslArgs(args, { firstName: required() });

            await driver.changeFirstName(params.firstName);
        },

        /** Empties the first name, without saving. No parameters. */
        async clearFirstName(...args) {
            parseDslArgs(args, {});

            await driver.changeFirstName('');
        },

        /** Presses Save. No parameters. */
        async save(...args) {
            parseDslArgs(args, {});

            await driver.save();
        },

        /** The page says the details were saved. No parameters. */
        async checkDetailsAreSaved(...args) {
            parseDslArgs(args, {});

            await driver.savedDetails();
        },

        /** The first name is required, and Save is disabled. No parameters. */
        async checkCannotSave(...args) {
            parseDslArgs(args, {});

            await driver.cannotSaveAnEmptyFirstName();
        },

        /** The heading still shows the `user`'s saved name while the first name is edited. */
        async checkHeadingIsUnchanged(...args) {
            const params = parseDslArgs(args, { user: user() });

            const { firstName, lastName } = world.userNamed(params.user);

            await driver.headingKeepsTheSavedName(firstName, lastName);
        },

        /**
         * After `previous` logged out and `user` logged in, without a reload,
         * the page shows the `user`'s details.
         */
        async checkShowsNextUser(...args) {
            const params = parseDslArgs(args, { user: user(), previous: user() });

            await driver.showsTheNextUser(
                world.credentialsFor(params.user).username,
                world.credentialsFor(params.previous).username);
        },

        /**
         * The Access card shows the `application`, with the user's `roles`
         * in it, a comma-separated list of names as they are, or none.
         */
        async checkShowsAccess(...args) {
            const params = parseDslArgs(args, { application: application(), roles: optional().withDefault('') });
            const roles = params.roles.split(',').map(name => name.trim()).filter(name => name !== '');

            await driver.showsAccess(world.applicationNameOf(params.application), roles);
        },

        /**
         * The `user` changes their password from the `current` one, `correct`
         * or `wrong`, to a new one the step makes up, in the Change Password
         * dialog, and presses Change. With `current: correct`, a later login
         * presents the new one.
         */
        async changePassword(...args) {
            const params = parseDslArgs(args, { user: user(), current: required().allowedValues('correct', 'wrong') });
            const { password } = world.credentialsFor(params.user);
            const newPassword = `${password}-changed`;

            await driver.changePassword(params.current === 'correct' ? password : `${password}-wrong`, newPassword);
            if (params.current === 'correct') {
                world.rememberPassword(params.user, newPassword);
            }
        },

        /**
         * The `user` types their current password and a new one that breaks a
         * rule: `new: too short`, `same as current`, or `mismatched`, typed
         * differently in the confirmation, in the Change Password dialog.
         * Doesn't press Change.
         */
        async enterNewPassword(...args) {
            const params = parseDslArgs(args, {
                user: user(), new: brokenRule(),
            });
            const { password } = world.credentialsFor(params.user);
            const newPassword = {
                'too short': 'elevenchars',
                'same as current': password,
                'mismatched': `${password}-changed`,
            }[params.new];
            const confirmation = params.new === 'mismatched' ? `${newPassword}-typo` : newPassword;

            await driver.enterPasswords(password, newPassword, confirmation);
        },

        /** The page says the password was changed, and the dialog closed. No parameters. */
        async checkPasswordIsChanged(...args) {
            parseDslArgs(args, {});

            await driver.passwordChanged();
        },

        /** The page says the current password was wrong. No parameters. */
        async checkPasswordChangeIsRejected(...args) {
            parseDslArgs(args, {});

            await driver.currentPasswordWasWrong();
        },

        /**
         * The dialog's Change is disabled, and the field named by `field: new |
         * confirm` says why: `reason: too short | same as current | mismatched`.
         */
        async checkCannotChangePassword(...args) {
            const params = parseDslArgs(args, {
                field: required().allowedValues('new', 'confirm'),
                reason: brokenRule(),
            });

            await driver.cannotChangePassword(params.field, params.reason);
        },

        /** The page shows a `user` without the admin role their details. */
        async checkShowsUserWithoutAdminRole(...args) {
            const params = parseDslArgs(args, { user: user() });

            await driver.showsUser(world.userNamed(params.user));
        },
    };
}
