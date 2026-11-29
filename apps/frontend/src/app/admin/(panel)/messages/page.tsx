import { type MessageFilter, type MessagesPage, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { Pagination } from '@/components/admin/pagination';
import { PageHeader } from '@/components/admin/ui';
import { timeAgo } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteMessage, updateMessage } from './actions';

export const metadata: Metadata = { title: 'Messages' };

const TABS: [MessageFilter, string, 'inbox' | 'unread' | 'archived'][] = [
  ['inbox', 'Inbox', 'inbox'],
  ['unread', 'Unread', 'unread'],
  ['archived', 'Archived', 'archived'],
];

const small =
  'rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-ink-600 hover:bg-ink-700';

/** Content → Messages: what customers sent from the contact page. */
export default async function MessagesPage({ searchParams }: PageProps<'/admin/messages'>) {
  const sp = await searchParams;
  const filter = TABS.some(([v]) => v === sp.filter) ? (sp.filter as MessageFilter) : 'inbox';
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 60) : '';
  const page = Math.max(1, Number(sp.page) || 1);
  const query = new URLSearchParams({ filter, ...(q ? { q } : {}), page: String(page) });
  const [user, data] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MessagesPage>(`/messages?${query.toString()}`),
  ]);
  const manage = canManage(user, 'content');
  const returnTo = `/admin/messages?${query.toString()}`;

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Messages"
        description="Sent from the contact page. Reply by phone, WhatsApp or email, then archive."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map(([value, label, count]) => (
            <Link
              key={value}
              href={`/admin/messages?filter=${value}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${filter === value ? 'bg-blue-600 text-white ring-blue-600' : 'text-slate-300 ring-ink-600 hover:bg-ink-800'}`}
            >
              {label} <span className="opacity-70">{data.counts[count]}</span>
            </Link>
          ))}
        </div>
        <form className="flex gap-2" action="/admin/messages">
          <input type="hidden" name="filter" value={filter} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, phone or text"
            className="admin-input w-56"
            aria-label="Search messages"
          />
          <button type="submit" className="admin-btn-secondary">
            <AdminIcon name="search" className="size-4" />
            <span className="sr-only">Search</span>
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {data.items.length ? (
          data.items.map((m) => {
            const whatsapp = `https://wa.me/88${m.phone}`;
            return (
              <article
                key={m.id}
                className={`admin-card p-5 ${m.read ? '' : 'ring-1 ring-blue-500/40'}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-semibold text-fg">
                      {m.read ? null : (
                        <span className="size-2 rounded-full bg-blue-500" title="Unread" />
                      )}
                      {m.name}
                      <span className="rounded-full px-2 py-0.5 text-xs font-medium text-slate-400 ring-1 ring-ink-600">
                        {m.subject}
                      </span>
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-slate-400">
                      <a href={`tel:${m.phone}`} className="hover:text-blue-300">
                        {m.phone}
                      </a>
                      <a
                        href={whatsapp}
                        target="_blank"
                        rel="noopener"
                        className="hover:text-blue-300"
                      >
                        WhatsApp
                      </a>
                      {m.email ? (
                        <a href={`mailto:${m.email}`} className="hover:text-blue-300">
                          {m.email}
                        </a>
                      ) : null}
                      <Link
                        href={`/admin/orders?q=${encodeURIComponent(m.phone)}`}
                        className="hover:text-blue-300"
                      >
                        Their orders
                      </Link>
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">{timeAgo(m.createdAt)}</span>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm text-slate-200">{m.message}</p>
                {manage ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {m.archived ? null : (
                      <form action={updateMessage.bind(null, m.id, { read: !m.read }, returnTo)}>
                        <button type="submit" className={small}>
                          {m.read ? 'Mark unread' : 'Mark read'}
                        </button>
                      </form>
                    )}
                    <form
                      action={updateMessage.bind(null, m.id, { archived: !m.archived }, returnTo)}
                    >
                      <button type="submit" className={small}>
                        {m.archived ? 'Move to inbox' : 'Archive'}
                      </button>
                    </form>
                    <DeleteButton
                      action={deleteMessage.bind(null, m.id, returnTo)}
                      iconOnly
                      confirm={`Delete the message from ${m.name}?`}
                    />
                  </div>
                ) : null}
              </article>
            );
          })
        ) : (
          <div className="admin-card p-12 text-center text-sm text-slate-500">
            {q
              ? 'No messages match.'
              : filter === 'archived'
                ? 'Nothing archived.'
                : 'No messages. They appear here when someone uses the contact page.'}
          </div>
        )}
      </div>
      <Pagination
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        totalPages={data.totalPages}
        basePath="/admin/messages"
        query={{ filter, ...(q ? { q } : {}) }}
      />
    </>
  );
}
