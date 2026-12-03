import { audiencesFrom } from './order-audience.service.js';

describe('audiencesFrom (SMS campaigns)', () => {
  const a = audiencesFrom(
    [
      { phone: '01711111111', status: 'delivered' },
      { phone: '+8801711111111', status: 'pending' },
      { phone: '01722222222', status: 'cancelled' },
      { phone: '01733333333', status: 'delivered' },
      { phone: 'walk-in', status: 'delivered' },
    ],
    [{ phone: '01744444444' }, { phone: '01722222222' }, { phone: '01733333333' }],
    ['01733333333'],
  );

  it('counts each number once and skips walk-ins and blocked numbers', () => {
    expect(a.all).toEqual(['01711111111', '01722222222']);
    expect(a.delivered).toEqual(['01711111111']);
    expect(a.returning).toEqual(['01711111111']);
  });

  it('keeps people who ordered (or are blocked) out of incomplete checkouts', () => {
    expect(a.incomplete).toEqual(['01744444444']);
  });
});
