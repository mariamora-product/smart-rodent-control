import { useMemo, useRef, useState } from 'react';
import { fmtDateTime, fmtWeekday } from '../lib/time';

export interface Series {
  key: string;
  label: string;
  color: string;
  values: number[];
  area?: boolean;
  dashed?: boolean;
  unit?: string;
}

/**
 * Lightweight responsive SVG line chart with crosshair tooltip.
 * Deliberately simple: one shared time axis, fixed 0–max domain, day ticks.
 */
export function LineChart({
  times, series, height = 120, max = 100, thresholds = [], ariaLabel,
}: {
  times: string[]; series: Series[]; height?: number; max?: number;
  thresholds?: { value: number; label: string; color: string }[]; ariaLabel: string;
}) {
  const W = 400;
  const pad = { l: 26, r: 6, t: 8, b: 18 };
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const n = times.length;
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.t + ih - (Math.min(v, max) / max) * ih;
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const dayTicks = useMemo(() => {
    const out: number[] = [];
    let last = '';
    times.forEach((t, i) => {
      const d = fmtWeekday(t);
      if (d !== last) { if (i > 0) out.push(i); last = d; }
    });
    return out;
  }, [times]);

  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');

  const onMove = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const last = n - 1;
  const summary = series.map((s) => `${s.label} latest ${s.values[last]}${s.unit ?? ''}`).join(', ');

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${height}`}
        className="block h-auto w-full touch-none select-none"
        role="img"
        aria-label={`${ariaLabel}. ${summary}.`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-line)" strokeWidth="1" />
            <text x={pad.l - 6} y={y(max * f) + 3.5} textAnchor="end" fontSize="10" fill="var(--color-ink-4)" className="tabular">
              {Math.round(max * f)}
            </text>
          </g>
        ))}
        {dayTicks.map((i) => (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={pad.t} y2={pad.t + ih} stroke="var(--color-line)" strokeDasharray="2 3" />
            <text x={x(i) + 3} y={height - 6} fontSize="10" fill="var(--color-ink-4)">{fmtWeekday(times[i])}</text>
          </g>
        ))}
        {thresholds.map((t) => (
          <g key={t.label}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t.value)} y2={y(t.value)} stroke={t.color} strokeDasharray="4 3" strokeWidth="1" opacity="0.7" />
            <text x={W - pad.r - 2} y={y(t.value) - 3} textAnchor="end" fontSize="9.5" fill={t.color}>{t.label}</text>
          </g>
        ))}
        {series.map((s) => (
          <g key={s.key}>
            {s.area && (
              <path d={`${path(s.values)}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={s.color} opacity="0.1" />
            )}
            <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={1.6} strokeDasharray={s.dashed ? '4 3' : undefined} strokeLinejoin="round" />
            <circle cx={x(last)} cy={y(s.values[last])} r="2.8" fill={s.color} />
          </g>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--color-ink-3)" strokeWidth="1" />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(s.values[hover])} r="3.2" fill="white" stroke={s.color} strokeWidth="1.6" />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-md bg-navy px-2 py-1.5 text-[11.5px] text-white shadow-[var(--shadow-pop)]"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? '-105%' : '5%'})` }}
        >
          <div className="mb-0.5 text-white/70">{fmtDateTime(times[hover])}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="size-1.5 rounded-full" style={{ background: s.color }} />
              {s.label} <span className="tabular font-semibold">{s.values[hover]}{s.unit ?? ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
