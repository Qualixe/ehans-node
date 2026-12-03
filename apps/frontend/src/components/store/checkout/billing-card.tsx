'use client';

import { type BillingAddress, DISTRICTS, THANAS } from '@ehans/shared';
import { normalizePhone, ORDER_RULES } from './order-form';

/** Countries for the billing address (Bangladesh first, the rest A–Z). */
export const COUNTRIES = [
  'Bangladesh',
  ...[
    'Afghanistan',
    'Albania',
    'Algeria',
    'Andorra',
    'Angola',
    'Argentina',
    'Armenia',
    'Australia',
    'Austria',
    'Azerbaijan',
    'Bahrain',
    'Belarus',
    'Belgium',
    'Bhutan',
    'Bolivia',
    'Bosnia and Herzegovina',
    'Botswana',
    'Brazil',
    'Brunei',
    'Bulgaria',
    'Cambodia',
    'Cameroon',
    'Canada',
    'Chile',
    'China',
    'Colombia',
    'Costa Rica',
    'Croatia',
    'Cuba',
    'Cyprus',
    'Czech Republic',
    'Denmark',
    'Ecuador',
    'Egypt',
    'Estonia',
    'Ethiopia',
    'Fiji',
    'Finland',
    'France',
    'Georgia',
    'Germany',
    'Ghana',
    'Greece',
    'Hong Kong',
    'Hungary',
    'Iceland',
    'India',
    'Indonesia',
    'Iran',
    'Iraq',
    'Ireland',
    'Israel',
    'Italy',
    'Jamaica',
    'Japan',
    'Jordan',
    'Kazakhstan',
    'Kenya',
    'Kuwait',
    'Kyrgyzstan',
    'Laos',
    'Latvia',
    'Lebanon',
    'Libya',
    'Lithuania',
    'Luxembourg',
    'Macau',
    'Malaysia',
    'Maldives',
    'Malta',
    'Mauritius',
    'Mexico',
    'Moldova',
    'Mongolia',
    'Montenegro',
    'Morocco',
    'Mozambique',
    'Myanmar',
    'Nepal',
    'Netherlands',
    'New Zealand',
    'Nigeria',
    'North Macedonia',
    'Norway',
    'Oman',
    'Pakistan',
    'Palestine',
    'Panama',
    'Peru',
    'Philippines',
    'Poland',
    'Portugal',
    'Qatar',
    'Romania',
    'Russia',
    'Rwanda',
    'Saudi Arabia',
    'Senegal',
    'Serbia',
    'Singapore',
    'Slovakia',
    'Slovenia',
    'Somalia',
    'South Africa',
    'South Korea',
    'Spain',
    'Sri Lanka',
    'Sudan',
    'Sweden',
    'Switzerland',
    'Syria',
    'Taiwan',
    'Tajikistan',
    'Tanzania',
    'Thailand',
    'Tunisia',
    'Turkey',
    'Turkmenistan',
    'Uganda',
    'Ukraine',
    'United Arab Emirates',
    'United Kingdom',
    'United States',
    'Uruguay',
    'Uzbekistan',
    'Venezuela',
    'Vietnam',
    'Yemen',
    'Zambia',
    'Zimbabwe',
  ],
];

const SORTED = [...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name));
/** An international number: optional +, then 6–19 digits (fits the 20-character column). */
const INTL_PHONE = /^\+?\d{6,19}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface Billing {
  name: string;
  phone: string;
  /** Optional */
  email: string;
  country: string;
  /** District key (Bangladesh) */
  district: string;
  /** Optional thana (Bangladesh) */
  thana: string;
  /** City / region (other countries) */
  city: string;
  address: string;
}
export type BillingField = keyof Billing;

export const EMPTY_BILLING: Billing = {
  name: '',
  phone: '',
  email: '',
  country: 'Bangladesh',
  district: '',
  thana: '',
  city: '',
  address: '',
};

const inBangladesh = (b: Billing) => b.country === 'Bangladesh';
const digits = (v: string) => v.replace(/[\s-]/g, '');

/** The billing fields that still need fixing, in the order they are shown. */
export function billingProblems(b: Billing): BillingField[] {
  const bd = inBangladesh(b);
  const checks: [BillingField, boolean][] = [
    ['name', ORDER_RULES.name(b.name)],
    ['phone', bd ? ORDER_RULES.phone(b.phone) : INTL_PHONE.test(digits(b.phone))],
    ['email', !b.email.trim() || EMAIL.test(b.email.trim())],
    bd ? ['district', b.district !== ''] : ['city', b.city.trim().length >= 2],
    ['address', b.address.trim().length >= 4],
  ];
  return checks.filter(([, ok]) => !ok).map(([f]) => f);
}

/** What the order stores: the address on one line (area, thana, district / city, country). */
export function billingPayload(b: Billing): BillingAddress {
  const bd = inBangladesh(b);
  const place = bd ? [b.thana, DISTRICTS.find((d) => d.key === b.district)?.name] : [b.city.trim()];
  return {
    name: b.name.trim(),
    phone: bd ? normalizePhone(b.phone) : digits(b.phone),
    email: b.email.trim() || null,
    address: [b.address.trim(), ...place, b.country].filter(Boolean).join(', '),
    country: b.country,
  };
}

const ERRORS: Partial<Record<BillingField, string>> = {
  name: 'Please enter the billing name',
  phone: 'Enter a valid phone number',
  email: 'Please enter a valid email address',
  district: 'Please choose the district',
  city: 'Please enter the city or region',
  address: 'Please enter the billing address',
};

/** The checkout "Billing address" card (tick circle; fields only while it's on). */
export function BillingCard({
  on,
  onToggle,
  value,
  bad,
  onChange,
}: {
  on: boolean;
  onToggle: () => void;
  value: Billing;
  bad: Set<BillingField>;
  onChange: (field: BillingField, v: string) => void;
}) {
  const bd = inBangladesh(value);
  const thanas = THANAS[value.district] ?? [];
  const cls = (f: BillingField, extra = '') => `ck-field${extra}${bad.has(f) ? ' invalid' : ''}`;
  const error = (f: BillingField) => <p className="ck-error-text">{ERRORS[f]}</p>;
  const sr = (id: string, text: string) => (
    <label htmlFor={id} className="ck-sr">
      {text}
    </label>
  );

  return (
    <div className="ck-card">
      <button
        type="button"
        className={`ck-billing-toggle${on ? ' on' : ''}`}
        aria-expanded={on}
        aria-controls="checkout_billing"
        onClick={onToggle}
      >
        <span className="ck-card-title">Billing address</span>
        <span className={`ck-radio${on ? ' on' : ''}`} aria-hidden="true">
          {on ? '✓' : null}
        </span>
      </button>
      {on ? (
        <div id="checkout_billing" className="ck-fields ck-billing">
          <div className={cls('name')}>
            {sr('billing_name', 'Billing name')}
            <input
              id="billing_name"
              maxLength={100}
              autoComplete="billing name"
              placeholder="Full name *"
              value={value.name}
              onChange={(e) => onChange('name', e.target.value)}
            />
            {error('name')}
          </div>
          <div className={cls('phone')}>
            {sr('billing_phone', 'Billing phone')}
            {bd ? (
              <div className="ck-phone">
                <span className="ck-phone-code">88</span>
                <input
                  id="billing_phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={20}
                  placeholder="01XXXXXXXXX *"
                  value={value.phone}
                  onChange={(e) => onChange('phone', e.target.value)}
                />
              </div>
            ) : (
              <input
                id="billing_phone"
                type="tel"
                inputMode="tel"
                maxLength={24}
                autoComplete="billing tel"
                placeholder="+44 7700 900123 *"
                value={value.phone}
                onChange={(e) => onChange('phone', e.target.value)}
              />
            )}
            {error('phone')}
          </div>
          <div className={cls('email', ' ck-wide')}>
            {sr('billing_email', 'Billing email (optional)')}
            <input
              id="billing_email"
              type="email"
              maxLength={254}
              autoComplete="billing email"
              placeholder="example@gmail.com (optional)"
              value={value.email}
              onChange={(e) => onChange('email', e.target.value)}
            />
            {error('email')}
          </div>
          <div className="ck-wide ck-billing-place">
            <div className="ck-field">
              {sr('billing_country', 'Country')}
              <select
                id="billing_country"
                value={value.country}
                onChange={(e) => onChange('country', e.target.value)}
              >
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            {bd ? (
              <>
                <div className={cls('district')}>
                  {sr('billing_district', 'District')}
                  <select
                    id="billing_district"
                    value={value.district}
                    onChange={(e) => onChange('district', e.target.value)}
                  >
                    <option value="">Select district *</option>
                    {SORTED.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  {error('district')}
                </div>
                <div className="ck-field">
                  {sr('billing_thana', 'Thana (optional)')}
                  <select
                    id="billing_thana"
                    value={value.thana}
                    disabled={!thanas.length}
                    onChange={(e) => onChange('thana', e.target.value)}
                  >
                    <option value="">Select thana (optional)</option>
                    {[...thanas].sort().map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className={cls('city', ' ck-span2')}>
                {sr('billing_city', 'City / region')}
                <input
                  id="billing_city"
                  maxLength={80}
                  autoComplete="billing address-level2"
                  placeholder="City / state / region *"
                  value={value.city}
                  onChange={(e) => onChange('city', e.target.value)}
                />
                {error('city')}
              </div>
            )}
          </div>
          <div className={cls('address', ' ck-wide')}>
            {sr('billing_address', 'Billing address')}
            <input
              id="billing_address"
              maxLength={300}
              autoComplete="billing street-address"
              placeholder="House no. / building / street / area *"
              value={value.address}
              onChange={(e) => onChange('address', e.target.value)}
            />
            {error('address')}
          </div>
        </div>
      ) : null}
    </div>
  );
}
