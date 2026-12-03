'use client';

/**
 * "Your address" box above the address field: the full delivery address (what was typed, the
 * thana and the district). Each word that is new or changed settles into place (it rises out of
 * a soft blur in the shop's red and turns dark); words that stay the same don't move.
 */
export function AddressPreview({ text }: { text: string }) {
  if (!text) return null;
  const words = text.split(/(\s+)/);
  return (
    <div className="ck-address-preview ck-wide">
      <span className="ck-address-label">Your address</span>
      <p className="ck-address-text">
        <span className="ck-sr">{text}</span>
        <span aria-hidden="true">
          {words.map((w, i) =>
            /^\s+$/.test(w) ? (
              w
            ) : (
              // a new key (another word at this place) mounts a new span, which plays the animation
              <span key={`${i}:${w}`} className="ck-address-word">
                {w}
              </span>
            ),
          )}
        </span>
      </p>
    </div>
  );
}
