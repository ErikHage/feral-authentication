/**
 * A time from the service, which sends UTC as ISO 8601, as the person reading
 * it would write it: in their own time zone and their browser's language,
 * "Oct 19, 2026, 9:00 AM". A value that isn't a time is shown as it came,
 * rather than as "Invalid Date".
 */
export function localTime(value, locale = navigator.language) {
    const time = new Date(value);
    if (value === null || value === undefined || value === '' || Number.isNaN(time.getTime())) {
        return value ?? '';
    }
    // Some ICU versions put a narrow no-break space before AM; all of them read the same with a space
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
        .format(time)
        .replace(/\u202f/g, ' ');
}

/**
 * Whether a time from the service is before `now`: a key pair past its
 * expiration. A value that isn't a time hasn't expired.
 */
export function hasExpired(value, now = new Date()) {
    const time = new Date(value);
    return value !== null && value !== undefined && value !== '' && !Number.isNaN(time.getTime())
        && time.getTime() < now.getTime();
}
