import { optional, required } from '@feral-auth/ts-simple-dsl';

/**
 * Parameter declarations shared across the page and component objects, so
 * every one asks the same question with the same word.
 */

/** Who a step acts as: the reserved `admin` (from .env.ui), or a user the test created. */
export const user = () => required();

/**
 * A role the test added, by its alias, which starts its name. Where a step
 * only uses a role, it can also name an existing one as it is, e.g. `admin`,
 * with the step's `application` saying whose role it is.
 */
export const role = () => required();

/**
 * A user's roles, separated by commas, by alias or as named; or `none`.
 * Required: what a user holds is what its check is about.
 */
export const roles = () => required();

/**
 * Whether an admin setting a user's password asks them to choose their own,
 * where the dialog asks. Optional, and `no` when left out, unlike the dialog,
 * which asks by default: most specs log in as the user next, and are about
 * something else.
 */
export const mustChange = () => optional().allowedValues('yes', 'no');

/** Whether a user must choose a new password. Required: a check of a user says which. */
export const changeRequired = () => required().allowedValues('yes', 'no');

/** Whether a user is marked suspended. Required: a check of a user says which. */
export const suspended = () => required().allowedValues('yes', 'no');

/** A permission the test added, by its alias, which starts its name. */
export const permission = () => required();

/**
 * The permissions the test added that a role holds, by alias, separated by
 * commas; or `none`. Required: what a role holds is what its check is about.
 */
export const permissions = () => required();

/**
 * An application the test added, by its alias; or, where a step only uses
 * it, an existing one by the name it's listed under, e.g. `Feral
 * Authentication`.
 */
export const application = () => required();

/** A key pair the test made with its application or generated on its Keys tab, by its alias. */
export const key = () => required();

/**
 * A key's part in its application: `Current` signs its tokens, `Previous`
 * still verifies those signed before the last rotation, for an hour after
 * it, and `unused` does neither. Required: which it is is what a key check
 * is about.
 */
export const status = () => required().allowedValues('Current', 'Previous', 'unused');

/** Key pairs the test named, by alias, separated by commas. Required: which are listed is what the check is about. */
export const keys = () => required();

/**
 * Whether a key pair is past its expiration, as the Keys page's filter says
 * it. Expires soon is a current key within 30 days of it.
 */
export const expiry = () => required().allowedValues('Expired', 'Expires soon', 'Not expired');

/**
 * How long a key pair lasts from when it is generated: `<n> seconds`, at
 * most 10, for one a test waits out, or `<n> days`. Required: how long is
 * what the test is about.
 */
export const lasts = () => required();

/** `lasts` as seconds, or `days`; throws on anything else. */
export function parseLasts(value) {
    const match = /^(\d+) (seconds|days)$/.exec(value);
    if (!match || (match[2] === 'seconds' && Number(match[1]) > 10)) {
        throw new Error(`lasts: "${value}" -- give "<n> seconds", at most 10, or "<n> days"`);
    }
    return match[2] === 'seconds' ? { seconds: Number(match[1]) } : { seconds: Number(match[1]) * 24 * 60 * 60 };
}

/** A client secret the test added, by its alias, which starts its name. */
export const secret = () => required();

/** Whether a client secret has ever been used. Required: a check of a secret says which. */
export const used = () => required().allowedValues('never', 'yes');

/** An application the test added, by its alias, as a client of this service. */
export const client = () => required();

/** An audit action in words, as the Action filter lists it, such as User suspended. */
export const action = () => required();

/** Audit actions in words, comma-separated, newest first. */
export const actions = () => required();

/** What a key pair signs with. Required: which one a key has is what a key test is about. */
export const algorithm = () => required().allowedValues('RS256', 'EdDSA');

/**
 * Whether an application gets a redirect URI, which turns sign-in with PKCE
 * on: `callback` sets it to the application's URL plus `callback`. Left out,
 * the field stays empty, as in every test that doesn't sign in that way.
 */
export const redirect = () => optional().allowedValues('callback');

/**
 * Which redirect URI an application's sign-in request gives: the one it
 * registered, or another, which the service must refuse.
 */
export const requestedRedirect = () => required().allowedValues('registered', 'other');

/** Which password to log in with: the user's own, or a wrong one. Defaults to correct. */
export const password = () => optional().allowedValues('correct', 'wrong').withDefault('correct');
