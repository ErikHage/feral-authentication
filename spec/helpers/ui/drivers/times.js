/**
 * How the page writes `local`, a time as a datetime-local field takes it
 * (e.g. 2030-06-01T10:00), in the browser's own language and time zone, and
 * the browser's offset from UTC then, in minutes. The writing is re-declared
 * from the app's, not imported.
 */
export async function localTimeAsShown(page, local) {
    return page.evaluate(value => {
        const date = new Date(value);
        const asShown = new Intl.DateTimeFormat(navigator.language, { dateStyle: 'medium', timeStyle: 'short' })
            .format(date)
            .replace(/\u202f/g, ' ');
        return { asShown, offsetMinutes: date.getTimezoneOffset() };
    }, local);
}
