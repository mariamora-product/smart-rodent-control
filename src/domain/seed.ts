import { evaluateConditions, severityFor } from './rules';
import { SHIFT_END, SHIFT_START, isDayOff, nextWorkingStart } from './workdays';
import { defaultChecklist } from './checklists';
import { LOCAL_TZ, fromLocalInputValue } from '../lib/time';
import type { Alert, District, MaintenanceEntry, Operator, Reading, Station, WorkOrder, WorkOrderPhoto } from './types';

/**
 * Deterministic synthetic network. Positions are sampled around public streets
 * in Antwerp districts; they are NOT real equipment locations.
 * All timestamps are relative to `now` so the demo always looks current,
 * while values are fully reproducible from SEED.
 */
export const SEED = 20260611;
export const READING_INTERVAL_H = 2;
export const READING_DAYS = 7;

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Anchor {
  area: string;
  district: District;
  lat: number;
  lng: number;
  /** Jitter radius in degrees (~0.001° ≈ 100 m). Kept small near waterfronts. */
  r: number;
  count: number;
}

// Anchors inside Antwerp districts, kept away from the Scheldt and dock basins so jitter stays on land.
// "area" is a recognisable neighbourhood; "district" is the official Antwerp district (district).
const ANCHORS: Anchor[] = [
  { area: 'Historic Centre', district: 'Antwerpen', lat: 51.2196, lng: 4.4045, r: 0.0011, count: 8 },
  { area: 'Meir', district: 'Antwerpen', lat: 51.2178, lng: 4.4125, r: 0.0012, count: 5 },
  { area: 'Eilandje', district: 'Antwerpen', lat: 51.2283, lng: 4.4085, r: 0.0007, count: 4 },
  { area: 'Seefhoek', district: 'Antwerpen', lat: 51.2283, lng: 4.4255, r: 0.0014, count: 6 },
  { area: 'Station & Diamond Quarter', district: 'Antwerpen', lat: 51.2155, lng: 4.4195, r: 0.0011, count: 5 },
  { area: 'Het Zuid', district: 'Antwerpen', lat: 51.2068, lng: 4.3965, r: 0.0011, count: 5 },
  { area: 'Zurenborg', district: 'Antwerpen', lat: 51.2085, lng: 4.4305, r: 0.0011, count: 4 },
  { area: 'Kiel', district: 'Antwerpen', lat: 51.1945, lng: 4.3975, r: 0.0014, count: 4 },
  { area: 'Linkeroever', district: 'Antwerpen', lat: 51.2215, lng: 4.3765, r: 0.0010, count: 3 },
  { area: 'Borgerhout Intra Muros', district: 'Borgerhout', lat: 51.2165, lng: 4.4335, r: 0.0013, count: 6 },
  { area: 'Borgerhout Extra Muros', district: 'Borgerhout', lat: 51.2125, lng: 4.4485, r: 0.0014, count: 3 },
  { area: 'Berchem Centrum', district: 'Berchem', lat: 51.1995, lng: 4.4265, r: 0.0014, count: 5 },
  { area: 'Groenenhoek', district: 'Berchem', lat: 51.1925, lng: 4.4335, r: 0.0012, count: 3 },
  { area: 'Deurne Centrum', district: 'Deurne', lat: 51.2185, lng: 4.4675, r: 0.0016, count: 5 },
  { area: 'Deurne Noord', district: 'Deurne', lat: 51.2295, lng: 4.4585, r: 0.0014, count: 3 },
  { area: 'Merksem', district: 'Merksem', lat: 51.2465, lng: 4.4455, r: 0.0016, count: 5 },
  { area: 'Hoboken', district: 'Hoboken', lat: 51.1760, lng: 4.3545, r: 0.0014, count: 4 },
  { area: 'Wilrijk', district: 'Wilrijk', lat: 51.1690, lng: 4.3955, r: 0.0016, count: 4 },
];

export const OPERATORS: Operator[] = [
  { id: 'op-1', name: 'Lotte Peeters', initials: 'LP', zone: ['Antwerpen'] },
  { id: 'op-2', name: 'Youssef El Amrani', initials: 'YE', zone: ['Borgerhout', 'Deurne'] },
  { id: 'op-3', name: 'Sander Claes', initials: 'SC', zone: ['Berchem', 'Wilrijk'] },
  { id: 'op-4', name: 'Ines Vermeulen', initials: 'IV', zone: ['Merksem', 'Deurne'] },
  { id: 'op-5', name: 'Bram De Smet', initials: 'BD', zone: ['Hoboken', 'Wilrijk'] },
];

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
/** People don't work on Sundays: move any human action that would land on one back to Saturday. */
const worked = (ms: number) => {
  let t = ms;
  while (isDayOff(t)) t -= 24 * HOUR; // loop handles DST edges around midnight
  return t;
};
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Rodent activity is mostly nocturnal: a smooth curve peaking ~2 am local time. */
function nocturnalFactor(ms: number): number {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Brussels' }).format(ms),
  );
  return 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(((h - 2) / 24) * 2 * Math.PI));
}

/** Station archetypes give the network a believable status mix. */
type Archetype = 'normal' | 'bait_low' | 'bait_critical' | 'battery_low' | 'busy' | 'offline';

function archetypeFor(i: number): Archetype {
  // Fixed positions → stable, explainable demo states.
  if ([5, 41, 77].includes(i)) return 'offline';
  if ([2, 30, 58].includes(i)) return 'bait_critical';
  if ([9, 17, 36, 49, 66, 84].includes(i)) return 'bait_low';
  if ([13, 53, 71].includes(i)) return 'battery_low';
  if ([22, 61].includes(i)) return 'busy';
  return 'normal';
}

export interface SeedResult {
  stations: Station[];
  alerts: Alert[];
  workOrders: WorkOrder[];
  operators: Operator[];
  seededAt: string;
}

export function generateSeed(now: number = Date.now(), seed = SEED): SeedResult {
  const rnd = mulberry32(seed);
  const stations: Station[] = [];
  let counter = 0;
  const perHood: Record<string, number> = {};
  const nReadings = (READING_DAYS * 24) / READING_INTERVAL_H;

  let index = 0;
  for (const a of ANCHORS) {
    for (let k = 0; k < a.count; k++, index++) {
      const arche = archetypeFor(index);
      const angle = rnd() * 2 * Math.PI;
      const dist = Math.sqrt(rnd()) * a.r;
      const lat = +(a.lat + dist * Math.sin(angle)).toFixed(6);
      const lng = +(a.lng + dist * Math.cos(angle) * 1.3).toFixed(6);

      const id = `SRC-ANR-${String(++counter).padStart(3, '0')}`;
      perHood[a.area] = (perHood[a.area] ?? 0) + 1;
      const name = `${a.area} ${String(perHood[a.area]).padStart(2, '0')}`;

      const baseline = 8 + rnd() * 24;
      const lastReadingAt =
        arche === 'offline' ? now - (9 + Math.floor(rnd() * 30)) * HOUR : now - Math.floor(rnd() * 25) * 60_000;

      // Bait: walk backwards from the current level; refills appear as maintenance.
      const currentBait =
        arche === 'bait_critical' ? 4 + Math.floor(rnd() * 6)
        : arche === 'bait_low' ? 14 + Math.floor(rnd() * 10)
        : 35 + Math.floor(rnd() * 60);
      const currentBattery =
        arche === 'battery_low' ? 12 + Math.floor(rnd() * 7) : 38 + Math.floor(rnd() * 60);

      const readings: Reading[] = [];
      const step = READING_INTERVAL_H * HOUR;
      const first = lastReadingAt - (nReadings - 1) * step;
      // Forward simulation from estimated initial bait/battery.
      let bait = clamp(currentBait + nReadings * (0.25 + rnd() * 0.35));
      let battery = clamp(currentBattery + nReadings * 0.04);
      for (let r = 0; r < nReadings; r++) {
        const at = first + r * step;
        const noise = (rnd() - 0.5) * 8;
        const busyBoost = arche === 'busy' && r > nReadings - 6 ? 1.9 : 1;
        const activity = Math.round(clamp(baseline * 1.6 * nocturnalFactor(at) * busyBoost + noise, 0, 100));
        bait = clamp(bait - (0.1 + activity * 0.012));
        battery = clamp(battery - 0.04);
        readings.push({ at: iso(at), activityIndex: activity, baitPct: Math.round(bait), batteryPct: Math.round(battery) });
      }
      // Pin final reading to the archetype's target values so rules are exact.
      const last = readings[readings.length - 1];
      last.baitPct = currentBait;
      last.batteryPct = currentBattery;
      const activityBaseline = Math.round(
        readings.slice(0, -6).reduce((s, x) => s + x.activityIndex, 0) / (readings.length - 6),
      );
      if (arche === 'busy') last.activityIndex = Math.round(activityBaseline * 2.0 + 10);

      const installedAt = iso(worked(now - (60 + Math.floor(rnd() * 300)) * 24 * HOUR));
      const maintenance: MaintenanceEntry[] = [
        { at: installedAt, kind: 'inspection', by: OPERATORS[index % OPERATORS.length].name, note: 'Installation and calibration' },
        {
          at: iso(worked(now - (8 + Math.floor(rnd() * 20)) * 24 * HOUR)),
          kind: 'bait_refill',
          by: OPERATORS[(index + 2) % OPERATORS.length].name,
          note: 'Routine refill to 1.1 L',
        },
      ];

      stations.push({
        id,
        name,
        lat,
        lng,
        district: a.district,
        area: a.area,
        installedAt,
        lastSeenAt: last.at,
        batteryPct: last.batteryPct,
        baitPct: last.baitPct,
        activityIndex: last.activityIndex,
        activityBaseline,
        readings,
        maintenance,
        provenance: 'simulated_iot',
      });
    }
  }

  // Alerts from the same rules the UI uses — never hand-written.
  const alerts: Alert[] = [];
  let alertSeq = 1;
  for (const s of stations) {
    for (const c of evaluateConditions(s, now)) {
      const createdAt =
        c.type === 'offline' ? iso(new Date(s.lastSeenAt).getTime() + 6 * HOUR) : iso(now - (1 + (alertSeq % 9)) * HOUR);
      alerts.push({
        id: `AL-${String(alertSeq++).padStart(4, '0')}`,
        stationId: s.id,
        type: c.type,
        severity: severityFor(c),
        createdAt,
        reason: c.reason,
        source: 'simulated_sensor',
      });
    }
  }

  // A small, plausible backlog so Interventions isn't empty on first load.
  // Everything people do happens inside the field shift (Mon–Sat, 08:30–17:00 Antwerp time),
  // whatever time the demo is opened: outside the shift nothing is in progress yet.
  const dayOff = isDayOff(now);
  const at = (hhmm: string, day = now) => Date.parse(fromLocalInputValue(`${localDay(day)}T${hhmm}`));
  const prevWorkingDay = (ms: number) => worked(ms - 24 * HOUR);
  const onShift = !dayOff && now >= at('09:20') && now <= at(SHIFT_END);
  // The supervisor dispatches at the start of the shift: today 08:40 if that has passed, else the previous working day's afternoon.
  const dispatchedAt = !dayOff && now >= at('08:40') ? at('08:40') : at('15:30', prevWorkingDay(now));
  // The next moment the field can act: later today if the shift hasn't ended, otherwise the next working morning.
  const nextShiftDay = !dayOff && now < at(SHIFT_END) ? now : Date.parse(nextWorkingStart(now));
  const operatorFor = (stationId: string) => {
    const d = stations.find((x) => x.id === stationId)?.district;
    return OPERATORS.find((o) => d && o.zone.includes(d)) ?? OPERATORS[0];
  };
  const workOrders: WorkOrder[] = [];
  // Prefer an alert raised before the dispatch, in Lotte's zone, so the story reads in order.
  const pick = (type: Alert['type']) => {
    const free = alerts.filter((a) => a.type === type && !workOrders.some((w) => w.alertId === a.id));
    const inZone = free.filter((a) => operatorFor(a.stationId).id === 'op-1');
    const pool = inZone.length ? inZone : free;
    const before = (a: Alert) => Date.parse(a.createdAt) < dispatchedAt - 15 * 60_000;
    // An offline alert's time comes from the last check-in, so it can't be moved: if none predates
    // the dispatch, it is still waiting in Needs dispatch, as it would be.
    return pool.find(before) ?? free.find(before) ?? (type === 'offline' ? undefined : pool[0]);
  };
  const dispatch = (a: Alert) => {
    // Synthetic alerts that would postdate the dispatch are moved just before it.
    if (Date.parse(a.createdAt) > dispatchedAt - 15 * 60_000) a.createdAt = iso(dispatchedAt - 25 * 60_000);
    a.acknowledgedAt = iso(dispatchedAt);
    return operatorFor(a.stationId);
  };

  const offlineAlert = pick('offline');
  if (offlineAlert) {
    const op = dispatch(offlineAlert);
    const started = onShift ? Math.max(dispatchedAt + 25 * 60_000, now - 45 * 60_000) : undefined;
    const steps = defaultChecklist('offline');
    // On site the operator found why it went quiet: knocked over, lid cracked. First step done, photo sent.
    const found = started ? started + 12 * 60_000 : undefined;
    workOrders.push({
      id: 'WO-1001',
      stationId: offlineAlert.stationId,
      alertId: offlineAlert.id,
      title: 'Restore connectivity',
      assignedTo: op.id,
      priority: 'high',
      status: started ? 'in_progress' : 'assigned',
      createdAt: iso(dispatchedAt),
      startedAt: started ? iso(started) : undefined,
      dueAt: iso(at('16:30', nextShiftDay)),
      checklist: found ? steps.map((c, i) => (i === 0 ? { ...c, done: true, by: op.name, doneAt: iso(found) } : c)) : undefined,
      notes: [
        { at: iso(dispatchedAt), by: 'Supervisor', text: 'Check antenna and battery housing.' },
        ...(found ? [{ at: iso(found + 60_000), by: op.name, text: 'Station knocked over, lid cracked and pulled off its anchor plate. Replacing the housing.' }] : []),
      ],
      ...(found ? { photos: [samplePhoto('station-damaged', found, op.name)] } : {}),
      // She judged the station damaged; a whole housing isn't van stock, so she asked the depot for a housing and lid.
      // The task waits (on hold) and moves to the end of the next working day, when she'll have collected them.
      ...(found ? { stationOk: false, dueAt: fromLocalInputValue(`${new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(nextWorkingStart(now)))}T${SHIFT_END}`) } : {}),
      // For the demo the depot has already prepared them, so the whole flow can be tried: the pickup task is in her
      // list, and marking it collected brings this task back.
      ...(found ? { partRequests: [{ id: 'PR-seed-1', at: iso(found + 2 * 60_000), by: op.name, items: [{ part: 'housing' as const, qty: 1 }, { part: 'lid' as const, qty: 1 }], status: 'ready' as const, readyAt: iso(Math.min(now - 5 * 60_000, found + 20 * 60_000)), pickup: 'depot' as const }], hold: { reason: 'parts' as const, at: iso(found + 2 * 60_000), by: op.name } } : {}),
    });
    if (found) {
      workOrders.push({
        id: 'WO-1003', kind: 'pickup', parentId: 'WO-1001', partsRequestId: 'PR-seed-1', stationId: offlineAlert.stationId,
        title: 'Collect parts for WO-1001', assignedTo: op.id, priority: 'normal', status: 'assigned',
        createdAt: iso(Math.min(now - 5 * 60_000, found + 20 * 60_000)), dueAt: nextWorkingStart(now), notes: [],
      });
    }
  }
  // A second stop in another part of her zone, so the field map shows two places, not one cluster.
  const firstArea = stations.find((x) => x.id === offlineAlert?.stationId)?.area;
  const baitAlert = (() => {
    const free = alerts.filter((a) => a.type === 'bait_low' && !workOrders.some((w) => w.alertId === a.id) && operatorFor(a.stationId).id === 'op-1');
    return free.find((a) => stations.find((x) => x.id === a.stationId)?.area !== firstArea) ?? pick('bait_low');
  })();
  if (baitAlert) {
    const op = dispatch(baitAlert);
    workOrders.push({
      id: 'WO-1002',
      stationId: baitAlert.stationId,
      alertId: baitAlert.id,
      title: 'Refill bait inserts',
      assignedTo: op.id,
      priority: 'normal',
      status: 'assigned',
      createdAt: iso(dispatchedAt),
      // Normal priority: by the end of the next working day.
      dueAt: iso(at('17:00', Date.parse(nextWorkingStart(nextShiftDay)))),
      notes: [],
    });
  }

  // Yesterday's (previous working day's) inspection, planned the day before.
  const done = stations[stations.length - 1];
  const day = prevWorkingDay(now);
  const inspector = operatorFor(done.id);
  const started = at('09:10', day);
  const completed = at('10:05', day);
  const steps = defaultChecklist();
  workOrders.push({
    id: 'WO-0998',
    stationId: done.id,
    title: 'Quarterly housing inspection',
    assignedTo: inspector.id,
    priority: 'low',
    status: 'completed',
    createdAt: iso(at('14:20', prevWorkingDay(day))),
    startedAt: iso(started),
    completedAt: iso(completed),
    dueAt: iso(at('17:00', day)),
    checklist: steps.map((c, i) => ({ ...c, done: true, by: inspector.name, doneAt: iso(started + ((i + 1) * (completed - started)) / (steps.length + 1)) })),
    notes: [{ at: iso(completed), by: inspector.name, text: 'Housing intact, tamper seal replaced.' }],
    photos: [
      samplePhoto('station-open-bait', started + 8 * 60_000, inspector.name),
      samplePhoto('station-in-place', completed - 3 * 60_000, inspector.name),
    ],
  });
  done.maintenance.push({ at: iso(completed), kind: 'inspection', by: inspector.name, note: 'WO-0998: Housing intact, tamper seal replaced.' });

  const history = workHistory(now, stations, seed);
  // The latest activity investigation carries the photo of what was found next to the station.
  const lastActivity = [...history].reverse().find((w) => w.title === 'Investigate elevated activity');
  if (lastActivity?.completedAt) {
    const by = OPERATORS.find((o) => o.id === lastActivity.assignedTo)?.name ?? 'Operator';
    const begin = Date.parse(lastActivity.startedAt!);
    lastActivity.photos = [samplePhoto('rodent-in-station', begin + 4 * 60_000, by), samplePhoto('activity-droppings', begin + 7 * 60_000, by), samplePhoto('burrow-near-bins', begin + 14 * 60_000, by)];
  }
  // One photo on the latest refill (bait as found) and battery swap (the module opened on site).
  for (const [title, name, after] of [['Refill bait inserts', 'bait-consumed', 3], ['Replace battery', 'battery-swap', 9]] as const) {
    const w = [...history].reverse().find((x) => x.title === title);
    if (w?.startedAt) w.photos = [samplePhoto(name, Date.parse(w.startedAt) + after * 60_000, OPERATORS.find((o) => o.id === w.assignedTo)?.name ?? 'Operator')];
  }
  // Lotte (the field-app demo operator) also has photos on her own recent work, so her Completed list shows them.
  const PHOTO_FOR: Record<string, string> = {
    'Refill bait inserts': 'bait-consumed', 'Replace battery': 'battery-swap',
    'Investigate elevated activity': 'activity-droppings', 'Routine station check': 'station-in-place',
  };
  const lotte = OPERATORS.find((o) => o.id === 'op-1');
  if (lotte) {
    const hers = history.filter((w) => w.assignedTo === lotte.id && w.startedAt && w.completedAt && !w.photos)
      .sort((x, y) => y.completedAt!.localeCompare(x.completedAt!)).slice(0, 2);
    hers.forEach((w, i) => {
      const t0 = Date.parse(w.startedAt!), t1 = Date.parse(w.completedAt!);
      w.photos = i === 0
        ? [samplePhoto('station-open-bait', t0 + 4 * 60_000, lotte.name), samplePhoto(PHOTO_FOR[w.title] ?? 'station-in-place', t1 - 3 * 60_000, lotte.name)]
        : [samplePhoto(PHOTO_FOR[w.title] ?? 'station-in-place', t1 - 3 * 60_000, lotte.name)];
    });
  }
  workOrders.push(...history);

  return { stations, alerts, workOrders, operators: OPERATORS, seededAt: iso(now) };
}

/** Example field photos for the demo. Flagged as samples so they are never read as real evidence. */
function samplePhoto(name: string, at: number, by: string): WorkOrderPhoto {
  return { id: `sample-${name}`, at: iso(at), by, dataUrl: `field-photos/${name}.jpg`, sample: true };
}

// ── Two weeks of completed field work (Mon–Sat), so operator stats and the
//    Interventions history are realistic. Deterministic from the seed. ──

const HISTORY_TASKS: { title: string; type?: Alert['type']; kind: MaintenanceEntry['kind']; note: string }[] = [
  { title: 'Refill bait inserts', type: 'bait_low', kind: 'bait_refill', note: 'Both inserts replaced, lid locked.' },
  { title: 'Routine station check', kind: 'inspection', note: 'Housing and seal fine, sensors responding.' },
  { title: 'Replace battery', type: 'battery_low', kind: 'battery_swap', note: 'Battery swapped, check-in confirmed.' },
  { title: 'Investigate elevated activity', type: 'high_activity', kind: 'inspection', note: 'Burrow found near bins, reported to waste services.' },
  { title: 'Restore station connectivity', type: 'offline', kind: 'repair', note: 'Antenna reseated, station reporting again.' },
];

const localDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(ms));
/** A local clock time (HH:MM, Antwerp) on the same calendar day as `day`. */
const atLocal = (hhmm: string, day: number) => Date.parse(fromLocalInputValue(`${localDay(day)}T${hhmm}`));
const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
/** Keep a person's timestamp inside the shift: after 17:00 it moves to the next working day at noon, before 08:30 to that day's noon. */
function inShift(ms: number): number {
  if (isDayOff(ms) || ms > atLocal(SHIFT_END, ms)) return atLocal('12:00', Date.parse(nextWorkingStart(ms)));
  if (ms < atLocal(SHIFT_START, ms)) return atLocal('12:00', ms);
  return ms;
}

function workHistory(now: number, stations: Station[], seed: number): WorkOrder[] {
  const rnd = mulberry32(seed + 7);
  const out: WorkOrder[] = [];
  let seq = 800;
  // Last 14 calendar days, oldest first, working days only.
  for (let back = 13; back >= 0; back--) {
    const dayMs = now - back * 24 * HOUR;
    if (isDayOff(dayMs)) continue;
    const date = localDay(dayMs);
    for (const op of OPERATORS) {
      const pool = stations.filter((st) => op.zone.includes(st.district));
      if (!pool.length) continue;
      const n = op.id === 'op-1' ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 3);
      let clock = 8 * 60 + 30 + Math.floor(rnd() * 30); // minutes since midnight
      for (let k = 0; k < n; k++) {
        // Inside the 7-day telemetry window only non-device tasks, so readings stay consistent
        // with history (a refill there would have to show as a jump in the bait curve).
        const deviceOk = back >= READING_DAYS;
        const choices = deviceOk ? HISTORY_TASKS : HISTORY_TASKS.filter((x) => x.kind === 'inspection');
        const t = choices[Math.floor(rnd() * choices.length)];
        const st = pool[Math.floor(rnd() * pool.length)];
        const onSite = 20 + Math.floor(rnd() * 45);
        const at = (mins: number) => Date.parse(fromLocalInputValue(`${date}T${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`));
        const started = at(clock);
        const completed = at(clock + onSite);
        clock += onSite + 35 + Math.floor(rnd() * 60);
        if (completed > now - 15 * 60_000 || clock > 17 * 60) break; // only work that already happened, within hours
        const late = rnd() < 0.1;
        // Late ones were due earlier the same day; the rest at a shift time after completion.
        const due = late ? Math.max(atLocal('09:00', started), completed - (1 + Math.floor(rnd() * 3)) * HOUR) : inShift(completed + (2 + Math.floor(rnd() * 20)) * HOUR);
        // Dispatched by the supervisor during the previous working day's shift.
        const created = atLocal(hhmm(9 * 60 + Math.floor(rnd() * 7 * 60)), worked(started - 24 * HOUR));
        const steps = defaultChecklist(t.type);
        out.push({
          id: `WO-0${seq++}`,
          stationId: st.id,
          title: t.title,
          assignedTo: op.id,
          priority: t.type === 'high_activity' || t.type === 'offline' ? 'high' : t.type ? 'normal' : 'low',
          status: 'completed',
          createdAt: iso(created),
          startedAt: iso(started),
          completedAt: iso(completed),
          dueAt: iso(due),
          checklist: steps.map((c, i) => ({ ...c, done: true, by: op.name, doneAt: iso(started + ((i + 1) * (completed - started)) / (steps.length + 1)) })),
          notes: [{ at: iso(completed), by: op.name, text: t.note }],
        });
        st.maintenance.push({ at: iso(completed), kind: t.kind, by: op.name, note: `WO-0${seq - 1}: ${t.note}` });
      }
    }
  }
  for (const st of stations) st.maintenance.sort((a, b) => a.at.localeCompare(b.at));
  return out;
}
