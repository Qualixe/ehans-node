'use client';

import type { InboxSettingsView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import { saveInboxSettings, testInbox } from '@/app/admin/(panel)/inbox/actions';
import { FormErrors } from '../feedback';

function SavedHint({ hint }: { hint: string | null }) {
  return hint ? (
    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
      Saved {hint}
    </span>
  ) : null;
}

function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <p className="admin-label">{label}</p>
      <div className="flex gap-2">
        <input
          readOnly
          value={value}
          className="admin-input font-mono text-xs"
          onFocus={(e) => e.target.select()}
        />
        <button
          type="button"
          className="admin-btn-secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(value).then(() => {
              setDone(true);
              window.setTimeout(() => setDone(false), 1500);
            });
          }}
        >
          {done ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

function Card({
  title,
  intro,
  children,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="admin-card space-y-4 p-6">
      <div>
        <h2 className="font-bold text-fg">{title}</h2>
        <p className="text-sm text-slate-400">{intro}</p>
      </div>
      {children}
    </section>
  );
}

const secret = (hint: string | null) => ({
  type: 'password' as const,
  autoComplete: 'off',
  className: 'admin-input font-mono',
  placeholder: hint ? 'Leave empty to keep the saved value' : '',
});

/** Settings → Inbox: the Meta app, Messenger / Instagram (one Page token) and WhatsApp. */
export function InboxSettingsForm({
  initial,
  webhookUrl,
  readOnly,
}: {
  initial: InboxSettingsView;
  webhookUrl: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [appSecret, setAppSecret] = useState('');
  const [mOn, setMOn] = useState(initial.messenger.enabled);
  const [pageId, setPageId] = useState(initial.messenger.pageId);
  const [pageToken, setPageToken] = useState('');
  const [iOn, setIOn] = useState(initial.instagram.enabled);
  const [accountId, setAccountId] = useState(initial.instagram.accountId);
  const [wOn, setWOn] = useState(initial.whatsapp.enabled);
  const [phoneNumberId, setPhoneNumberId] = useState(initial.whatsapp.phoneNumberId);
  const [waToken, setWaToken] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () => {
    setErrors([]);
    setNote(null);
    start(async () => {
      const r = await saveInboxSettings({
        appSecret,
        messenger: { enabled: mOn, pageId, pageToken },
        instagram: { enabled: iOn, accountId },
        whatsapp: { enabled: wOn, phoneNumberId, token: waToken },
      });
      if (!r.ok) return setErrors([r.error]);
      setView(r.data);
      setAppSecret('');
      setPageToken('');
      setWaToken('');
      setNote({ ok: true, text: 'Saved.' });
      router.refresh();
    });
  };

  const toggle = (checked: boolean, set: (v: boolean) => void, label: string) => (
    <label className="flex items-center gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => set(e.target.checked)}
        className="size-4 accent-blue-600"
      />
      <span className="text-sm text-slate-200">{label}</span>
    </label>
  );

  return (
    <div className="space-y-6">
      <FormErrors errors={errors} />
      <Card
        title="1. Meta app and webhook"
        intro={
          <>
            In your Meta app (developers.facebook.com → your app → Webhooks), add this callback URL
            and verify token, and subscribe to <b>messages</b> (Page, Instagram and WhatsApp). Paste
            the app secret (App settings → Basic) so every message Meta sends can be checked.
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Copy label="Callback URL" value={webhookUrl} />
          <Copy label="Verify token" value={view.verifyToken} />
        </div>
        <fieldset disabled={readOnly || pending}>
          <label htmlFor="app-secret" className="admin-label flex items-center gap-2">
            App secret <SavedHint hint={view.appSecretHint} />
          </label>
          <input
            id="app-secret"
            maxLength={200}
            {...secret(view.appSecretHint)}
            value={appSecret}
            onChange={(e) => setAppSecret(e.target.value)}
          />
        </fieldset>
      </Card>

      <Card
        title="2. Facebook Page (Messenger) and Instagram"
        intro="One Page access token (with pages_messaging and, for Instagram, instagram_manage_messages) answers both. The Instagram professional account must be linked to the Page."
      >
        <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="page-id" className="admin-label">
              Page ID
            </label>
            <input
              id="page-id"
              maxLength={40}
              value={pageId}
              onChange={(e) => setPageId(e.target.value)}
              className="admin-input font-mono"
            />
          </div>
          <div>
            <label htmlFor="page-token" className="admin-label flex items-center gap-2">
              Page access token <SavedHint hint={view.messenger.pageTokenHint} />
            </label>
            <input
              id="page-token"
              maxLength={1000}
              {...secret(view.messenger.pageTokenHint)}
              value={pageToken}
              onChange={(e) => setPageToken(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ig-id" className="admin-label">
              Instagram account ID
            </label>
            <input
              id="ig-id"
              maxLength={40}
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="admin-input font-mono"
            />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            {toggle(mOn, setMOn, 'Messenger messages in the Inbox')}
            {toggle(iOn, setIOn, 'Instagram messages in the Inbox')}
          </div>
        </fieldset>
      </Card>

      <Card
        title="3. WhatsApp (Cloud API)"
        intro="From the WhatsApp section of your Meta app: the phone number ID and a permanent access token (a system user token with whatsapp_business_messaging)."
      >
        <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wa-id" className="admin-label">
              Phone number ID
            </label>
            <input
              id="wa-id"
              maxLength={40}
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              className="admin-input font-mono"
            />
          </div>
          <div>
            <label htmlFor="wa-token" className="admin-label flex items-center gap-2">
              Access token <SavedHint hint={view.whatsapp.tokenHint} />
            </label>
            <input
              id="wa-token"
              maxLength={1000}
              {...secret(view.whatsapp.tokenHint)}
              value={waToken}
              onChange={(e) => setWaToken(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            {toggle(wOn, setWOn, 'WhatsApp messages in the Inbox')}
          </div>
        </fieldset>
      </Card>

      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="admin-btn-primary" disabled={pending} onClick={save}>
            {pending ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="admin-btn-secondary"
            disabled={pending}
            onClick={() => {
              setNote(null);
              start(async () => {
                const r = await testInbox();
                setNote(r.ok ? { ok: true, text: r.data.message } : { ok: false, text: r.error });
              });
            }}
          >
            Test connection
          </button>
          {note ? (
            <span className={`text-sm ${note.ok ? 'text-emerald-400' : 'text-red-400'}`}>
              {note.text}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
