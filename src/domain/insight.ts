import { THRESHOLDS, evaluateConditions, hoursSince, stationStatus } from './rules';
import type { Station, WorkOrder } from './types';

/**
 * Rule-based situation analysis for one station.
 *
 * Deliberately NOT presented as AI or prediction: every sentence is produced by a
 * documented rule from the data on screen, and each claim points at its evidence.
 * The output shape matches what an LLM-backed version would have to return, so a
 * model can replace this later without changing the UI contract.
 */
export type EvidenceSource = 'sensors' | 'public' | 'derived';

export interface Insight {
  kind: 'rule_based';
  generatedAt: string;
  summary: string;
  observations: string[];
  suggestedActions: { label: string; workOrderTitle?: string }[];
  evidence: { label: string; value: string; source: EvidenceSource }[];
  limitations: string[];
  confidenceNote: string;
  requiresHumanApproval: true;
}

export interface InsightInput {
  station: Station;
  /** Other stations, for neighbourhood context. */
  network: Station[];
  openWorkOrders: WorkOrder[];
  /** Public records within 1 km, newest first. */
  nearbyPublic: { date: string; distanceM: number }[];
  now: number;
}

const DAY = 24 * 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const inDays = (d: number) => (d < 1 ? 'less than a day' : `about ${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'}`);

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Average daily drop of a % metric over the readings window (ignores refills). */
function dailyDrop(st: Station, key: 'baitPct' | 'batteryPct'): number | null {
  const rs = st.readings;
  if (rs.length < 4) return null;
  let drop = 0;
  for (let i = 1; i < rs.length; i++) {
    const d = rs[i - 1][key] - rs[i][key];
    if (d > 0) drop += d; // refills/swaps (negative) are not consumption
  }
  const days = (new Date(rs[rs.length - 1].at).getTime() - new Date(rs[0].at).getTime()) / DAY;
  return days > 0 ? drop / days : null;
}

export function analyzeStation({ station: st, network, openWorkOrders, nearbyPublic, now }: InsightInput): Insight {
  const status = stationStatus(st, now);
  const conditions = evaluateConditions(st, now);
  const observations: string[] = [];
  const actions: Insight['suggestedActions'] = [];
  const evidence: Insight['evidence'] = [];
  const limitations: string[] = [];
  let summary: string;

  const hasOpenWo = openWorkOrders.length > 0;
  if (hasOpenWo) {
    observations.push(`${openWorkOrders.length} open work order${openWorkOrders.length > 1 ? 's' : ''} already cover${openWorkOrders.length > 1 ? '' : 's'} this station (${openWorkOrders.map((w) => w.id).join(', ')}).`);
  }

  // ── Offline: everything else is stale ──
  if (status === 'offline') {
    const h = Math.floor(hoursSince(st.lastSeenAt, now));
    summary = `${st.name} has not reported for ${h} h, so its readings are out of date. The priority is to restore the connection before judging activity or bait.`;
    observations.push(`Last values before going silent: bait ${st.baitPct}%, battery ${st.batteryPct}%.`);
    if (st.batteryPct <= 30) observations.push('Battery was already low before it went silent, which makes a power issue more likely.');
    else observations.push('Battery was not low before it went silent, so check the antenna and board first.');
    actions.push({ label: 'Send an operator to check antenna, battery and board', workOrderTitle: 'Restore station connectivity' });
    actions.push({ label: 'Hold off on activity decisions until it reports again' });
    evidence.push({ label: 'Last check-in', value: `${h} h ago (threshold ${THRESHOLDS.offlineAfterHours} h)`, source: 'sensors' });
    evidence.push({ label: 'Battery at last check-in', value: `${st.batteryPct}%`, source: 'sensors' });
    limitations.push('Without recent readings, bait and activity may have changed since the last check-in.');
  } else {
    const ratio = st.activityIndex / Math.max(1, st.activityBaseline);
    const recent = st.readings.slice(-6);
    const elevatedRecent = recent.filter((r) => r.activityIndex >= st.activityBaseline * THRESHOLDS.activityAttentionRatio).length;
    const neighbours = network
      .filter((o) => o.id !== st.id && hoursSince(o.lastSeenAt, now) < THRESHOLDS.offlineAfterHours)
      .map((o) => ({ o, d: distanceM(st, o) }))
      .filter((x) => x.d <= 600);
    const neighboursElevated = neighbours.filter(({ o }) => o.activityIndex / Math.max(1, o.activityBaseline) >= THRESHOLDS.activityAttentionRatio);

    const baitRate = dailyDrop(st, 'baitPct');
    const batRate = dailyDrop(st, 'batteryPct');
    const baitDays = baitRate && baitRate > 0.1 ? st.baitPct / baitRate : null;
    const batDays = batRate && batRate > 0.05 ? st.batteryPct / batRate : null;

    const highActivity = conditions.some((c) => c.type === 'high_activity');
    const baitLow = conditions.some((c) => c.type === 'bait_low');
    const batteryLow = conditions.some((c) => c.type === 'battery_low');

    // Summary picks the most decision-relevant finding first.
    if (highActivity) {
      const spread = neighboursElevated.length > 0
        ? `${neighboursElevated.length} of ${neighbours.length} nearby stations are also elevated, so this looks like an area-wide change.`
        : neighbours.length > 0
          ? `None of the ${neighbours.length} stations within 600 m show the same rise, so it looks local to this spot.`
          : 'There are no other reporting stations within 600 m to compare with.';
      summary = `Activity at ${st.name} is ${round1(ratio)}× its usual level. ${spread}`;
    } else if (baitLow) {
      summary = `${st.name} is running low on bait (${st.baitPct}%).${baitDays !== null ? ` At the current rate it will be empty in ${inDays(baitDays)}.` : ''}`;
    } else if (batteryLow) {
      summary = `${st.name} has a low battery (${st.batteryPct}%).${batDays !== null ? ` At the current rate it may stop reporting in ${inDays(batDays)}.` : ''}`;
    } else {
      summary = `${st.name} is working normally. Activity is close to its usual level and supplies are fine for now.`;
    }

    // Observations
    observations.push(`Activity index ${st.activityIndex} against a 7-day baseline of ${st.activityBaseline} (${round1(ratio)}×).`);
    if (highActivity) observations.push(`${elevatedRecent} of the last ${recent.length} readings were above ${THRESHOLDS.activityAttentionRatio}× baseline.`);
    if (baitDays !== null && !baitLow) observations.push(`Bait at ${st.baitPct}%; at the current rate it lasts ${inDays(baitDays)} more.`);
    if (batDays !== null && !batteryLow && batDays < 60) observations.push(`Battery at ${st.batteryPct}%; ${inDays(batDays)} left at the current rate.`);
    if (nearbyPublic.length) observations.push(`${nearbyPublic.length} public rat record${nearbyPublic.length > 1 ? 's' : ''} within 1 km, the latest from ${nearbyPublic[0].date.slice(0, 4)}.`);

    // Actions (never auto-created)
    if (highActivity) {
      actions.push({ label: 'Inspect a 20 m radius for burrows, droppings and food sources', workOrderTitle: 'Investigate elevated activity' });
      if (neighboursElevated.length > 0) actions.push({ label: 'Review the nearby stations together before planning extra visits' });
      actions.push({ label: 'Re-check this station’s activity in 24 h' });
    }
    if (baitLow) actions.push({ label: baitDays !== null && baitDays < 2 ? 'Refill bait in the next working day' : 'Schedule a bait refill this week', workOrderTitle: 'Refill bait inserts' });
    if (batteryLow) actions.push({ label: 'Swap the battery on the next visit', workOrderTitle: 'Replace battery' });
    if (!actions.length) actions.push({ label: 'No action needed now. Keep it on the routine schedule.' });

    // Evidence
    evidence.push({ label: 'Activity index', value: `${st.activityIndex} (baseline ${st.activityBaseline})`, source: 'sensors' });
    evidence.push({ label: 'Bait level', value: `${st.baitPct}%`, source: 'sensors' });
    evidence.push({ label: 'Battery', value: `${st.batteryPct}%`, source: 'sensors' });
    if (baitRate !== null) evidence.push({ label: 'Bait use, 7-day average', value: `${round1(baitRate)} % per day`, source: 'derived' });
    evidence.push({ label: 'Reporting stations within 600 m', value: neighbours.length ? `${neighbours.length} (${neighboursElevated.length} elevated)` : 'none', source: 'derived' });
    evidence.push({ label: 'Public records within 1 km', value: nearbyPublic.length ? String(nearbyPublic.length) : 'none', source: 'public' });

    limitations.push('The activity index counts motion triggers. It shows change, not the number of rats.');
    if (baitDays !== null || batDays !== null) limitations.push('Time estimates assume use continues at the 7-day average.');
  }

  limitations.push('Public records are sparse and mostly along watercourses, so their absence nearby says little.');
  if (hasOpenWo) limitations.push('Check the open work order before creating another one.');

  return {
    kind: 'rule_based',
    generatedAt: new Date(now).toISOString(),
    summary,
    observations,
    suggestedActions: actions,
    evidence,
    limitations,
    confidenceNote: 'Rule-based reading of the current data, not a prediction. A trained operator should confirm on site.',
    requiresHumanApproval: true,
  };
}
