import { toDatetimeLocal } from './dates';

/** What a new key signs with, until another is chosen. */
export const defaultAlgorithm = 'EdDSA';

/**
 * The name a new key of the application is offered: the application's name
 * and a number, counting on from how many keys it has to one no key of it
 * is named with. `keys` are the application's own.
 */
export function nextKeyName(applicationName, keys) {
    const taken = new Set(keys.map(key => key.keyName));
    let number = keys.length + 1;
    while (taken.has(`${applicationName} ${number}`)) {
        number += 1;
    }
    return `${applicationName} ${number}`;
}

/** The expiration a new key is offered: two years after `now`, as a datetime-local field takes it. */
export function defaultKeyExpiration(now) {
    const later = new Date(now);
    later.setFullYear(later.getFullYear() + 2);
    return toDatetimeLocal(later);
}

/**
 * The key's part in its application: Current signs its tokens, Previous
 * still verifies those signed before the last rotation, and null does
 * neither.
 */
export function keyStatus(key, application) {
    if (application?.keyPairId === key.keyId) {
        return 'Current';
    }
    if (application?.previousKeyPairId === key.keyId) {
        return 'Previous';
    }
    return null;
}
