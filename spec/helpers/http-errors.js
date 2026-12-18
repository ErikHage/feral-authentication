// An error as the HTTP client rejects with it: the service answered `status`
export function httpError(status) {
    return Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true,
        status,
        response: { status },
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
