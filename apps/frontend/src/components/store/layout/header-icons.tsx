/** Line icons of the client's demo header (24 × 24, stroke = currentColor). */

function Svg({ children, width = 1.8 }: { children: React.ReactNode; width?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const DhMenuIcon = () => (
  <Svg width={2}>
    <path d="M3 6h18M3 12h18M3 18h18" />
  </Svg>
);
export const DhSearchIcon = () => (
  <Svg width={2}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);
export const DhUserIcon = () => (
  <Svg>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
  </Svg>
);
export const DhCartIcon = () => (
  <Svg>
    <circle cx="9" cy="20" r="1.4" />
    <circle cx="18" cy="20" r="1.4" />
    <path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.5L21 8H6" />
  </Svg>
);
export const DhDownIcon = () => (
  <Svg width={2.5}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);
export const DhPhoneIcon = () => (
  <Svg width={2}>
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
  </Svg>
);

/** +8801841650668 → 01841-650668 (Bangladesh mobile numbers; anything else as saved). */
export function hotlineText(phone: string): string {
  const local = phone.replace(/[\s-]/g, '').replace(/^\+?88/, '');
  return /^01\d{9}$/.test(local) ? `${local.slice(0, 5)}-${local.slice(5)}` : phone;
}
