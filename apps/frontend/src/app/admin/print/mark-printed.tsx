'use client';

import { useEffect } from 'react';
import { markSlipsPrinted } from '@/app/admin/(panel)/orders/panel-actions';

/**
 * After the browser's print dialog closes (the Print button or Ctrl+P), the booked parcels on
 * this page leave the order panel's "Not printed" tab. Saved once per page.
 */
export function MarkPrinted({ numbers }: { numbers: string[] }) {
  useEffect(() => {
    if (!numbers.length) return;
    let done = false;
    const mark = () => {
      if (done) return;
      done = true;
      void markSlipsPrinted(numbers);
    };
    window.addEventListener('afterprint', mark);
    return () => window.removeEventListener('afterprint', mark);
  }, [numbers]);
  return null;
}
