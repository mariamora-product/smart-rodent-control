// Domain tests (Vitest).
import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { evaluateConditions, stationStatus, validateTransition, THRESHOLDS } from './rules';
import { generateSeed } from './seed';
import { isDayOff, workingDue } from './workdays';
import { analyzeStation } from './insight';
import type { Station, WorkOrder } from './types';

const NOW = Date.parse('2026-06-15T16:00:00Z');

function station(over: Partial<Station> = {}): Station {
  return {
    id: 'T-1', name: 'Test', lat: 51.22, lng: 4.4, district: 'Antwerpen', area: 'X',
    installedAt: '2026-01-01T00:00:00Z', lastSeenAt: new Date(NOW - 10 * 60_000).toISOString(),
    batteryPct: 80, baitPct: 80, activityIndex: 20, activityBaseline: 20, readings: [], maintenance: [],
    provenance: 'simulated_iot', ...over,
  };
}

describe('station status rules', () => {
  it('healthy when every value is within thresholds', () => {
    assert.equal(stationStatus(station(), NOW), 'healthy');
  });

  it('offline wins over everything and suppresses stale sensor alerts', () => {
    const s = station({ lastSeenAt: new Date(NOW - 7 * 3_600_000).toISOString(), baitPct: 2 });
    assert.equal(stationStatus(s, NOW), 'offline');
    assert.deepEqual(evaluateConditions(s, NOW).map((c) => c.type), ['offline']);
  });

  it('bait thresholds map to attention and critical', () => {
    assert.equal(stationStatus(station({ baitPct: THRESHOLDS.baitAttentionPct }), NOW), 'attention');
    assert.equal(stationStatus(station({ baitPct: THRESHOLDS.baitCriticalPct }), NOW), 'critical');
  });

  it('high activity needs both a ratio and an absolute minimum', () => {
    // 3× baseline but tiny absolute value → not an alert.
    assert.equal(stationStatus(station({ activityBaseline: 5, activityIndex: 15 }), NOW), 'healthy');
    assert.equal(stationStatus(station({ activityBaseline: 25, activityIndex: 50 }), NOW), 'attention');
    assert.equal(stationStatus(station({ activityBaseline: 30, activityIndex: 80 }), NOW), 'critical');
  });

  it('explains every condition in words', () => {
    const c = evaluateConditions(station({ batteryPct: 15 }), NOW);
    assert.match(c[0].reason, /Battery at 15%/);
  });
});

describe('seed', () => {
  it('is deterministic for a given seed and time', () => {
    const a = generateSeed(NOW);
    const b = generateSeed(NOW);
    assert.deepEqual(a, b);
  });

  it('produces 60–120 stations with a realistic status mix', () => {
    const { stations } = generateSeed(NOW);
    assert.ok(stations.length >= 60 && stations.length <= 120, `got ${stations.length}`);
    const counts = { healthy: 0, attention: 0, critical: 0, offline: 0 };
    for (const s of stations) counts[stationStatus(s, NOW)]++;
    assert.ok(counts.healthy > stations.length * 0.6, JSON.stringify(counts));
    assert.equal(counts.offline, 3);
    assert.ok(counts.critical >= 3 && counts.attention >= 6, JSON.stringify(counts));
  });

  it('keeps stations inside the Antwerp bounding box', () => {
    for (const s of generateSeed(NOW).stations) {
      assert.ok(s.lat > 51.16 && s.lat < 51.26 && s.lng > 4.34 && s.lng < 4.49, s.id);
    }
  });

  it('every alert matches a rule that currently fires', () => {
    const { stations, alerts } = generateSeed(NOW);
    for (const a of alerts) {
      const s = stations.find((x) => x.id === a.stationId)!;
      assert.ok(evaluateConditions(s, NOW).some((c) => c.type === a.type), a.id);
    }
  });

  it('latest values mirror the last reading', () => {
    for (const s of generateSeed(NOW).stations) {
      const last = s.readings[s.readings.length - 1];
      assert.equal(s.baitPct, last.baitPct);
      assert.equal(s.lastSeenAt, last.at);
    }
  });
});

describe('work-order transitions', () => {
  const wo = (over: Partial<WorkOrder> = {}): WorkOrder => ({
    id: 'WO-1', stationId: 'T-1', title: 't', priority: 'normal', status: 'new', createdAt: '', notes: [], ...over,
  });

  it('requires an operator to assign', () => {
    assert.match(validateTransition(wo(), 'assigned')!, /operator/);
    assert.equal(validateTransition(wo(), 'assigned', { assignee: 'op-1' }), null);
  });

  it('cannot skip from new to completed', () => {
    assert.ok(validateTransition(wo(), 'completed', { note: 'x' }));
  });

  it('completes on a finished checklist without a note', () => {
    const w = wo({ status: 'in_progress', assignedTo: 'op-1', checklist: [{ id: 'c1', label: 'Open', done: true }] });
    assert.equal(validateTransition(w, 'completed'), null);
    assert.equal(validateTransition(w, 'completed', { note: 'Refilled' }), null);
  });

  it('requires a reason to close without field evidence', () => {
    const w = wo({ status: 'in_progress', assignedTo: 'op-1' });
    assert.ok(validateTransition(w, 'completed', { withoutEvidence: true }));
  });

  it('cannot complete without the field checklist', () => {
    const w = wo({ status: 'in_progress', assignedTo: 'op-1' });
    assert.match(validateTransition(w, 'completed', { note: 'Refilled' })!, /checklist/);
    const half = wo({ status: 'in_progress', assignedTo: 'op-1', checklist: [{ id: 'c1', label: 'Open', done: true }, { id: 'c2', label: 'Refill', done: false }] });
    assert.match(validateTransition(half, 'completed', { note: 'Refilled' })!, /checklist/);
  });

  it('closing without field evidence needs a reason', () => {
    const w = wo({ status: 'in_progress', assignedTo: 'op-1' });
    assert.match(validateTransition(w, 'completed', { withoutEvidence: true })!, /why/i);
    assert.equal(validateTransition(w, 'completed', { withoutEvidence: true, note: 'Confirmed by phone' }), null);
  });

  it('terminal states are final', () => {
    assert.ok(validateTransition(wo({ status: 'completed' }), 'in_progress'));
  });
});

describe('working calendar', () => {
  it('treats Sunday in Antwerp as a day off', () => {
    assert.equal(isDayOff('2026-11-01T12:00:00Z'), true); // Sunday
    assert.equal(isDayOff('2026-11-02T12:00:00Z'), false); // Monday
  });

  it('moves a Sunday due date to Monday 08:30 Antwerp time', () => {
    assert.equal(workingDue('2026-11-01T18:00:00Z'), '2026-11-02T07:30:00.000Z'); // 08:30 CET
    assert.equal(workingDue('2026-11-03T10:00:00Z'), '2026-11-03T10:00:00Z');
  });

  it('seeds no human activity on a Sunday', () => {
    for (const now of [Date.parse('2026-11-01T10:00:00Z'), Date.parse('2026-11-02T10:00:00Z')]) {
      const s = generateSeed(now);
      for (const w of s.workOrders) {
        for (const t of [w.createdAt, w.startedAt, w.completedAt, ...w.notes.map((n) => n.at)]) if (t) assert.equal(isDayOff(t), false, `${w.id} ${t}`);
      }
      for (const st of s.stations) for (const m of st.maintenance) assert.equal(isDayOff(m.at), false, st.id);
      if (isDayOff(now)) assert.ok(s.workOrders.every((w) => w.status !== 'in_progress'));
    }
  });

  it('never seeds a work order due on a Sunday', () => {
    for (const now of [Date.parse('2026-10-31T20:00:00Z'), Date.parse('2026-11-01T10:00:00Z')]) {
      for (const w of generateSeed(now).workOrders) if (w.dueAt) assert.equal(isDayOff(w.dueAt), false, w.id);
    }
  });
});

describe('situation analysis', () => {
  const seed = generateSeed(NOW);
  const run = (st: Station) => analyzeStation({ station: st, network: seed.stations, openWorkOrders: [], nearbyPublic: [], now: NOW });

  it('always requires human approval and states limitations', () => {
    for (const st of seed.stations.slice(0, 20)) {
      const i = run(st);
      assert.equal(i.requiresHumanApproval, true);
      assert.ok(i.limitations.length > 0);
      assert.ok(i.evidence.length > 0);
    }
  });

  it('puts connectivity first for an offline station', () => {
    const off = seed.stations.find((s) => stationStatus(s, NOW) === 'offline')!;
    assert.match(run(off).summary, /has not reported/);
  });

  it('never calls the activity index a rat count', () => {
    for (const st of seed.stations) assert.doesNotMatch(run(st).summary, /\d+ rats/);
  });
});

describe('work history', () => {
  it('has no device work inside the telemetry window and no Sunday work', () => {
    const s = generateSeed(NOW);
    const hist = s.workOrders.filter((w) => w.id.startsWith('WO-08'));
    assert.ok(hist.length > 20);
    for (const w of hist) {
      assert.equal(isDayOff(w.completedAt!), false, w.id);
      if (NOW - Date.parse(w.completedAt!) < 7 * 86_400_000) assert.match(w.title, /check|Investigate/, w.id);
    }
  });
});

describe('operations metrics', () => {
  it('counts on-time, evidence and dispatch time over the window', async () => {
    const { operationsMetrics } = await import('./operations');
    const H = 3_600_000, NOW = Date.parse('2026-12-01T12:00:00Z');
    const at = (h: number) => new Date(NOW - h * H).toISOString();
    const base = { stationId: 'T', title: 't', priority: 'normal' as const, notes: [], assignedTo: 'op-1' };
    const done = [{ id: 'c1', label: 'x', done: true }];
    const wos: WorkOrder[] = [
      { ...base, id: 'A', status: 'completed', createdAt: at(10), startedAt: at(6), completedAt: at(5), dueAt: at(4), checklist: done, alertId: 'AL-1' },
      { ...base, id: 'B', status: 'completed', createdAt: at(10), startedAt: at(6), completedAt: at(3), dueAt: at(4), closedWithoutEvidence: true },
      { ...base, id: 'C', status: 'completed', createdAt: at(400), startedAt: at(399), completedAt: at(398), checklist: done },
    ];
    const alerts = [{ id: 'AL-1', stationId: 'T', type: 'bait_low' as const, severity: 'high' as const, createdAt: at(11), reason: '' }];
    const m = operationsMetrics(wos, alerts as never, [{ id: 'op-1', name: 'L', initials: 'L', zone: [] }], NOW);
    assert.equal(m.completed, 2);
    assert.equal(m.onTimePct, 50);
    assert.equal(m.withEvidencePct, 50);
    assert.equal(m.alertToOrder.n, 1);
    assert.equal(m.alertToOrder.medianMin, 60);
  });
});
