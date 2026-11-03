import { useEffect, useState } from 'react';

/** Shape of public/data/vmm.json, produced by scripts/prepare-vmm.py. */
export interface VmmRecord {
  id: string;
  lat: number;
  lng: number;
  date: string;
  species: string;
  individualCount: number | null;
  method: string | null;
  waterBody: string | null;
  uncertaintyM: number | null;
}

export interface VmmData {
  meta: {
    dataset: string; publisher: string; doi: string; archive: string; archiveVersion: string; license: string;
    totalRecordsInArchive: number; speciesFilter: string; mapFilter: string; flandersFirstDate: string; flandersLastDate: string;
  };
  antwerp: VmmRecord[];
  flanders: {
    ratRecords: number;
    byYear: Record<string, number>;
    byProvince: Record<string, number>;
    topMunicipalities: [string, number][];
    antwerpRank: number | null;
    municipalitiesWithRecords: number;
  };
}

export type Loadable<T> = { state: 'loading' } | { state: 'error'; error: string } | { state: 'ready'; data: T };

let cache: Promise<VmmData> | null = null;
const load = () =>
  (cache ??= fetch(`${import.meta.env?.BASE_URL ?? './'}data/vmm.json`.replace('//data', '/data')).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<VmmData>;
  }).catch((e) => { cache = null; throw e; }));

/** Bundled, versioned snapshot — no live API dependency at runtime. */
export function useVmm(): Loadable<VmmData> & { retry: () => void } {
  const [s, setS] = useState<Loadable<VmmData>>({ state: 'loading' });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setS({ state: 'loading' });
    load().then(
      (data) => alive && setS({ state: 'ready', data }),
      (e: Error) => alive && setS({ state: 'error', error: e.message }),
    );
    return () => { alive = false; };
  }, [n]);
  return { ...s, retry: () => setN((x) => x + 1) } as Loadable<VmmData> & { retry: () => void };
}

/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
