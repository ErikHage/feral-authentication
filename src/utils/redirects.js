// The first page of the portal for someone logged in
export const FIRST_PAGE = '/dashboard/applications';

/**
 * Where to go on to, from a `redirect` the guard put in the query: a page of
 * the portal's own, or its first page. A path starting // would be another site.
 */
export function portalPath(redirect) {
    return typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
        ? redirect
        : FIRST_PAGE;
}
