# Smart Rodent Control — Operations (MVP)

[![CI](https://github.com/mariamora-product/smart-rodent-control/actions/workflows/ci.yml/badge.svg)](https://github.com/mariamora-product/smart-rodent-control/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-0c2340) ![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-0c2340) ![Tailwind v4](https://img.shields.io/badge/Tailwind-v4-0c2340) ![MapLibre 5](https://img.shields.io/badge/MapLibre-5-0c2340)

A working prototype of a geospatial operations product for municipal pest-control teams. It connects a
**supervisor console** (desktop) with a **field app** for the operators who visit the bait stations, through
one shared set of work orders.

It is set in **Antwerp**. It combines a **simulated** network of smart bait stations with **public rat-control
records** from the Flanders Environment Agency (VMM, CC0). It is not a City of Antwerp service and makes no
claims about real deployments.

Designed by **María Mora**, Lead Product Designer, and built with Claude. Each product and UX decision is in
[`DESIGN_DECISIONS.md`](DESIGN_DECISIONS.md), together with what it replaced and why.

![Supervisor console: station map, attention queue and KPIs with their source](docs/console.jpg)

## Live

- Supervisor console: https://smart-rodent-control.netlify.app
- Field app (mobile): https://smart-rodent-control.netlify.app/field.html

The site deploys to Netlify from `main` (settings in `netlify.toml`). Every push and pull request runs the type
check, the unit tests and the build (`.github/workflows/ci.yml`).

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # domain rules (Vitest)
npm run build      # type check + production build → dist/
```

The app needs no keys and no network access. The data snapshot and the Antwerp basemap ship with it.

## The loop it demonstrates

A station raises an alert. The supervisor creates a work order and assigns an operator. The operator works
through the checklist in the field app, adds photos and the station's condition, and completes it. The console
sees the change straight away. Problems in the field come back to the supervisor as a status, not as free
text:

- **Can't get to it** (blocked or not safe) blocks the task.
- **Out of time** or **need help** puts it on hold.
- **Can't be done** sends it for review.

The supervisor can send any of these back.

To see the loop, open the console and `field.html` in two tabs of the same browser. They stay in sync. The flask
button ("Test events") in each product triggers scenarios: high activity, low bait, a station going offline,
parts ready at the depot, and a reset.

## What works today

**Supervisor console (desktop, tablet and phone)**
- Overview: KPIs that each name their source, a station map with status shapes, a layer of public rat records,
  a district filter and an attention queue.
- Stations: list and detail, with alert reasons, telemetry and its 24 h / 7 d history, work orders and maintenance
  history.
- Interventions: create a work order from an alert or a station. Priority, due date and operator are suggested
  from the alert. You can assign, reassign, complete or cancel, and every change is validated and written to the
  timeline. A work order can only be closed without field evidence if a reason is given, and the order is flagged.
- Parts: "Mark ready at depot" turns a parts request from the field into a pickup task.
- Analytics: the public-data picture (Antwerp against Flanders, records per year and per municipality) and a summary
  of the simulated network, kept apart.

**Field app (mobile, from 360 px)**
- Tasks, Map and Profile tabs. A "new" dot marks tasks the supervisor changed, until the operator opens them.
- Task detail: a checklist where the first tick starts the work, photos, the station's condition and a one-tap
  Complete.
- Parts: "Fitted from my van" records the parts used. "Not in the van · request from depot" holds the task and
  moves its due date to the next working day; the pickup task releases it.
- An OS-style push banner when the supervisor changes something.
- Touch targets of at least 44 px. No hover states inside the app.

**Underneath**
- Status is computed from readings by the rules in `src/domain/rules.ts` and never set by hand.
- One store, persisted in `localStorage` and synced across tabs. It is versioned, and old or corrupt state falls
  back to the seed.
- Seeded and deterministic. Timestamps are relative to the first load, so the demo always looks current.
- The basemap (OpenFreeMap vector tiles for the Antwerp area) is packed into JSON and read through a custom MapLibre
  protocol, so the map works where other hosts are blocked.

## Structure

```
src/
  domain/      types, status rules, checklists, working calendar, seed generator, labels (pure, tested)
  state/       ops store and actions, derived selectors
  lib/         store with cross-tab sync, hash router, time, images
  ui/          design-system primitives, icons, charts, menus, toasts
  app/         console shell, user menu, demo controls
  features/    overview, stations, interventions, analytics, field, start, about
  map/         MapLibre view, schematic fallback, basemap style
public/
  data/        VMM snapshot (see DATA_SOURCES.md)
  map/         packed basemap tiles, glyphs and sprites
  brand/       logo and symbol
scripts/       VMM data preparation
```

## How it was built

I designed SRC and directed its implementation with Claude (Anthropic) as an AI development tool. I defined the
requirements, business rules and acceptance criteria for each change, and reviewed every result in the browser
before accepting it. Claude wrote the code and the tests, and ran the checks.

## Limitations

- **No backend.** Data lives in the browser's `localStorage`, per device. The console opens signed in as the
  supervisor and the field app as one operator.
- **Simulated network.** Stations, readings, alerts, work orders and people are invented. The public records are
  real but are not population counts (see [`DATA_SOURCES.md`](DATA_SOURCES.md)).
- **Testing scope.** The automated suite covers the domain rules. The end-to-end flows and the accessibility audit
  (axe, WCAG 2.2 AA, 26 screens at desktop, tablet and phone sizes) were run in Chromium during development but are
  not part of the automated suite yet. The app has not been tested with assistive-technology users or in other
  browsers.
- **Map coverage.** The bundled basemap covers the Antwerp area up to zoom 14. MapLibre enlarges tiles beyond that.

## License

All rights reserved. See [LICENSE](LICENSE). Data and map credits are in [`DATA_SOURCES.md`](DATA_SOURCES.md).
