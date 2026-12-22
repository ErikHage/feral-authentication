// Past a 400, the service's error bodies all say "Something went wrong!", so
// the reason comes from the status
const reasons = {
    401: 'your session has expired; log in again',
    403: "you don't have permission",
    404: "it wasn't found",
    409: 'it already exists',
};

// The service limits how often anyone may call it from one address, and says
// in Retry-After how many seconds are left
function tooManyRequests(response) {
    const seconds = Number(response.headers?.['retry-after']);
    if (!Number.isFinite(seconds) || seconds <= 0) {
        return 'too many attempts. Try again later';
    }
    const minutes = Math.ceil(seconds / 60);
    return `too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}`;
}

// A 400's body says what was wrong, such as "keyName is required". A service
// before 0.3.0 says "Something went wrong!" there too, which explains nothing
function refusalFrom(response) {
    const message = response.data?.errors?.[0]?.message;
    if (typeof message !== 'string' || !message.trim() || message === 'Something went wrong!') {
        return undefined;
    }
    const said = message.trim().replace(/\.$/, '');
    // It follows a colon: "The current password is wrong" reads on as "the current…",
    // but an acronym such as "URL" keeps its capitals
    return /^[A-Z][a-z]/.test(said) ? said[0].toLowerCase() + said.slice(1) : said;
}

function reasonFor(status) {
    if (reasons[status]) {
        return reasons[status];
    }
    return status >= 500 ? `the service failed (${status})` : `the service refused it (${status})`;
}

/**
 * What failed, and why, for an alert: "Couldn't add the role: it already
 * exists". `reasonsByStatus` overrides the reason for a status, as a login's
 * 401 means a wrong password rather than an expired session. A 400 that says
 * what was wrong is told in the service's words, ahead of an override, which
 * can only guess which of its checks the request failed.
 */
export function failureMessage(err, whatFailed, reasonsByStatus = {}) {
    // Some api functions wrap the HTTP client's error in their own
    const httpError = err.isAxiosError ? err : err.cause;

    if (!httpError?.isAxiosError) {
        return whatFailed;
    }
    if (!httpError.response) {
        return `${whatFailed}: the service didn't answer`;
    }
    const { status } = httpError.response;
    const refusal = status === 400 ? refusalFrom(httpError.response) : undefined;
    if (refusal) {
        return `${whatFailed}: ${refusal}`;
    }
    if (reasonsByStatus[status]) {
        return `${whatFailed}: ${reasonsByStatus[status]}`;
    }
    if (status === 429) {
        return `${whatFailed}: ${tooManyRequests(httpError.response)}`;
    }
    return `${whatFailed}: ${reasonFor(status)}`;
}
