'use client';

import { Icon } from '../demo-icon';
import { useCopy } from '../panel/panel-ui';

/** Demo "Copy" button (needs a ToastProvider above it). */
export function CopyButton({ text }: { text: string }) {
  const copy = useCopy();
  return (
    <button type="button" className="btn sm" onClick={() => copy(text)}>
      <Icon name="copy" />
      Copy
    </button>
  );
}
