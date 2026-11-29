import { type AdminFaq, FAQ_CATEGORIES, FAQ_CATEGORY_KEYS, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteFaq, moveFaq } from './actions';

export const metadata: Metadata = { title: 'FAQs' };

const iconBtn =
  'grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30';

/** Content → FAQs: the questions on the FAQ page, by tab, in page order. */
export default async function FaqsPage() {
  const [user, faqs] = await Promise.all([getCurrentAdmin(), adminApi<AdminFaq[]>('/faqs')]);
  const manage = canManage(user, 'content');

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="FAQs"
        description={
          <>
            The questions on the{' '}
            <a href="/faq" target="_blank" rel="noopener" className="admin-link">
              FAQ page
            </a>
            , by tab. Use the arrows to change the order.
          </>
        }
      >
        {manage ? (
          <Link href="/admin/faqs/new" className="admin-btn-primary">
            <AdminIcon name="plus" className="size-4" /> Add question
          </Link>
        ) : null}
      </PageHeader>

      <div className="space-y-6">
        {FAQ_CATEGORY_KEYS.map((cat) => {
          const items = faqs.filter((f) => f.category === cat);
          return (
            <section key={cat} className="admin-card overflow-hidden">
              <h2 className="border-b border-ink-700 px-5 py-3 font-bold text-fg">
                {FAQ_CATEGORIES[cat]}{' '}
                <span className="text-sm font-normal text-slate-500">({items.length})</span>
              </h2>
              {items.length ? (
                <ul className="divide-y divide-ink-700">
                  {items.map((f, i) => (
                    <li
                      key={f.id}
                      className={`flex items-start gap-3 px-5 py-3 ${f.isActive ? '' : 'opacity-60'}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-fg">
                          {f.question}
                          {f.isActive ? null : (
                            <span className="ml-2 rounded-full px-2 py-0.5 text-xs font-medium text-slate-400 ring-1 ring-ink-600">
                              Hidden
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-sm text-slate-400">{f.answer}</p>
                      </div>
                      {manage ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <form action={moveFaq.bind(null, f.id, 'up')}>
                            <button
                              type="submit"
                              className={iconBtn}
                              disabled={i === 0}
                              title="Move up"
                            >
                              ↑
                            </button>
                          </form>
                          <form action={moveFaq.bind(null, f.id, 'down')}>
                            <button
                              type="submit"
                              className={iconBtn}
                              disabled={i === items.length - 1}
                              title="Move down"
                            >
                              ↓
                            </button>
                          </form>
                          <Link href={`/admin/faqs/${f.id}/edit`} className={iconBtn} title="Edit">
                            <AdminIcon name="edit" className="size-4" />
                          </Link>
                          <DeleteButton
                            action={deleteFaq.bind(null, f.id)}
                            iconOnly
                            confirm={`Delete “${f.question}”?`}
                          />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-4 text-sm text-slate-500">No questions in this tab.</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
