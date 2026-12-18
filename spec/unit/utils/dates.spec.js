import { localTime } from '@/utils/dates';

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
