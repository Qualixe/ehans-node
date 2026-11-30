import { DISTRICTS, guessDistrict, THANAS } from '@ehans/shared';
import { describe, expect, it } from 'vitest';

describe('guessDistrict (checkout address auto-fill)', () => {
  it('has a thana list for every district', () => {
    expect(DISTRICTS.filter((d) => !THANAS[d.key]?.length)).toEqual([]);
  });

  it('reads the district and thana from an address', () => {
    const g = (a: string) => {
      const r = guessDistrict(a);
      return r ? [r.district.key, r.thana] : null;
    };
    expect(g('House 12, Road 5, Mirpur 10, Dhaka')).toEqual(['dhaka', 'Mirpur']);
    expect(g('Mirpur 10')).toEqual(['dhaka', 'Mirpur']);
    expect(g('Mirpur, Kushtia')).toEqual(['kushtia', 'Mirpur']);
    expect(g('Agrabad, Chittagong')).toEqual(['chattogram', 'Agrabad']);
    expect(g('বাসা ৫, সাভার, ঢাকা')).toEqual(['dhaka', null]);
    expect(g('Teknaf bus stand')).toEqual(['coxs-bazar', 'Teknaf']);
  });

  it('guesses nothing from a word shared by many districts', () => {
    expect(guessDistrict('Sadar road, Kotwali')).toBeNull();
    expect(guessDistrict('abc')).toBeNull();
  });
});
