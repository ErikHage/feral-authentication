import { formatDateTime } from "@feral-auth/vue-components";

// Every action the service records, in words, in the order the Action filter lists them
export const actions = [
    { value: 'user.created', title: 'User created' },
    { value: 'user.updated', title: 'User updated' },
    { value: 'user.password_reset', title: 'User password reset' },
    { value: 'user.password_changed', title: 'User password changed' },
    { value: 'user.deleted', title: 'User deleted' },
    { value: 'user.suspended', title: 'User suspended' },
    { value: 'user.suspension_lifted', title: 'User suspension lifted' },
    { value: 'user.application_granted', title: 'User application granted' },
    { value: 'user.application_removed', title: 'User application removed' },
    { value: 'user.role_granted', title: 'User role granted' },
    { value: 'user.role_removed', title: 'User role removed' },
    { value: 'role.created', title: 'Role created' },
    { value: 'role.updated', title: 'Role updated' },
    { value: 'role.deleted', title: 'Role deleted' },
    { value: 'role.permission_added', title: 'Role permission added' },
    { value: 'role.permission_removed', title: 'Role permission removed' },
    { value: 'permission.created', title: 'Permission created' },
    { value: 'permission.updated', title: 'Permission updated' },
    { value: 'permission.deleted', title: 'Permission deleted' },
    { value: 'application.created', title: 'Application created' },
    { value: 'application.updated', title: 'Application updated' },
    { value: 'application.key_rotated', title: 'Application key rotated' },
    { value: 'application.deleted', title: 'Application deleted' },
    { value: 'application.client_secret_created', title: 'Application client secret created' },
    { value: 'application.client_secret_deleted', title: 'Application client secret deleted' },
    { value: 'application.client_access_granted', title: 'Application client access granted' },
    { value: 'application.client_access_removed', title: 'Application client access removed' },
    { value: 'application.client_role_granted', title: 'Application client role granted' },
    { value: 'application.client_role_removed', title: 'Application client role removed' },
    { value: 'key.generated', title: 'Key generated' },
    { value: 'key.deleted', title: 'Key deleted' },
    { value: 'session.ended', title: 'Session ended' },
];

export const targetTypes = [
    { value: 'user', title: 'User' },
    { value: 'role', title: 'Role' },
    { value: 'permission', title: 'Permission' },
    { value: 'application', title: 'Application' },
    { value: 'key', title: 'Key' },
    { value: 'session', title: 'Session' },
];

// A newer service's action, unknown here, shows as it is sent
export function actionTitle(action) {
    return actions.find(each => each.value === action)?.title ?? action;
}

export function targetTypeTitle(type) {
    return targetTypes.find(each => each.value === type)?.title ?? type;
}

const fieldTitles = {
    firstName: 'First name',
    lastName: 'Last name',
    name: 'Name',
    description: 'Description',
    applicationName: 'Name',
    applicationUrl: 'URL',
    redirectUri: 'Redirect URI',
};

const valueOf = value => (value === null || value === undefined || value === '' ? 'none' : value);

/** The event's details as one line, or empty when it has none worth showing */
export function detailsLine(event) {
    const details = event.details ?? {};
    if (details.changes) {
        return Object.entries(details.changes)
            .map(([field, { from, to }]) => `${fieldTitles[field] ?? field}: ${valueOf(from)} → ${valueOf(to)}`)
            .join(' · ');
    }

    const parts = [];
    switch (event.action) {
        case 'user.created':
            parts.push(`Name: ${details.firstName} ${details.lastName}`, `Email: ${details.email}`);
            break;
        case 'user.application_granted':
        case 'user.application_removed':
        case 'application.client_access_granted':
        case 'application.client_access_removed':
            parts.push(`Application: ${details.applicationName}`);
            break;
        case 'user.role_granted':
        case 'user.role_removed':
        case 'application.client_role_granted':
        case 'application.client_role_removed':
            parts.push(`Role: ${details.roleName}`);
            break;
        case 'role.permission_added':
        case 'role.permission_removed':
            parts.push(`Permission: ${details.permissionName}`);
            break;
        case 'role.created':
        case 'permission.created':
            parts.push(`Description: ${valueOf(details.description)}`);
            break;
        case 'application.created':
            parts.push(`URL: ${details.applicationUrl}`, `Redirect URI: ${valueOf(details.redirectUri)}`);
            break;
        case 'application.client_secret_created':
        case 'application.client_secret_deleted':
            parts.push(`Secret: ${details.secretName}`);
            break;
        case 'application.key_rotated':
            parts.push(`Key: ${details.fromKeyId} → ${details.toKeyId}`);
            break;
        case 'key.generated':
            parts.push(`Algorithm: ${details.algorithm}`, `Expires: ${formatDateTime(details.expiration)}`);
            break;
    }
    return parts.join(' · ');
}

/**
 * The service's from and to for a range of whole days in local time: from the
 * start of the first day, to the start of the day after the last
 */
export function dayRangeBounds(firstDay, lastDay) {
    const [y1, m1, d1] = firstDay.split('-').map(Number);
    const [y2, m2, d2] = lastDay.split('-').map(Number);
    return {
        from: new Date(y1, m1 - 1, d1).toISOString(),
        to: new Date(y2, m2 - 1, d2 + 1).toISOString(),
    };
}

const queryKeys = ['actorId', 'action', 'targetType', 'targetId', 'from', 'to'];
const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * The page's filters from its query string. A value given twice, or a day
 * that isn't one, is left out, so a mangled address shows the whole log
 */
export function filtersFromQuery(query) {
    const filters = {};
    for (const key of queryKeys) {
        if (typeof query[key] === 'string' && query[key] !== '') {
            filters[key] = query[key];
        }
    }
    if (!isDay(filters.from) || !isDay(filters.to)) {
        delete filters.from;
        delete filters.to;
    }
    if (!filters.targetType) {
        delete filters.targetId;
    }
    return filters;
}

/** What the service is sent for the page's filters */
export function serviceFilters(filters) {
    const { from, to, ...rest } = filters;
    return from && to ? { ...rest, ...dayRangeBounds(from, to) } : rest;
}
