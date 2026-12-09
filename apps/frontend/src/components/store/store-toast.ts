'use client';

/**
 * The storefront's red pop-up at the top right (cart and checkout errors such as the product's
 * "max per order"). Plain DOM so any client code can call it (cart store, checkout, landing pages);
 * a new message replaces the open one, and it closes by itself after 5 s.
 */
let open: { el: HTMLElement; timer: number } | null = null;

function close(): void {
  if (!open) return;
  window.clearTimeout(open.timer);
  open.el.remove();
  open = null;
}

export function showStoreToast(text: string): void {
  if (typeof document === 'undefined') return;
  close();
  const el = document.createElement('div');
  el.className = 'ehans-toast';
  el.setAttribute('role', 'alert');
  el.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" fill="currentColor"/><path d="M12 7v6m0 3.5v.5" stroke="#d93025" stroke-width="2.4" stroke-linecap="round"/></svg><span></span><button type="button" aria-label="বন্ধ করুন">×</button>';
  // the message goes in as text, never as HTML
  el.querySelector('span')!.textContent = text;
  el.querySelector('button')!.addEventListener('click', close);
  document.body.append(el);
  open = { el, timer: window.setTimeout(close, 5000) };
}

/** "{product}: একবারে সর্বোচ্চ {limit}টি অর্ডার করা যায়" */
export function limitMessage(name: string, limit: number): string {
  return `${name}: একবারে সর্বোচ্চ ${limit}টি অর্ডার করা যায়`;
}
