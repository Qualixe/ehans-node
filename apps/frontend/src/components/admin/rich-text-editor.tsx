'use client';

import type { LandingProductChoice as ProductChoice } from '@ehans/shared';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/admin/format';

/** Blog posts only: pictures and product cards inside the article. */
export interface RichTextMedia {
  products: ProductChoice[];
  upload: (form: FormData) => Promise<{ path?: string; error?: string }>;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** The editable area as saved: product cards lose their preview (the shop draws them). */
function serialize(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-product]').forEach((el) => {
    el.replaceChildren();
    el.removeAttribute('contenteditable');
    el.removeAttribute('class');
  });
  return copy.innerHTML;
}

/** Draws each <div data-product="slug"> as a small card that can't be typed into. */
function decorate(root: HTMLElement, products: ProductChoice[]) {
  root.querySelectorAll<HTMLElement>('[data-product]').forEach((el) => {
    const p = products.find((x) => x.slug === el.dataset.product);
    el.contentEditable = 'false';
    el.className = 'rte-product';
    const parts: Node[] = [];
    if (p?.image) {
      const img = document.createElement('img');
      img.src = p.image;
      img.alt = '';
      parts.push(img);
    }
    const text = document.createElement('span');
    text.className = 'rte-product-text';
    const name = document.createElement('strong');
    name.textContent = p ? p.name : `Product “${el.dataset.product}” no longer exists`;
    const meta = document.createElement('span');
    meta.textContent = p
      ? `${money(p.price)} · product card with Order button${p.isActive ? '' : ' · hidden in the shop, not shown'}`
      : 'not shown in the shop';
    text.append(name, meta);
    parts.push(text);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'rte-product-remove';
    remove.dataset.rteRemove = '1';
    remove.title = 'Remove product card';
    remove.textContent = '×';
    parts.push(remove);
    el.replaceChildren(...parts);
  });
}

/**
 * glowy's description editor (data-rte): a contenteditable area with a small toolbar and an
 * HTML source view. The API sanitizes whatever it receives, so this is a convenience only.
 * With `media` (blog posts) it also places pictures and product cards.
 */
export function RichTextEditor({
  value,
  onChange,
  labelId,
  disabled = false,
  media,
  placeholder = "Describe the product: material, size, what's in the box…",
}: {
  value: string;
  onChange: (html: string) => void;
  labelId: string;
  disabled?: boolean;
  media?: RichTextMedia;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  /** where the caret was before a toolbar button took the focus */
  const saved = useRef<Range | null>(null);
  const [source, setSource] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState('');

  // the editable area owns its DOM: seed it once, then read changes from it
  useEffect(() => {
    if (ref.current && !source) {
      if (ref.current.innerHTML !== value) ref.current.innerHTML = value;
      if (media) decorate(ref.current, media.products);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when switching back from source
  }, [source]);

  const emit = () => {
    if (ref.current) onChange(serialize(ref.current));
  };

  const exec = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  };

  const remember = () => {
    const sel = window.getSelection();
    if (sel?.rangeCount && ref.current?.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      saved.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restore = () => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    if (saved.current && el.contains(saved.current.commonAncestorContainer)) {
      sel.addRange(saved.current);
    } else {
      const end = document.createRange();
      end.selectNodeContents(el);
      end.collapse(false);
      sel.addRange(end);
    }
  };

  const uploadImages = async (files: File[]) => {
    if (!media) return;
    const images = files.filter((f) => IMAGE_TYPES.includes(f.type));
    if (!images.length) {
      setError('Pictures must be JPG, PNG or WebP.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      for (const file of images) {
        const form = new FormData();
        form.set('image', file, file.name);
        const result = await media.upload(form);
        if (!result.path) {
          setError(result.error ?? 'The image could not be uploaded.');
          break;
        }
        const alt = file.name
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        restore();
        const img = `<img src="${result.path}" alt="${alt.replace(/[&"<>]/g, '')}">`;
        document.execCommand('insertHTML', false, `<p>${img}</p>`);
        remember();
        emit();
      }
    } finally {
      setUploading(false);
    }
  };

  /** Puts a product card after the paragraph the caret is in (or at the end). */
  const insertProduct = (slug: string) => {
    const el = ref.current;
    if (!el || !media) return;
    const card = document.createElement('div');
    card.dataset.product = slug;
    let block: Node | null = saved.current?.startContainer ?? null;
    while (block && block.parentNode !== el) block = block.parentNode;
    if (block && el.contains(block)) el.insertBefore(card, block.nextSibling);
    else el.appendChild(card);
    // a paragraph after the card so writing can go on below it
    if (!card.nextSibling) {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      el.appendChild(p);
    }
    decorate(el, media.products);
    setPicker(false);
    setQuery('');
    emit();
  };

  const btn = 'rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-ink-700 disabled:opacity-50';
  const shown = media
    ? media.products
        .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 50)
    : [];
  return (
    <div className="overflow-hidden rounded-xl border border-ink-600 focus-within:border-slate-300">
      <div
        className="flex flex-wrap items-center gap-0.5 border-b border-ink-600 bg-ink-800 px-2 py-1.5"
        role="toolbar"
        aria-label="Formatting"
      >
        <select
          className="rounded-md bg-transparent px-1.5 py-1 text-xs text-slate-300 hover:bg-ink-700"
          aria-label="Text style"
          disabled={source || disabled}
          defaultValue="p"
          onChange={(e) => {
            exec('formatBlock', e.target.value);
            e.target.value = 'p';
          }}
        >
          <option value="p">Paragraph</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="h4">Heading 4</option>
          <option value="blockquote">Quote</option>
        </select>
        <span className="mx-1 h-5 w-px bg-ink-600"></span>
        {(
          [
            ['bold', 'B', 'font-bold'],
            ['italic', 'I', 'italic'],
            ['underline', 'U', 'underline'],
          ] as const
        ).map(([command, label, style]) => (
          <button
            key={command}
            type="button"
            className={`grid size-7 place-items-center rounded-md text-sm text-slate-300 hover:bg-ink-700 disabled:opacity-50 ${style}`}
            title={command.charAt(0).toUpperCase() + command.slice(1)}
            disabled={source || disabled}
            onClick={() => exec(command)}
          >
            {label}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-ink-600"></span>
        <button
          type="button"
          className={btn}
          title="Bulleted list"
          disabled={source || disabled}
          onClick={() => exec('insertUnorderedList')}
        >
          • List
        </button>
        <button
          type="button"
          className={btn}
          title="Numbered list"
          disabled={source || disabled}
          onClick={() => exec('insertOrderedList')}
        >
          1. List
        </button>
        <button
          type="button"
          className={btn}
          title="Insert link (select the words first)"
          disabled={source || disabled}
          onMouseDown={remember}
          onClick={() => {
            const url = window.prompt('Link address (https://… or /products/…)');
            if (!url) return;
            restore();
            if (window.getSelection()?.isCollapsed) {
              // nothing selected: the address itself becomes the link text
              const a = document.createElement('a');
              a.href = url;
              a.textContent = url;
              document.execCommand('insertHTML', false, a.outerHTML);
              emit();
            } else exec('createLink', url);
          }}
        >
          Link
        </button>
        {media ? (
          <>
            <button
              type="button"
              className={btn}
              title="Insert a picture (JPG, PNG or WebP, up to 4 MB)"
              disabled={source || disabled || uploading}
              onMouseDown={remember}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? 'Uploading…' : 'Image'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_TYPES.join(',')}
              multiple
              hidden
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                if (files.length) void uploadImages(files);
              }}
            />
            <button
              type="button"
              className={btn}
              title="Insert a product card (picture, price and Order button)"
              disabled={source || disabled}
              aria-expanded={picker}
              onMouseDown={remember}
              onClick={() => setPicker((o) => !o)}
            >
              Product
            </button>
          </>
        ) : null}
        <button
          type="button"
          className={btn}
          title="Clear formatting"
          disabled={source || disabled}
          onClick={() => exec('removeFormat')}
        >
          Clear
        </button>
        <button
          type="button"
          className="ml-auto rounded-md px-2 py-1 font-mono text-xs text-slate-400 hover:bg-ink-700"
          title="Edit HTML"
          aria-pressed={source}
          disabled={disabled}
          onClick={() => {
            setPicker(false);
            setSource((s) => !s);
          }}
        >
          &lt;/&gt;
        </button>
      </div>
      {picker && media ? (
        <div className="border-b border-ink-600 bg-ink-900 p-3">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products…"
            className="admin-input"
            aria-label="Search products"
          />
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm text-slate-200 hover:bg-ink-700"
                  onClick={() => insertProduct(p.slug)}
                >
                  {p.image ? (
                    <img src={p.image} alt="" className="size-9 rounded-md object-cover" />
                  ) : (
                    <span className="size-9 rounded-md bg-ink-700" />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {p.name}
                    {p.isActive ? '' : ' (hidden in the shop)'}
                  </span>
                  <span className="text-xs text-slate-400">{money(p.price)}</span>
                </button>
              </li>
            ))}
            {shown.length === 0 ? (
              <li className="px-2 py-1.5 text-sm text-slate-500">No product matches.</li>
            ) : null}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p className="border-b border-ink-600 bg-red-500/10 px-4 py-2 text-xs text-red-400">
          {error}
        </p>
      ) : null}
      {source ? (
        <textarea
          className="block min-h-48 w-full bg-ink-900 px-4 py-3 font-mono text-xs leading-5 text-slate-200 outline-none"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-labelledby={labelId}
        />
      ) : (
        <div
          ref={ref}
          className="prose-admin min-h-48 px-4 py-3 text-sm leading-6 text-slate-200 outline-none"
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelId}
          data-placeholder={placeholder}
          onInput={emit}
          onKeyUp={remember}
          onMouseUp={remember}
          onClick={(e) => {
            const remove = (e.target as HTMLElement).closest('[data-rte-remove]');
            if (!remove) return;
            remove.closest('[data-product]')?.remove();
            emit();
          }}
          onDragOver={(e) => {
            if (media && e.dataTransfer.types.includes('Files')) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = [...e.dataTransfer.files];
            if (!media || !files.length) return;
            e.preventDefault();
            const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY);
            if (pos) {
              const range = document.createRange();
              range.setStart(pos.offsetNode, pos.offset);
              saved.current = range;
            }
            void uploadImages(files);
          }}
          onPaste={(e) => {
            e.preventDefault();
            const files = [...e.clipboardData.files];
            if (media && files.length) {
              remember();
              void uploadImages(files);
              return;
            }
            // paste as plain text so Word/Google Docs styling does not leak in
            document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
          }}
        />
      )}
    </div>
  );
}
