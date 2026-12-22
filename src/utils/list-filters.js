import { reactive } from "vue";

// The filters of the Applications and Users pages, kept in the page's URL query

// Each list's last query, by its route's name, for the crumb that leads back to it
export const listQueries = reactive({});

export function rememberListQuery(view, query) {
    listQueries[view] = { ...query };
}

// How long typing pauses before the list is asked for again
export const SEARCH_DELAY_MS = 300;

// Neither picked shows everyone
export const userStatuses = [
    { label: 'Active', value: 'active' },
    { label: 'Suspended', value: 'suspended' },
];

export function searchFromQuery(query) {
    return typeof query.search === 'string' ? query.search : '';
}

// A status the page doesn't offer, typed into the URL, shows everyone
export function statusFromQuery(query) {
    return userStatuses.some(status => status.value === query.status) ? query.status : null;
}

// The query with these changes, leaving out what filters nothing
export function queryWith(query, changes) {
    const next = { ...query, ...changes };
    return Object.fromEntries(Object.entries(next).filter(([, value]) => value));
}

// As the service takes them: a blank search or no status isn't sent
export function sentFilters(filters) {
    return Object.fromEntries(Object.entries(filters)
        .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
        .filter(([, value]) => value));
}

// Calls `fn` once calls to the returned function have paused for `ms`
export function debounce(fn, ms) {
    let timer;
    const debounced = (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
    debounced.cancel = () => clearTimeout(timer);
    return debounced;
}
