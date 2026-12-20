import { newPasswordRules } from '@/utils/passwords';

// The first message a field shows for `value`, or true when every rule passes
const check = value => {
    for (const rule of newPasswordRules) {
        const result = rule(value);
        if (result !== true) {
            return result;
        }
    }
    return true;
};

describe('newPasswordRules', () => {
    it('takes 12 characters, and refuses 11', () => {
        expect(check('a'.repeat(12))).toBe(true);
        expect(check('a'.repeat(11))).toBe('At least 12 characters');
    });

    // The service refuses more than bcrypt reads
    it('takes 72 bytes, and refuses 73', () => {
        expect(check('a'.repeat(72))).toBe(true);
        expect(check('a'.repeat(73))).toBe('Too long: at most 72 bytes');
    });

    it('counts bytes in UTF-8: 37 two-byte letters are 74 bytes', () => {
        expect(check('é'.repeat(36))).toBe(true);
        expect(check('é'.repeat(37))).toBe('Too long: at most 72 bytes');
    });

    it('counts characters as a person sees them: an emoji is one, not two', () => {
        expect(check('😀'.repeat(12))).toBe(true);
        expect(check('😀'.repeat(11))).toBe('At least 12 characters');
    });

    // `required` says when one is missing; these don't throw on it
    it('refuses nothing typed yet as too short', () => {
        expect(check(null)).toBe('At least 12 characters');
    });
});
