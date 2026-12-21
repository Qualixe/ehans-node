'use client';

import { ORDER_STATUS_LABELS, type TrashedOrderRow } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { deleteTrashed, restoreTrashed } from '@/app/admin/(panel)/orders/panel-actions';
import { Icon } from '../demo-icon';
import { ConfirmModal } from './order-modals';
import { ago, clock, fmtPhone, STATUS_PILL, tk, ToastProvider, useToast } from './panel-ui';

/**
 * "Delete forever" in the Trash (row and bulk). Hidden for now at the owner's request: orders in
 * the trash can only be restored. The API route stays (`POST admin/order-panel/trash/delete`).
 */
const SHOW_DELETE_FOREVER = false;

/** Order panel → Trash: orders moved here by "Move to trash"; restore or delete for good. */
export function TrashPanel(props: { rows: TrashedOrderRow[]; manage: boolean }) {
  return (
    <ToastProvider>
      <Panel {...props} />
    </ToastProvider>
  );
}

function Panel({ rows, manage }: { rows: TrashedOrderRow[]; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [purge, setPurge] = useState<string[] | null>(null);
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.number));
  const toggle = (n: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const restore = (numbers: string[]) =>
    start(async () => {
      const r = await restoreTrashed(numbers);
      if (!r.ok) return toast(r.error);
      toast(
        numbers.length > 1 ? `${r.data.updated} orders restored` : `Order #${numbers[0]} restored`,
      );
      setSelected(new Set());
      router.refresh();
    });

  return (
    <>
      <div className="pin-head">
        <div className="toolbar">
          <Link href="/admin/orders" className="btn sm">
            ← Orders
          </Link>
          <span className="small muted">
            Orders here are out of every list and report. Restore puts one back as it was.
          </span>
        </div>
        <div className={manage && selected.size ? 'bulk show' : 'bulk'}>
          <b>{selected.size} selected</b>
          <span style={{ flex: 1 }}></span>
          <button
            type="button"
            className="btn sm"
            disabled={pending}
            onClick={() => restore([...selected])}
          >
            <Icon name="undo" />
            Restore
          </button>
          {SHOW_DELETE_FOREVER ? (
            <button type="button" className="btn sm" onClick={() => setPurge([...selected])}>
              <Icon name="trash" />
              Delete forever
            </button>
          ) : null}
          <button type="button" className="btn sm" onClick={() => setSelected(new Set())}>
            <Icon name="x" />
            Clear
          </button>
        </div>
      </div>

      <div className="ot-wrap">
        <div className="tbl-wrap">
          <table className="ot cards" style={{ minWidth: 900 }}>
            <thead>
              <tr>
                {manage ? (
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allChecked}
                      onChange={() =>
                        setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.number)))
                      }
                    />
                  </th>
                ) : null}
                <th>Order</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Status</th>
                <th>Moved to trash</th>
                {manage ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((r) => (
                  <tr key={r.number}>
                    {manage ? (
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select #${r.number}`}
                          checked={selected.has(r.number)}
                          onChange={() => toggle(r.number)}
                        />
                      </td>
                    ) : null}
                    <td>
                      <div className="oid">#{r.number}</div>
                      <div className="small muted" title={clock(r.orderedAt)}>
                        Ordered {ago(r.orderedAt)}
                      </div>
                    </td>
                    <td>
                      <div className="cname">{r.customerName}</div>
                      <div className="small muted num">{fmtPhone(r.phone)}</div>
                    </td>
                    <td>
                      <b className="num">{tk(r.total)}</b>
                      <div className="small muted">
                        {r.items} {r.items === 1 ? 'piece' : 'pieces'}
                      </div>
                    </td>
                    <td>
                      <span className={STATUS_PILL[r.status]}>
                        <span className="dot"></span>
                        {ORDER_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td>
                      <div className="small" title={clock(r.trashedAt)}>
                        {ago(r.trashedAt)}
                      </div>
                      <div className="small muted">{r.trashedBy ? `by ${r.trashedBy}` : ''}</div>
                    </td>
                    {manage ? (
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="btn sm"
                            disabled={pending}
                            onClick={() => restore([r.number])}
                          >
                            <Icon name="undo" />
                            Restore
                          </button>
                          {SHOW_DELETE_FOREVER ? (
                            <button
                              type="button"
                              className="ibtn sm red"
                              title="Delete forever"
                              aria-label={`Delete #${r.number} forever`}
                              onClick={() => setPurge([r.number])}
                            >
                              <Icon name="trash" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={manage ? 7 : 5}>
                    <div className="empty">The trash is empty.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {purge ? (
        <ConfirmModal
          title={
            purge.length > 1
              ? `Delete ${purge.length} orders forever?`
              : `Delete order #${purge[0]} forever?`
          }
          text="This removes the order for good, with its items, notes and history. It can't be undone."
          confirm="Delete forever"
          danger
          onClose={() => setPurge(null)}
          onConfirm={async () => {
            const r = await deleteTrashed(purge);
            if (!r.ok) return toast(r.error);
            toast(
              purge.length > 1 ? `${r.data.updated} orders deleted` : `Order #${purge[0]} deleted`,
            );
            setPurge(null);
            setSelected(new Set());
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
