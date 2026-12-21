import { describe, expect, it } from 'vitest';

import { defaultKeyExpiration, keyStatus, nextKeyName } from '@/utils/keys';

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
    const application = { keyPairId: 'key-2', previousKeyPairId: 'key-1' };

    it('calls the key the application signs with Current', () => {
        expect(keyStatus({ keyId: 'key-2' }, application)).toBe('Current');
    });

    it('calls the key it was rotated off Previous', () => {
        expect(keyStatus({ keyId: 'key-1' }, application)).toBe('Previous');
    });

    it('gives no status to a key it neither signs nor verifies with', () => {
        expect(keyStatus({ keyId: 'key-3' }, application)).toBeNull();
        expect(keyStatus({ keyId: 'key-3' }, { keyPairId: 'key-2', previousKeyPairId: null })).toBeNull();
    });
});
