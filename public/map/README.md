Basemap for the Antwerp area, shipped with the app because the artifact viewer blocks requests to other hosts.

- `packs/low.json` (zooms 10-12) and `packs/13-{x}-{y}.json` (a zoom-13 tile and its four zoom-14 tiles): OpenMapTiles
  vector tiles from OpenFreeMap (planet build 20261122), bbox 4.19,51.125 – 4.54,51.395, each tile gzip + base64.
  MapLibre overzooms past 14. The viewer serves only known file types, so binary tiles travel as JSON.
- `packs/fonts.json`: Noto Sans glyph ranges 0-255, 256-511, 8192-8447. `sprites/`: OpenFreeMap sprite ofm_f384.
- The style (OpenFreeMap Positron) is `src/map/basemap-style.json`; TILES, GLYPHS and SPRITE are filled in at runtime with this page's address.

Map data © OpenStreetMap contributors (ODbL); tiles © OpenMapTiles; served by OpenFreeMap.
