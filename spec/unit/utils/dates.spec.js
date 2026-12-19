import { hasExpired, localTime } from '@/utils/dates';

// The suite runs in New York's time zone (vitest.config.js)
describe('localTime', () => {
    it("shows a UTC time in the reader's time zone", () => {
        expect(localTime('2026-10-19T14:00:00.000Z', 'en-US')).toBe('Oct 19, 2026, 10:00 AM');
    });

    it('follows daylight saving time', () => {
        expect(localTime('2026-12-19T14:00:00.000Z', 'en-US')).toBe('Dec 19, 2026, 9:00 AM');
    });

    it("writes it as the reader's language does", () => {
        expect(localTime('2026-10-19T14:00:00.000Z', 'en-GB')).toBe('19 Oct 2026, 10:00');
    });

    it("uses the browser's language when given none", () => {
        expect(localTime('2026-10-19T14:00:00.000Z')).toBe(localTime('2026-10-19T14:00:00.000Z', navigator.language));
    });

    it.each([null, undefined, ''])('shows nothing for %j', value => {
        expect(localTime(value, 'en-US')).toBe('');
    });

    it("shows a value that isn't a time as it came", () => {
        expect(localTime('soon', 'en-US')).toBe('soon');
    });
});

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
