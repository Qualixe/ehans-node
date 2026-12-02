'use client';

import type { MetaCapiView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveMetaCapi } from '@/app/admin/(panel)/settings/tracking/actions';
import { Icon } from '../demo-icon';
import { ToastProvider, useToast } from '../panel/panel-ui';

/** Marketing → Tracking: Meta Conversions API (server-side Purchase, same event ID as the pixel). */
export function MetaCapiCard(props: { view: MetaCapiView; readOnly: boolean }) {
  return (
    <ToastProvider>
      <Card {...props} />
    </ToastProvider>
  );
}

function Card({ view, readOnly }: { view: MetaCapiView; readOnly: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(view.enabled);
  const [token, setToken] = useState('');
  const [testCode, setTestCode] = useState(view.testCode);

  const save = () => {
    setError(null);
    start(async () => {
      const r = await saveMetaCapi({
        enabled,
        token: token.trim() || null,
        testCode: testCode.trim(),
      });
      if (!r.ok) return setError(r.error);
      setToken('');
      setEnabled(r.data.enabled);
      toast(r.data.enabled ? 'Conversions API is on' : 'Conversions API saved (off)');
      router.refresh();
    });
  };

  return (
    <div className="card set-card">
      <h2 className="section-title">
        <Icon name="pulse" /> Meta Conversions API
        <span className={view.enabled ? 'pill t-confirmed' : 'pill t-returned'}>
          {view.enabled ? 'On' : 'Off'}
        </span>
      </h2>
      <p className="small muted" style={{ margin: 0 }}>
        Sends each Purchase from the server too, so ad blockers and iPhones don&apos;t hide sales.
        Needs the Meta Pixel ID above.
      </p>
      <label className="tg-row">
        <div>
          <b>Send purchases from the server</b>
          <div className="small muted">Uses the pixel&apos;s access token</div>
        </div>
        <span className="tg">
          <input
            type="checkbox"
            checked={enabled}
            disabled={readOnly || pending}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span></span>
        </span>
      </label>
      <label className="fl">
        <span>
          Access token
          {view.tokenHint ? <span className="pill t-confirmed">{view.tokenHint}</span> : null}
        </span>
        <input
          className="inp mono"
          type="password"
          autoComplete="off"
          maxLength={500}
          disabled={readOnly || pending}
          placeholder={view.tokenHint ? 'Leave empty to keep the saved token' : 'EAAG…'}
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <span className="small muted" style={{ fontWeight: 500 }}>
          Events Manager → your pixel → Settings → Conversions API → Generate access token.
        </span>
      </label>
      <label className="fl">
        Test event code
        <input
          className="inp mono"
          maxLength={20}
          disabled={readOnly || pending}
          placeholder="e.g. TEST12345 (only while testing)"
          value={testCode}
          onChange={(e) => setTestCode(e.target.value.toUpperCase())}
        />
        <span className="small muted" style={{ fontWeight: 500 }}>
          With a code, purchases show under Test events instead of counting. Clear it when done.
        </span>
      </label>
      {error ? (
        <div
          className="cust-hint"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
      {readOnly ? null : (
        <button
          type="button"
          className="btn primary"
          style={{ alignSelf: 'flex-start' }}
          disabled={pending}
          onClick={save}
        >
          <Icon name="check" />
          {pending ? 'Saving…' : 'Save Conversions API'}
        </button>
      )}
    </div>
  );
}
