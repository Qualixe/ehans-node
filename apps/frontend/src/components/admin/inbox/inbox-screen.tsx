'use client';

import {
  INBOX_CHANNEL_LABELS,
  INBOX_CHANNELS,
  INBOX_REPLY_WINDOW_MS,
  type InboxChannel,
  type InboxConversationRow,
  type InboxListPage,
  type InboxMessageDto,
  type InboxThread,
} from '@ehans/shared';
import Link from 'next/link';
import {
  type FormEvent,
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { loadInbox, loadThread, sendReply } from '@/app/admin/(panel)/inbox/actions';
import { Icon } from '../demo-icon';
import { fmtPhone } from '../panel/fmt';
import { initials } from '../panel/panel-ui';

const POLL_MS = 5000;

/** Each channel's colour (tabs, badges, our bubbles) and plain icon. */
const CHANNEL: Record<InboxChannel, { color: string; soft: string }> = {
  messenger: { color: '#0a7cff', soft: 'rgb(10 124 255 / 0.1)' },
  instagram: { color: '#d62976', soft: 'rgb(214 41 118 / 0.1)' },
  whatsapp: { color: '#1fa855', soft: 'rgb(31 168 85 / 0.1)' },
  website: { color: '#6a55b5', soft: 'rgb(106 85 181 / 0.1)' },
};

/** The email a contact form message was sent with ("Email: …" line), newest first. */
const contactEmail = (t: InboxThread | null) => {
  for (const m of [...(t?.messages ?? [])].reverse()) {
    const hit = m.direction === 'in' ? /^Email: (\S+@\S+)$/m.exec(m.text ?? '') : null;
    if (hit) return hit[1]!;
  }
  return null;
};

/** Plain drawings (a chat bubble, a camera, a phone bubble), not the companies' logos. */
function ChannelIcon({ channel, size = 16 }: { channel: InboxChannel | null; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (channel === 'messenger') {
    return (
      <svg {...common}>
        <path d="M12 3C7 3 3 6.6 3 11.1c0 2.4 1.1 4.6 3 6.1V21l3.3-1.8c.9.2 1.8.3 2.7.3 5 0 9-3.6 9-8.1S17 3 12 3z" />
        <path d="m8 13 3-3 2 2 3-3" />
      </svg>
    );
  }
  if (channel === 'instagram') {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
      </svg>
    );
  }
  if (channel === 'website') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18" />
      </svg>
    );
  }
  if (channel === 'whatsapp') {
    return (
      <svg {...common}>
        <path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" />
        <path d="M9.5 9.5c.3 1.6 1.4 3.2 3 4.2l1.2-.9 1.8.9-.4 1.3c-2.9.3-6-2.6-6.2-5.6l1.3-.5.8 1.8z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 5h16v11H8l-4 3z" />
    </svg>
  );
}

/** Quick replies anyone can use; staff add their own (kept in this browser). */
const DEFAULT_QUICK = [
  'আসসালামু আলাইকুম! কীভাবে সাহায্য করতে পারি?',
  'Thank you for your message! How can we help?',
  'Please share your full name, address and phone number to order.',
  'Your order is confirmed. Thank you!',
  'ধন্যবাদ! আপনার অর্ডার কনফার্ম করা হয়েছে।',
];
const QUICK_KEY = 'admin.inbox.quickReplies';

function useQuickReplies() {
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(QUICK_KEY);
      // read once after the page loads (localStorage isn't available while rendering)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setMine((JSON.parse(raw) as string[]).filter((x) => typeof x === 'string'));
    } catch {
      // storage unavailable
    }
  }, []);
  const save = (next: string[]) => {
    setMine(next);
    try {
      window.localStorage.setItem(QUICK_KEY, JSON.stringify(next.slice(0, 20)));
    } catch {
      // storage unavailable
    }
  };
  return { all: [...mine, ...DEFAULT_QUICK], mine, save };
}

function when(iso: string): string {
  const d = new Date(iso);
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short' });
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', {
    timeZone: 'Asia/Dhaka',
    hour: 'numeric',
    minute: '2-digit',
  });

const dhakaDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

function dayLabel(iso: string): string {
  const day = dhakaDay(iso);
  const today = dhakaDay(new Date().toISOString());
  const yesterday = dhakaDay(new Date(Date.now() - 86400_000).toISOString());
  if (day === today) return 'Today';
  if (day === yesterday) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const title = (c: InboxConversationRow) => c.name ?? (c.phone ? fmtPhone(c.phone) : 'Customer');

/** Hours left in Meta's reply window, or null when it has closed. */
function windowLeft(c: InboxConversationRow): number | null {
  if (!c.lastInboundAt) return null;
  const left = INBOX_REPLY_WINDOW_MS - (Date.now() - new Date(c.lastInboundAt).getTime());
  return left > 0 ? Math.ceil(left / 3600_000) : null;
}

/** A round avatar with the channel's small badge in the corner. */
function Face({ c, size = 40 }: { c: InboxConversationRow; size?: number }) {
  const { color, soft } = CHANNEL[c.channel];
  return (
    <span className="ib2-face" style={{ width: size, height: size }}>
      <span
        className="ib2-initials"
        style={{ background: soft, color, fontSize: Math.round(size * 0.36) }}
      >
        {initials(title(c)) || '?'}
      </span>
      <span className="ib2-face-badge" style={{ background: color }}>
        <ChannelIcon channel={c.channel} size={Math.round(size * 0.26)} />
      </span>
    </span>
  );
}

function Bubble({ m, channel }: { m: InboxMessageDto; channel: InboxChannel }) {
  const out = m.direction === 'out';
  const failed = m.status === 'failed';
  return (
    <div className={`ib2-msg ${out ? 'out' : 'in'}${failed ? ' failed' : ''}`}>
      <div
        className="ib2-bubble"
        style={out && !failed ? { background: CHANNEL[channel].color } : undefined}
      >
        {m.attachments.map((a, i) =>
          a.url && a.type === 'image' ? (
            <a key={i} href={a.url} target="_blank" rel="noopener noreferrer">
              <img src={a.url} alt="Photo from the customer" />
            </a>
          ) : (
            <span key={i} className="ib2-att">
              <Icon name="note" />
              {a.type}
              {a.url ? (
                <a href={a.url} target="_blank" rel="noopener noreferrer">
                  Open
                </a>
              ) : null}
            </span>
          ),
        )}
        {m.text ? <span className="ib2-text">{m.text}</span> : null}
      </div>
      <div className="ib2-meta">
        {out ? <span>{m.sentByName ?? 'Sent'}</span> : null}
        <span>{time(m.createdAt)}</span>
        {out ? (
          failed ? (
            <span className="ib2-bad" title={m.error ?? undefined}>
              Not delivered{m.error ? `: ${m.error}` : ''}
            </span>
          ) : (
            <span className="ib2-tick" aria-label="Sent">
              ✓
            </span>
          )
        ) : null}
      </div>
    </div>
  );
}

/**
 * Admin → Inbox with a tab per channel (/admin/inbox, /admin/inbox/messenger | instagram |
 * whatsapp): conversations, the chat, and the customer; refreshes itself every few seconds.
 */
export function InboxScreen({
  channel,
  initialList,
  initialThread,
  canReply,
  canSetUp,
}: {
  channel: InboxChannel | null;
  initialList: InboxListPage;
  initialThread: InboxThread | null;
  canReply: boolean;
  canSetUp: boolean;
}) {
  const base = channel ? `/admin/inbox/${channel}` : '/admin/inbox';
  const [list, setList] = useState(initialList);
  const [thread, setThread] = useState<InboxThread | null>(initialThread);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showQuick, setShowQuick] = useState(false);
  const [sending, startSending] = useTransition();
  const quick = useQuickReplies();
  const bottom = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const openId = thread?.conversation.id ?? null;

  const refreshList = useCallback(async () => {
    const r = await loadInbox({ channel: channel ?? '', q, unread: unreadOnly });
    if (r.ok) setList(r.data);
  }, [channel, q, unreadOnly]);

  const refreshThread = useCallback(async (id: string) => {
    const r = await loadThread(id);
    if (r.ok) setThread(r.data);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void refreshList(), q ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [refreshList, q]);

  // live: the list and the open chat are re-read every few seconds while the tab is visible
  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      void refreshList();
      if (openId) void refreshThread(openId);
    };
    const t = window.setInterval(tick, POLL_MS);
    return () => window.clearInterval(t);
  }, [refreshList, refreshThread, openId]);

  const count = thread?.messages.length ?? 0;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [count, openId]);

  // the reply box grows with its text
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const open = (id: string) => {
    setError(null);
    setText('');
    setShowQuick(false);
    window.history.replaceState(null, '', `${base}?c=${id}`);
    void refreshThread(id).then(refreshList);
  };

  const send = (e?: FormEvent) => {
    e?.preventDefault();
    if (!thread || !text.trim()) return;
    setError(null);
    const body = text;
    startSending(async () => {
      const r = await sendReply(thread.conversation.id, body);
      if (!r.ok) setError(r.error);
      else setText('');
      await refreshThread(thread.conversation.id);
      await refreshList();
    });
  };

  const connected = channel
    ? list.connected[channel]
    : INBOX_CHANNELS.some((c) => list.connected[c]);
  const current = thread?.conversation ?? null;
  const left = current ? windowLeft(current) : null;
  const tabs: {
    key: InboxChannel | null;
    label: string;
    href: string;
    unread: number;
    total: number;
  }[] = [
    {
      key: null,
      label: 'All',
      href: '/admin/inbox',
      unread: list.counts.unread,
      total: list.counts.all,
    },
    ...INBOX_CHANNELS.map((c) => ({
      key: c,
      label: INBOX_CHANNEL_LABELS[c],
      href: `/admin/inbox/${c}`,
      unread: list.unreadBy[c],
      total: list.counts[c],
    })),
  ];

  return (
    <div className="ib2">
      <nav className="ib2-tabs" aria-label="Channels">
        {tabs.map((t) => {
          const on = t.key === channel;
          const color = t.key ? CHANNEL[t.key].color : 'var(--brand)';
          return (
            <Link
              key={t.label}
              href={t.href}
              className={`ib2-tab${on ? ' on' : ''}`}
              style={on ? { borderColor: color, color } : undefined}
              aria-current={on ? 'page' : undefined}
            >
              <span className="ib2-tab-icon" style={{ color }}>
                <ChannelIcon channel={t.key} size={18} />
              </span>
              <span className="ib2-tab-label">{t.label}</span>
              {t.unread ? (
                <span className="ib2-tab-badge" style={{ background: color }}>
                  {t.unread}
                </span>
              ) : (
                <span className="ib2-tab-total">{t.total}</span>
              )}
              {t.key && !list.connected[t.key] ? (
                <span className="ib2-tab-off" title="Not connected">
                  off
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {!connected ? (
        <div className="ib2-setup">
          <ChannelIcon channel={channel} size={22} />
          <div>
            <b>
              {channel
                ? `${INBOX_CHANNEL_LABELS[channel]} is not connected yet.`
                : 'No channel is connected yet.'}
            </b>
            <p>
              {canSetUp ? (
                <>
                  Connect it in <Link href="/admin/settings/inbox">Settings → Inbox</Link> and new
                  messages will appear here as they arrive.
                </>
              ) : (
                'Ask the owner to connect it in Settings → Inbox.'
              )}
            </p>
          </div>
        </div>
      ) : null}

      <div className={`ib2-grid card${current ? ' has-thread' : ''}`}>
        <aside className="ib2-side">
          <div className="ib2-tools">
            <div className="search">
              <Icon name="search" />
              <input
                className="inp"
                placeholder="Search name, number or message"
                value={q}
                maxLength={100}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={`ib2-chip${unreadOnly ? ' on' : ''}`}
              onClick={() => setUnreadOnly((u) => !u)}
            >
              Unread
            </button>
          </div>
          <div className="ib2-list">
            {list.items.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`ib2-row${c.id === openId ? ' on' : ''}${c.unread ? ' unread' : ''}`}
                onClick={() => open(c.id)}
              >
                <Face c={c} />
                <span className="ib2-row-body">
                  <span className="ib2-row-top">
                    <b>{title(c)}</b>
                    <span className="ib2-when">{when(c.lastMessageAt)}</span>
                  </span>
                  <span className="ib2-row-bottom">
                    <span className="ib2-row-text">{c.lastText ?? ''}</span>
                    {c.unread ? (
                      <span className="ib2-unread" style={{ background: CHANNEL[c.channel].color }}>
                        {c.unread}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            ))}
            {list.items.length ? null : (
              <div className="ib2-empty">
                <ChannelIcon channel={channel} size={28} />
                <p>{q || unreadOnly ? 'No conversation matches.' : 'No messages yet.'}</p>
              </div>
            )}
          </div>
        </aside>

        <section className="ib2-chat">
          {thread && current ? (
            <>
              <header className="ib2-head">
                <button
                  type="button"
                  className="ibtn ib2-back"
                  aria-label="Back to conversations"
                  onClick={() => {
                    setThread(null);
                    window.history.replaceState(null, '', base);
                  }}
                >
                  ‹
                </button>
                <Face c={current} size={42} />
                <div className="grow">
                  <b className="ib2-name">{title(current)}</b>
                  <div className="ib2-sub">
                    <span style={{ color: CHANNEL[current.channel].color }}>
                      {INBOX_CHANNEL_LABELS[current.channel]}
                    </span>
                    {current.channel === 'website' ? (
                      <span className="ib2-window">From the contact page</span>
                    ) : left !== null ? (
                      <span className={`ib2-window${left <= 3 ? ' soon' : ''}`}>
                        Reply window: {left}h left
                      </span>
                    ) : (
                      <span className="ib2-window closed">Reply window closed</span>
                    )}
                  </div>
                </div>
              </header>
              <div className="ib2-messages">
                {thread.messages.map((m, i) => {
                  const prev = thread.messages[i - 1];
                  const newDay = !prev || dhakaDay(prev.createdAt) !== dhakaDay(m.createdAt);
                  return (
                    <Fragment key={m.id}>
                      {newDay ? (
                        <div className="ib2-day">
                          <span>{dayLabel(m.createdAt)}</span>
                        </div>
                      ) : null}
                      <Bubble m={m} channel={current.channel} />
                    </Fragment>
                  );
                })}
                <div ref={bottom}></div>
              </div>
              {current.channel === 'website' ? (
                <div className="ib2-reply">
                  <p className="ib2-closed">
                    Sent from the website&apos;s contact form: answer by phone, WhatsApp or email.
                  </p>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    {current.phone ? (
                      <>
                        <a className="btn sm" href={`tel:${current.phone}`}>
                          <Icon name="phone" />
                          Call {fmtPhone(current.phone)}
                        </a>
                        <a
                          className="btn sm"
                          href={`https://wa.me/88${current.phone}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Icon name="wa" />
                          WhatsApp
                        </a>
                      </>
                    ) : null}
                    {contactEmail(thread) ? (
                      <a className="btn sm" href={`mailto:${contactEmail(thread)}`}>
                        <Icon name="msg" />
                        Email {contactEmail(thread)}
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : canReply ? (
                <form className="ib2-reply" onSubmit={send}>
                  {error ? <p className="ib2-error">{error}</p> : null}
                  {left === null ? (
                    <p className="ib2-closed">
                      It&apos;s been more than 24 hours since their last message, so Meta won&apos;t
                      deliver a reply until they write again.
                      {current.phone ? ' You can call them instead.' : ''}
                    </p>
                  ) : null}
                  {showQuick && left !== null ? (
                    <div className="ib2-quick">
                      {quick.all.map((r, i) => (
                        <button
                          key={`${i}-${r}`}
                          type="button"
                          onClick={() => {
                            setText((t) => (t ? `${t} ${r}` : r));
                            setShowQuick(false);
                            box.current?.focus();
                          }}
                        >
                          {r}
                          {i < quick.mine.length ? (
                            <span
                              role="button"
                              tabIndex={0}
                              className="ib2-quick-x"
                              aria-label="Remove this quick reply"
                              onClick={(e) => {
                                e.stopPropagation();
                                quick.save(quick.mine.filter((_, k) => k !== i));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.stopPropagation();
                                  quick.save(quick.mine.filter((_, k) => k !== i));
                                }
                              }}
                            >
                              ×
                            </span>
                          ) : null}
                        </button>
                      ))}
                      {text.trim() && !quick.all.includes(text.trim()) ? (
                        <button
                          type="button"
                          className="ib2-quick-add"
                          onClick={() => quick.save([text.trim().slice(0, 300), ...quick.mine])}
                        >
                          + Save what I typed as a quick reply
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="ib2-compose">
                    <button
                      type="button"
                      className={`ibtn ib2-quick-btn${showQuick ? ' on' : ''}`}
                      title="Quick replies"
                      aria-label="Quick replies"
                      disabled={left === null}
                      onClick={() => setShowQuick((s) => !s)}
                    >
                      <Icon name="note" />
                    </button>
                    <textarea
                      ref={box}
                      className="ib2-input"
                      rows={1}
                      maxLength={2000}
                      placeholder={`Message on ${INBOX_CHANNEL_LABELS[current.channel]}…`}
                      value={text}
                      disabled={left === null || sending}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        // Enter sends, Shift+Enter adds a line
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          send();
                        }
                      }}
                    />
                    <button
                      type="submit"
                      className="ib2-send"
                      style={{ background: CHANNEL[current.channel].color }}
                      disabled={left === null || sending || !text.trim()}
                      aria-label="Send"
                    >
                      {sending ? (
                        '…'
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            d="M3 20.5 21 12 3 3.5l.01 6.6L15 12 3.01 13.9z"
                            fill="currentColor"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                  <p className="ib2-hint">Enter to send · Shift+Enter for a new line</p>
                </form>
              ) : null}
            </>
          ) : (
            <div className="ib2-pick">
              <span
                className="ib2-pick-icon"
                style={{ color: channel ? CHANNEL[channel].color : 'var(--brand)' }}
              >
                <ChannelIcon channel={channel} size={36} />
              </span>
              <b>{channel ? INBOX_CHANNEL_LABELS[channel] : 'All messages'}</b>
              <p>
                Choose a conversation to read and reply. New messages appear here by themselves.
              </p>
            </div>
          )}
        </section>

        {current ? (
          <aside className="ib2-info">
            <Face c={current} size={64} />
            <b className="ib2-info-name">{title(current)}</b>
            <span
              className="ib2-info-chan"
              style={{
                background: CHANNEL[current.channel].soft,
                color: CHANNEL[current.channel].color,
              }}
            >
              <ChannelIcon channel={current.channel} size={13} />
              {INBOX_CHANNEL_LABELS[current.channel]}
            </span>
            <dl>
              {current.phone ? (
                <>
                  <dt>Phone</dt>
                  <dd>{fmtPhone(current.phone)}</dd>
                </>
              ) : null}
              <dt>First message</dt>
              <dd>{dayLabel(current.createdAt)}</dd>
              <dt>Last message</dt>
              <dd>
                {dayLabel(current.lastMessageAt)}, {time(current.lastMessageAt)}
              </dd>
              {current.phone ? (
                <>
                  <dt>Orders</dt>
                  <dd>{thread?.orders ?? 0}</dd>
                </>
              ) : null}
            </dl>
            <div className="ib2-info-acts">
              {current.phone ? (
                <>
                  <a className="btn sm" href={`tel:${current.phone}`}>
                    <Icon name="phone" />
                    Call
                  </a>
                  <Link
                    className="btn sm"
                    href={`/admin/orders?q=${encodeURIComponent(current.phone)}`}
                  >
                    <Icon name="bag" />
                    Their orders
                  </Link>
                </>
              ) : null}
              <Link className="btn sm primary" href="/admin/pos">
                <Icon name="plus" />
                New order
              </Link>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
