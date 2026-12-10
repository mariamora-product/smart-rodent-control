import clsx from 'clsx';
import { Tooltip } from '../../ui/Tooltip';
import { useMemo, useState } from 'react';
import { PageHeader } from '../../app/AppShell';
import { STATUS_ORDER, THRESHOLDS } from '../../domain/rules';
import { DISTRICTS, type District, type StationStatus } from '../../domain/types';
import { navigate, useRoute } from '../../lib/router';
import { fmtRelative } from '../../lib/time';
import { useNow, useStationViews, type StationView } from '../../state/selectors';
import { IconArrowDown, IconArrowUp, IconSearch } from '../../ui/icons';
import { BackBar, Button, EmptyState, Input, Meter, Select, SourceTag, STATUS_META, StatusGlyph } from '../../ui/primitives';
import { StationDetail } from './StationDetail';

type SortKey = 'status' | 'id' | 'neighborhood' | 'activity' | 'bait' | 'battery' | 'lastSeen';

export function StationsPage() {
  const { segments } = useRoute();
  const selected = segments[1];
  const all = useStationViews();
  const now = useNow();
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState<'all' | District>('all');
  const [statuses, setStatuses] = useState<Set<StationStatus>>(new Set());
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'status', dir: 1 });

  // Counts follow the search and district, so each chip says how many rows it would show.
  const counts = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const c: Record<StationStatus, number> = { offline: 0, critical: 0, attention: 0, healthy: 0 };
    all.filter((s) => (district === 'all' || s.district === district) && (!needle || `${s.id} ${s.name} ${s.area}`.toLowerCase().includes(needle)))
      .forEach((s) => c[s.status]++);
    return c;
  }, [all, district, q]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const val = (s: StationView): number | string => {
      switch (sort.key) {
        case 'status': return STATUS_ORDER.indexOf(s.status) * 1000 - s.openAlerts.length;
        case 'id': return s.id;
        case 'neighborhood': return `${s.district} ${s.area}`;
        case 'activity': return s.activityIndex / Math.max(1, s.activityBaseline);
        case 'bait': return s.baitPct;
        case 'battery': return s.batteryPct;
        case 'lastSeen': return s.lastSeenAt;
      }
    };
    return all
      .filter((s) => district === 'all' || s.district === district)
      .filter((s) => statuses.size === 0 || statuses.has(s.status))
      .filter((s) => !needle || `${s.id} ${s.name} ${s.area}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        return (x < y ? -1 : x > y ? 1 : a.id.localeCompare(b.id)) * sort.dir;
      });
  }, [all, q, district, statuses, sort]);

  const toggleStatus = (s: StationStatus) =>
    setStatuses((prev) => {
      const n = new Set(prev);
      n.has(s) ? n.delete(s) : n.add(s);
      return n;
    });

  // Fixed table layout with set column widths: filtering changes the rows, never the columns.
  // The details drawer floats over the table, so the table keeps its columns and nothing reflows on click.
  const secondary = '';
  const th = (key: SortKey, label: React.ReactNode, cls = '', help?: { title: string; content: string }) => {
    // Material Design's data-table pattern: the whole header is the button, no background on hover.
    // The sorted column shows its arrow; the others show it faintly on hover or focus.
    const button = (
      <button className={clsx('group inline-flex items-center gap-1 rounded-sm hover:text-ink', sort.key === key && 'text-ink')}
        onClick={() => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : 1 }))}>
        {label}
        {sort.key === key
          ? (sort.dir === 1 ? <IconArrowUp size={14} strokeWidth={2} /> : <IconArrowDown size={14} strokeWidth={2} />)
          : <IconArrowUp size={14} strokeWidth={2} className="text-ink-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />}
      </button>
    );
    return (
      <th scope="col" className={clsx('px-3 py-2 font-medium', cls)} aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        {/* A header that needs explaining carries it as a tooltip on the header itself, with no extra icon. */}
        {help ? <Tooltip interactive title={help.title} content={help.content}>{button}</Tooltip> : button}
      </th>
    );
  };

  return (
    <>
      <PageHeader title="Stations" meta={<span className="inline-flex items-center gap-2">{all.length} stations <SourceTag source="simulated" /></span>} />
      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2.5 sm:px-5">
            <div className="relative w-full sm:max-w-[260px]">
              <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
              <Input aria-label="Search stations" placeholder="Search ID, name, area" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 pl-8 sm:h-8" />
            </div>
            {/* Phones: district and status chips share one row that scrolls sideways, instead of stacking three rows above the list. */}
            <div className="-mx-3 flex w-[calc(100%+24px)] items-center gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-wrap sm:gap-2 sm:overflow-visible sm:px-0">
            <Select aria-label="District" value={district} onChange={(e) => setDistrict(e.target.value as 'all' | District)} className="h-9 w-[150px] shrink-0 sm:h-8 sm:w-[170px]">
            <option value="all">All districts</option>
            {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
            <div className="flex gap-1.5 sm:flex-wrap" role="group" aria-label="Filter by status">
              {STATUS_ORDER.map((s) => (
                <button key={s} aria-pressed={statuses.has(s)} onClick={() => toggleStatus(s)}
                  className={clsx('inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors sm:h-8 touchy:h-11',
                    statuses.has(s) ? 'border-navy bg-[#e8eef6] text-navy ring-1 ring-inset ring-navy' : 'border-line-strong bg-surface text-ink-2 hover:bg-canvas')}>
                  {/* Selected chips keep the glyph in its status colour, so the shape and colour still match the map. */}
                  <StatusGlyph status={s} />
                  {STATUS_META[s].label}
                  <span className={clsx('tabular', statuses.has(s) ? 'text-navy/70' : 'text-ink-3')}>{counts[s]}</span>
                </button>
              ))}
            </div>
            </div>
            <span className="tabular ml-auto hidden text-[12.5px] text-ink-3 sm:inline" aria-live="polite">{rows.length} shown</span>
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
            {rows.length === 0 ? (
              <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/no-results.svg`.replace('//illustrations', '/illustrations')} title="No stations match these filters" body="Try another search, district or status."
                action={<Button onClick={() => { setQ(''); setDistrict('all'); setStatuses(new Set()); }}>Clear filters</Button>} />
            ) : (
              <>
              {/* Phones: one card per station instead of an 8-column table scrolled sideways. */}
              <ul className="divide-y divide-line bg-surface md:hidden" aria-label={`${rows.length} stations`}>
                {rows.map((s) => (
                  <li key={s.id}>
                    <a href={`#/stations/${s.id}`} className="flex items-start gap-3 px-4 py-3 active:bg-canvas">
                      <span className="mt-1"><StatusGlyph status={s.status} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14px] font-medium text-ink">{s.name}</span>
                          <span className={clsx('shrink-0 text-[12px]', s.status === 'offline' ? 'font-medium text-offline' : 'text-ink-3')}>{fmtRelative(s.lastSeenAt, now)}</span>
                        </span>
                        <span className="block truncate text-[12px] text-ink-3"><span className="font-mono">{s.id}</span> · {s.district}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
                          <span className={clsx('font-medium', STATUS_META[s.status].fg)}>{STATUS_META[s.status].label}</span>
                          <span className="tabular">Bait {s.baitPct}%</span>
                          <span className="tabular">Battery {s.batteryPct}%</span>
                          {s.openAlerts.length > 0 && <span className="tabular">{s.openAlerts.length} alert{s.openAlerts.length > 1 ? 's' : ''}{s.openWorkOrders.length > 0 && ` · ${s.openWorkOrders.length} WO`}</span>}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <table className="hidden w-full min-w-[860px] md:table table-fixed border-separate border-spacing-0 whitespace-nowrap text-left text-[13px]">
                <colgroup>
                  <col className="w-[11%]" /><col className="w-[18%]" /><col className="w-[11%]" /><col className="w-[12%]" />
                  <col className="w-[13%]" /><col className="w-[13%]" /><col className="w-[11%]" /><col className="w-[11%]" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-canvas text-[12px] text-ink-3 [&_th]:border-b [&_th]:border-line">
                  <tr>
                    {th('status', 'Status', 'pl-5')}
                    {th('id', 'Station')}
                    {th('neighborhood', 'District', secondary)}
                    {th('activity', 'Activity', '', { title: 'Activity index', content: 'A 0–100 score from the motion sensors. The second number compares it with this station’s usual level over the last 7 days: “2.0×” means twice as busy. Not a count of rats.' })}
                    {th('bait', 'Bait')}
                    {th('battery', 'Battery', secondary)}
                    {th('lastSeen', 'Last check-in', secondary)}
                    <th scope="col" className="px-3 py-2 pr-5 font-medium">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => {
                    const ratio = s.activityIndex / Math.max(1, s.activityBaseline);
                    const active = s.id === selected;
                    return (
                      <tr key={s.id} onClick={() => navigate(active ? '/stations' : `/stations/${s.id}`)} aria-selected={active}
                        className={clsx('cursor-pointer [&_td]:border-b [&_td]:border-line', active ? 'bg-[#eef2f7] shadow-[inset_3px_0_0_var(--color-navy)]' : 'bg-surface hover:bg-canvas')}>
                        <td className="py-2 pl-5 pr-3">
                          <span className={clsx('inline-flex items-center gap-1.5 text-[12.5px] font-medium', STATUS_META[s.status].fg)}>
                            <StatusGlyph status={s.status} />{STATUS_META[s.status].label}
                          </span>
                        </td>
                        <td className="truncate px-3 py-2">
                          <a href={active ? "#/stations" : `#/stations/${s.id}`} className="font-medium text-ink outline-offset-2" onClick={(e) => e.stopPropagation()}>{s.name}</a>
                          <div className="truncate font-mono text-[11.5px] text-ink-3">{s.id}</div>
                        </td>
                        <td className={clsx('px-3 py-2 text-ink-2', secondary)}>{s.district}</td>
                        <td className="tabular px-3 py-2">
                          {s.status === 'offline' ? <span className="text-ink-3">No recent data</span> : (
                            <span className={clsx(ratio >= THRESHOLDS.activityAttentionRatio && s.activityIndex >= THRESHOLDS.activityAttentionMin ? 'font-semibold text-attention' : 'text-ink-2')}>
                              {s.activityIndex} <span className="text-ink-3">· {ratio.toFixed(1)}×</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2"><Meter label="Bait level" value={s.baitPct} warn={THRESHOLDS.baitAttentionPct} crit={THRESHOLDS.baitCriticalPct} /></td>
                        <td className={clsx('px-3 py-2', secondary)}><Meter label="Battery" value={s.batteryPct} warn={THRESHOLDS.batteryAttentionPct} crit={THRESHOLDS.batteryCriticalPct} /></td>
                        <td className={clsx('px-3 py-2', secondary, s.status === 'offline' ? 'font-medium text-offline' : 'text-ink-2')}>{fmtRelative(s.lastSeenAt, now)}</td>
                        <td className="tabular px-3 py-2 pr-5 text-ink-2">
                          {s.openAlerts.length > 0 ? <span>{s.openAlerts.length} alert{s.openAlerts.length > 1 ? 's' : ''}</span> : <span className="text-ink-3">—</span>}
                          {s.openWorkOrders.length > 0 && <span className="text-ink-3"> · {s.openWorkOrders.length} WO</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </>
            )}
          </div>
        </div>
        {selected && (
          <aside aria-label="Station details" className="fixed inset-0 z-40 flex flex-col bg-surface lg:absolute lg:inset-y-0 lg:left-auto lg:right-0 lg:z-20 lg:w-[440px] lg:border-l lg:border-line lg:shadow-[-12px_0_32px_rgba(10,35,66,0.08)]">
            <BackBar label="Stations" onBack={() => navigate('/stations')} />
            <div className="min-h-0 flex-1"><StationDetail stationId={selected} onClose={() => navigate('/stations')} /></div>
          </aside>
        )}
      </div>
    </>
  );
}
