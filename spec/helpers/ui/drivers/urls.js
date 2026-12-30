import { appUrl } from '../setup/config';

/** Opens `path` in the app, e.g. `login`. */
export async function openPath(page, path) {
    await page.goto(`${appUrl}${path}`);
}

/** The app's URL for `path`, for drivers to check where the browser is. */
export const urlOf = path => `${appUrl}${path}`;

/**
 * The portal's own URL, as the `iss` of its links to applications names it:
 * the app's URL with no trailing slash. Re-stated here, not imported.
 */
export const portalUrl = appUrl.replace(/\/$/, '');
