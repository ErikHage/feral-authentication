import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    defaultKeyExpiration, expiryWarningOf, futureExpirationRule, keyStatus, nextKeyName, previousKeyVerifiesUntil,
} from '@/utils/keys';

const named = keyName => ({ keyName });

describe('nextKeyName', () => {
    it("numbers an application's first key 1", () => {
        expect(nextKeyName('Feral', [])).toBe('Feral 1');
    });

    it('counts on from how many keys the application has', () => {
        expect(nextKeyName('Feral', [named('Feral 1'), named('signing')])).toBe('Feral 3');
    });

    // The service refuses a name the application's keys already have
    it('skips a number a key of it already has', () => {
        expect(nextKeyName('Feral', [named('Feral 2'), named('Feral 3')])).toBe('Feral 4');
    });
});

// vitest.config.js runs every spec in America/New_York
describe('defaultKeyExpiration', () => {
    it('is two years on, in local time, to the minute', () => {
        expect(defaultKeyExpiration(new Date('2026-12-21T15:30:45.000Z'))).toBe('2028-12-21T10:30');
    });

    it('lands on the 1st of March, two years from a leap day', () => {
        expect(defaultKeyExpiration(new Date('2028-02-29T17:00:00.000Z'))).toBe('2030-03-01T12:00');
    });
});

describe('keyStatus', () => {
    const application = { keyPairId: 'key-2', previousKeyPairId: 'key-1', keyRotatedAt: '2026-12-21T15:00:00.000Z' };
    const at = time => new Date(time);

    it('calls the key the application signs with Current', () => {
        expect(keyStatus({ keyId: 'key-2' }, application, at('2027-01-01T00:00:00.000Z'))).toBe('Current');
    });

    it('calls the key it was rotated off Previous, for the hour after the rotation', () => {
        expect(keyStatus({ keyId: 'key-1' }, application, at('2026-12-21T15:00:00.000Z'))).toBe('Previous');
        expect(keyStatus({ keyId: 'key-1' }, application, at('2026-12-21T15:59:59.999Z'))).toBe('Previous');
    });

    // It has nothing left to verify, so the service lets it be deleted
    it('gives the key it was rotated off no status once the hour is up', () => {
        expect(keyStatus({ keyId: 'key-1' }, application, at('2026-12-21T16:00:00.000Z'))).toBeNull();
    });

    // As the service does
    it('gives the key it was rotated off no status when the rotation time is unknown', () => {
        expect(keyStatus({ keyId: 'key-1' }, { ...application, keyRotatedAt: null }, at('2026-12-21T15:00:00.000Z')))
            .toBeNull();
    });

    it('gives no status to a key it neither signs nor verifies with', () => {
        const now = at('2026-12-21T15:30:00.000Z');
        expect(keyStatus({ keyId: 'key-3' }, application, now)).toBeNull();
        expect(keyStatus({ keyId: 'key-3' }, { keyPairId: 'key-2', previousKeyPairId: null, keyRotatedAt: null }, now))
            .toBeNull();
    });
});

describe('previousKeyVerifiesUntil', () => {
    it('is an hour after the rotation', () => {
        expect(previousKeyVerifiesUntil({ previousKeyPairId: 'key-1', keyRotatedAt: '2026-12-21T15:00:00.000Z' }))
            .toEqual(new Date('2026-12-21T16:00:00.000Z'));
    });

    it('is null for an application with no previous key', () => {
        expect(previousKeyVerifiesUntil({ previousKeyPairId: null, keyRotatedAt: null })).toBeNull();
    });
});

describe('expiryWarningOf', () => {
    const now = new Date('2027-03-01T12:00:00.000Z');
    const DAY = 24 * 60 * 60 * 1000;
    const expiringIn = millis => ({ expiration: new Date(now.getTime() + millis).toISOString() });

    it.each([
        ['a year off', 365 * DAY],
        ['a millisecond more than 30 days off', 30 * DAY + 1],
    ])('warns of nothing %s', (_case, millis) => {
        expect(expiryWarningOf(expiringIn(millis), now)).toBeNull();
    });

    it.each([
        ['30 days off', 30 * DAY],
        ['a millisecond off', 1],
    ])('warns it is expiring %s', (_case, millis) => {
        expect(expiryWarningOf(expiringIn(millis), now)).toBe('expiring');
    });

    it('warns it has expired once its expiration has passed', () => {
        expect(expiryWarningOf(expiringIn(-1), now)).toBe('expired');
    });
});

describe('futureExpirationRule', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    // vitest.config.js runs every spec in America/New_York, where the field's local 07:00 is 12:00 UTC
    it.each([
        ['a minute later', '2027-03-01T07:01', true],
        ['the same minute', '2027-03-01T07:00', 'Must be later than now'],
        ['a day before', '2027-02-28T07:00', 'Must be later than now'],
    ])('answers %s with %s', (_case, value, expected) => {
        vi.useFakeTimers({ now: new Date('2027-03-01T12:00:00.000Z') });

        expect(futureExpirationRule(value)).toBe(expected);
    });

    // The field's own required says so
    it('leaves an empty field to required', () => {
        expect(futureExpirationRule('')).toBe(true);
    });
});
