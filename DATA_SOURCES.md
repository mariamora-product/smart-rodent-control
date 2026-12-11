# Data sources

## 1. Public: VMM rat-control records (REAL)

| | |
|---|---|
| Dataset | VMM – Rat control occurrences in Flanders, Belgium |
| Publisher | Flanders Environment Agency (VMM), standardised by INBO |
| DOI | https://doi.org/10.15468/wquzva |
| Archive | https://ipt.inbo.be/archive.do?r=vmm-rattenapp-occurrences |
| Version used | 1.249 (archive files dated 29 Oct 2026) |
| Licence | CC0 1.0 (as stated in the archive's `license` field). Attribution is still given as good practice and per INBO data-use norms. |
| Snapshot | `public/data/vmm.json`, bundled. There is no live API call at runtime. |

**Processing** (`scripts/prepare-vmm.py`):
- Species: `scientificName` starts with `Rattus` (brown rat). Other species in the archive (muskrat, beaver, water vole,
  invasive plants) are excluded.
- Map layer: `municipality == "Antwerpen"`, with valid WGS84 coordinates (uncertainty 30 m). Result: **15 records,
  1 Apr 2016 – 4 Mar 2024**.
- Context: Flanders-wide brown-rat counts by year, province and municipality. Result: **6,147 records**, 255
  municipalities; Antwerp ranks #72.
- No other cleaning; nothing is interpolated or modelled.

**What these records are, and are not.**
- Each record is an observation or control action by a VMM trapper, mainly along public watercourses.
- They are not population counts. An area without records is not rat-free; more records usually means more trapping effort.
- The latest year is partial.

To refresh: download the archive, unzip it, run `python3 scripts/prepare-vmm.py occurrence.txt <version>`.

## 2. Simulated: smart-station network (SYNTHETIC)

Station positions, sensor readings, alerts, work orders, operators and the supervisor are invented.
- Generated deterministically from `SEED` in `src/domain/seed.ts`.
- 82 stations across seven Antwerp districts.
- Readings every 2 h for 7 days, with a nocturnal activity pattern.
- Timestamps are relative to first load, so the MVP always looks current.

Positions are sampled near public streets; they are **not** real equipment locations.

**Sample field photos** (`public/field-photos/`, 8 images) are AI-generated with ChatGPT (OpenAI). They show what
field evidence looks like; they are not photos of real stations. The console and the field app label each one
"Sample".

## 3. Derived

Counts, ratios and summaries are computed in the browser from 1 and 2 using the rules in `src/domain/rules.ts`.
No predictive scores, accuracy figures or population estimates are produced.

## Basemap (bundled)

MapLibre GL JS with the OpenFreeMap Positron style and OpenMapTiles vector tiles for the Antwerp area (zooms 10–14),
packed into `public/map/` so the map needs no other host at runtime. Details are in `public/map/README.md`.

Map data © OpenStreetMap contributors (ODbL). Tiles © OpenMapTiles. Style, sprites and tile build from OpenFreeMap.
Glyphs: Noto Sans (SIL Open Font License 1.1).
