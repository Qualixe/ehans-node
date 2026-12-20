'use client';

import type { AccountTransaction } from '@ehans/shared';
import { type ReactNode, useState } from 'react';
import { tk } from '../panel/fmt';
import { entryDesc } from './ac-bits';
import { EntriesTable, type EntryEditing } from './entries-table';

export interface CategoryChip {
  key: string;
  label: string;
  amount: number;
  /** monthly budget (expenses) */
  budget?: number;
}

/**
 * Income / Expenses month body (demo acTxPage): the summary card, category chips (click to filter,
 * budget bar on expenses) and the month's entries with a search box.
 */
export function MonthEntries({
  summary,
  chips,
  total,
  entries,
  expense,
  manage,
  edit,
}: {
  edit?: EntryEditing;
  summary: ReactNode;
  chips: CategoryChip[];
  total: number;
  entries: AccountTransaction[];
  expense: boolean;
  manage: boolean;
}) {
  const [cat, setCat] = useState<string>('all');
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase();
  const list = entries.filter(
    (t) =>
      (cat === 'all' || (t.category ?? 'other') === cat) &&
      (!words ||
        `${entryDesc(t)} ${t.note ?? ''} ${t.account.name} ${t.amount}`
          .toLowerCase()
          .includes(words)),
  );
  const title = cat === 'all' ? 'All entries' : (chips.find((c) => c.key === cat)?.label ?? '');
  return (
    <>
      <div className="ac-split">
        {summary}
        <div className="card dc" style={{ flex: 1, minWidth: 0 }}>
          <div className="dc-h">
            <h3>By category</h3>
            <span className="small muted">
              Click one to filter
              {expense ? ' · the line shows how much of the budget is used' : ''}
            </span>
          </div>
          <div className="ct-grid">
            <button
              type="button"
              className={`ct ${cat === 'all' ? 'on' : ''}`}
              onClick={() => setCat('all')}
            >
              <span>All</span>
              <b className="num">{tk(total)}</b>
            </button>
            {chips.map((c) => (
              <button
                type="button"
                key={c.key}
                className={`ct ${cat === c.key ? 'on' : ''} ${c.budget && c.amount > c.budget ? 'over' : ''}`}
                onClick={() => setCat(c.key)}
              >
                <span className="ell">{c.label}</span>
                <b className="num">
                  {tk(c.amount)}
                  {c.budget ? <small> / {tk(c.budget)}</small> : null}
                </b>
                {c.budget ? (
                  <i className="ct-b">
                    <u style={{ width: `${Math.min(100, (c.amount / c.budget) * 100)}%` }}></u>
                  </i>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="card dc" style={{ padding: 0 }}>
        <div className="dc-h" style={{ padding: '14px 18px 4px' }}>
          <h3>
            {title} <span className="en">{list.length}</span>
          </h3>
          <input
            className="inp sm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. DESCO or 1500"
            aria-label="Search this month"
            style={{ width: 220 }}
          />
        </div>
        <EntriesTable entries={list} manage={manage} edit={edit} />
      </div>
    </>
  );
}
