/**
 * Whether a time from the service is before `now`: a key pair past its
 * expiration. A value that isn't a time hasn't expired.
 */
export function hasExpired(value, now = new Date()) {
    const time = new Date(value);
    return value !== null && value !== undefined && value !== '' && !Number.isNaN(time.getTime())
        && time.getTime() < now.getTime();
}
