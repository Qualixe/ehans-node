/**
 * The client demo's cartoon faces (faceSVG): a person without a profile photo gets one drawn
 * from their name, so the same person always looks the same. Hair styles are the demo's
 * neutral ones (no beard or hijab is guessed from a name).
 */
const SKIN = ['#C98F66', '#B57B53', '#C8916B', '#A86F4A', '#BD845C', '#D9A27A'];
const HAIR = ['#2B2220', '#1E1A18', '#191514', '#2A211D', '#4A3426'];
const SHIRT = ['#E5484D', '#2F6DB0', '#6A55B5', '#13A39A', '#D98A1F', '#22865A', '#C23B6B'];
const STYLES = ['short', 'quiff', 'side'] as const;

const hash = (s: string) =>
  [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

export function faceFor(seed: string) {
  const h = hash(seed.trim().toLowerCase() || '?');
  const pick = <T,>(list: readonly T[], shift: number) => list[(h >>> shift) % list.length]!;
  return {
    skin: pick(SKIN, 0),
    hair: pick(HAIR, 3),
    shirt: pick(SHIRT, 6),
    style: pick(STYLES, 9),
    glasses: (h >>> 12) % 4 === 0,
  };
}

export function CartoonFace({ seed }: { seed: string }) {
  const f = faceFor(seed);
  const hair =
    f.style === 'quiff' ? (
      <>
        <path d="M19 28c0-10 6-15 13-15 8 0 14 5 13 15-3-5-8-7-13-7-5 0-10 2-13 7z" fill={f.hair} />
        <path d="M26 14c4-4 12-4 15 1" stroke={f.hair} strokeWidth="4" fill="none" />
      </>
    ) : f.style === 'side' ? (
      <path d="M19 29c-1-10 6-16 14-16 7 0 13 5 12 15-6-6-17-8-26 1z" fill={f.hair} />
    ) : (
      <path d="M19 28c0-9 6-14 13-14s13 5 13 14c-3-4-8-6-13-6s-10 2-13 6z" fill={f.hair} />
    );
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" fill="#fff" />
      <rect width="64" height="64" fill={f.shirt} opacity=".14" />
      <path d="M10 64c2-12 11-17 22-17s20 5 22 17z" fill={f.shirt} />
      <rect x="28" y="40" width="8" height="8" rx="3" fill={f.skin} />
      <ellipse cx="32" cy="31" rx="12" ry="13" fill={f.skin} />
      {hair}
      <circle cx="27.5" cy="31" r="1.4" fill="#2b1d16" />
      <circle cx="36.5" cy="31" r="1.4" fill="#2b1d16" />
      <path
        d="M28.5 37c2 1.6 5 1.6 7 0"
        stroke="#7a3f2a"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      {f.glasses ? (
        <g fill="none" stroke="#2b2b2b" strokeWidth="1.4">
          <circle cx="27.5" cy="31" r="3.6" />
          <circle cx="36.5" cy="31" r="3.6" />
          <path d="M31 31h2" />
        </g>
      ) : null}
    </svg>
  );
}

/** Round avatar: the profile photo when there is one, else the cartoon face (demo .avatar.face). */
export function FaceAvatar({
  name,
  src,
  size = 32,
  title,
}: {
  name: string;
  src?: string | null;
  size?: number;
  title?: string;
}) {
  return (
    <span
      className="avatar face"
      style={{
        width: size,
        height: size,
        flex: 'none',
        display: 'inline-block',
        overflow: 'hidden',
        padding: 0,
        borderRadius: '50%',
      }}
      title={title}
      aria-hidden="true"
    >
      {src ? (
        <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <CartoonFace seed={name} />
      )}
    </span>
  );
}
