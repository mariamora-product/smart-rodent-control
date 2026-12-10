Basemap for the Antwerp area, shipped with the app because the artifact viewer blocks requests to other hosts.

- `tiles/{z}/{x}/{y}.pbf`: OpenMapTiles vector tiles from OpenFreeMap (planet build 20261122), zooms 10–14,
  bbox 4.19,51.125 – 4.54,51.395 (City of Antwerp plus a margin). MapLibre overzooms past 14.
- `fonts/`: Noto Sans glyph ranges 0-255, 256-511, 8192-8447. `sprites/`: OpenFreeMap sprite ofm_f384.
- The style (OpenFreeMap Positron) is `src/map/basemap-style.json`; TILES, GLYPHS and SPRITE are filled in at runtime with this page's address.

Map data © OpenStreetMap contributors (ODbL); tiles © OpenMapTiles; served by OpenFreeMap.
