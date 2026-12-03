/** Number formats shared by server pages and the order panel (no React, safe on the server). */

export const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
export const fmtPhone = (p: string) => (/^01\d{9}$/.test(p) ? `${p.slice(0, 5)}-${p.slice(5)}` : p);
