'use client';

import { LOW_STOCK_THRESHOLD, type StockAdjustment } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { adjustStock } from '@/app/admin/(panel)/inventory/actions';
import { Icon } from '../demo-icon';
import { useToast } from '../panel/panel-ui';

export interface StockLine {
  kind: 'variant' | 'product';
  id: string;
}

/** Demo stock pill: out of stock / few left / plenty. */
export function StockPill({ stock, low = LOW_STOCK_THRESHOLD }: { stock: number; low?: number }) {
  return (
    <span
      className={`pill ${stock <= 0 ? 't-cancelled' : stock <= low ? 't-hold' : 't-confirmed'}`}
    >
      <span className="dot"></span>
      {stock <= 0 ? 'Out of stock' : `${stock} left`}
    </span>
  );
}

function useAdjust(line: StockLine) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const adjust = (change: StockAdjustment, done?: () => void) =>
    start(async () => {
      const result = await adjustStock(line, change);
      if (!result.ok) return toast(result.error);
      toast(`${result.name}: ${result.stock} in stock`);
      done?.();
      router.refresh();
    });
  return [pending, adjust] as const;
}

/** Demo "Update stock": −1, +10, +50. */
export function QuickStock({ line, stock }: { line: StockLine; stock: number }) {
  const [pending, adjust] = useAdjust(line);
  return (
    <div className="acts">
      <button
        type="button"
        className="btn sm"
        aria-label="Remove one"
        disabled={pending || stock <= 0}
        onClick={() => adjust({ mode: 'remove', quantity: 1 })}
      >
        <Icon name="minus" />
      </button>
      {[10, 50].map((n) => (
        <button
          key={n}
          type="button"
          className="btn sm"
          disabled={pending}
          onClick={() => adjust({ mode: 'add', quantity: n })}
        >
          +{n}
        </button>
      ))}
    </div>
  );
}

/** Type the counted quantity and save it. */
export function SetStock({ line, stock }: { line: StockLine; stock: number }) {
  const [pending, adjust] = useAdjust(line);
  const [value, setValue] = useState('');
  return (
    <form
      className="acts"
      onSubmit={(e) => {
        e.preventDefault();
        if (value === '') return;
        adjust({ mode: 'set', quantity: Number(value) }, () => setValue(''));
      }}
    >
      <input
        className="inp"
        type="number"
        min={0}
        max={1000000}
        step={1}
        value={value}
        placeholder={String(stock)}
        aria-label="Counted quantity"
        style={{ width: 84 }}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn sm" disabled={pending || value === ''}>
        Set
      </button>
    </form>
  );
}
