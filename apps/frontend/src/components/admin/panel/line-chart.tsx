'use client';

import { type MouseEvent, useRef, useState } from 'react';

/** "12.5k", "3L" (demo shortN) for chart axes. */
export const shortN = (v: number) => {
  const a = Math.abs(v);
  const s =
    a >= 100_000
      ? `${(a / 100_000).toFixed(a >= 1_000_000 ? 0 : 1).replace(/\.0$/, '')}L`
      : a >= 1000
        ? `${(a / 1000).toFixed(a >= 10_000 ? 0 : 1).replace(/\.0$/, '')}k`
        : String(Math.round(a));
  return (v < 0 ? '−' : '') + s;
};

/** Smooth path through points (demo smoothPath), y kept between lo and hi. */
export function smoothPath(pts: [number, number][], lo: number, hi: number): string {
  if (pts.length < 2) return pts.length ? `M${pts[0]![0]},${pts[0]![1]}` : '';
  const cl = (v: number) => Math.max(lo, Math.min(hi, v));
  let d = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${cl(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${cl(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export interface LineSeries {
  name: string;
  vals: number[];
  color: string;
  dash?: boolean;
}

export function LineLegend({ series }: { series: Pick<LineSeries, 'name' | 'color' | 'dash'>[] }) {
  return (
    <span className="lc-leg">
      {series.map((s) => (
        <span key={s.name}>
          <i style={{ '--c': s.color } as React.CSSProperties} className={s.dash ? 'dash' : ''}></i>
          {s.name}
        </span>
      ))}
    </span>
  );
}

/** The demo's smooth line chart with a hover band, dots and tooltip. */
export function LineChart({
  labels,
  tips,
  series,
  W = 720,
  H = 240,
  fmt,
  every,
  label,
}: {
  labels: string[];
  tips?: string[];
  series: LineSeries[];
  W?: number;
  H?: number;
  fmt: (v: number) => string;
  every?: number;
  label: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pl = 44;
  const pr = 12;
  const pt = 18;
  const pb = 28;
  const n = labels.length;
  const all = series.flatMap((s) => s.vals);
  const mxv = Math.max(1, ...all);
  const mnv = Math.min(0, ...all);
  const rough = (mxv - mnv) / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rough || 1)));
  const stp = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= rough) ?? rough;
  const lo = Math.floor(mnv / stp) * stp;
  const hi = Math.ceil(mxv / stp) * stp || stp;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += stp) ticks.push(t);
  const x = (i: number) => (n === 1 ? (pl + W - pr) / 2 : pl + (i * (W - pl - pr)) / (n - 1));
  const y = (v: number) => pt + ((hi - v) / (hi - lo || 1)) * (H - pt - pb);
  const ev = every ?? Math.max(1, Math.ceil(n / 8));
  const bw = Math.max(18, Math.min(60, ((W - pl - pr) / Math.max(1, n - 1)) * 0.7));

  const move = (e: MouseEvent) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !n) return;
    const px = ((e.clientX - r.left) * W) / r.width;
    let best = 0;
    let dist = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(x(i) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    setHover(best);
  };

  const i = hover;
  const top = i === null ? 0 : Math.min(...series.map((s) => y(s.vals[i] ?? 0)));
  const lp = i === null ? 0 : (x(i) / W) * 100;

  return (
    <div
      className={`lc${i !== null ? ' on' : ''}`}
      onMouseMove={move}
      onMouseLeave={() => setHover(null)}
    >
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pl}
              x2={W - pr}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--line)"
              strokeDasharray={t ? '3 5' : undefined}
            />
            <text x={pl - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
              {shortN(t)}
            </text>
          </g>
        ))}
        <rect
          className="lc-band"
          x={i === null ? 0 : x(i) - bw / 2}
          y={pt - 6}
          width={bw}
          height={H - pt - pb + 6}
          rx="8"
        />
        {series.map((s) => (
          <path
            key={s.name}
            d={smoothPath(
              s.vals.map((v, k) => [x(k), y(v)]),
              pt - 4,
              H - pb,
            )}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dash ? 2 : 2.6}
            strokeDasharray={s.dash ? '6 6' : undefined}
            opacity={s.dash ? 0.6 : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {labels.map((l, k) =>
          (k % ev === 0 && (n - 1 - k >= ev * 0.6 || k === n - 1)) || k === n - 1 ? (
            <text
              key={k}
              x={x(k)}
              y={H - 8}
              textAnchor={n > 1 && k === n - 1 && x(k) > W - pr - 20 ? 'end' : 'middle'}
              fontSize="11"
              fill="var(--muted)"
            >
              {l}
            </text>
          ) : null,
        )}
        {series.map((s, k) => (
          <circle
            key={k}
            className="lc-dot"
            r="5"
            cx={i === null ? 0 : x(i)}
            cy={i === null ? 0 : y(s.vals[i] ?? 0)}
            fill="var(--surface)"
            stroke={s.color}
            strokeWidth="2.5"
          />
        ))}
      </svg>
      <div
        className="lc-tip"
        style={{
          left: `${lp}%`,
          top: `${(top / H) * 100}%`,
          transform: `translate(${lp > 85 ? '-92%' : lp < 15 ? '-8%' : '-50%'}, calc(-100% - 14px))`,
        }}
      >
        {i !== null ? (
          <>
            <small>{(tips ?? labels)[i]}</small>
            {series.map((s) => (
              <div key={s.name}>
                <i style={{ background: s.color }}></i>
                <b className="num">{fmt(s.vals[i] ?? 0)}</b>
                {series.length > 1 ? <span>{s.name}</span> : null}
              </div>
            ))}
          </>
        ) : null}
      </div>
    </div>
  );
}
