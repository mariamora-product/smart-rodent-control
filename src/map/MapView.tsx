import maplibregl, { type GeoJSONSource, type Map as MLMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import basemapJson from './basemap-style.json';
import type { VmmRecord } from '../data/vmm';
import type { StationStatus } from '../domain/types';
import { fmtDate } from '../lib/time';
import type { StationView } from '../state/selectors';
import { STATUS_META } from '../ui/primitives';
import { SchematicMap } from './SchematicMap';

/**
 * Basemap: OpenFreeMap's Positron style over OpenMapTiles vector tiles of the Antwerp area, shipped with the app
 * (public/map). The artifact viewer blocks requests to other hosts and only serves known file types, so the tiles
 * and glyphs live in JSON packs (gzip + base64) that a srcmap:// protocol unpacks: zooms 10-12 in one pack, then
 * one pack per zoom-13 tile with its four zoom-14 tiles. Override with VITE_MAP_STYLE_URL to use a hosted style.
 */
const MAP_BASE = () => new URL('./map/', document.baseURI).href;
const packs = new Map<string, Promise<Record<string, string>>>();
function loadPack(name: string) {
  let p = packs.get(name);
  if (!p) {
    p = fetch(`${MAP_BASE()}packs/${name}.json`).then((r) => { if (!r.ok) throw new Error(`Map pack ${name}: ${r.status}`); return r.json(); });
    p.catch(() => packs.delete(name));
    packs.set(name, p);
  }
  return p;
}
async function unpack(b64: string | undefined): Promise<ArrayBuffer> {
  if (!b64) return new ArrayBuffer(0); // nothing there (outside the area, or a glyph range not shipped)
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
let protocolAdded = false;
function addBasemapProtocol() {
  if (protocolAdded) return;
  protocolAdded = true;
  maplibregl.addProtocol('srcmap', async ({ url }) => {
    const t = /^srcmap:\/\/tiles\/(\d+)\/(\d+)\/(\d+)/.exec(url);
    if (t) {
      const [z, x, y] = t.slice(1).map(Number);
      const pack = z <= 12 ? 'low' : z === 13 ? `13-${x}-${y}` : `13-${x >> 1}-${y >> 1}`;
      try { return { data: await unpack((await loadPack(pack))[`${z}/${x}/${y}`]) }; } catch { return { data: new ArrayBuffer(0) }; }
    }
    const g = /^srcmap:\/\/fonts\/([^/]+)\/([\d-]+)/.exec(url);
    if (g) return { data: await unpack((await loadPack('fonts'))[`${decodeURIComponent(g[1])}/${g[2]}`]) };
    throw new Error(`Unknown map resource: ${url}`);
  });
}
function basemapStyle(): string | maplibregl.StyleSpecification {
  if (import.meta.env.VITE_MAP_STYLE_URL) return import.meta.env.VITE_MAP_STYLE_URL;
  addBasemapProtocol();
  const s = structuredClone(basemapJson) as unknown as maplibregl.StyleSpecification & { sources: Record<string, { tiles?: string[] }> };
  s.sources.openmaptiles.tiles = ['srcmap://tiles/{z}/{x}/{y}'];
  s.glyphs = 'srcmap://fonts/{fontstack}/{range}';
  s.sprite = `${MAP_BASE()}sprites/ofm`;
  return s;
}
/** The area the shipped tiles cover, with a little room: the map doesn't pan off into blank tiles. */
const BASEMAP_BOUNDS: [[number, number], [number, number]] = [[4.12, 51.1], [4.61, 51.42]];
const ANTWERP: [number, number] = [4.412, 51.213];
const STATUS_DRAW_ORDER: Record<StationStatus, number> = { healthy: 0, attention: 1, offline: 2, critical: 3 };

/** Draw the status glyphs as map images, so map and UI share one shape language. */
/** Draws a status shape centred at (m, m) with radius r. White edge only when it sits on the map. */
function drawShape(g: CanvasRenderingContext2D, status: StationStatus, m: number, r: number, px: number, edge: boolean) {
  const col = STATUS_META[status].hex;
  g.lineJoin = 'round';
  g.lineWidth = 2.5 * px; g.strokeStyle = '#ffffff'; g.fillStyle = col;
  g.beginPath();
  if (status === 'offline') {
    g.arc(m, m, r - px, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    g.lineWidth = 3 * px; g.strokeStyle = col; g.stroke();
    g.beginPath(); g.moveTo(m - r * 0.55, m + r * 0.55); g.lineTo(m + r * 0.55, m - r * 0.55); g.stroke();
    return;
  }
  if (status === 'healthy') g.arc(m, m, r, 0, Math.PI * 2);
  if (status === 'attention') { g.moveTo(m, m - r); g.lineTo(m + r, m + r * 0.8); g.lineTo(m - r, m + r * 0.8); g.closePath(); }
  if (status === 'critical') { g.moveTo(m, m - r); g.lineTo(m + r, m); g.lineTo(m, m + r); g.lineTo(m - r, m); g.closePath(); }
  if (edge) g.stroke();
  g.fill();
}

function glyph(status: StationStatus | 'record', selected = false): ImageData {
  const px = 2; // pixel ratio
  const size = (selected ? 48 : status === 'healthy' ? 18 : status === 'record' ? 16 : 24) * px;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const m = size / 2;
  if (status === 'record') {
    const sq = size - 6 * px;
    g.fillStyle = '#ffffff'; g.strokeStyle = '#0a2342'; g.lineWidth = 2.5 * px;
    g.beginPath(); g.roundRect(3 * px, 3 * px, sq, sq, 2 * px); g.fill(); g.stroke();
    return g.getImageData(0, 0, size, size);
  }
  if (selected) {
    // Selection is an interaction state, not a fifth status: translucent navy halo, white disc, 2 px navy ring, the
    // shape inside. Navy is no status colour, so the halo adds weight without reading as one.
    g.beginPath(); g.arc(m, m, m, 0, Math.PI * 2);
    g.fillStyle = 'rgba(12, 35, 64, 0.16)'; g.fill();
    g.beginPath(); g.arc(m, m, 15.5 * px, 0, Math.PI * 2);
    g.fillStyle = '#ffffff'; g.fill();
    g.lineWidth = 2 * px; g.strokeStyle = '#0c2340'; g.stroke();
    drawShape(g, status, m, status === 'healthy' ? 6 * px : 8.5 * px, px, false);
    return g.getImageData(0, 0, size, size);
  }
  drawShape(g, status, m, m - 2.5 * px, px, true);
  return g.getImageData(0, 0, size, size);
}

export function MapView({ stations, records, selectedId, onSelect, fitKey, bottomInset = 60 }: {
  stations: StationView[];
  records: VmmRecord[];
  selectedId?: string;
  onSelect: (id: string) => void;
  /** Changes when filters change; the map refits to the visible stations. */
  fitKey: string;
  /** Space kept clear at the bottom when fitting (the field map floats a task card there). */
  bottomInset?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const stationsGeo = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: stations.map((s) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] },
      properties: { id: s.id, name: s.name, status: s.status, label: STATUS_META[s.status].label, order: STATUS_DRAW_ORDER[s.status] },
    })),
  }), [stations]);

  const recordsGeo = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: records.map((r) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [r.lng, r.lat] },
      properties: { id: r.id, date: r.date, method: r.method ?? 'record' },
    })),
  }), [records]);

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: basemapStyle(),
      maxBounds: BASEMAP_BOUNDS,
      center: ANTWERP,
      zoom: 12.4,
      minZoom: 10,
      maxZoom: 18,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.current = m;
    // Fall back only if the basemap style itself never arrives. Slow tiles, a failed tile or a missing sprite
    // icon aren't failures, and if the style arrives late the real map replaces the fallback.
    let styleOk = false;
    m.once('style.load', () => { styleOk = true; setFailed(false); });
    const timeout = setTimeout(() => { if (!styleOk) setFailed(true); }, 15_000);
    m.on('error', (e) => {
      const ev = e as unknown as { tile?: unknown; sourceId?: string };
      if (!styleOk && !ev.tile && !ev.sourceId) setFailed(true);
    });

    m.on('load', () => {

      clearTimeout(timeout);
      setFailed(false);
      // Gentle brand tint on the basemap.
      for (const layer of m.getStyle().layers ?? []) {
        if (layer.type === 'fill' && /water/.test(layer.id)) m.setPaintProperty(layer.id, 'fill-color', '#cfe7ea');
        if (layer.type === 'background') m.setPaintProperty(layer.id, 'background-color', '#f4f6f8');
      }
      (['healthy', 'attention', 'critical', 'offline'] as StationStatus[]).forEach((s) => m.addImage(`st-${s}`, glyph(s), { pixelRatio: 2 }));
      m.addImage('rec', glyph('record'), { pixelRatio: 2 });
      (['healthy', 'attention', 'critical', 'offline'] as StationStatus[]).forEach((s) => m.addImage(`sel-${s}`, glyph(s, true), { pixelRatio: 2 }));

      // City of Antwerp boundary (NGI/IGN, municipality 11002): the area SRC covers.
      // Everything outside is dimmed so neighbouring towns on the basemap don't read as covered.
      m.addSource('city', { type: 'geojson', data: new URL(`${import.meta.env?.BASE_URL ?? './'}data/antwerp-boundary.json`.replace('//data', '/data'), window.location.href).href });
      m.addLayer({ id: 'city-outside', type: 'fill', source: 'city', filter: ['==', ['get', 'kind'], 'outside'], paint: { 'fill-color': '#e3e8ee', 'fill-opacity': 0.78 } });
      m.addLayer({ id: 'city-line', type: 'line', source: 'city', filter: ['==', ['get', 'kind'], 'boundary'], paint: { 'line-color': '#087e8b', 'line-width': 2.5, 'line-opacity': 0.9 } });
      m.addSource('records', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addSource('stations', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addSource('selected', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

      m.addLayer({ id: 'records', type: 'symbol', source: 'records', layout: { 'icon-image': 'rec', 'icon-allow-overlap': true } });
      m.addLayer({
        id: 'stations', type: 'symbol', source: 'stations',
        layout: {
          'icon-image': ['concat', 'st-', ['get', 'status']],
          'icon-allow-overlap': true,
          'symbol-sort-key': ['get', 'order'],
        },
      });

      // Selected marker drawn last, so it always sits above neighbouring stations.
      m.addLayer({ id: 'selected', type: 'symbol', source: 'selected', layout: { 'icon-image': ['concat', 'sel-', ['get', 'status']], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });

      const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'src-tip' });
      const show = (html: string, at: maplibregl.LngLat) => tip.setLngLat(at).setHTML(html).addTo(m);
      m.on('mousemove', 'stations', (e) => {
        m.getCanvas().style.cursor = 'pointer';
        const f = e.features?.[0];
        if (f) show(`<strong>${f.properties.name}</strong><br/><span>${f.properties.label} · ${f.properties.id}</span>`, e.lngLat);
      });
      m.on('mouseleave', 'stations', () => { m.getCanvas().style.cursor = ''; tip.remove(); });
      m.on('mousemove', 'records', (e) => {
        const f = e.features?.[0];
        if (f) show(`<strong>Public rat record</strong><br/><span>VMM · ${fmtDate(f.properties.date)} · ${f.properties.method}</span>`, e.lngLat);
      });
      m.on('mouseleave', 'records', () => tip.remove());
      m.on('click', 'stations', (e) => {
        const id = e.features?.[0]?.properties.id;
        if (id) onSelectRef.current(id);
      });
      setReady(true);
    });
    return () => { clearTimeout(timeout); m.remove(); map.current = null; };
  }, []);

  // Data updates.
  useEffect(() => {
    if (!ready || !map.current) return;
    (map.current.getSource('stations') as GeoJSONSource).setData(stationsGeo);
  }, [ready, stationsGeo]);
  useEffect(() => {
    if (!ready || !map.current) return;
    (map.current.getSource('records') as GeoJSONSource).setData(recordsGeo);
  }, [ready, recordsGeo]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const s = stations.find((x) => x.id === selectedId);
    (map.current.getSource('selected') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: s ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [s.lng, s.lat] }, properties: { status: s.status } }] : [],
    });
    if (s) {
      const b = map.current.getBounds();
      if (!b.contains([s.lng, s.lat])) map.current.easeTo({ center: [s.lng, s.lat], duration: 600 });
    }
    // Only react to selection changes; station data updates shouldn't move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedId]);

  // Fit to the visible stations when filters change. A map that is hidden (the phone console's Map tab before it's
  // opened) has no size: fitting then gives a broken camera and a blank map, so the fit waits until it's shown.
  const pendingFit = useRef(false);
  const fit = () => {
    if (!map.current || !stations.length) return;
    if (!el.current?.clientWidth || !el.current.clientHeight) { pendingFit.current = true; return; }
    pendingFit.current = false;
    const b = new maplibregl.LngLatBounds();
    stations.forEach((s) => b.extend([s.lng, s.lat]));
    map.current.fitBounds(b, { padding: { top: 60, bottom: bottomInset, left: 60, right: 60 }, maxZoom: 15, duration: 700 });
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => {
    if (!ready) return;
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  // Keep the canvas sized when side panels open/close, and run a fit that waited for the map to be shown.
  useEffect(() => {
    if (!el.current || !map.current) return;
    const ro = new ResizeObserver(() => {
      map.current?.resize();
      if (pendingFit.current) fitRef.current();
    });
    ro.observe(el.current);
    return () => ro.disconnect();
  }, [ready]);

  // The map stays mounted even when the fallback shows, so a late basemap can still take over.
  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full" role="region" aria-label="Map of Antwerp with stations and public records" />
      {failed && (
        <div className="absolute inset-0 z-10">
          <SchematicMap stations={stations} records={records} selectedId={selectedId} onSelect={onSelect} />
          {/* Phones: the notice sits at the bottom, since the legend owns the top-left corner there. */}
          <div role="status" className="absolute inset-x-3 bottom-3 rounded-lg bg-surface px-3 py-2 text-center text-[12.5px] text-ink-2 shadow-[var(--shadow-pop)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-3 sm:-translate-x-1/2">
            Basemap unavailable right now. Showing station positions only.
          </div>
        </div>
      )}
    </div>
  );
}
