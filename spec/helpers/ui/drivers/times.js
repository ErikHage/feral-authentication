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

/**
 * The browser's time `seconds` from now, in its own time zone, as a
 * datetime-local field takes it to the second (e.g. 2026-12-21T10:30:05).
 * On a whole minute it leaves the seconds off (2026-12-21T10:31), as the
 * field writes its own value: given :00, Chrome reads the value back without
 * them, and Playwright's fill takes the difference for a malformed value.
 */
export async function localTimeSecondsOn(page, seconds) {
    return page.evaluate(count => {
        const date = new Date(Date.now() + count * 1000);
        const pad = number => String(number).padStart(2, '0');
        const secondsPart = date.getSeconds() === 0 ? '' : `:${pad(date.getSeconds())}`;
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
            + `T${pad(date.getHours())}:${pad(date.getMinutes())}${secondsPart}`;
    }, seconds);
}

/** Waits until the browser's clock has passed `local`, a time as a datetime-local field takes it. */
export async function waitUntilPast(page, local) {
    await page.waitForFunction(value => Date.now() > new Date(value).getTime(), local, { polling: 250, timeout: 15_000 });
}
