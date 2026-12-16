/**
 * Leaves the portal for `url`, in place of this page in the history, so Back
 * doesn't return to it. Apart from the page that calls it, so a test can see
 * where the page went: jsdom lets no test replace window.location.
 */
export function leaveFor(url) {
    window.location.replace(url);
}
