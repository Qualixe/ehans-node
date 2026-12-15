'use client';

import { useState } from 'react';

/** A staff invite link to pass on by hand, with Copy. */
export function InviteLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={link}
        aria-label="Invite link"
        onFocus={(e) => e.target.select()}
        className="admin-input font-mono text-xs"
      />
      <button
        type="button"
        className="admin-btn-secondary shrink-0 text-xs"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
