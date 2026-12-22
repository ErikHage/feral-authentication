// An error as the HTTP client rejects with it: the service answered `status`
export function httpError(status) {
    return Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true,
        status,
        response: { status },
    });
}

// A 400 whose body says what was wrong, as the service's error handler sends it
export function refused(message) {
    return Object.assign(httpError(400), {
        response: { status: 400, data: { errors: [{ message }] } },
    });
}

// The service's answer once a caller is past a rate limit, saying in
// Retry-After how many seconds until it may try again
export function tooManyRequests(retryAfter) {
    return Object.assign(httpError(429), {
        response: { status: 429, headers: { 'retry-after': retryAfter } },
    });
}

// An error as the HTTP client rejects with it when the service doesn't answer
export function noAnswer() {
    return Object.assign(new Error('Network Error'), { isAxiosError: true });
}
