/** "৳1,250": glowy's Money::format (whole taka). */
export function money(amount: number): string {
  const n = Math.round(amount);
  // "−৳1,250" (minus sign before the taka sign), not "৳-1,250"
  return `${n < 0 ? '−' : ''}৳${Math.abs(n).toLocaleString('en-US')}`;
}

export function number(value: number): string {
  return value.toLocaleString('en-US');
}

/** "3 hours ago": Carbon's diffForHumans(). */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((now - new Date(iso).getTime()) / 1000);
  const units: [string, number][] = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['week', 604_800],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
    ['second', 1],
  ];
  for (const [unit, size] of units) {
    const value = Math.floor(seconds / size);
    if (value >= 1) return `${value} ${unit}${value === 1 ? '' : 's'} ago`;
  }
  return 'just now';
}

export const plural = (word: string, count: number) => (count === 1 ? word : `${word}s`);

/** Today on the shop's clock (Asia/Dhaka, UTC+6, no daylight saving): "2026-11-29". */
export function dhakaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10);
}
