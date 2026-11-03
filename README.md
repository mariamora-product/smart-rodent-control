# Smart Rodent Control — Operations (MVP)

MVP of a geospatial operations product for municipal pest-control teams.
Set in **Antwerp**, it combines a **simulated** smart bait-station network with **public rat-control records**
from the Flanders Environment Agency (VMM, CC0, via GBIF). It is not a City of Antwerp service and makes no
claims about real deployments.

## Live

- Supervisor console: https://smart-rodent-control.netlify.app
- Field app (mobile): https://smart-rodent-control.netlify.app/field.html

Deployed on Netlify from `main` (build settings in `netlify.toml`).

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # domain rules + seed tests
npm run build      # production build → dist/
```

## What works today
- **Analytics:** the public data gap (Antwerp vs Flanders), records per year and municipality, and the simulated network
  summary, kept visually separate.
- **Overview:** KPIs with source tags, public rat records layer, station map (schematic until MapLibre lands), status legend/filter,
  district filter, attention queue, station side panel.
- **Station detail:** status and alert reasons, telemetry with a 24 h / 7 d history, work orders and
  maintenance history.
- **Interventions:** create from an alert or station (suggested priority, due date and operator),
  assign, start, complete or cancel with validation, notes and activity timeline.
- **Field app (`#/field`):** mobile operator task list → start → complete with a structured resolution.
- **Test events:** high activity, low bait, station offline, reset. Seeded and reproducible.
- **Persistence:** all changes survive a refresh (localStorage).

## Structure
```
src/
  domain/      types, status rules, seed generator, labels (pure, tested)
  state/       ops store + actions, derived selectors
  lib/         store, hash router, NYC time formatting
  ui/          design-system primitives, icons, charts, toasts
  app/         shell, page header, test events
  features/    overview, stations, interventions, field, about
  map/         map surfaces
```

See `DATA_SOURCES.md` for provenance and `DESIGN_DECISIONS.md` for the reasoning behind the product, UX and engineering choices.
