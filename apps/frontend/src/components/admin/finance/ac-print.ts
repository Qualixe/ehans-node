/**
 * Browser-only helpers for the Accounts screens: print one part of the page (cash book month,
 * salary sheet, payslip) in its own window with the admin styles, and download a CSV for Excel.
 */

export function printArea(el: HTMLElement | null, landscape = false) {
  if (!el) return;
  const w = window.open('', '_blank', 'width=1100,height=800');
  if (!w) return;
  const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')]
    .map((n) => n.outerHTML)
    .join('');
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${document.title}</title>${styles}` +
      `<style>@page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:10mm}` +
      `html,body{background:#fff!important;margin:0}` +
      `*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head>` +
      `<body><div class="ehd admin-ui">${el.outerHTML}</div></body></html>`,
  );
  w.document.close();
  // give the copied stylesheets a moment to load before the print dialog opens
  setTimeout(() => {
    w.focus();
    w.print();
  }, 500);
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv =
    String.fromCharCode(0xfeff) +
    rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
