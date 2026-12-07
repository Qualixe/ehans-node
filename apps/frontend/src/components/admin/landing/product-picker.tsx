'use client';

import type { LandingProductChoice } from '@ehans/shared';
import { useMemo, useState } from 'react';
import { money } from '@/lib/admin/format';
import { Icon } from '../demo-icon';
import { Modal } from '../panel/panel-ui';

/**
 * Shopify's product field: the chosen product as a row (photo, name, price, Change), or
 * "Search products" + Browse; both open the "Select product" window (search, photo rows,
 * one choice, Cancel / Select).
 */
export function ProductPicker({
  products,
  value,
  onChange,
  disabled = false,
}: {
  products: LandingProductChoice[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState<{ q: string } | null>(null);
  const product = products.find((p) => p.id === value);

  return (
    <>
      {product ? (
        <div className="lpp-chosen">
          <Thumb src={product.image} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="lpp-name">{product.name}</div>
            <div className="small muted">
              {money(product.price)}
              {product.isActive ? '' : ' · Not active'}
            </div>
          </div>
          {disabled ? null : (
            <button type="button" className="btn sm" onClick={() => setOpen({ q: '' })}>
              Change
            </button>
          )}
        </div>
      ) : (
        <div className="lpp-search-row">
          <div className="lpp-search">
            <Icon name="search" />
            <input
              className="inp"
              placeholder="Search products"
              disabled={disabled}
              value=""
              // Shopify: typing opens the window with what was typed
              onChange={(e) => setOpen({ q: e.target.value })}
              // (not onFocus: closing the window gives focus back here and would reopen it)
              onClick={() => setOpen({ q: '' })}
            />
          </div>
          <button
            type="button"
            className="btn"
            disabled={disabled}
            onClick={() => setOpen({ q: '' })}
          >
            Browse
          </button>
        </div>
      )}

      {open ? (
        <SelectWindow
          products={products}
          current={value}
          initialQuery={open.q}
          onClose={() => setOpen(null)}
          onSelect={(id) => {
            onChange(id);
            setOpen(null);
          }}
        />
      ) : null}
    </>
  );
}

function SelectWindow({
  products,
  current,
  initialQuery,
  onClose,
  onSelect,
}: {
  products: LandingProductChoice[];
  current: string;
  initialQuery: string;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const [q, setQ] = useState(initialQuery);
  const [picked, setPicked] = useState(current);
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term
      ? products.filter((p) => p.name.toLowerCase().includes(term) || p.slug.includes(term))
      : products;
  }, [products, q]);

  return (
    <Modal
      title="Select product"
      size="mid"
      onClose={onClose}
      footer={
        <>
          <span className="small muted grow">
            {picked ? '1 product selected' : 'None selected'}
          </span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!picked}
            onClick={() => onSelect(picked)}
          >
            Select
          </button>
        </>
      }
    >
      <div className="lpp-search" style={{ marginBottom: 10 }}>
        <Icon name="search" />
        <input
          className="inp"
          placeholder="Search products"
          // the window opens on the search box (as Shopify's)
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="lpp-list" role="radiogroup" aria-label="Products">
        {list.length ? (
          list.map((p) => {
            // a hidden or draft product can't take orders (except the one already on the page)
            const off = !p.isActive && p.id !== current;
            return (
              <label
                key={p.id}
                className={`lpp-row${off ? ' off' : ''}${picked === p.id ? ' on' : ''}`}
              >
                <input
                  type="radio"
                  name="lpp"
                  checked={picked === p.id}
                  disabled={off}
                  onChange={() => setPicked(p.id)}
                  onDoubleClick={() => !off && onSelect(p.id)}
                />
                <Thumb src={p.image} />
                <span className="lpp-name grow">{p.name}</span>
                {p.isActive ? null : <span className="pill lpp-draft">Not active</span>}
                <span className="lpp-price">{money(p.price)}</span>
              </label>
            );
          })
        ) : (
          <div className="small muted" style={{ padding: '28px 0', textAlign: 'center' }}>
            No products match “{q.trim()}”
          </div>
        )}
      </div>
    </Modal>
  );
}

function Thumb({ src }: { src: string | null }) {
  return src ? (
    <img className="lpp-thumb" src={src} alt="" />
  ) : (
    <span className="lpp-thumb lpp-noimg">
      <Icon name="image" />
    </span>
  );
}
