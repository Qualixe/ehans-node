/**
 * Customers of the shop's old website (WooCommerce), imported from a CSV export so the order
 * panel can tell a first-time customer from a returning one. Only the mobile number, how many
 * orders it had there and when it was last seen are kept: no names, emails or addresses.
 */

/** Numbers sent to the API per import request (the browser reads the file and sends batches). */
export const LEGACY_IMPORT_CHUNK = 1000;
/** Biggest file the import box reads. */
export const LEGACY_IMPORT_MAX_BYTES = 30_000_000;
/** Highest order count kept for one number (a typo in a count column stays harmless). */
export const LEGACY_ORDERS_MAX = 10_000;

export interface LegacyCustomerInput {
  /** 01XXXXXXXXX */
  phone: string;
  /** orders on the old site (at least 1) */
  orders: number;
  /** ISO time of the newest row for this number, when the file has a date column */
  lastSeen?: string | null;
}

export interface LegacyCustomersSummary {
  /** numbers imported */
  numbers: number;
  /** their orders on the old site, together */
  orders: number;
  /** last import */
  updatedAt: string | null;
}

export interface LegacyImportResult {
  /** numbers saved by this batch (new or updated) */
  saved: number;
}

/** Earlier orders of an order's mobile number, for the order table's New / Returning badge. */
export interface CustomerHistory {
  /** earlier orders on this site (cancelled and fake ones not counted) */
  here: number;
  /** orders on the old site */
  oldSite: number;
}

/**
 * A typed or imported mobile number → 01XXXXXXXXX, or null when it isn't a Bangladeshi mobile
 * number. Takes Bangla digits, spaces, dashes, +88 / 0088 / 88 and a missing leading 0.
 */
export function normalizeBdMobile(raw: string | null | undefined): string | null {
  const digits = (raw ?? '')
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/\D/g, '');
  const phone = digits.replace(/^(?:00)?88(?=01)/, '').replace(/^1(?=\d{9}$)/, '01');
  return /^01[3-9]\d{8}$/.test(phone) ? phone : null;
}

/** RFC 4180 CSV → rows of cells (quoted cells, "" inside quotes, CRLF or LF, a leading BOM). */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

export interface LegacyCsvResult {
  entries: LegacyCustomerInput[];
  /** data rows in the file */
  rows: number;
  /** rows without a valid mobile number */
  invalid: number;
  /** staff accounts (a role other than customer) and customers with no orders */
  skipped: number;
  /** the file has no phone column */
  noPhoneColumn: boolean;
}

const header = (h: string) => h.trim().toLowerCase().replace(/^_+/, '').replace(/[_-]+/g, ' ');

/** "2026-03-08 02:39" (WooCommerce, shop time = Dhaka) or any ISO time → ISO, else null. */
function rowTime(raw: string): string | null {
  const v = raw.trim();
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v);
  const t = m ? Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}+06:00`) : Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/**
 * The old site's CSV → one entry per mobile number. Works with WooCommerce's users export (one
 * row per account: every account counts as one order), its orders export (one row per order, or
 * per order line: rows of the same order ID count once) and customer reports with an "Orders"
 * column (that number is used). Staff accounts are left out.
 */
export function legacyCustomersFromCsv(rows: string[][]): LegacyCsvResult {
  const [head = [], ...data] = rows;
  const cols = head.map(header);
  const find = (test: (h: string) => boolean) => cols.findIndex(test);
  const phoneAt = (() => {
    const exact = ['phone', 'billing phone', 'mobile', 'phone number', 'mobile number'];
    const i = find((h) => exact.includes(h));
    return i >= 0 ? i : find((h) => h.includes('phone') || h.includes('mobile'));
  })();
  const countAt = find((h) =>
    /^(total |number of )?orders?( count)?$|^order count$|^orders total count$/.test(h),
  );
  const orderIdAt = find((h) => /^order (id|number|no\.?|#)$/.test(h));
  const roleAt = find((h) => h === 'roles' || h === 'role' || h === 'user role');
  const dateAt = find((h) => /\bdate\b|^created( at)?$|^registered$/.test(h));

  const result: LegacyCsvResult = {
    entries: [],
    rows: data.length,
    invalid: 0,
    skipped: 0,
    noPhoneColumn: phoneAt < 0,
  };
  if (phoneAt < 0) return result;

  const byPhone = new Map<string, { orders: number; ids: Set<string>; lastSeen: string | null }>();
  for (const r of data) {
    const role = roleAt >= 0 ? (r[roleAt] ?? '').trim() : '';
    if (role && !/customer|subscriber/i.test(role)) {
      result.skipped++;
      continue;
    }
    const phone = normalizeBdMobile(r[phoneAt]);
    if (!phone) {
      result.invalid++;
      continue;
    }
    let orders = 1;
    if (countAt >= 0) {
      orders = Math.floor(Number((r[countAt] ?? '').replace(/[^\d.]/g, '')));
      if (!Number.isFinite(orders) || orders < 1) {
        result.skipped++;
        continue;
      }
    }
    const e = byPhone.get(phone) ?? { orders: 0, ids: new Set<string>(), lastSeen: null };
    const orderId = orderIdAt >= 0 ? (r[orderIdAt] ?? '').trim() : '';
    if (orderId) {
      if (!e.ids.has(orderId)) {
        e.ids.add(orderId);
        e.orders += 1;
      }
    } else e.orders += orders;
    const seen = dateAt >= 0 ? rowTime(r[dateAt] ?? '') : null;
    if (seen && (!e.lastSeen || seen > e.lastSeen)) e.lastSeen = seen;
    byPhone.set(phone, e);
  }
  result.entries = [...byPhone].map(([phone, e]) => ({
    phone,
    orders: Math.min(e.orders, LEGACY_ORDERS_MAX),
    lastSeen: e.lastSeen,
  }));
  return result;
}

/** The badge: "New" for a first order, else "Returning" with the earlier orders. */
export function customerBadge(h: CustomerHistory): { returning: boolean; previous: number } {
  const previous = h.here + h.oldSite;
  return { returning: previous > 0, previous };
}
