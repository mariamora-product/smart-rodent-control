# Design decisions

A running log of product, UX and engineering decisions for **Smart Rodent Control**, a
MVP. Each entry: context → decision → why → trade-off. This is the raw material
for the case study.

---

## Product & trust

### 1. Three kinds of evidence, always labelled
**Context.** The product mixes public rat-control records, synthetic station telemetry and
calculated summaries. Conflating them is the fastest way to lose a municipal buyer's trust.
**Decision.** Every number and panel carries a provenance tag: `Simulated IoT` (dashed indigo),
`VMM open data` (solid neutral), `Derived` (dotted teal). Tags sit next to the data, not in a footnote.
**Why.** Each source must stay distinguishable without colour. First done with border styles; since the
badge unification (decision 26) each tag carries its own icon instead, which does the same job and reads faster.
**Trade-off.** Slightly busier UI; accepted because trust is the product's core value.

### 2. Status is computed, never painted
**Decision.** Station status (offline → critical → attention → healthy) is derived from documented
thresholds in `src/domain/rules.ts`. Alerts are produced by the same rules, and the About page renders
the thresholds from the same constants.
**Why.** One source of truth; every alert can explain itself ("Bait at 7% (≤ 10%)").
**Trade-off.** Threshold tuning needs a code change. Acceptable for an MVP; a real product would expose
them as settings.

### 3. "High activity" is relative and absolute
**Decision.** An activity alert needs **both** a ratio over the station's own 7-day baseline **and** a
minimum absolute index.
**Why.** A quiet station tripling from 5 to 15 is noise. A busy one at 2.5× is signal.

### 4. Offline suppresses sensor alerts
**Decision.** When a station is offline, no bait/battery/activity alerts are raised from its stale values.
**Why.** It avoids duplicate, misleading alerts; the actionable problem is connectivity.

### 5. Alerts and work orders have separate lifecycles
**Decision.** Alerts are *events* (open → resolved; there is no separate "acknowledged" step, see decision 29). Work orders are *tasks*
(new → assigned → in progress → completed / cancelled). Explicit rule: completing a work order resolves
its linked alert. Nothing is deleted.
**Why.** This matches how operations teams actually work: one alert may need no task, and one task may
outlive the alert.

### 6. Resolving an alert doesn't rewrite telemetry
**Decision.** If field work doesn't change a reading (e.g. a site inspection after high activity),
the station can stay *Critical* with no open alert. The panel explains this in plain language.
Refilling bait or swapping a battery *does* produce a new reading.
**Why.** Honest data beats a tidy dashboard. This is a deliberate, explainable edge case.

### 7. Human in the loop
**Decision.** The system suggests a priority (from alert severity), a due window (from priority) and an
operator (covers the station's district, lightest open load). The supervisor confirms every one of them.
**Why.** This sets up the later AI-triage feature: the system recommends, a person decides.

### 8. Guard rails on the workflow
- Can't skip states (new → completed), can't start work without an assignee.
- Completing requires a note plus a structured "what was done". Cancelling requires a reason.
- One open work order per alert (duplicate prevention).
- Validation lives in the domain layer; the UI renders only valid next steps and still surfaces errors.

### 1b. Product presentation: sensors shown as a real source
In the UI the station data is labelled **"SRC sensors"**, the way a production product would name its own feed. The
three-source distinction is kept: SRC sensors (teal, radio tower), VMM open data (blue, database), Derived (violet,
calculator). That
the MVP's station network is simulated is documented in README and DATA_SOURCES.

## UX

### 9. Map-first overview, queue on the right
The map occupies most of the screen. The right rail is either the **attention queue** or the
**selected station**, never both. That keeps one decision in focus at a time.
Queue order: untriaged first, then severity, then age.

### 10. Status language that doesn't rely on colour
Healthy = circle, Attention = triangle, Critical = diamond, Offline = hollow circle with a slash.
The same glyph appears on the map, in tables, badges and the legend. The legend also works as the status filter.

### 11. Field app is a separate surface
The operator view (`#/field`) lives outside the desktop shell: large touch targets, a task list sorted
in-progress → priority → due, and one primary action per state. Navigation hands off to the phone's maps
app instead of rebuilding routing.

### 12. Test events are visibly separate
Dashed outline and flask icon. They inject seeded, reproducible events. "Station offline" is labelled as
time-compressed. Reset asks for confirmation.

### 13. Honest empty states
"No recent data" instead of 0 for offline stations. "—" plus "Dataset not connected" for inspections
until the real data is loaded. Analytics is shown as "Soon" rather than as a fake chart.

### 13b. Antwerp, not a disguised New York
**Context.** The first plan used New York because its inspection data is rich. But the concept was born for Antwerp.
**Decision.** The MVP is set in Antwerp, with its real basemap, simulated stations across official districts, and the
VMM rat-control records (Flanders Environment Agency, CC BY via GBIF) as the public layer. Relabelling New York
geography as Antwerp was rejected because it would misrepresent the data.
**Trade-off.** The VMM data is sparser than New York's and focused on watercourses. The UI states that coverage limit
next to the data.

### 13c. The data gap is the story
**Context.** The VMM archive holds only 15 brown-rat records for Antwerp (2016–2024), out of 6,147 across Flanders.
**Decision.** Show that scarcity instead of hiding it.
- The Analytics page opens with "The data gap".
- Station panels say when there are no public records nearby.
- The Overview KPI shows the real count.

**Why.** This is the problem the original concept named: municipalities lack metrics on rat activity and pest control.
The thin public data is the argument for a sensor network.

### 13d. Brand applied as a system
- Oxford Blue `#0A2342`: primary actions, the banner and the logo tile.
- Teal `#087E8B`: accent, data marks, focus and simulated-data tags.
- Tea Green `#C7FFDA`: only on dark surfaces (logo, highlights), where it has contrast.
- Complementary palette for status:
  - Emerald `#36B88E` = healthy.
  - Amber `#F4A261` = warnings / attention.
  - Coral `#EF6B73` = alerts / critical.
- These swatches are light. As text on white they fail WCAG AA (amber ≈ 2:1). So they are used as **fills** (map
  markers, bars, icons, severity stripes). Text uses a darker shade of the same hue (`#1B7155`, `#98500F`, `#B42A35`),
  which passes AA. Status never relies on colour alone: shapes and labels stay.
- Each source tag has its own tint and icon: teal radio tower = SRC sensors, blue database = VMM open data,
  violet calculator = derived. The icon, not the colour, is what tells them apart.

### 18. "Analyze situation": explainable, rule-based, human-approved
**Context.** Supervisors need the "so what" of a station quickly, but a black-box score would erode trust.
**Decision.** On request (never automatically), the station panel shows a situation analysis:
- a summary, observations and numbered next steps;
- an evidence table where each row carries its source tag;
- collapsible limitations and a confidence note.

It is labelled **"Rule-based insight"**. The logic lives in `src/domain/insight.ts`: offline first, then local vs.
area-wide activity (stations within 600 m), and days-to-empty for bait and battery from the 7-day rate.
"Create intervention" pre-fills a draft the supervisor reviews; nothing is created automatically.
**Why.** It is the AI-ready pattern without pretending to be AI. The output shape (summary, observations, actions,
evidence, limitations, confidence note, `requiresHumanApproval`) is the contract an LLM version would have to fill,
so a model can replace the rules later without UI changes.

### 19. Operator stats are for the operator, not a ranking
The field-app profile shows "This week" (Mon–Sat):
- tasks completed, with the change vs last week;
- a per-day chart;
- stations serviced, % on time and average time on site.

There are no comparisons between colleagues; the card says "Only you see these numbers". Team performance belongs to
the supervisor's Analytics, framed as service levels, not individual productivity.

### 20. Working calendar: Sundays are days off
Due dates never fall on a Sunday (moved to Monday 09:00); the supervisor can't pick one either. The seed has no human
activity on Sundays. On a Sunday the field app shows "Day off" and "First up · Monday".

### 21. The field app is personal
One signed-in operator, with a single-sign-on style entry screen (no fake password) and a profile with sign-out.
The earlier "switch operator" control was a demo shortcut that broke the product's logic, so it was removed.

## Engineering

### 14. Minimal dependencies
React and MapLibre are the only significant runtime dependencies. The store (~60 lines, on
`useSyncExternalStore`), the hash router, the icons and the charts are in-house.
**Why.** Small, auditable surface; every library must earn its place (brief §6).
**Trade-off.** Hand-built charts cover only what the product needs.

### 15. Hash routing
Static hosting on Netlify with no rewrite rules. Deep links work (`#/interventions/WO-1004`).

### 16. Deterministic seed, relative time
The seed fixes values; timestamps are relative to first load, so the MVP always looks current and a
reset always reproduces the same network.

### 17. Persistence
State persists to `localStorage` (versioned key). Corrupt or old state falls back to the seed.
Enough for a single-user MVP; no backend required.

---

## Open items
- Rule-based triage insight, then optional LLM triage behind a server route.
- Vector (SVG) version of the logo; the app currently uses PNGs extracted from the supplied artwork.
- End-to-end and accessibility checks as an automated suite (today they are run by hand during development).

## Provenance of the concept
The concept originated in a 2019 hackathon run by Minsait (Indra) on the Onesait Platform within the EU
Horizon 2020 SELECT for Cities programme (Antwerp and Helsinki). The team was two designers and one
developer. This build is a ground-up redesign; no screens from the original app are reused.

## 22. State colours as full ramps
Amber states were drawn with the palette swatch (#F4A261) for fills and a brown (#98500F) for text, which read as muddy. Amber is now a 50–900 ramp built from the swatch at the same hue: 400 = swatch (marks, bars, dots), 100 = soft backgrounds, 700 (#B8440A) = text and icons. 700 is the darkest step that still reads orange rather than brown and passes WCAG AA (5.4:1 on white, 4.6:1 on amber-100). The `attention*` tokens point at the ramp, so every amber component follows.

Coral (#EF6B73) and Emerald (#36B88E) follow the same model: 400 = swatch, 100 = soft, 700 = text (Coral 700 #CA1B26, Emerald 700 #277B60, both AA on white and on their 100). `critical*` and `healthy*` tokens point at their ramps.

## 23. 44 px touch targets in the field app
An expert review of the field app on a phone viewport measured every interactive element: 7 of 19 were under the 44 px minimum for one-handed use (task-list tabs at 28 px, the profile avatar, the back link and a 14 px toast dismiss). All now meet 44 px; the console keeps its compact controls. The primary action (Complete) already sat in the bottom thumb zone.

## 24. The console can't close field work without evidence
The field app blocked completion until the checklist was done, but the supervisor console could still press Complete with nothing from the field. That broke the prove step of the loop. The rule now lives in the domain: a work order completes only with its checklist finished. From the console, a supervisor can close an in-progress order without field evidence only by giving a reason; the order is flagged and the reason stays in its history. Assignee and due date can now be changed in any open state, logged as a change rather than a new status.

## 25. Demo tools stay out of the page header

"Test events" is how a reviewer drives the demo, not a supervisor action. It
sat next to the page title on every screen, at the same weight as real
actions. It now lives at the foot of the sidebar (in the header only on
phones, which have no sidebar), and its toast names the event type.

## 26. One soft style for badges and tags

Icon tiles, source tags and status badges mixed dark fills, light fills and three border styles (dashed, solid,
dotted). The dashes had a reason: telling the sources apart without colour. But next to everything else they read as
noise, and "dashed" also hints at "placeholder". Everything now uses one soft style: a light tint of the hue with text
in the dark tone of the same hue and a hairline in its own colour. Source tags keep the no-colour distinction through
an icon each. Violet is used only for Derived, because no state in the console uses it.

## 27. The suggested next step moves onto the alert

Decision 18 added an "Analyze situation" panel (later "Explain this station"). In review it mostly repeated what the
station panel already showed: the alert reason, the readings and the evidence. Its only new piece was the next step,
and it offered a second "Create intervention" next to the alert's own. It is gone. Each open alert without a work order
now shows one line, "Suggested: …", from the same rules, and the alert's "Create intervention" opens the dialog with the
matching title. One place, one action, nothing to open or close; healthy stations show nothing extra. The rule-based
analysis in `domain/insight.ts` and its tests stay, so it can come back as a report if supervisors ask for it.

## 28. One rule for interaction colours

Hover and keyboard highlight are neutral grey (`sunken`) everywhere. Selected is the primary navy: a navy fill for a
picked day or quick pick, a navy check in lists, a navy tint with a left bar on table rows, a navy ring on the map. Teal,
the secondary colour, is kept for focus rings, data marks and the SRC sensors tag, so a teal tint never has to mean both
"data" and "you're pointing here". Tea Green stays on dark surfaces only (logo tile, sidebar avatar, counters).
Row and card hover uses `canvas` (the lightest grey), never `sunken`, so soft badges inside a hovered row keep their
edge. Option highlight in menus stays `sunken`, since menus hold no badges.

## 29. No "Acknowledge"

Acknowledge marked an alert as seen without sending anyone. It sat next to Create intervention on every alert, split the
queue into "untriaged" and "acknowledged" and added a state the supervisor had to learn, but changed nothing on the
street: the alert stayed open either way. An open alert now has one action, Create intervention, and the queue orders
alerts without a work order first. (The data model still records when an alert was first handled, through its work order.)

## 30. Parts: the van first, the depot when it isn't there

Operators carry common parts in the van, so the usual case is "Fitted from my van": the parts are recorded on the
work order and nothing waits. Only when a part isn't in the van does the operator request it from the depot. The
task then goes on hold, its checklist pauses and its due date moves to the end of the next working day. The
supervisor marks the parts ready at the depot, which creates a pickup task. When the operator marks it collected,
the original task comes back. The operator never has to say "I have the parts now": closing the pickup does it. A
depot request is not offered once every checklist step is ticked, because the two would contradict each other.

## 31. The task list is the field inbox

The field app had an Updates tab listing every push from the supervisor. Everything an update pointed to was already
in the task list, so the tab repeated it. The tab is gone. A teal dot with a halo marks the tasks the supervisor
changed (on the list and on Next up) until the operator opens them. The tab bar is Tasks, Map and Profile. Red was
ruled out for the dot because red means critical everywhere else in the product.

## 32. The basemap ships with the app

The preview host blocks requests to other domains, so a basemap loaded from a tile server showed an empty grey
map. The Antwerp area's vector tiles, glyphs and sprites are now part of the app, packed as JSON and read through a
custom MapLibre protocol. The same build works on Netlify, and `VITE_MAP_STYLE_URL` can point it at a live tile
server.

## 33. No hover in the field app

The field app is a phone app, and phones have no hover. Hover styles are switched off inside the phone screen,
including on shared components. The exception is the Test events tool (the flask and its menu): it is a desktop
tool for whoever is running the demo, not part of the app.

## 34. The selected marker gets a halo

The selected station was a white disc with a navy ring, which could get lost against busy parts of the map. It now
has a translucent navy halo as well. Filling the disc with the status colour was considered and ruled out: pale
tints lose contrast on the grey basemap, the shape inside already carries the status, and pale orange and pale red
are hard to tell apart at that size. Navy is not a status colour, so the halo can't be read as a fifth status.

