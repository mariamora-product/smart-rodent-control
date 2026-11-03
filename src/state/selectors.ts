import { useEffect, useMemo, useState } from 'react';
import { SEVERITY_RANK, STATUS_ORDER, isOpenWorkOrder, stationStatus } from '../domain/rules';
import type { Alert, Station, StationStatus, WorkOrder } from '../domain/types';
import { useOps } from './ops';

/** Re-render once a minute so relative times and offline rules stay honest. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export interface StationView extends Station {
  status: StationStatus;
  openAlerts: Alert[];
  openWorkOrders: WorkOrder[];
}

export function useStationViews(): StationView[] {
  const stations = useOps((s) => s.stations);
  const alerts = useOps((s) => s.alerts);
  const wos = useOps((s) => s.workOrders);
  const now = useNow();
  return useMemo(
    () =>
      stations.map((st) => ({
        ...st,
        status: stationStatus(st, now),
        openAlerts: alerts
          .filter((a) => a.stationId === st.id && !a.resolvedAt)
          .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]),
        openWorkOrders: wos.filter((w) => w.stationId === st.id && isOpenWorkOrder(w)),
      })),
    [stations, alerts, wos, now],
  );
}

export function useStationView(id: string | undefined) {
  const all = useStationViews();
  return all.find((s) => s.id === id);
}

export const statusRank = (s: StationStatus) => STATUS_ORDER.indexOf(s);

export interface AttentionItem {
  alert: Alert;
  station: StationView;
  workOrder?: WorkOrder;
}

/** Open alerts, most severe and oldest first, joined with station + work order. */
export function useAttentionQueue(): AttentionItem[] {
  const views = useStationViews();
  const wos = useOps((s) => s.workOrders);
  return useMemo(() => {
    const byId = new Map(views.map((v) => [v.id, v]));
    const items: AttentionItem[] = [];
    for (const v of views)
      for (const a of v.openAlerts)
        items.push({ alert: a, station: byId.get(a.stationId)!, workOrder: wos.find((w) => w.alertId === a.id && isOpenWorkOrder(w)) });
    return items.sort(
      (x, y) =>
        Number(!!x.workOrder) - Number(!!y.workOrder) ||
        SEVERITY_RANK[x.alert.severity] - SEVERITY_RANK[y.alert.severity] ||
        x.alert.createdAt.localeCompare(y.alert.createdAt),
    );
  }, [views, wos]);
}
