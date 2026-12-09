'use client';

import {
  EMAIL_LIMITS,
  EMAIL_MAX_RECIPIENTS,
  EMAIL_SECURITY,
  EMAIL_SECURITY_LABELS,
  type EmailSecurity,
  type EmailSettingsView,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeEmailPassword,
  saveEmailSettings,
  sendTestEmail,
} from '@/app/admin/(panel)/settings/email/actions';
import { FormErrors } from './feedback';

/** Common mailboxes: fills the server, port and security (the client still types the rest). */
const PRESETS: { label: string; host: string; port: number; security: EmailSecurity }[] = [
  { label: 'Hostinger', host: 'smtp.hostinger.com', port: 465, security: 'ssl' },
  { label: 'Gmail / Google Workspace', host: 'smtp.gmail.com', port: 465, security: 'ssl' },
  { label: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, security: 'ssl' },
];

const DEFAULT_PORT: Record<EmailSecurity, number> = { ssl: 465, starttls: 587 };

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

/** Settings → Email: SMTP mailbox, who receives the emails, which emails go out, test. */
export function EmailSettingsCard({
  initial,
  readOnly,
}: {
  initial: EmailSettingsView;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [host, setHost] = useState(initial.host);
  const [port, setPort] = useState(String(initial.port));
  const [security, setSecurity] = useState<EmailSecurity>(initial.security);
  const [username, setUsername] = useState(initial.username);
  const [password, setPassword] = useState('');
  const [fromEmail, setFromEmail] = useState(initial.fromEmail);
  const [fromName, setFromName] = useState(initial.fromName);
  const [recipients, setRecipients] = useState(initial.recipients.join('\n'));
  const [contactMessages, setContactMessages] = useState(initial.contactMessages);
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const recipientList = recipients
    .split(/[\s,;]+/)
    .map((r) => r.trim())
    .filter(Boolean);

  const act = (
    run: () => Promise<Awaited<ReturnType<typeof saveEmailSettings>>>,
    done: (v: EmailSettingsView) => string,
  ) => {
    setErrors([]);
    setNote(null);
    start(async () => {
      const r = await run();
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setPassword('');
      setNote(done(r.data));
      router.refresh();
    });
  };

  const save = () =>
    act(
      () =>
        saveEmailSettings({
          host,
          port: Number(port) || DEFAULT_PORT[security],
          security,
          username,
          ...(password ? { password } : {}),
          fromEmail: fromEmail || username,
          fromName,
          recipients: recipientList,
          contactMessages,
        }),
      (v) =>
        v.complete
          ? 'Saved. Send a test email to check it works.'
          : 'Saved. Fill in every field to start sending.',
    );

  const status = !view.complete
    ? { text: 'Not set up', cls: 'bg-ink-700 text-slate-400 ring-ink-600' }
    : view.last && !view.last.ok
      ? { text: 'Last email failed', cls: 'bg-red-500/10 text-red-400 ring-red-500/30' }
      : view.contactMessages
        ? { text: 'On', cls: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30' }
        : { text: 'Off', cls: 'bg-ink-700 text-slate-400 ring-ink-600' };

  return (
    <div className="space-y-6">
      <FormErrors errors={errors} />

      <section className="admin-card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-fg">Your mailbox (SMTP)</h2>
            <p className="text-sm text-slate-400">
              The email account that sends the emails, e.g. info@yourshop.com. Find these details in
              your email provider&apos;s settings under &quot;SMTP&quot; or &quot;Email
              clients&quot;.
            </p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${status.cls}`}>
            {status.text}
          </span>
        </div>

        <fieldset disabled={readOnly || pending} className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-400">Quick fill:</span>
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="admin-btn-secondary px-3 py-1.5 text-xs"
                onClick={() => {
                  setHost(p.host);
                  setPort(String(p.port));
                  setSecurity(p.security);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-[2fr_1fr_1.4fr]">
            <div>
              <label htmlFor="em-host" className="admin-label">
                SMTP server
              </label>
              <input
                id="em-host"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                maxLength={EMAIL_LIMITS.host}
                placeholder="smtp.example.com"
                autoComplete="off"
                className="admin-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="em-port" className="admin-label">
                Port
              </label>
              <input
                id="em-port"
                inputMode="numeric"
                value={port}
                onChange={(e) => setPort(e.target.value.replace(/\D/g, '').slice(0, 5))}
                className="admin-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="em-sec" className="admin-label">
                Security
              </label>
              <select
                id="em-sec"
                value={security}
                onChange={(e) => {
                  const next = e.target.value as EmailSecurity;
                  setSecurity(next);
                  setPort(String(DEFAULT_PORT[next]));
                }}
                className="admin-input"
              >
                {EMAIL_SECURITY.map((s) => (
                  <option key={s} value={s}>
                    {EMAIL_SECURITY_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="em-user" className="admin-label">
                Username (usually the full email address)
              </label>
              <input
                id="em-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={EMAIL_LIMITS.username}
                placeholder="info@example.com"
                autoComplete="off"
                className="admin-input"
              />
            </div>
            <div>
              <label htmlFor="em-pass" className="admin-label flex items-center gap-2">
                Password
                {view.passwordHint ? (
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                    Saved {view.passwordHint}
                  </span>
                ) : null}
              </label>
              <input
                id="em-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={EMAIL_LIMITS.password}
                autoComplete="new-password"
                placeholder={view.passwordHint ? 'Leave empty to keep the saved password' : ''}
                className="admin-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                Gmail: use an app password (Google account → Security → App passwords), not your
                normal password.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="em-from" className="admin-label">
                Send from (email address)
              </label>
              <input
                id="em-from"
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder={username || 'info@example.com'}
                className="admin-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                Empty = the username. Most providers only allow your own address here.
              </p>
            </div>
            <div>
              <label htmlFor="em-name" className="admin-label">
                Sender name
              </label>
              <input
                id="em-name"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                maxLength={EMAIL_LIMITS.fromName}
                placeholder="Your store name"
                className="admin-input"
              />
            </div>
          </div>
        </fieldset>
      </section>

      <section className="admin-card space-y-5 p-6">
        <div>
          <h2 className="font-bold text-fg">Who gets the emails</h2>
          <p className="text-sm text-slate-400">
            Up to {EMAIL_MAX_RECIPIENTS} addresses, one per line. They can be any email address
            (Gmail, Yahoo, your own domain).
          </p>
        </div>
        <fieldset disabled={readOnly || pending} className="space-y-5">
          <textarea
            id="em-to"
            aria-label="Recipients"
            rows={3}
            value={recipients}
            onChange={(e) => setRecipients(e.target.value)}
            placeholder={'owner@example.com\nsupport@example.com'}
            className="admin-input max-w-xl font-mono"
          />
          <label className="flex max-w-xl items-center justify-between gap-3 text-sm text-slate-200">
            <span>
              New contact page messages
              <span className="block text-xs text-slate-500">
                Name, phone, email, subject and the message. Replying to the email answers the
                customer when they gave their email address.
              </span>
            </span>
            <input
              type="checkbox"
              checked={contactMessages}
              onChange={(e) => setContactMessages(e.target.checked)}
              className="size-5 accent-blue-600"
            />
          </label>
        </fieldset>
      </section>

      {view.last ? (
        <p
          className={`rounded-lg px-3 py-2 text-sm ring-1 ${
            view.last.ok
              ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/20'
              : 'bg-red-500/10 text-red-300 ring-red-500/20'
          }`}
        >
          {view.last.ok
            ? `Last email sent ${when(view.last.at)}.`
            : `Last email failed ${when(view.last.at)}: ${view.last.error}`}
        </p>
      ) : null}

      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="admin-btn-primary" disabled={pending} onClick={save}>
            {pending ? 'Working…' : 'Save'}
          </button>
          <button
            type="button"
            className="admin-btn-secondary"
            disabled={pending || !view.complete}
            title={view.complete ? undefined : 'Save every field first'}
            onClick={() =>
              act(sendTestEmail, (v) => `Test email sent to ${v.recipients.join(', ')}.`)
            }
          >
            Send test email
          </button>
          {view.passwordHint ? (
            <button
              type="button"
              className="admin-link text-sm"
              disabled={pending}
              onClick={() => {
                if (!confirm('Remove the saved password? Emails stop until you save a new one.'))
                  return;
                act(removeEmailPassword, () => 'Password removed. Emails are off.');
              }}
            >
              Remove password
            </button>
          ) : null}
          {note ? <span className="text-sm text-emerald-400">{note}</span> : null}
        </div>
      ) : null}
      <p className="text-xs text-slate-500">
        Messages are always saved in Content → Messages too, even when an email can&apos;t be sent.
      </p>
    </div>
  );
}
