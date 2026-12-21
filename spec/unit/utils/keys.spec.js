import { describe, expect, it } from 'vitest';

import { keysFreeFor } from '@/utils/keys';

const key = (keyId) => ({ keyId, keyName: `Key ${keyId}` });
const keys = [key('a'), key('b'), key('c'), key('d')];

describe('keysFreeFor', () => {
    const billing = { applicationId: 'billing', keyPairId: 'a', previousKeyPairId: 'b' };
    const payroll = { applicationId: 'payroll', keyPairId: 'c', previousKeyPairId: null };

    it('leaves out the keys other applications sign with or were rotated off, for a new application', () => {
        expect(keysFreeFor(keys, [billing, payroll], undefined)).toEqual([key('d')]);
    });

    it("keeps the application's own keys, and leaves out the others'", () => {
        expect(keysFreeFor(keys, [billing, payroll], 'billing')).toEqual([key('a'), key('b'), key('d')]);
    });

    it('offers every key when there are no applications', () => {
        expect(keysFreeFor(keys, [], undefined)).toEqual(keys);
    });
});
