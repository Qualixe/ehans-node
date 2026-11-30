'use client';

import {
  type AdCampaignDto,
  type MarketingOverview,
  SMS_AUDIENCE_LABELS,
  SMS_AUDIENCES,
  SMS_LIMITS,
  SMS_PART_PRICE,
  type SmsAudience,
  smsParts,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import {
  deleteCampaign,
  saveCampaign,
  sendSmsCampaign,
  setCampaignActive,
} from '@/app/admin/(panel)/marketing/actions';
import { Icon } from '../demo-icon';
import { Kpi } from '../panel/ops-pages';
import { ConfirmModal } from '../panel/order-modals';
import { ago, Modal, tk, ToastProvider, useToast } from '../panel/panel-ui';

/** Quick messages (no coupon codes or prices: those must be real). */
const TEMPLATES = [
  '{store_name}: নতুন পণ্য এসেছে! ক্যাশ অন ডেলিভারি সারাদেশে। কল: {phone}',
  'আপনার কার্টে পণ্য রয়ে গেছে! অর্ডার করতে কল করুন {phone} - {store_name}',
  'New arrivals at {store_name}. Cash on delivery all over Bangladesh. Call {phone}',
];

/** Verdict by cost per order (demo: 90 / 150 taka). */
function verdict(c: AdCampaignDto): [string, string] {
  if (!c.spend) return ['No spend yet', 't-returned'];
  if (!c.orders) return ['Losing money', 't-cancelled'];
  const cpa = c.spend / c.orders;
  return cpa <= 90
    ? ['Scale up', 't-confirmed']
    : cpa <= 150
      ? ['Keep running', 't-hold']
      : ['Losing money', 't-cancelled'];
}

export function MarketingScreen(props: { d: MarketingOverview; manage: boolean }) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Growth → Marketing (demo pageMarketing). */
function Screen({ d, manage }: { d: MarketingOverview; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<AdCampaignDto | 'new' | null>(null);
  const [audience, setAudience] = useState<SmsAudience>('delivered');
  const [text, setText] = useState('');
  const [confirming, setConfirming] = useState(false);
  const k = d.kpis;
  const sending = d.smsHistory.some((m) => m.state === 'sending');

  // progress of a campaign that is being sent
  useEffect(() => {
    if (!sending) return;
    const t = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(t);
  }, [sending, router]);

  const { unicode, parts, length } = smsParts(text);
  const count = d.audiences[audience];
  const cost = count * Math.max(1, parts) * SMS_PART_PRICE;
  const right = { textAlign: 'right' } as const;

  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi
          label="Ad spend · 7 days"
          icon="globe"
          value={tk(k.adSpend)}
          hint={`${d.campaigns.filter((c) => c.isActive).length} active campaigns`}
          color="var(--info)"
        />
        <Kpi
          label="Orders from ads"
          icon="bag"
          value={String(k.adOrders)}
          hint={k.adOrders ? `${tk(k.adSpend / k.adOrders)} cost per order` : 'Last 7 days'}
          color="var(--brand)"
        />
        <Kpi
          label="Return on ad spend"
          icon="cash"
          value={k.adSpend ? `${(k.adValue / k.adSpend).toFixed(1)}×` : '—'}
          hint={`${tk(k.adValue)} order value`}
          color="var(--ok)"
        />
        <Kpi
          label="Facebook Pixel"
          icon="shield"
          value={k.facebookPixelSet ? 'Connected' : 'Not set'}
          valueColor={k.facebookPixelSet ? 'var(--ok)' : 'var(--warn)'}
          hint={<Link href="/admin/settings/tracking">Pixel setup in Settings</Link>}
          color="var(--violet)"
        />
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="m-head">
          <div className="grow">
            <h3 style={{ fontSize: 17 }}>Facebook campaigns · last 7 days</h3>
            <div className="small muted">
              Typed by the team from Ads Manager. Meta Ads is not connected: pausing here does not
              pause the ad on Facebook.
            </div>
          </div>
          {manage ? (
            <button type="button" className="btn sm primary" onClick={() => setEditing('new')}>
              <Icon name="plus" />
              Add campaign
            </button>
          ) : null}
        </div>
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Status</th>
                <th style={right}>Daily budget</th>
                <th style={right}>Spend</th>
                <th style={right}>Clicks</th>
                <th style={right}>Orders</th>
                <th style={right}>Cost / order</th>
                <th>Verdict</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {d.campaigns.map((c) => {
                const v = verdict(c);
                return (
                  <tr key={c.id}>
                    <td>
                      <b>{c.name}</b>
                      {c.landingSlug ? (
                        <div className="small muted">→ /lp/{c.landingSlug}</div>
                      ) : null}
                      <div className="small muted">Updated {ago(c.updatedAt)}</div>
                    </td>
                    <td>
                      <span className={c.isActive ? 'pill t-confirmed' : 'pill t-returned'}>
                        <span className="dot"></span>
                        {c.isActive ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="num" style={right}>
                      {tk(c.dailyBudget)}
                    </td>
                    <td className="num" style={right}>
                      {tk(c.spend)}
                    </td>
                    <td className="num" style={right}>
                      {c.clicks.toLocaleString('en-IN')}
                    </td>
                    <td
                      className="num"
                      style={right}
                      title={
                        c.ordersCounted ? 'Counted from its landing page' : 'Typed by the team'
                      }
                    >
                      <b>{c.orders}</b>
                    </td>
                    <td className="num" style={right}>
                      <b>{c.orders ? tk(c.spend / c.orders) : '—'}</b>
                    </td>
                    <td>
                      <span className={`pill ${v[1]}`}>{v[0]}</span>
                    </td>
                    <td>
                      {manage ? (
                        <div className="acts">
                          <button
                            type="button"
                            className="btn sm"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await setCampaignActive(c.id, !c.isActive);
                                if (!r.ok) return toast(r.error);
                                router.refresh();
                              })
                            }
                          >
                            {c.isActive ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            className="ibtn sm"
                            title="Edit"
                            aria-label={`Edit ${c.name}`}
                            onClick={() => setEditing(c)}
                          >
                            <Icon name="edit" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {!d.campaigns.length ? (
                <tr>
                  <td colSpan={9}>
                    <div className="empty">No campaigns yet.</div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dgrid">
        <div
          className="card"
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <h2 className="section-title">Send SMS campaign</h2>
          <label className="fl">
            Send to
            <select
              className="inp"
              value={audience}
              onChange={(e) => setAudience(e.target.value as SmsAudience)}
            >
              {SMS_AUDIENCES.map((a) => (
                <option key={a} value={a}>
                  {SMS_AUDIENCE_LABELS[a]} · {d.audiences[a]} people
                </option>
              ))}
            </select>
          </label>
          <div className="chips" style={{ margin: 0 }}>
            {TEMPLATES.map((t) => (
              <button key={t} type="button" className="chip" onClick={() => setText(t)}>
                {[...t].slice(0, 28).join('')}…
              </button>
            ))}
          </div>
          <label className="fl">
            <span>
              Message
              <span className="muted num">
                {length} chars · {parts} SMS{unicode ? ' (Bangla)' : ''}
              </span>
            </span>
            <textarea
              className="inp"
              rows={3}
              maxLength={SMS_LIMITS.text}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small muted">
              Estimate at ৳{SMS_PART_PRICE} per SMS; your gateway&apos;s rate may differ
            </span>
            <b className="amt num">{tk(text.trim() ? cost : 0)}</b>
          </div>
          {manage ? (
            <button
              type="button"
              className="btn primary"
              disabled={pending || sending || !d.smsReady || !count}
              onClick={() => (text.trim() ? setConfirming(true) : toast('Write a message'))}
            >
              <Icon name="msg" />
              {sending ? 'Sending…' : `Send SMS to ${count} people`}
            </button>
          ) : null}
          <p className="small muted" style={{ margin: 0 }}>
            {d.smsReady ? (
              'Real messages through your BulkSMSBD account, one per person. Blocked numbers are skipped. {store_name} and {phone} are filled in.'
            ) : (
              <>
                Add the BulkSMSBD key and sender ID in{' '}
                <Link href="/admin/settings/sms">Settings → SMS</Link> to send.
              </>
            )}
          </p>
        </div>
        <div className="card chart-card">
          <h2 className="section-title">SMS history</h2>
          <div className="list" style={{ marginTop: 6 }}>
            {d.smsHistory.map((m) => (
              <div key={m.id} className="li" style={{ alignItems: 'flex-start' }}>
                <Icon name="msg" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="small">
                    <b>{SMS_AUDIENCE_LABELS[m.audience]}</b> · {m.total} people
                  </div>
                  <div className="small muted">{m.message}</div>
                  <div
                    className="small"
                    style={{
                      fontWeight: 600,
                      color:
                        m.state === 'stopped'
                          ? 'var(--bad)'
                          : m.state === 'sending'
                            ? 'var(--info)'
                            : 'var(--ok)',
                    }}
                  >
                    {m.state === 'sending'
                      ? 'Sending · '
                      : m.state === 'stopped'
                        ? 'Stopped · '
                        : ''}
                    {m.sent} sent{m.failed ? ` · ${m.failed} failed` : ''}
                    {m.error ? ` · ${m.error}` : ''}
                  </div>
                </div>
                <span className="small muted">{ago(m.createdAt)}</span>
              </div>
            ))}
            {!d.smsHistory.length ? (
              <div className="empty" style={{ padding: 20 }}>
                No SMS campaigns yet.
              </div>
            ) : null}
          </div>
          <h2 className="section-title" style={{ marginTop: 18 }}>
            Abandoned cart follow-up
          </h2>
          <p className="small muted" style={{ margin: '4px 0 8px' }}>
            {d.notContacted} checkouts not contacted yet.
          </p>
          <Link className="btn" href="/admin/orders/incomplete">
            <Icon name="cartx" />
            Open incomplete orders
          </Link>
        </div>
      </div>

      {editing ? (
        <CampaignModal
          c={editing === 'new' ? null : editing}
          landingPages={d.landingPages}
          onClose={() => setEditing(null)}
          onDone={(msg) => {
            setEditing(null);
            toast(msg);
            router.refresh();
          }}
        />
      ) : null}
      {confirming ? (
        <ConfirmModal
          title={`Send SMS to ${count} people?`}
          text={`${SMS_AUDIENCE_LABELS[audience]} · ${parts} SMS each · about ${tk(cost)}. Messages go out right away and can't be taken back.`}
          confirm="Send SMS"
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            const r = await sendSmsCampaign({ audience, message: text, expected: count });
            setConfirming(false);
            if (!r.ok) {
              toast(r.error);
              router.refresh();
              return;
            }
            setText('');
            toast(`Sending SMS to ${count} people`);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

function CampaignModal({
  c,
  landingPages,
  onClose,
  onDone,
}: {
  c: AdCampaignDto | null;
  landingPages: MarketingOverview['landingPages'];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    name: c?.name ?? '',
    landingPageId: c?.landingPageId ?? '',
    isActive: c?.isActive ?? true,
    dailyBudget: String(c?.dailyBudget ?? ''),
    spend: String(c?.spend ?? ''),
    clicks: String(c?.clicks ?? ''),
    orders: String(c && !c.ordersCounted ? c.orders : ''),
  });
  const n = (v: string) => Number(v) || 0;
  const number = (key: 'dailyBudget' | 'spend' | 'clicks' | 'orders', label: string) => (
    <label className="fl">
      {label}
      <input
        className="inp num"
        inputMode="numeric"
        maxLength={8}
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value.replace(/\D/g, '') })}
      />
    </label>
  );
  const save = () => {
    if (!f.name.trim()) return toast('Enter the campaign name');
    setError(null);
    start(async () => {
      const r = await saveCampaign(c?.id ?? null, {
        name: f.name.trim(),
        landingPageId: f.landingPageId || null,
        isActive: f.isActive,
        dailyBudget: n(f.dailyBudget),
        spend: n(f.spend),
        clicks: n(f.clicks),
        orders: n(f.orders),
      });
      if (!r.ok) return setError(r.error);
      onDone('Campaign saved');
    });
  };
  return (
    <Modal
      title={c ? 'Edit campaign' : 'Add campaign'}
      subtitle="Figures for the last 7 days, from Ads Manager"
      onClose={onClose}
      footer={
        <>
          {c ? (
            <button
              type="button"
              className="btn danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteCampaign(c.id);
                  if (!r.ok) return setError(r.error);
                  onDone('Campaign removed');
                })
              }
            >
              <Icon name="trash" />
              Remove
            </button>
          ) : null}
          <span style={{ flex: 1 }}></span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            Save
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="fl">
          Campaign name
          <input
            className="inp"
            maxLength={120}
            placeholder="e.g. Magic Eraser · Conversion"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </label>
        <label className="fl">
          Landing page (its orders are counted for this campaign)
          <select
            className="inp"
            value={f.landingPageId}
            onChange={(e) => setF({ ...f, landingPageId: e.target.value })}
          >
            <option value="">None</option>
            {landingPages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} · /lp/{p.slug}
              </option>
            ))}
          </select>
        </label>
        <div className="grid2">
          {number('dailyBudget', 'Daily budget ৳')}
          {number('spend', 'Spend ৳')}
        </div>
        <div className="grid2">
          {number('clicks', 'Clicks')}
          {f.landingPageId ? (
            <label className="fl">
              Orders
              <input className="inp" disabled value="Counted automatically" />
            </label>
          ) : (
            number('orders', 'Orders')
          )}
        </div>
        <label className="tg">
          <input
            type="checkbox"
            checked={f.isActive}
            onChange={(e) => setF({ ...f, isActive: e.target.checked })}
          />
          <span></span>
          Active
        </label>
        {error ? (
          <div
            className="cust-hint"
            role="alert"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
          >
            <Icon name="alert" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
