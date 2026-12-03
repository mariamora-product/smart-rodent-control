import { evaluateConditions, severityFor } from './rules';
import { isDayOff, nextWorkingStart, workingDue } from './workdays';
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
  // On a Sunday nobody is working: tasks wait for Monday and nothing is in progress.
  const dayOff = isDayOff(now);
  const monday = Date.parse(nextWorkingStart(now));
  const workOrders: WorkOrder[] = [];
  const pick = (type: Alert['type']) => alerts.find((a) => a.type === type && !workOrders.some((w) => w.alertId === a.id));
  const offlineAlert = pick('offline');
  if (offlineAlert) {
    const created = worked(now - 2 * HOUR);
    offlineAlert.acknowledgedAt = iso(created);
    workOrders.push({
      id: 'WO-1001',
      stationId: offlineAlert.stationId,
      alertId: offlineAlert.id,
      title: 'Restore connectivity',
      assignedTo: 'op-1',
      priority: 'high',
      status: dayOff ? 'assigned' : 'in_progress',
      createdAt: iso(created),
      startedAt: dayOff ? undefined : iso(now - 40 * 60_000),
      dueAt: dayOff ? iso(monday + 3 * HOUR) : workingDue(iso(now + 6 * HOUR)),
      notes: [{ at: iso(created), by: 'Supervisor', text: 'Check antenna and battery housing.' }],
      // Why it went offline: the operator found it knocked over and sent a photo from the site.
      ...(dayOff ? {} : { photos: [samplePhoto('station-damaged', now - 25 * 60_000, 'Lotte Peeters')] }),
    });
  }
  const baitAlert = pick('bait_low');
  if (baitAlert) {
    const created = worked(now - 3 * HOUR);
    baitAlert.acknowledgedAt = iso(created);
    workOrders.push({
      id: 'WO-1002',
      stationId: baitAlert.stationId,
      alertId: baitAlert.id,
      title: 'Refill bait inserts',
      assignedTo: 'op-1',
      priority: 'normal',
      status: 'assigned',
      createdAt: iso(created),
      dueAt: dayOff ? iso(monday + 8 * HOUR) : workingDue(iso(now + 20 * HOUR)),
      notes: [],
    });
  }
  const done = stations[stations.length - 1];
  const completed = worked(now - 28 * HOUR);
  workOrders.push({
    id: 'WO-0998',
    stationId: done.id,
    title: 'Quarterly housing inspection',
    assignedTo: 'op-5',
    priority: 'low',
    status: 'completed',
    createdAt: iso(worked(now - 50 * HOUR)),
    startedAt: iso(completed - 2 * HOUR),
    completedAt: iso(completed),
    notes: [{ at: iso(completed), by: 'Bram De Smet', text: 'Housing intact, tamper seal replaced.' }],
    photos: [
      samplePhoto('station-open-bait', completed - 70 * 60_000, 'Bram De Smet'),
      samplePhoto('station-in-place', completed - 5 * 60_000, 'Bram De Smet'),
    ],
  });

  const history = workHistory(now, stations, seed);
  // The latest activity investigation carries the photo of what was found next to the station.
  const lastActivity = [...history].reverse().find((w) => w.title === 'Investigate elevated activity');
  if (lastActivity?.completedAt) {
    const by = OPERATORS.find((o) => o.id === lastActivity.assignedTo)?.name ?? 'Operator';
    const end = Date.parse(lastActivity.completedAt);
    lastActivity.photos = [samplePhoto('rodent-in-station', end - 18 * 60_000, by), samplePhoto('activity-droppings', end - 10 * 60_000, by), samplePhoto('burrow-near-bins', end - 5 * 60_000, by)];
  }
  // One photo on the latest refill (bait as found) and battery swap (the module opened on site).
  for (const [title, name, before] of [['Refill bait inserts', 'bait-consumed', 15], ['Replace battery', 'battery-swap', 8]] as const) {
    const w = [...history].reverse().find((x) => x.title === title);
    if (w?.completedAt) w.photos = [samplePhoto(name, Date.parse(w.completedAt) - before * 60_000, OPERATORS.find((o) => o.id === w.assignedTo)?.name ?? 'Operator')];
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
        const due = late ? completed - (1 + Math.floor(rnd() * 3)) * HOUR : completed + (2 + Math.floor(rnd() * 20)) * HOUR;
        const steps = defaultChecklist(t.type);
        out.push({
          id: `WO-0${seq++}`,
          stationId: st.id,
          title: t.title,
          assignedTo: op.id,
          priority: t.type === 'high_activity' || t.type === 'offline' ? 'high' : t.type ? 'normal' : 'low',
          status: 'completed',
          createdAt: iso(worked(started - (3 + Math.floor(rnd() * 20)) * HOUR)),
          startedAt: iso(started),
          completedAt: iso(completed),
          dueAt: workingDue(iso(due)),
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
