import { PageHeader } from '../../app/AppShell';
import { THRESHOLDS } from '../../domain/rules';
import { Card, SourceTag, StatusBadge } from '../../ui/primitives';

const T = THRESHOLDS;

export function AboutPage() {
  return (
    <>
      <PageHeader title="About" meta="Data sources, status rules and methodology" />
      <div className="scrollbar-thin flex-1 overflow-y-auto" tabIndex={0} role="region" aria-label="About this prototype">
        <div className="mx-auto flex max-w-[860px] flex-col gap-5 px-5 py-6">
          <Card className="p-6">
            <h2 className="text-[16px] font-semibold">Smart Rodent Control</h2>
            <p className="mt-2 text-ink-2">
              A geospatial operations platform for municipal pest-control teams. It turns smart bait-station telemetry and public
              rat-control records into prioritised, coordinated field work: supervisors triage on the map, operators complete tasks on
              their phones, and every action stays in the station's history.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="text-[16px] font-semibold">Three kinds of evidence, always labelled</h2>
            {/* One tag column so every description starts on the same line, whatever the tag width. */}
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-ink-2 sm:grid-cols-[max-content_1fr] sm:gap-y-3">
              <dt className="mt-3 sm:mt-0.5"><SourceTag source="simulated" tip={false} /></dt>
              <dd>Telemetry from SRC smart bait stations: motion activity, bait level and battery, reported over LoRa every 30 minutes, plus the alerts and work orders that follow.</dd>
              <dt className="mt-3 sm:mt-0.5"><SourceTag source="official" tip={false} /></dt>
              <dd>“VMM – Rat control occurrences in Flanders, Belgium”, published by the Flanders Environment Agency (VMM) via GBIF. The dataset covers all of Flanders; the map shows only the records inside the City of Antwerp, and Analytics uses the Flemish totals only to rank Antwerp. Each record is an observation or control action by a trapper. Records are not population counts. Coverage is mainly along watercourses, so an area without records is not necessarily rat-free.</dd>
              <dt className="mt-3 sm:mt-0.5"><SourceTag source="derived" tip={false} /></dt>
              <dd>Counts and summaries calculated from the data on screen with the rules on this page. No predictive scores or accuracy figures are claimed.</dd>
            </dl>
          </Card>

          <Card className="p-6">
            <h2 className="text-[16px] font-semibold">Station status rules</h2>
            <p className="mt-1 text-[13px] text-ink-3">Evaluated in priority order. The first rule that matches sets the status; every matching rule raises its own alert.</p>
            <table className="mt-4 w-full text-left text-[13px]">
              <thead className="text-[12px] text-ink-3"><tr className="border-b border-line"><th className="py-2 font-medium">Status</th><th className="py-2 font-medium">Rule</th></tr></thead>
              <tbody className="[&_td]:border-b [&_td]:border-line [&_td]:py-2.5 [&_td]:align-top">
                <tr><td className="w-[140px]"><StatusBadge status="offline" tip={false} /></td><td>No check-in for {T.offlineAfterHours} h or more. Sensor alerts are suppressed while offline because values are stale.</td></tr>
                <tr><td><StatusBadge status="critical" tip={false} /></td><td>Bait ≤ {T.baitCriticalPct}% · battery ≤ {T.batteryCriticalPct}% · activity ≥ {T.activityCriticalRatio}× the station’s 7-day baseline <em>and</em> ≥ {T.activityCriticalMin}</td></tr>
                <tr><td><StatusBadge status="attention" tip={false} /></td><td>Bait ≤ {T.baitAttentionPct}% · battery ≤ {T.batteryAttentionPct}% · activity ≥ {T.activityAttentionRatio}× baseline <em>and</em> ≥ {T.activityAttentionMin}</td></tr>
                <tr><td><StatusBadge status="healthy" tip={false} /></td><td>None of the above.</td></tr>
              </tbody>
            </table>
          </Card>

          <Card className="p-6">
            <h2 className="text-[16px] font-semibold">The station</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-2">
              <li>Two bait inserts (1.1 L total), a PIR motion sensor and a liquid-level sensor, on an Adafruit Feather board with LoRa radio and a 6000 mAh LiPo battery.</li>
              <li><strong>Activity index</strong> is a 0–100 score derived from motion-sensor triggers. It is not a count of animals.</li>
              <li>Alerts and work orders have separate lifecycles. Completing a work order resolves its linked alert; nothing is deleted from history.</li>
              <li>Recommendations never replace a trained professional: the system suggests priority, due date and operator, and a person confirms.</li>
            </ul>
          </Card>

          <Card className="p-6">
            <h2 className="text-[16px] font-semibold">Test events</h2>
            <p className="mt-2 text-ink-2">
              “Test events” sends a high-activity, low-bait or offline event from a station, to check the alert → work order → field completion
              flow end to end. “Reset data” restores the initial state.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
