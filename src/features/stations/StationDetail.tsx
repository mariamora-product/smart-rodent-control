import clsx from 'clsx';
import { Tooltip } from '../../ui/Tooltip';
import { HELP } from '../../ui/help';
import { useState } from 'react';
import { ALERT_LABEL, alertSuggestion } from '../../domain/labels';
import { THRESHOLDS } from '../../domain/rules';
import { Link, useRoute } from '../../lib/router';
import { fmtDate, fmtDateTime, fmtRelative } from '../../lib/time';
import { actions, useOps } from '../../state/ops';
import { distanceM, useVmm } from '../../data/vmm';
import { useNow, useStationView } from '../../state/selectors';
import {
  IconSearch, IconActivity, IconBattery, IconChevronRight, IconClock, IconDatabase, IconDroplet, IconPin, IconPlus, IconWrench, IconX,
} from '../../ui/icons';
import { LineChart } from '../../ui/LineChart';
import {
  Avatar, Button, EmptyState, IconButton, PriorityBadge, SectionTitle, SeverityBadge, Segmented, SourceTag, StatusBadge, WorkOrderStatusBadge,
} from '../../ui/primitives';
import { CreateInterventionDialog, type CreateTarget } from '../interventions/CreateInterventionDialog';

const MAINT_LABEL = { bait_refill: 'Bait refill', battery_swap: 'Battery swap', inspection: 'Inspection', repair: 'Repair' } as const;
/** One icon and tint per kind of visit, so the history reads at a glance (proposal A tints). */
const MAINT_ICON = {
  bait_refill: { Icon: IconDroplet, cls: 'bg-teal-soft text-[#06606a]' },
  battery_swap: { Icon: IconBattery, cls: 'bg-[#e3f9ea] text-[#1f6b3f]' },
  inspection: { Icon: IconSearch, cls: 'bg-[#e4e9f0] text-navy' },
  repair: { Icon: IconWrench, cls: 'bg-attention-soft text-attention' },
} as const;

export function StationDetail({ stationId, onClose }: { stationId: string; onClose?: () => void }) {
  const st = useStationView(stationId);
  const { segments } = useRoute();
  const operators = useOps((s) => s.operators);
  const alerts = useOps((s) => s.alerts);
  const now = useNow();
  const [create, setCreate] = useState<CreateTarget | null>(null);
  const [range, setRange] = useState<'24h' | '7d'>('7d');
  const vmm = useVmm();

  if (!st) {
    return <EmptyState title="Station not found" body={`No station with id ${stationId}.`} />;
  }

  const readings = range === '7d' ? st.readings : st.readings.filter((r) => now - new Date(r.at).getTime() <= 24 * 3_600_000);
  const times = readings.map((r) => r.at);
  const ratio = st.activityIndex / Math.max(1, st.activityBaseline);
  const op = (id?: string) => operators.find((o) => o.id === id);
  const lastResolved = alerts.filter((a) => a.stationId === st.id && a.resolvedAt).sort((a, b) => b.resolvedAt!.localeCompare(a.resolvedAt!))[0];
  const isOffline = st.status === 'offline';

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-line px-5 pb-4 pt-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={st.status} />
              <SourceTag source="simulated" />
            </div>
            <h2 className="mt-2 text-[17px] font-semibold tracking-[-0.015em]">{st.name}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-3">
              <span className="font-mono text-[12px] text-ink-2">{st.id}</span>
              <span className="inline-flex items-center gap-1"><IconPin size={13} />{st.area === st.district ? st.district : `${st.area}, ${st.district}`}</span>
              <span className="inline-flex items-center gap-1"><IconClock size={13} />Last check-in {fmtRelative(st.lastSeenAt, now)}</span>
            </p>
          </div>
          {onClose && <IconButton label="Close station details" onClick={onClose}><IconX /></IconButton>}
        </div>
        <div className="mt-3.5 flex gap-2">
          {/* While an alert waits for a work order, its own button is the one to use: one action, one place. */}
          {!st.openAlerts.some((a) => !st.openWorkOrders.some((w) => w.alertId === a.id)) && (
            <Tooltip interactive content="Creates a work order to send an operator to this station. You choose the task, who goes and by when.">
              <Button variant="primary" size="sm" icon={<IconPlus />} onClick={() => setCreate({ stationId: st.id })}>
                Create intervention
              </Button>
            </Tooltip>
          )}
          {segments[0] !== 'stations' && <Tooltip interactive content="Opens this station in the Stations list, next to the rest of the network. Same details, more room.">
            <Link to={`/stations/${st.id}`} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[13px] font-medium text-ink-2 hover:bg-sunken">Show in station list</Link>
          </Tooltip>}
        </div>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto">
        {/* Why: alerts with reasons */}
        <section className="px-5 py-4">
          <SectionTitle>Open alerts</SectionTitle>
          {st.openAlerts.length === 0 ? (
            st.status === 'healthy' ? (
              <p className="mt-2 text-[13px] text-ink-3">No open alerts. All values within documented thresholds.</p>
            ) : (
              <p className="mt-2 rounded-lg bg-canvas px-3 py-2.5 text-[12.5px] text-ink-2">
                No open alerts, but telemetry is still outside thresholds.
                {lastResolved && <> {lastResolved.id} was resolved {fmtRelative(lastResolved.resolvedAt!, now)} after field work; readings are shown as reported, not reset.</>}
                {' '}A new alert is raised the next time a reading crosses a threshold.
              </p>
            )
          ) : (
            <ul className="mt-2.5 flex flex-col gap-2">
              {st.openAlerts.map((a) => {
                const wo = st.openWorkOrders.find((w) => w.alertId === a.id);
                return (
                  <li key={a.id} className="rounded-lg border border-line px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={a.severity} />
                      <span className="text-[13.5px] font-medium">{ALERT_LABEL[a.type]}</span>
                      <span className="ml-auto text-[12px] text-ink-3">{fmtRelative(a.createdAt, now)}</span>
                    </div>
                    <p className="mt-1 text-[13px] text-ink-2">{a.reason}</p>
                    {/* The suggested next step lives on the alert itself; the button creates the matching work order. */}
                    {!wo && <p className="mt-1.5 text-[13px] text-ink"><span className="font-medium text-[#06606a]">Suggested:</span> {alertSuggestion(a.type, a.severity)}</p>}
                    <div className="mt-2 flex items-center gap-2 text-[12.5px]">
                      {wo ? (
                        <Link to={`/interventions/${wo.id}`} className="group inline-flex items-center gap-1.5 font-medium text-brand-strong">
                          {/* Only the id underlines on hover; the status badge is not link text. */}
                          <span className="underline-offset-2 group-hover:underline">{wo.id}</span> <WorkOrderStatusBadge status={wo.status} />
                        </Link>
                      ) : (
                        <>
                          <Tooltip interactive content={HELP.createFromAlert}><Button size="sm" variant="primary" icon={<IconPlus />} onClick={() => setCreate({ stationId: st.id, alertId: a.id })}>Create intervention</Button></Tooltip>
                          {!a.acknowledgedAt && <Tooltip interactive content={HELP.acknowledge}><Button size="sm" variant="ghost" onClick={() => actions.acknowledgeAlert(a.id)}>Acknowledge</Button></Tooltip>}
                          {a.acknowledgedAt && <span className="text-ink-3">Acknowledged {fmtRelative(a.acknowledgedAt, now)}</span>}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>


        {/* Current readings */}
        <section className="border-t border-line px-5 py-4">
          <SectionTitle action={<span className="text-[11.5px] text-ink-3">{isOffline ? 'Last known values' : `As of ${fmtDateTime(st.lastSeenAt)}`}</span>}>
            Telemetry
          </SectionTitle>
          <dl className={clsx('mt-3 grid grid-cols-3 gap-2', isOffline && 'opacity-60')}>
            <Metric icon={<IconActivity size={14} />} label="Activity index" value={String(st.activityIndex)}
              sub={`${ratio.toFixed(1)}× baseline (${st.activityBaseline})`} warn={ratio >= THRESHOLDS.activityAttentionRatio && st.activityIndex >= THRESHOLDS.activityAttentionMin} />
            <Metric icon={<IconDroplet size={14} />} label="Bait level" value={`${st.baitPct}%`} sub="of 1.1 L" warn={st.baitPct <= THRESHOLDS.baitAttentionPct} />
            <Metric icon={<IconBattery size={14} />} label="Battery" value={`${st.batteryPct}%`} sub="6000 mAh LiPo" warn={st.batteryPct <= THRESHOLDS.batteryAttentionPct} />
          </dl>
          <p className="mt-2.5 text-[11.5px] leading-snug text-ink-3">
            Activity index is a 0–100 score from motion-sensor triggers, not a count of rats.
          </p>
        </section>

        <section className="border-t border-line px-5 py-4">
          <SectionTitle action={<Segmented label="Chart range" value={range} onChange={setRange} options={[{ value: '24h', label: '24 h' }, { value: '7d', label: '7 days' }]} />}>
            History
          </SectionTitle>
          {readings.length < 2 ? (
            <p className="mt-3 text-[13px] text-ink-3">No recent data in this range{isOffline ? ' — station is offline' : ''}.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-4">
              <div>
                <p className="mb-1 text-[12px] font-medium text-ink-2">Activity index <span className="font-normal text-ink-3">· dashed: 7-day baseline</span></p>
                <LineChart
                  ariaLabel="Activity index over time"
                  times={times}
                  series={[
                    { key: 'a', label: 'Activity', color: 'var(--color-brand)', values: readings.map((r) => r.activityIndex), area: true },
                    { key: 'b', label: 'Baseline', color: 'var(--color-ink-4)', values: readings.map(() => st.activityBaseline), dashed: true },
                  ]}
                />
              </div>
              <div>
                <p className="mb-1 text-[12px] font-medium text-ink-2">Bait & battery (%)</p>
                <LineChart
                  ariaLabel="Bait and battery levels over time"
                  times={times}
                  height={110}
                  thresholds={[{ value: THRESHOLDS.baitAttentionPct, label: `Refill ≤ ${THRESHOLDS.baitAttentionPct}%`, color: 'var(--color-attention-fill)' }]}
                  series={[
                    { key: 'bait', label: 'Bait', color: 'var(--color-healthy-fill)', values: readings.map((r) => r.baitPct), unit: '%' },
                    { key: 'bat', label: 'Battery', color: 'var(--color-navy)', values: readings.map((r) => r.batteryPct), unit: '%' },
                  ]}
                />
              </div>
            </div>
          )}
        </section>

        {/* Public context placeholder: honest about what isn't loaded */}
        <section className="border-t border-line px-5 py-4">
          <SectionTitle action={<SourceTag source="official" />}>Nearby public records</SectionTitle>
          {vmm.state === 'loading' && <p className="mt-2.5 text-[12.5px] text-ink-3">Loading public records…</p>}
          {vmm.state === 'error' && <p className="mt-2.5 text-[12.5px] text-ink-3">Public records unavailable ({vmm.error}). <button className="font-medium text-brand underline" onClick={vmm.retry}>Retry</button></p>}
          {vmm.state === 'ready' && (() => {
            const near = vmm.data.antwerp
              .map((r) => ({ r, d: distanceM(st, r) }))
              .filter((x) => x.d <= 1000)
              .sort((a, b) => a.d - b.d);
            return near.length ? (
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {near.slice(0, 4).map(({ r, d }) => (
                  <li key={r.id} className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-[12.5px]">
                    <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true"><rect x="1.5" y="1.5" width="8" height="8" rx="1" fill="white" stroke="#0a2342" strokeWidth="2" /></svg>
                    <span className="flex-1"><span className="font-medium">{r.method === 'rat trap' ? 'Rat trapped' : 'Rat observed'}</span> <span className="text-ink-3">· {fmtDate(r.date)}</span></span>
                    <span className="tabular text-ink-3">{Math.round(d)} m</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-2.5 flex items-start gap-2.5 rounded-lg bg-canvas px-3 py-2.5 text-[12.5px] text-ink-3">
                <IconDatabase size={15} className="mt-0.5 shrink-0" />
                <p>None within 1 km. Only {vmm.data.antwerp.length} public rat records exist for all of Antwerp, mostly along watercourses. The station’s own sensors are the main signal here.</p>
              </div>
            );
          })()}
        </section>

        {/* Work orders */}
        <section className="border-t border-line px-5 py-4">
          <SectionTitle>Work orders</SectionTitle>
          {st.openWorkOrders.length === 0 ? (
            <p className="mt-2 text-[13px] text-ink-3">No open work orders.</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {st.openWorkOrders.map((w) => (
                <li key={w.id}>
                  <Link to={`/interventions/${w.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-canvas">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{w.title}</span>
                      <span className="text-[12px] text-ink-3">{w.id} · <PriorityBadge priority={w.priority} /></span>
                    </span>
                    {op(w.assignedTo) && <Avatar initials={op(w.assignedTo)!.initials} />}
                    <WorkOrderStatusBadge status={w.status} />
                    <IconChevronRight className="text-ink-4" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t border-line px-5 py-4 pb-6">
          <SectionTitle>Maintenance history</SectionTitle>
          <ol className="mt-3 flex flex-col gap-3">
            {[...st.maintenance].reverse().map((m, i) => (
              <li key={i} className="flex gap-3 text-[13px]">
                {(() => { const k = MAINT_ICON[m.kind]; return <span className={clsx('flex size-8 shrink-0 items-center justify-center rounded-lg', k.cls)}><k.Icon size={16} /></span>; })()}
                <div className="min-w-0">
                  <p><span className="font-medium">{MAINT_LABEL[m.kind]}</span> <span className="text-ink-3">· {m.by} · {fmtDate(m.at)}</span></p>
                  {m.note && <p className="text-ink-3">{m.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <CreateInterventionDialog target={create} onClose={() => setCreate(null)} />
    </div>
  );
}

function Metric({ icon, label, value, sub, warn }: { icon: React.ReactNode; label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className={clsx('rounded-lg border px-2.5 py-2', warn ? 'border-attention-fill/70 bg-attention-soft/60' : 'border-line')}>
      <dt className="flex items-center gap-1 text-[11.5px] text-ink-3">{icon}{label}</dt>
      <dd className="tabular mt-0.5 text-[18px] font-semibold tracking-[-0.01em]">{value}</dd>
      <dd className="text-[11px] text-ink-3">{sub}</dd>
    </div>
  );
}
