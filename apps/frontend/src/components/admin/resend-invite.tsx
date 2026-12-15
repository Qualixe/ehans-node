'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { type InviteOutcome, resendInvite } from '@/app/admin/(panel)/staff/actions';
import { InviteLink } from './invite-link';

/** Staff list: "Resend invite" for someone who hasn't set their password yet. */
export function ResendInvite({ id, expired }: { id: string; expired: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<InviteOutcome | null>(null);
  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        disabled={pending}
        className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-ink-600 hover:bg-ink-700"
        title="Send a new link (the old one stops working)"
        onClick={() =>
          start(async () => {
            const r = await resendInvite(id);
            setResult(r);
            if (r.ok) router.refresh();
          })
        }
      >
        {pending ? 'Sending…' : expired ? 'Send new invite' : 'Resend invite'}
      </button>
      {result ? (
        result.ok ? (
          result.emailed ? (
            <p className="text-xs text-emerald-400">Sent to {result.email}</p>
          ) : (
            <div className="w-80 space-y-1 text-left">
              <p className="text-xs text-amber-400">
                {result.error ?? 'Not emailed.'} Send them this link yourself:
              </p>
              <InviteLink link={result.link} />
            </div>
          )
        ) : (
          <p className="text-xs text-red-400">{result.error}</p>
        )
      ) : null}
    </div>
  );
}
