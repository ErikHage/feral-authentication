import { hasExpired } from '@/utils/dates';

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
