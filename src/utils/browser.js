/**
 * Leaves the portal for `url`, in place of this page in the history, so Back
 * doesn't return to it. Apart from the page that calls it, so a test can see
 * where the page went: jsdom lets no test replace window.location.
 */
export function leaveFor(url) {
    window.location.replace(url);
}

/** The portal's own URL, from the page's origin and the app's base: https://host/auth. */
export function portalUrl() {
    return new URL(import.meta.env.BASE_URL, window.location.origin).toString().replace(/\/$/, '');
}

/**
 * An application's URL, with the portal as `iss`: OIDC's third-party
 * initiated login. It tells the application the portal sent the user, so the
 * application signs on for whoever is signed in here now, not with a sign-in
 * it kept from someone before. A URL that isn't a full one is left as it is.
 * One that is neither http nor https gives undefined, so no link: a
 * javascript: one would run as the portal, with the token it keeps.
 */
export function withPortalAsIssuer(applicationUrl) {
    let url;
    try {
        url = new URL(applicationUrl);
    } catch {
        return applicationUrl;
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
        return undefined;
    }
    url.searchParams.set('iss', portalUrl());
    return url.toString();
}
