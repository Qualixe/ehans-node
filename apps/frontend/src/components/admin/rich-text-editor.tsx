'use client';

import type { LandingProductChoice as ProductChoice } from '@ehans/shared';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/admin/format';

/** Blog posts only: pictures and product cards inside the article. */
export interface RichTextMedia {
  products: ProductChoice[];
  upload: (form: FormData) => Promise<{ path?: string; error?: string }>;
  /** copies a picture pasted from another site (Google Docs, a web page) into our uploads */
  copy?: (url: string) => Promise<{ path?: string; error?: string }>;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** the API takes pictures up to 4 MB: bigger photos (phones) are made smaller first */
const MAX_UPLOAD = 3.5 * 1024 * 1024;
const MAX_SIDE = 2000;

/** A phone photo over the limit, drawn smaller (longest side 2000 px) as a JPEG. */
async function shrinkImage(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD && IMAGE_TYPES.includes(file.type)) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_UPLOAD)
      return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg', {
        type: 'image/jpeg',
      });
  }
  return file;
}

const BLOCK_OUT = new Set(['P', 'LI', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'FIGCAPTION']);

/**
 * Pasted HTML (Google Docs, Word, a web page) kept to what an article uses: paragraphs,
 * headings, bold / italic / underline, links, lists, quotes, line breaks and pictures. Google
 * Docs marks bold and italic with styles on <span>s; those become <strong> / <em>.
 */
function cleanPastedHtml(html: string): HTMLDivElement {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = document.createElement('div');
  const walk = (from: Node, to: HTMLElement) => {
    for (const n of Array.from(from.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) {
        to.append(n.textContent ?? '');
        continue;
      }
      if (!(n instanceof HTMLElement)) continue;
      const tag = n.tagName;
      if (
        ['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'NOSCRIPT', 'IFRAME', 'OBJECT'].includes(tag)
      )
        continue;
      const make = (name: string) => document.createElement(name);
      let el: HTMLElement | null = null;
      const style = n.getAttribute('style') ?? '';
      if (tag === 'H1' || tag === 'H2') el = make('h2');
      else if (tag === 'H3') el = make('h3');
      else if (tag === 'H4' || tag === 'H5' || tag === 'H6') el = make('h4');
      else if (tag === 'P' || tag === 'DIV') el = BLOCK_OUT.has(to.tagName) ? null : make('p');
      else if (tag === 'UL' || tag === 'OL' || tag === 'LI' || tag === 'BLOCKQUOTE')
        el = make(tag.toLowerCase());
      else if (tag === 'BR') {
        to.append(make('br'));
        continue;
      } else if (tag === 'IMG') {
        const src = n.getAttribute('src');
        if (!src) continue;
        const img = make('img') as HTMLImageElement;
        img.setAttribute('src', src);
        img.alt = n.getAttribute('alt') ?? '';
        to.append(img);
        continue;
      } else if (tag === 'A') {
        const href = n.getAttribute('href');
        if (href && /^(https?:|\/|mailto:|tel:|#)/i.test(href)) {
          el = make('a');
          el.setAttribute('href', href);
        }
      } else if (tag === 'B' || tag === 'STRONG')
        el = /font-weight:\s*(normal|[1-5]00)/.test(style) ? null : make('strong');
      else if (tag === 'I' || tag === 'EM') el = make('em');
      else if (tag === 'U') el = make('u');
      if (!el && tag === 'SPAN') {
        // Google Docs: <span style="font-weight:700;font-style:italic">
        let inner: HTMLElement | null = null;
        let outer: HTMLElement | null = null;
        const wrap = (name: string) => {
          const w = make(name);
          if (inner) inner.append(w);
          else outer = w;
          inner = w;
        };
        if (/font-weight:\s*(bold|[6-9]00)/.test(style)) wrap('strong');
        if (/font-style:\s*italic/.test(style)) wrap('em');
        if (/text-decoration[^;]*underline/.test(style)) wrap('u');
        if (outer && inner) {
          walk(n, inner);
          to.append(outer);
          continue;
        }
      }
      if (el) {
        walk(n, el);
        to.append(el);
      } else walk(n, to);
    }
  };
  walk(doc.body, out);
  // drop empty paragraphs and headings left by the copy
  out.querySelectorAll('p, h2, h3, h4').forEach((el) => {
    if (!el.textContent?.trim() && !el.querySelector('img, br')) el.remove();
  });
  return out;
}

/** The editable area as saved: product cards lose their preview (the shop draws them). */
function serialize(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-rte-sel]').forEach((el) => el.removeAttribute('data-rte-sel'));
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
  /** the link box: the address, the words shown, and the link being edited (if any) */
  const [linkBox, setLinkBox] = useState<{ url: string; text: string; editing: boolean } | null>(
    null,
  );
  const linkRef = useRef<HTMLAnchorElement | null>(null);
  /** the picture clicked in the article (alt text, caption, remove) */
  const [picked, setPicked] = useState<string | null>(null);
  const pickedRef = useRef<HTMLImageElement | null>(null);
  const [pickedAlt, setPickedAlt] = useState('');
  const [pickedCaption, setPickedCaption] = useState('');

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
        const small = await shrinkImage(file).catch(() => file);
        const form = new FormData();
        form.set('image', small, small.name);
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

  /**
   * Pasted text with pictures (Google Docs, Word, a web page): every picture is stored with our
   * own uploads first (copied from its link, or uploaded when it came as data), then the cleaned
   * text goes in where the caret was. A picture that can't be copied is left out and said so.
   */
  const pasteHtml = async (html: string) => {
    const box = cleanPastedHtml(html);
    const imgs = Array.from(box.querySelectorAll('img'));
    if (!media) imgs.forEach((i) => i.remove());
    let failed = 0;
    if (media && imgs.length) {
      setError(null);
      setUploading(true);
      try {
        for (const img of imgs) {
          const src = img.getAttribute('src') ?? '';
          if (/^\/uploads\//.test(src) || src.startsWith(`${location.origin}/uploads/`)) {
            img.setAttribute('src', src.replace(location.origin, ''));
            continue;
          }
          let path: string | undefined;
          if (src.startsWith('data:image/')) {
            const blob = await (await fetch(src)).blob();
            const file = await shrinkImage(
              new File([blob], 'pasted.' + (blob.type.split('/')[1] ?? 'png'), { type: blob.type }),
            ).catch(() => null);
            if (file) {
              const form = new FormData();
              form.set('image', file, file.name);
              path = (await media.upload(form)).path;
            }
          } else if (/^https:\/\//.test(src) && media.copy) {
            path = (await media.copy(src)).path;
          }
          if (path) img.setAttribute('src', path);
          else {
            failed++;
            img.remove();
          }
        }
      } finally {
        setUploading(false);
      }
    }
    restore();
    document.execCommand('insertHTML', false, box.innerHTML);
    remember();
    emit();
    if (failed)
      setError(
        `${failed === 1 ? '1 picture' : `${failed} pictures`} could not be copied from where you copied it. Save it to your computer and add it with the Image button.`,
      );
  };

  /** Opens the link box: for the link the caret is in, else for the selected words. */
  const openLink = (a: HTMLAnchorElement | null) => {
    setPicker(false);
    const text = a ? (a.textContent ?? '') : (window.getSelection()?.toString() ?? '');
    linkRef.current = a;
    setLinkBox({ url: a?.getAttribute('href') ?? '', text, editing: !!a });
  };

  const applyLink = () => {
    if (!linkBox) return;
    const url = linkBox.url.trim();
    if (!url) return;
    const text = linkBox.text.trim();
    const editing = linkBox.editing ? linkRef.current : null;
    if (editing) {
      editing.setAttribute('href', url);
      if (text && text !== editing.textContent) editing.textContent = text;
    } else {
      restore();
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && (!text || text === sel.toString())) {
        document.execCommand('createLink', false, url);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.textContent = text || url;
        document.execCommand('insertHTML', false, a.outerHTML + '&nbsp;');
      }
    }
    setLinkBox(null);
    emit();
  };

  const unlink = () => {
    const a = linkBox?.editing ? linkRef.current : null;
    if (a) a.replaceWith(...Array.from(a.childNodes));
    setLinkBox(null);
    emit();
  };

  /** Picture tools: alt text and caption (a <figure> with <figcaption>), or remove it. */
  const pickImage = (img: HTMLImageElement | null) => {
    ref.current
      ?.querySelectorAll('[data-rte-sel]')
      .forEach((x) => x.removeAttribute('data-rte-sel'));
    pickedRef.current = img;
    setPicked(img ? (img.getAttribute('src') ?? '') : null);
    if (!img) return;
    img.setAttribute('data-rte-sel', '1');
    setPickedAlt(img.alt);
    setPickedCaption(img.closest('figure')?.querySelector('figcaption')?.textContent ?? '');
  };

  const savePicture = () => {
    const img = pickedRef.current;
    if (!img) return;
    img.alt = pickedAlt.trim();
    const caption = pickedCaption.trim();
    let fig = img.closest('figure');
    if (caption) {
      if (!fig) {
        fig = document.createElement('figure');
        const holder = img.parentElement;
        // the picture usually sits alone in a <p>: the figure takes the paragraph's place
        if (
          holder &&
          holder !== ref.current &&
          holder.tagName === 'P' &&
          holder.childNodes.length === 1
        )
          holder.replaceWith(fig);
        else img.replaceWith(fig);
        fig.append(img);
      }
      let cap = fig.querySelector('figcaption');
      if (!cap) {
        cap = document.createElement('figcaption');
        fig.append(cap);
      }
      cap.textContent = caption;
    } else if (fig) {
      const p = document.createElement('p');
      p.append(img);
      fig.replaceWith(p);
    }
    pickImage(null);
    emit();
  };

  const removePicture = () => {
    const img = pickedRef.current;
    if (!img) return;
    const fig = img.closest('figure');
    if (fig) fig.remove();
    else {
      const holder = img.parentElement;
      img.remove();
      if (
        holder &&
        holder !== ref.current &&
        !holder.textContent?.trim() &&
        !holder.querySelector('img')
      )
        holder.remove();
    }
    pickImage(null);
    emit();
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
    <div className="rounded-xl border border-ink-600 focus-within:border-slate-300">
      <div
        className={`flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-ink-600 bg-ink-800 px-2 py-1.5 ${media ? 'sticky top-0 z-20' : ''}`}
        role="toolbar"
        aria-label="Formatting"
      >
        <button
          type="button"
          className="grid size-7 place-items-center rounded-md text-sm text-slate-300 hover:bg-ink-700 disabled:opacity-50"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          disabled={source || disabled}
          onClick={() => exec('undo')}
        >
          ↶
        </button>
        <button
          type="button"
          className="grid size-7 place-items-center rounded-md text-sm text-slate-300 hover:bg-ink-700 disabled:opacity-50"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          disabled={source || disabled}
          onClick={() => exec('redo')}
        >
          ↷
        </button>
        <span className="mx-1 h-5 w-px bg-ink-600"></span>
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
          title="Link (select words first, or type them in the box)"
          aria-expanded={!!linkBox}
          disabled={source || disabled}
          onMouseDown={remember}
          onClick={() => {
            const sel = window.getSelection();
            const node = sel?.anchorNode ?? null;
            const inside =
              node && ref.current?.contains(node)
                ? ((node instanceof Element ? node : node.parentElement)?.closest('a') ?? null)
                : null;
            if (linkBox) setLinkBox(null);
            else openLink(inside as HTMLAnchorElement | null);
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
              onClick={() => {
                setLinkBox(null);
                setPicker((o) => !o);
              }}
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
      {linkBox ? (
        <div className="space-y-2 border-b border-ink-600 bg-ink-900 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              autoFocus
              className="admin-input"
              placeholder="Link address: https://… or search a product"
              aria-label="Link address"
              value={linkBox.url}
              onChange={(e) => setLinkBox({ ...linkBox, url: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyLink();
                }
              }}
            />
            <input
              className="admin-input"
              placeholder="Words shown (optional)"
              aria-label="Link text"
              value={linkBox.text}
              onChange={(e) => setLinkBox({ ...linkBox, text: e.target.value })}
            />
          </div>
          {media &&
          linkBox.url.trim().length >= 2 &&
          !/^(https?:|\/|mailto:|tel:)/i.test(linkBox.url.trim()) ? (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {media.products
                .filter((p) => p.name.toLowerCase().includes(linkBox.url.trim().toLowerCase()))
                .slice(0, 8)
                .map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm text-slate-200 hover:bg-ink-700"
                      onClick={() =>
                        setLinkBox({
                          ...linkBox,
                          url: `/products/${p.slug}`,
                          text: linkBox.text || p.name,
                        })
                      }
                    >
                      {p.image ? (
                        <img src={p.image} alt="" className="size-7 rounded-md object-cover" />
                      ) : (
                        <span className="size-7 rounded-md bg-ink-700" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="text-xs text-slate-400">/products/{p.slug}</span>
                    </button>
                  </li>
                ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="admin-btn-primary px-3 py-1.5 text-xs"
              disabled={!linkBox.url.trim()}
              onClick={applyLink}
            >
              {linkBox.editing ? 'Update link' : 'Add link'}
            </button>
            {linkBox.editing ? (
              <button
                type="button"
                className="admin-btn-secondary px-3 py-1.5 text-xs"
                onClick={unlink}
              >
                Remove link
              </button>
            ) : null}
            <button type="button" className="admin-link text-xs" onClick={() => setLinkBox(null)}>
              Cancel
            </button>
            <span className="text-xs text-slate-500">
              Your own pages: /products/…, /collections/…, /blog/…
            </span>
          </div>
        </div>
      ) : null}
      {picked ? (
        <div className="flex flex-wrap items-end gap-2 border-b border-ink-600 bg-ink-900 p-3">
          <img src={picked} alt="" className="size-12 rounded-md object-cover" />
          <label className="min-w-40 flex-1 text-xs text-slate-400">
            Alt text (for Google and screen readers)
            <input
              className="admin-input mt-1"
              value={pickedAlt}
              onChange={(e) => setPickedAlt(e.target.value)}
              placeholder="e.g. Baby wearing the waterproof apron"
            />
          </label>
          <label className="min-w-40 flex-1 text-xs text-slate-400">
            Caption (shown under the picture)
            <input
              className="admin-input mt-1"
              value={pickedCaption}
              onChange={(e) => setPickedCaption(e.target.value)}
              placeholder="Optional"
            />
          </label>
          <button
            type="button"
            className="admin-btn-primary px-3 py-2 text-xs"
            onClick={savePicture}
          >
            Save
          </button>
          <button
            type="button"
            className="admin-btn-secondary px-3 py-2 text-xs text-red-400"
            onClick={removePicture}
          >
            Remove picture
          </button>
          <button type="button" className="admin-link text-xs" onClick={() => pickImage(null)}>
            Close
          </button>
        </div>
      ) : null}
      {uploading ? (
        <p className="border-b border-ink-600 bg-blue-500/10 px-4 py-2 text-xs text-slate-300">
          Adding pictures… keep this page open.
        </p>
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
            const target = e.target as HTMLElement;
            const remove = target.closest('[data-rte-remove]');
            if (remove) {
              remove.closest('[data-product]')?.remove();
              emit();
              return;
            }
            // a picture: its tools; a link: the link box to change or remove it
            if (media && target instanceof HTMLImageElement && !target.closest('[data-product]')) {
              setLinkBox(null);
              pickImage(target);
              return;
            }
            if (picked) pickImage(null);
            const a = target.closest('a');
            if (a && ref.current?.contains(a)) openLink(a);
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
            const html = e.clipboardData.getData('text/html');
            // a copied picture (screenshot, image from a site) comes as a file
            if (media && files.length && !/<(p|h[1-6]|li|span)[\s>]/i.test(html)) {
              remember();
              void uploadImages(files);
              return;
            }
            // text from Google Docs, Word or a web page: keep headings, bold, links, lists and
            // pictures, drop their colours and fonts
            if (html) {
              remember();
              void pasteHtml(html);
              return;
            }
            document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
          }}
        />
      )}
    </div>
  );
}
