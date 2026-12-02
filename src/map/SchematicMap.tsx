import { useMemo } from 'react';
import type { StationView } from '../state/selectors';
import type { VmmRecord } from '../data/vmm';
import { fmtDate } from '../lib/time';
import { STATUS_META } from '../ui/primitives';

/**
 * Fallback map surface when the basemap can't load: plots stations with the
 * same shape language as the real map, so selection keeps working.
 */
export function SchematicMap({ stations, records = [], selectedId, onSelect }: {
  stations: StationView[]; records?: VmmRecord[]; selectedId?: string; onSelect: (id: string) => void;
}) {
  const bounds = { minLat: 51.16, maxLat: 51.255, minLng: 4.34, maxLng: 4.485 };
  const W = 1000;
  const k = Math.cos((51.21 * Math.PI) / 180);
  const H = Math.round(((bounds.maxLat - bounds.minLat) / ((bounds.maxLng - bounds.minLng) * k)) * W);
  const px = (lng: number) => ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * W;
  const py = (lat: number) => H - ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * H;

  // District halos + labels give orientation until the real basemap lands.
  const districts = useMemo(() => {
    const g = new Map<string, StationView[]>();
    stations.forEach((s) => g.set(s.district, [...(g.get(s.district) ?? []), s]));
    return [...g.entries()].map(([name, list]) => {
      const lat = list.reduce((a, s) => a + s.lat, 0) / list.length;
      const lng = list.reduce((a, s) => a + s.lng, 0) / list.length;
      const r = Math.min(70, Math.max(40, ...list.map((s) => Math.hypot(px(s.lng) - px(lng), py(s.lat) - py(lat)))) + 14);
      return { name, lat, lng, r };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations]);

  // Draw problem stations last so they sit on top.
  const ordered = useMemo(() => {
    const r = { healthy: 0, attention: 1, offline: 2, critical: 3 } as const;
    // The selected station is drawn last so it sits above its neighbours.
    return [...stations].sort((a, b) => (a.id === selectedId ? 1 : 0) - (b.id === selectedId ? 1 : 0) || r[a.status] - r[b.status]);
  }, [stations, selectedId]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[radial-gradient(ellipse_at_40%_45%,#f3f8f7,#e3ecee_70%)]">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Station positions (schematic)">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="#d3e0e3" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#grid)" />
        {districts.map((d) => (
          <g key={d.name} aria-hidden="true">
            <circle cx={px(d.lng)} cy={py(d.lat)} r={d.r} fill="#087e8b" opacity="0.06" />
            <text x={px(d.lng)} y={py(d.lat) - d.r - 8} textAnchor="middle" fontSize="15" fontWeight="600" letterSpacing="2.5" fill="#0a2342" opacity="0.38">
              {d.name.toUpperCase()}
            </text>
          </g>
        ))}
        {records.map((r) => (
          <rect key={r.id} x={px(r.lng) - 6} y={py(r.lat) - 6} width="12" height="12" rx="1.5" fill="white" stroke="#0a2342" strokeWidth="3"
            transform={`rotate(0 ${px(r.lng)} ${py(r.lat)})`}>
            <title>{`Public record (VMM) · ${r.species} · ${fmtDate(r.date)}`}</title>
          </rect>
        ))}
        {ordered.map((s) => {
          const x = px(s.lng), y = py(s.lat);
          const c = STATUS_META[s.status].hex;
          const sel = s.id === selectedId;
          const r = s.status === 'healthy' ? 7 : 10;
          return (
            <g key={s.id} transform={`translate(${x},${y})`} className="group cursor-pointer outline-none" role="button" tabIndex={0}
              aria-label={`${s.name}, ${STATUS_META[s.status].label}`} aria-pressed={sel}
              onClick={() => onSelect(s.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(s.id))}>
              {/* Selected: white disc with a navy ring around the shape. Keyboard focus gets a round ring, not the browser's square. */}
              {sel && <circle r={r + 6} fill="white" stroke="#0c2340" strokeWidth="2" />}
              <circle r={r + 13} fill="none" stroke="#087e8b" strokeWidth="2.5" strokeDasharray="4 3" className="opacity-0 group-focus-visible:opacity-100" />
              {s.status === 'healthy' && <circle r={r} fill={c} stroke="white" strokeWidth="3" />}
              {s.status === 'attention' && <path d={`M0 ${-r - 1} L${r + 1} ${r - 1} L${-r - 1} ${r - 1}Z`} fill={c} stroke="white" strokeWidth="3" strokeLinejoin="round" />}
              {s.status === 'critical' && <path d={`M0 ${-r - 1} L${r + 1} 0 L0 ${r + 1} L${-r - 1} 0Z`} fill={c} stroke="white" strokeWidth="3" strokeLinejoin="round" />}
              {s.status === 'offline' && (<><circle r={r - 1} fill="white" stroke={c} strokeWidth="4" /><path d={`M${-r * 0.55} ${r * 0.55} L${r * 0.55} ${-r * 0.55}`} stroke={c} strokeWidth="4" /></>)}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
