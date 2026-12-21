/**
 * Whether a time from the service is before `now`: a key pair past its
 * expiration. A value that isn't a time hasn't expired.
 */
export function hasExpired(value, now = new Date()) {
    const time = new Date(value);
    return value !== null && value !== undefined && value !== '' && !Number.isNaN(time.getTime())
        && time.getTime() < now.getTime();
}

/** A datetime-local field's value (2026-12-01T10:00), in local time, as the UTC time the service stores. */
export function toUtc(localDatetime) {
    return new Date(localDatetime).toISOString();
}

/** `date` as a datetime-local field takes it: local time, to the minute. */
export function toDatetimeLocal(date) {
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
        + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
