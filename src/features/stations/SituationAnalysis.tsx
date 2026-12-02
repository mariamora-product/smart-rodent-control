import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { analyzeStation, type EvidenceSource } from '../../domain/insight';
import { distanceM, useVmm } from '../../data/vmm';
import { fmtTime } from '../../lib/time';
import { useOps } from '../../state/ops';
import { useNow, type StationView } from '../../state/selectors';
import { IconChevronDown, IconPlus, IconSparkle } from '../../ui/icons';
import { Button, SourceTag } from '../../ui/primitives';
import type { CreateTarget } from '../interventions/CreateInterventionDialog';

const SRC: Record<EvidenceSource, 'simulated' | 'official' | 'derived'> = { sensors: 'simulated', public: 'official', derived: 'derived' };

/**
 * "Explain this station": a rule-based reading of the station, shown only on request.
 * It explains, cites evidence and states limits; the supervisor decides.
 */
export function SituationAnalysis({ station, onCreate }: { station: StationView; onCreate: (t: CreateTarget) => void }) {
  const [open, setOpen] = useState(false);
  const [runAt, setRunAt] = useState(0);
  const [showLimits, setShowLimits] = useState(false);
  const network = useOps((s) => s.stations);
  const vmm = useVmm();
  const now = useNow();

  const insight = useMemo(() => {
    if (!open) return null;
    const nearbyPublic = vmm.state === 'ready'
      ? vmm.data.antwerp.map((r) => ({ date: r.date, distanceM: distanceM(station, r) })).filter((x) => x.distanceM <= 1000).sort((a, b) => b.date.localeCompare(a.date))
      : [];
    return analyzeStation({ station, network, openWorkOrders: station.openWorkOrders, nearbyPublic, now: Date.now() });
    // Recompute when asked again or when the underlying data changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, runAt, station, network, vmm.state, now]);

  // One disclosure: the same header opens and closes the analysis, so it can always be folded back.
  const header = (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => { if (!open) setRunAt(Date.now()); setOpen((o) => !o); }}
      className={clsx(
        'group flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
        open ? 'border-transparent bg-transparent px-0 py-0' : 'border-brand/30 bg-gradient-to-r from-teal-soft to-surface hover:border-brand/60',
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface text-[#06606a] ring-1 ring-brand/20"><IconSparkle size={16} /></span>
      <span className="flex-1">
        <span className="block text-[13.5px] font-semibold text-navy">Explain this station</span>
        <span className="text-[12px] text-ink-3">
          {open ? 'Calculated with fixed rules from the readings below. Not AI.' : 'What the readings mean, what they’re based on and what to do next'}
        </span>
      </span>
      <span className="flex items-center gap-1 text-[12.5px] font-medium text-ink-2">
        {open ? 'Hide' : 'Show'}
        <IconChevronDown size={16} className={clsx('transition-transform', open && 'rotate-180')} />
      </span>
    </button>
  );

  if (!open || !insight) {
    return <section className="border-t border-line px-5 py-4">{header}</section>;
  }

  const firstWithWo = insight.suggestedActions.find((a) => a.workOrderTitle);

  return (
    <section className="border-t border-line bg-gradient-to-b from-teal-soft/50 to-surface px-5 py-4" aria-live="polite">
      {header}

      <p className="mt-2.5 text-[14px] leading-snug text-ink">{insight.summary}</p>

      <ul className="mt-3 flex flex-col gap-1.5 text-[13px] text-ink-2">
        {insight.observations.map((o) => (
          <li key={o} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-ink-4" />{o}</li>
        ))}
      </ul>

      <p className="mt-4 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">Suggested next steps</p>
      <ol className="mt-1.5 flex flex-col gap-1.5">
        {insight.suggestedActions.map((a, i) => (
          <li key={a.label} className="flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 text-[13px]">
            <span className="tabular mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-navy text-[11px] font-semibold text-white">{i + 1}</span>
            <span className="flex-1">{a.label}</span>
          </li>
        ))}
      </ol>
      {firstWithWo && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" icon={<IconPlus />}
            onClick={() => onCreate({ stationId: station.id, alertId: station.openAlerts.find((al) => !station.openWorkOrders.some((w) => w.alertId === al.id))?.id, title: firstWithWo.workOrderTitle, note: `From situation analysis: ${insight.summary}` })}>
            Create intervention
          </Button>
          <span className="text-[12px] text-ink-3">You review it before anything is created.</span>
        </div>
      )}

      <p className="mt-4 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">Evidence</p>
      <dl className="mt-1.5 divide-y divide-line rounded-lg border border-line bg-surface text-[12.5px]">
        {insight.evidence.map((e) => (
          <div key={e.label} className="flex items-center gap-3 px-3 py-1.5">
            <dt className="flex-1 text-ink-2">{e.label}</dt>
            <dd className="tabular font-medium">{e.value}</dd>
            <dd className="w-[92px] text-right"><SourceTag source={SRC[e.source]} /></dd>
          </div>
        ))}
      </dl>

      <button type="button" onClick={() => setShowLimits((v) => !v)} aria-expanded={showLimits}
        className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-2 hover:text-ink">
        <IconChevronDown size={14} className={clsx('transition-transform', showLimits && 'rotate-180')} />
        Limitations ({insight.limitations.length})
      </button>
      {showLimits && (
        <ul className="mt-1.5 flex flex-col gap-1 pl-5 text-[12.5px] text-ink-3">
          {insight.limitations.map((l) => <li key={l} className="list-disc">{l}</li>)}
        </ul>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-[11.5px] text-ink-3">
        <span>{insight.confidenceNote}</span>
        <span className="flex shrink-0 items-center gap-2">
          {fmtTime(insight.generatedAt)}
          <button type="button" className="font-medium text-brand hover:underline" onClick={() => setRunAt(Date.now())}>Refresh</button>
        </span>
      </div>
    </section>
  );
}
