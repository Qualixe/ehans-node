'use client';

/** Downloads the ranking as a CSV file (opens in Excel). */
export function CsvButton({ rows, filename }: { rows: (string | number)[][]; filename: string }) {
  return (
    <button
      type="button"
      className="ghost"
      onClick={() => {
        const csv =
          '﻿' +
          rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      Download for Excel
    </button>
  );
}
