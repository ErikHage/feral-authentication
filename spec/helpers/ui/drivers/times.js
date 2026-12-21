/**
 * How the page writes `local`, a time as a datetime-local field takes it
 * (e.g. 2030-06-01T10:00), in the browser's own language and time zone, and
 * the browser's offset from UTC then, in minutes. The writing re-declares
 * formatDateTime's from @feral-auth/vue-components, which the app uses, rather
 * than importing it: the browser's default locale, a medium date and a short
 * time, written as Intl writes them.
 */
export async function localTimeAsShown(page, local) {
    return page.evaluate(value => {
        const date = new Date(value);
        const asShown = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
            .format(date);
        return { asShown, offsetMinutes: date.getTimezoneOffset() };
    }, local);
}

/**
 * The browser's date `years` from now, in its own time zone, as a
 * datetime-local field starts it (e.g. 2028-12-21).
 */
export async function localDateYearsOn(page, years) {
    return page.evaluate(count => {
        const date = new Date();
        date.setFullYear(date.getFullYear() + count);
        const pad = number => String(number).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }, years);
}
