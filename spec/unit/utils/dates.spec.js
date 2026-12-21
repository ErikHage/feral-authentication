import { hasExpired, toDatetimeLocal, toUtc } from '@/utils/dates';

describe('hasExpired', () => {
    const now = new Date('2026-12-18T12:00:00.000Z');

    it('says a time before now has expired', () => {
        expect(hasExpired('2026-12-18T11:59:59.000Z', now)).toBe(true);
    });

    it('says now itself has not expired yet', () => {
        expect(hasExpired('2026-12-18T12:00:00.000Z', now)).toBe(false);
    });

    it('says a time after now has not expired', () => {
        expect(hasExpired('2027-01-01T00:00:00.000Z', now)).toBe(false);
    });

    it('measures against the present when given no time', () => {
        expect(hasExpired('2020-01-01T00:00:00.000Z')).toBe(true);
        expect(hasExpired('2999-01-01T00:00:00.000Z')).toBe(false);
    });

    it.each([null, undefined, '', 'soon'])("says %j, which isn't a time, has not expired", value => {
        expect(hasExpired(value, now)).toBe(false);
    });
});

// vitest.config.js runs every spec in America/New_York
describe('toUtc', () => {
    it('reads a datetime-local value as local time', () => {
        expect(toUtc('2026-12-01T10:00')).toBe('2026-12-01T15:00:00.000Z');
        expect(toUtc('2026-07-01T10:00')).toBe('2026-07-01T14:00:00.000Z');
    });
});

describe('toDatetimeLocal', () => {
    it('gives a time as a datetime-local field takes it, in local time', () => {
        expect(toDatetimeLocal(new Date('2026-01-05T08:07:59.000Z'))).toBe('2026-01-05T03:07');
    });

    it('reads back as the same minute', () => {
        expect(toUtc(toDatetimeLocal(new Date('2026-07-04T23:45:00.000Z')))).toBe('2026-07-04T23:45:00.000Z');
    });
});
