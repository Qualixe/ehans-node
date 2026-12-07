import { applyAreaSuggestion, guessDistrict, suggestAreas } from '@ehans/shared';
import { describe, expect, it } from 'vitest';

describe('suggestAreas (checkout address suggestions)', () => {
  it('suggests areas for the part being typed', () => {
    const s = suggestAreas('House 5, Road 2, mirp');
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((x) => x.label.toLowerCase().includes('mirpur'))).toBe(true);
    expect(s[0]!.district.key).toBe('dhaka');
  });

  it('matches district names in English and Bangla, not single letters', () => {
    expect(suggestAreas('chatto').some((x) => x.district.key === 'chattogram')).toBe(true);
    expect(suggestAreas('রাজশা').some((x) => x.district.key === 'rajshahi')).toBe(true);
    expect(suggestAreas('m')).toEqual([]);
  });

  it('keeps the house/road part and the address then names the district', () => {
    const typed = 'House 5, Road 2, mirp';
    const address = applyAreaSuggestion(typed, suggestAreas(typed)[0]!);
    expect(address).toMatch(/^House 5, Road 2, Mirpur.*, Dhaka$/);
    expect(guessDistrict(address)?.district.key).toBe('dhaka');
    expect(applyAreaSuggestion('savar', suggestAreas('savar')[0]!)).toBe('Savar, Dhaka');
  });
});
