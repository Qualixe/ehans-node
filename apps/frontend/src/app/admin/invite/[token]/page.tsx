import { DEFAULT_HOME_CONTENT, type StaffInviteInfo } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { ApiError, apiFetch } from '@/lib/api-client';
import { WithStoreSettings } from '@/lib/store-settings';
import { InviteForm } from './invite-form';

export const metadata: Metadata = { title: 'Set your password', robots: { index: false } };

async function Invite({ params }: { params: PageProps<'/admin/invite/[token]'>['params'] }) {
  await connection();
  const { token } = await params;
  let info: StaffInviteInfo | null = null;
  if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
    try {
      info = await apiFetch<StaffInviteInfo>(`/admin/auth/invite/${token}`, { cache: 'no-store' });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    }
  }
  if (!info) {
    return (
      <>
        <h1 className="auth-title">Link expired</h1>
        <p className="auth-subtitle">
          This invite link has expired or was already used. Ask the owner to send a new one, or sign
          in if you already set your password.
        </p>
        <Link
          href="/admin/login"
          className="auth-submit"
          style={{ display: 'grid', placeItems: 'center' }}
        >
          Go to sign in
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="auth-title">Welcome, {info.name.split(' ')[0]}</h1>
      <p className="auth-subtitle">
        Choose a password for <b>{info.email}</b>. You&apos;ll sign in with this email and password.
      </p>
      <InviteForm token={token} email={info.email} />
    </>
  );
}

/** Staff invite link from the email: set your password (same card as the sign-in page). */
export default function InvitePage({ params }: PageProps<'/admin/invite/[token]'>) {
  return (
    <main className="auth-page">
      <div className="auth-bg" aria-hidden="true">
        <img src={DEFAULT_HOME_CONTENT.heroSlides[0]!.desktop} alt="" />
      </div>
      <div className="auth-panel">
        <div>
          <div className="auth-card">
            <WithStoreSettings
              render={(store) => (
                <Link href="/" className="auth-logo" aria-label={`${store.name} home`}>
                  <img src={store.logo} alt={store.name} width={300} height={71} />
                </Link>
              )}
            />
            <Suspense fallback={<p className="auth-subtitle">Checking your link…</p>}>
              <Invite params={params} />
            </Suspense>
          </div>
        </div>
      </div>
    </main>
  );
}
