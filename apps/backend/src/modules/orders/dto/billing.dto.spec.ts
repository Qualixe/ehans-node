import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { BillingAddressDto } from './checkout.dto.js';

const errors = (body: object) =>
  validateSync(plainToInstance(BillingAddressDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).flatMap((e) => Object.values(e.constraints ?? {}));

describe('BillingAddressDto', () => {
  const base = { name: 'Rahim', address: 'House 1, Dhaka, Bangladesh' };

  it('needs a BD mobile in Bangladesh (or without a country)', () => {
    expect(errors({ ...base, phone: '01712345678' })).toEqual([]);
    expect(errors({ ...base, phone: '+8801712345678', country: 'Bangladesh' })).toEqual([]);
    expect(errors({ ...base, phone: '+447700900123', country: 'Bangladesh' })).not.toEqual([]);
  });

  it('takes an international number for another country', () => {
    expect(errors({ ...base, phone: '+447700900123', country: 'United Kingdom' })).toEqual([]);
    expect(errors({ ...base, phone: '12', country: 'United Kingdom' })).not.toEqual([]);
  });
});
