import clsx from 'clsx';
import { useMemo } from 'react';
import { operationsMetrics } from '../../domain/operations';
import { OPERATORS } from '../../domain/seed';
import { PageHeader } from '../../app/AppShell';
import { ALERT_LABEL } from '../../domain/labels';
import { isOpenWorkOrder } from '../../domain/rules';
import { DISTRICTS, type AlertType } from '../../domain/types';
import { useVmm } from '../../data/vmm';
import { fmtDate } from '../../lib/time';
import { useOps } from '../../state/ops';
import { useStationViews } from '../../state/selectors';
import { IconDroplet } from '../../ui/icons';
import { Button, Card, EmptyState, SectionTitle, SourceTag, STATUS_META, WO_STATUS_META } from '../../ui/primitives';
import { STATUS_ORDER } from '../../domain/rules';

export function AnalyticsPage() {
  const vmm = useVmm();
  return (
    <>
      <PageHeader title="Analytics" meta="Public records and the SRC sensor network" />
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-5 py-6">
          <section className="flex flex-col gap-4">
            <SectionHeading title="Public rat-control records" source="official"
              body="Records from Flanders Environment Agency trappers. They show where trappers looked and acted, not how many rats live in an area." />
            {vmm.state === 'loading' && <Card className="h-48 animate-pulse bg-sunken" aria-busy="true" />}
            {vmm.state === 'error' && (
              <Card><EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/no-signal.svg`.replace('//illustrations', '/illustrations')} title="Couldn't load the public dataset" body={vmm.error} action={<Button onClick={vmm.retry}>Retry</Button>} /></Card>
            )}
            {vmm.state === 'ready' && <PublicRecords data={vmm.data} />}
          </section>
          <section className="flex flex-col gap-4">
            <SectionHeading title="SRC sensor network" source="simulated"
              body="Live telemetry and field operations from the smart bait stations. Measured differently from the public records above." />
            <NetworkSummary />
          </section>
          <section className="flex flex-col gap-4">
            <SectionHeading title="Field operations, last 14 days" source="simulated"
              body="How the team turns alerts into finished work. Computed from completed work orders in this demo." />
            <Operations />
          </section>
        </div>
      </div>
    </>
  );
}

function SectionHeading({ title, body, source }: { title: string; body: string; source: 'official' | 'simulated' }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
        <p className="mt-0.5 max-w-[640px] text-[13px] text-ink-3">{body}</p>
      </div>
      <SourceTag source={source} />
    </div>
  );
}

function PublicRecords({ data }: { data: import('../../data/vmm').VmmData }) {
  const f = data.flanders;
  const years = Object.entries(f.byYear);
  const lastYear = years.at(-1)?.[0];
  const ant = data.antwerp;
  return (
    <>
      {/* The insight: the data gap */}
      <Card className="overflow-hidden">
        <div className="grid gap-px bg-line md:grid-cols-[1.3fr_1fr_1fr_1fr]">
          <div className="bg-brand-strong p-5 text-white">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-mint">The data gap</p>
            <p className="mt-2 text-[15px] leading-snug">
              Antwerp has <strong className="text-mint">{ant.length}</strong> public brown-rat records in {yearsSpan(ant)}, for a city of more than half a million people.
              Public records say little about rat activity at street level; use the sensor data below for that.
            </p>
          </div>
          <Stat label="Antwerp rat records" value={ant.length} foot={`${ant[0] ? fmtDate(ant[0].date) : '—'} – ${ant.at(-1) ? fmtDate(ant.at(-1)!.date) : '—'}`} />
          <Stat label="Flanders rat records" value={f.ratRecords.toLocaleString('en-GB')} foot={`${f.municipalitiesWithRecords} municipalities`} />
          <Stat label="Antwerp's rank" value={f.antwerpRank ? `#${f.antwerpRank}` : '—'} foot={`of ${f.municipalitiesWithRecords} by record count`} />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Both cards stretch to the same height; the column chart grows so its baseline and caption
            line up with the list on the right. */}
        <Card className="flex flex-col p-5">
          <SectionTitle action={<SourceTag source="official" />}>Flanders · records per year</SectionTitle>
          <BarColumns source="official"
            data={years.map(([y, v]) => ({ label: y, value: v, note: y === lastYear ? 'partial' : undefined }))}
            ariaLabel="Brown rat records in Flanders per year"
          />
          <p className="mt-3 text-[12px] text-ink-3">
            {lastYear} is partial (data to {fmtDate(data.meta.flandersLastDate)}). Year-to-year changes mostly reflect trapping effort and reporting, not population.
          </p>
        </Card>
        <Card className="flex flex-col p-5">
          <SectionTitle action={<SourceTag source="official" />}>Flanders · top municipalities</SectionTitle>
          <BarRows source="official" data={f.topMunicipalities.map(([m, v]) => ({ label: m, value: v }))} ariaLabel="Municipalities with most brown rat records" />
          <p className="mt-auto pt-3 text-[12px] text-ink-3">Coastal and canal municipalities lead because VMM prospects watercourses. Not a ranking of infestation.</p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-5 pt-4">
          <SectionTitle>Antwerp · public rat records</SectionTitle>
          <span className="text-[12px] text-ink-3">{ant.length} records · shown on the Overview map</span>
        </div>
        <p className="px-5 text-[12.5px] text-ink-3">
          Every public rat-control record inside the City of Antwerp, newest first. Each row is one record: when, how the rat was found, near which watercourse, and how many were counted.
        </p>
        <AntwerpRecords records={ant} />
        <p className="px-5 py-3 text-[12px] text-ink-3">
          Source: {data.meta.dataset}, {data.meta.publisher}, archive v{data.meta.archiveVersion} ({licenseName(data.meta.license)}). <a className="font-medium text-brand underline-offset-2 hover:underline" href={data.meta.doi} target="_blank" rel="noreferrer">DOI</a>
        </p>
      </Card>
    </>
  );
}

function NetworkSummary() {
  const views = useStationViews();
  const alerts = useOps((s) => s.alerts);
  const wos = useOps((s) => s.workOrders);
  const byDistrict = useMemo(() => DISTRICTS.map((d) => {
    const st = views.filter((v) => v.district === d && v.status !== 'offline');
    const avg = st.length ? Math.round(st.reduce((a, v) => a + v.activityIndex, 0) / st.length) : 0;
    return { label: d, value: avg, stations: views.filter((v) => v.district === d).length };
  }), [views]);
  const alertTypes = useMemo(() => {
    const c = {} as Record<AlertType, number>;
    alerts.forEach((a) => { c[a.type] = (c[a.type] ?? 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ label: ALERT_LABEL[k as AlertType], value: v }));
  }, [alerts]);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="p-5">
        <SectionTitle>Station status</SectionTitle>
        <ul className="mt-3 flex flex-col gap-2">
          {STATUS_ORDER.map((s) => {
            const n = views.filter((v) => v.status === s).length;
            return (
              <li key={s} className="flex items-center gap-3 text-[13px]">
                <span className="w-20 text-ink-2">{STATUS_META[s].label}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-sunken"><span className="block h-full rounded-full" style={{ width: `${(n / views.length) * 100}%`, background: STATUS_META[s].hex }} /></span>
                <span className="tabular w-8 text-right font-medium">{n}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-[12px] text-ink-3">Work orders: {Object.entries(WO_STATUS_META).map(([k, m]) => `${wos.filter((w) => w.status === k).length} ${m.label.toLowerCase()}`).join(' · ')}. {wos.filter(isOpenWorkOrder).length} open.</p>
      </Card>
      <Card className="p-5">
        <SectionTitle>Alerts raised, by type</SectionTitle>
        <BarRows data={alertTypes} ariaLabel="Alerts by type" />
        <p className="mt-3 text-[12px] text-ink-3">All alerts since seed, including resolved ones.</p>
      </Card>
      <Card className="p-5">
        <SectionTitle>Mean activity index, by district</SectionTitle>
        <BarRows data={byDistrict.map((d) => ({ label: d.label, value: d.value, note: `${d.stations} st.` }))} ariaLabel="Mean activity index by district" />
        <p className="mt-3 text-[12px] text-ink-3">0–100 index from motion sensors; offline stations excluded. Not a count of rats.</p>
      </Card>
    </div>
  );
}

function Operations() {
  const alerts = useOps((s) => s.alerts);
  const wos = useOps((s) => s.workOrders);
  const m = useMemo(() => operationsMetrics(wos, alerts, OPERATORS, Date.now()), [wos, alerts]);
  const p = (v: number | null) => (v === null ? '–' : `${v}%`);
  const n = (v: number | null, unit: string) => (v === null ? '–' : `${Math.round(v)} ${unit}`);
  const dur = (min: number | null) => (min === null ? '–' : min < 120 ? `${Math.round(min)} min` : `${Math.round(min / 60)} h`);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card className="grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-3">
        <Stat label="Completed" value={m.completed} foot="work orders closed" />
        <Stat label="On time" value={p(m.onTimePct)} foot="finished before the due date" />
        <Stat label="With field evidence" value={p(m.withEvidencePct)} foot="checklist done on site" />
        <Stat label="Time on site" value={n(m.medianOnSiteMin, 'min')} foot="median, start to finish" />
        <Stat label="Created to started" value={n(m.medianToStartH, 'h')} foot="median wait before a visit" />
        <Stat label="Alert to work order" value={m.alertToOrder.n ? dur(m.alertToOrder.medianMin) : 'Not yet'}
          foot={m.alertToOrder.n ? `median, ${m.alertToOrder.n} dispatched` : 'appears once alerts are dispatched'} />
      </Card>
      <Card className="p-5">
        <SectionTitle>By operator</SectionTitle>
        <table className="mt-3 w-full text-[13px]">
          <thead><tr className="text-left text-[11.5px] text-ink-3"><th className="pb-1.5 font-medium">Operator</th><th className="pb-1.5 text-right font-medium">Completed</th><th className="pb-1.5 text-right font-medium">On time</th></tr></thead>
          <tbody>
            {m.byOperator.map((r) => (
              <tr key={r.op.id} className="border-t border-line">
                <td className="py-2">{r.op.name}</td>
                <td className="tabular py-2 text-right">{r.completed}</td>
                <td className="tabular py-2 text-right">{p(r.onTimePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function Stat({ label, value, foot }: { label: string; value: React.ReactNode; foot: string }) {
  return (
    <div className="bg-surface p-5">
      <p className="text-[12.5px] font-medium text-ink-2">{label}</p>
      <p className="tabular mt-1 text-[26px] font-semibold tracking-[-0.02em]">{value}</p>
      <p className="text-[12px] text-ink-3">{foot}</p>
    </div>
  );
}

// Chart marks take their source's colour, like the source tags: teal = SRC sensors, navy tint = VMM open data.
// Palette colours only, solid: teal for SRC data, a soft navy tint for VMM (the VMM tag's blue family, calmer than
// solid navy over a whole chart). Partial periods are marked by stripes, not by fading the colour.
const MARK = { simulated: { solid: 'bg-brand', soft: 'bg-brand' }, official: { solid: 'bg-[#6f89b2]', soft: 'bg-[#6f89b2]' } } as const;

function BarColumns({ data, ariaLabel, source = 'simulated' }: { data: { label: string; value: number; note?: string }[]; ariaLabel: string; source?: keyof typeof MARK }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure className="mt-4 flex flex-1 flex-col" aria-label={ariaLabel}>
      <div className="flex min-h-40 flex-1 items-end gap-1.5">
        {data.map((d) => (
          <div key={d.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="tabular text-[11px] text-ink-3 opacity-0 transition-opacity group-hover:opacity-100">{d.value}</span>
            <div className={`w-full rounded-t ${d.note ? `${MARK[source].soft} [background-image:repeating-linear-gradient(135deg,transparent_0_3px,rgb(255_255_255/0.5)_3px_5px)]` : MARK[source].solid}`}
              style={{ height: `${(d.value / max) * 100}%` }} title={`${d.label}: ${d.value}${d.note ? ` (${d.note})` : ''}`} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">{data.map((d) => <span key={d.label} className="tabular flex-1 text-center text-[11px] text-ink-3">{d.label.slice(2)}</span>)}</div>
      <table className="sr-only"><tbody>{data.map((d) => <tr key={d.label}><th>{d.label}</th><td>{d.value}</td></tr>)}</tbody></table>
    </figure>
  );
}

function BarRows({ data, ariaLabel, source = 'simulated' }: { data: { label: string; value: number; note?: string }[]; ariaLabel: string; source?: keyof typeof MARK }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="mt-3 flex flex-col gap-1.5" aria-label={ariaLabel}>
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-[13px]">
          <span className="truncate text-ink-2" title={d.label}>{d.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-sunken"><span className={`block h-full rounded-full ${MARK[source].solid}`} style={{ width: `${(d.value / max) * 100}%` }} /></span>
          <span className="tabular min-w-8 text-right font-medium">{d.value}{d.note && <span className="ml-1 font-normal text-ink-3">{d.note}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const licenseName = (url: string) => (url.includes('publicdomain/zero') ? 'CC0' : url.includes('by/4.0') ? 'CC BY 4.0' : 'see source');
const yearsSpan = (r: { date: string }[]) => {
  if (!r.length) return 'the available period';
  const a = r[0].date.slice(0, 4), b = r.at(-1)!.date.slice(0, 4);
  return `${Number(b) - Number(a) + 1} years (${a}–${b})`;
};

/** VMM's method field, in words a supervisor reads at a glance. */
function methodLabel(m?: string | null) {
  if (!m) return 'Not given';
  if (/rat trap/i.test(m)) return 'Caught in a trap';
  if (/casual observation/i.test(m)) return 'Seen, not trapped';
  return m.charAt(0).toUpperCase() + m.slice(1);
}

/** Antwerp's records grouped by year, with how each rat was found shown as a mark, not a word. */
function AntwerpRecords({ records }: { records: import('../../data/vmm').VmmRecord[] }) {
  const rows = [...records].reverse();
  const trapped = rows.filter((r) => /rat trap/i.test(r.method ?? '')).length;
  const counted = rows.reduce((a, r) => a + (r.individualCount ?? 0), 0);
  const years = [...new Set(rows.map((r) => r.date.slice(0, 4)))];
  return (
    <>
      <div className="mx-5 mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { k: 'Records', v: rows.length },
          { k: 'Caught in a trap', v: trapped },
          { k: 'Seen, not trapped', v: rows.length - trapped },
          { k: 'Rats counted', v: counted },
        ].map((x) => (
          <div key={x.k} className="rounded-lg bg-canvas px-3 py-2">
            <p className="text-[11.5px] text-ink-3">{x.k}</p>
            <p className="tabular text-[18px] font-semibold text-navy">{x.v}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 overflow-x-auto">
        {/* Phones: each record stacks (date on top, method, place and count below) instead of a 4-column table scrolled sideways. */}
        <table className="block w-full text-left text-[13px] sm:table sm:min-w-[640px]">
          <thead className="hidden text-[12px] text-ink-3 sm:table-header-group">
            <tr className="[&_th]:px-5 [&_th]:py-2 [&_th]:font-medium"><th className="w-[150px]">Date</th><th>How it was found</th><th>Watercourse</th><th className="text-right">Rats counted</th></tr>
          </thead>
          {years.map((y) => {
            const inYear = rows.filter((r) => r.date.startsWith(y));
            return (
              <tbody key={y} className="block sm:table-row-group">
                <tr className="block sm:table-row">
                  <th colSpan={4} scope="rowgroup" className="block bg-canvas px-4 py-1.5 sm:table-cell sm:px-5 text-left text-[12px] font-semibold text-ink-2">
                    {y} <span className="font-normal text-ink-3">· {inYear.length} record{inYear.length > 1 ? 's' : ''}</span>
                  </th>
                </tr>
                {inYear.map((r) => {
                  const trap = /rat trap/i.test(r.method ?? '');
                  return (
                    <tr key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-4 py-2.5 last:border-0 hover:bg-canvas/60 sm:table-row sm:border-0 sm:p-0 sm:[&_td]:px-5 sm:[&_td]:py-2.5">
                      <td className="tabular w-full whitespace-nowrap font-medium text-ink sm:w-auto sm:font-normal">{fmtDate(r.date)}</td>
                      <td>
                        <span className={clsx('inline-flex h-6 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium', trap ? 'bg-[#e4e9f0] text-navy' : 'bg-teal-soft text-[#06606a]')}>
                          {trap
                            ? <svg width="10" height="10" viewBox="0 0 11 11" aria-hidden="true"><rect x="1.5" y="1.5" width="8" height="8" rx="1" fill="white" stroke="#0a2342" strokeWidth="2" /></svg>
                            : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>}
                          {methodLabel(r.method)}
                        </span>
                      </td>
                      <td>
                        {r.waterBody
                          ? <span className="inline-flex items-center gap-1.5 text-ink-2"><IconDroplet size={13} className="text-brand" />{titleCase(r.waterBody)}</span>
                          : <span className="text-ink-3">None given</span>}
                      </td>
                      <td className="tabular ml-auto text-right">
                        {r.individualCount != null ? <span className="font-semibold text-navy">{r.individualCount}</span> : <span className="text-ink-3">Not counted</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </>
  );
}
