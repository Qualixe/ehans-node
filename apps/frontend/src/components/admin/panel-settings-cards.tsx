'use client';

import { DEFAULT_ADVANCE_MESSAGE, type PanelSettings } from '@ehans/shared';
import { useState, useTransition } from 'react';
import { savePanelSettings } from '@/app/admin/(panel)/settings/actions';
import { Icon } from './demo-icon';
import { ToastProvider, useToast } from './panel/panel-ui';

/** The demo's Settings cards "Payments" (advance request) and "Quick notes for the team". */
export function PanelSettingsCards(props: { settings: PanelSettings; readOnly: boolean }) {
  return (
    <ToastProvider>
      <Cards {...props} />
    </ToastProvider>
  );
}

function Cards({ settings, readOnly }: { settings: PanelSettings; readOnly: boolean }) {
  const toast = useToast();
  const [payNumber, setPayNumber] = useState(settings.payNumber);
  const [message, setMessage] = useState(settings.advanceMessage);
  const [notes, setNotes] = useState(settings.quickNotes.join('\n'));
  const [invoiceNote, setInvoiceNote] = useState(settings.invoiceNote);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const r = await savePanelSettings({
        payNumber,
        advanceMessage: message,
        quickNotes: notes
          .split('\n')
          .map((n) => n.trim())
          .filter(Boolean),
        invoiceNote,
      });
      toast(r.ok ? 'Settings saved' : r.error);
    });

  return (
    <div className="set-grid" style={{ marginTop: 16 }}>
      <fieldset
        disabled={readOnly || pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <div className="card set-card">
          <h2 className="section-title">
            <Icon name="cash" /> Payments
          </h2>
          <label className="fl">
            bKash & Nagad personal number (for advance)
            <input
              className="inp"
              inputMode="numeric"
              maxLength={11}
              placeholder="01XXXXXXXXX"
              value={payNumber}
              onChange={(e) => setPayNumber(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label className="fl">
            <span>
              Advance request message (WhatsApp)
              <span className="muted" style={{ fontWeight: 500 }}>
                {'{name} {order} {amount} {due} {number}'}
              </span>
            </span>
            <textarea
              className="inp"
              rows={11}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => setMessage(DEFAULT_ADVANCE_MESSAGE)}
          >
            <Icon name="refresh" />
            Use default message
          </button>
        </div>
      </fieldset>
      <fieldset
        disabled={readOnly || pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <div className="card set-card">
          <h2 className="section-title">
            <Icon name="note" /> Quick notes for the team
          </h2>
          <p className="small muted" style={{ margin: '-4px 0 0' }}>
            One per line. These show first in the note popup, above the built-in Call, Customer and
            Payment notes.
          </p>
          <textarea
            className="inp"
            rows={5}
            placeholder="e.g. ঈদের পরে ডেলিভারি চায়"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <h2 className="section-title" style={{ marginTop: 8 }}>
            <Icon name="print" /> Invoice
          </h2>
          <label className="fl">
            Note at the bottom
            <textarea
              className="inp"
              rows={2}
              maxLength={300}
              placeholder="Thank you for shopping with us!"
              value={invoiceNote}
              onChange={(e) => setInvoiceNote(e.target.value)}
            />
          </label>
          {readOnly ? null : (
            <button
              type="button"
              className="btn primary"
              style={{ alignSelf: 'flex-end' }}
              onClick={save}
            >
              <Icon name="check" />
              {pending ? 'Saving…' : 'Save payments, notes & invoice'}
            </button>
          )}
        </div>
      </fieldset>
    </div>
  );
}
