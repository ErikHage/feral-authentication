import { applicationId, authServiceUrl } from '../setup/config';

/**
 * The only place the suite calls `fetch`: feral-authentication-service
 * itself, and the app's address for the preflight. The browser makes the
 * app's own calls; this is for the preflight, and for cleaning up what a
 * test created.
 *
 * Every call has a short timeout, so a request the service never answers
 * can't hang a run. Nothing here throws or asserts: each call resolves to
 * `{ status, body }`, or `{ error }` when no reply came, and the caller
 * decides what that means.
 */

const requestTimeoutMs = 5_000;

// A body is JSON, but a `form` goes as an HTML form, as OAuth's token endpoint takes it
async function call(method, path, { token, body, form, authorization } = {}) {
    try {
        const response = await fetch(`${authServiceUrl}${path}`, {
            method,
            headers: {
                ...(body === undefined ? {} : { 'content-type': 'application/json' }),
                ...(form === undefined ? {} : { 'content-type': 'application/x-www-form-urlencoded' }),
                ...(token === undefined ? {} : { 'x-feral-auth-token': token }),
                ...(authorization === undefined ? {} : { authorization }),
            },
            body: form !== undefined ? new URLSearchParams(form).toString()
                : body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(requestTimeoutMs),
        });
        const text = await response.text();
        let parsed = text;
        try {
            parsed = JSON.parse(text);
        } catch {
            // not JSON; keep the text
        }
        return { status: response.status, body: parsed };
    } catch (err) {
        return { error: err.cause?.code || err.name || err.message };
    }
}

/** Any reply means the service is up: without a token, this answers 401. */
export const ping = () => call('POST', '/tokens/verify');

/** Logs in to the app's own application; `body.token` on success. */
export const login = (username, password) => call('POST', '/login', {
    body: { username, password, applicationId },
});

/** Ends the session behind `token`, so cleanup leaves none behind. */
export const logout = token => call('POST', '/logout', { token });

export const listUsers = token => call('GET', '/users', { token });

export const deleteUser = (token, userId) => call('DELETE', `/users/${userId}`, { token });

/** Every application's roles. */
export const listRoles = token => call('GET', '/roles', { token });

export const deleteRole = (token, roleId) => call('DELETE', `/roles/${roleId}`, { token });

/** One application's permissions: there is no list of every application's. */
export const listPermissionsOfApplication = (token, applicationId) => call(
    'GET', `/applications/${applicationId}/permissions`, { token });

/** Takes it off every role that holds it, too. */
export const deletePermission = (token, permissionId) => call('DELETE', `/permissions/${permissionId}`, { token });

export const listApplications = token => call('GET', '/applications', { token });

/** Refused with 409 while the application has roles or permissions. Its key pairs go with it. */
export const deleteApplication = (token, applicationId) => call('DELETE', `/applications/${applicationId}`, { token });

// Only there when the service's .env sets ENABLE_TEST_CLEANUP=true
export const deleteTestAuditEvents = (token, prefix) => call(
    'DELETE', `/test-cleanup/audit-events?prefix=${encodeURIComponent(prefix)}`, { token });

/**
 * Redeems an authorization code, as the application it was issued to would:
 * `body.access_token` on success. The token's session is ended by `logout`.
 */
export const redeemCode = ({ code, verifier, clientId, redirectUri }) => call('POST', '/token', {
    form: {
        grant_type: 'authorization_code', code, code_verifier: verifier, client_id: clientId, redirect_uri: redirectUri,
    },
});

/**
 * Asks for a token for the application `clientId` itself, to call this
 * service, as it would with its `secret`: `body.access_token` on success.
 * The token has no session, so there is nothing to end.
 */
export const askForClientToken = ({ clientId, secret }) => call('POST', '/token', {
    authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
    form: { grant_type: 'client_credentials', resource: applicationId },
});

/** Every user's id and names, for a client whose role holds read:users. */
export const readDirectory = token => call('GET', '/directory/users', { token });

/** The app's own address, outside the service; any status. */
export async function probeApp(url) {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(requestTimeoutMs) });
        return { status: response.status };
    } catch (err) {
        return { error: err.cause?.code || err.name || err.message };
    }
}
