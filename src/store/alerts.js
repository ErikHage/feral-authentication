// The service's error bodies all say "Something went wrong!", so the reason
// comes from the status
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

function reasonFor(status) {
    if (reasons[status]) {
        return reasons[status];
    }
    return status >= 500 ? `the service failed (${status})` : `the service refused it (${status})`;
}

/**
 * What failed, and why, for an alert: "Couldn't add the role: it already
 * exists". `reasonsByStatus` overrides the reason for a status, as a login's
 * 401 means a wrong password rather than an expired session.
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
    if (reasonsByStatus[status]) {
        return `${whatFailed}: ${reasonsByStatus[status]}`;
    }
    if (status === 429) {
        return `${whatFailed}: ${tooManyRequests(httpError.response)}`;
    }
    return `${whatFailed}: ${reasonFor(status)}`;
}
