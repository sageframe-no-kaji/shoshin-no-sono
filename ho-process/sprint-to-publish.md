---
created: 2026-07-17
type: sprint-tracker
project: shoshin-no-sono
status: living
---

# Sprint to Publish — punch list

Living tracker for the run from the corpus-inject merge to v1.0. Order is build
order. This file is hot and subordinate: the K6 state memory and the K4
overview win every conflict. Check items off as they land; strike nothing —
if an item dies, say so inline and why.

## Launch target — RULED 2026-12-02 (practitioner)

**v1.0 ships WITH the rivers, the lake and the capital, AFTER the keisaku
cutover** — the full plan, taken as one long push. No date is set. The
cutover is therefore on the critical path: it reshuffles the seeded layout
(measured, in K6), so the public map launches on the post-cutover island and
never rearranges in public. **Fallbacks, in this order, if the push
cannot reach that:** (second) ship with the rivers, lake and capital BEFORE
the cutover and accept one public reshuffle; (third) ship without them
before the cutover and add them in v1.1. Proposed but NOT ruled: the Survey Office
(ho-08.6), the theme navigator (session 15) and the "how it works" page may
trail the launch. Required path, in order: close ho-08 (§1) → the verso (§2)
→ interaction (§3) → chrome (§4) → mobile (§5) → the cutover → publish (§7).

## 1. The Range (ho-08) — closed December 10, 2026

- [x] **Succession-carrier Think** — RULED 2026-07-17. (1) Descent/succession
      gets **no field mark**: the ranges replaced lineage as the structural
      story; the verso carries the four remaining lineage edges in text. The
      false edge (hozo `descends_from` kanyo) struck from works.json,
      practitioner-ruled. (2) **Rivers carry `argues_for`** — six real edges,
      essays arguing for distant peaks: a river rises on the argued-for peak
      and flows to the town/city that argues for it. Working intent: the
      rivers converge and **end as a lake at the CI city** (lakeshore city at
      the confluence); the design session tests lake vs through-flow.
      Session 10's gate is satisfied: nothing takes the ridge — it belongs
      wholly to ranges.
- [x] **Session 10 design** — RAN 2026-07-17, exported to
      `design/claude-design/exports/session-10-ranges/`. The synthesis (A+B)
      is the ruling: a range is ONE summed relief surface — members share a
      contour field and the ridge is never drawn, it is the crest where the
      shared contours pinch at the col; closeness is how high the col holds
      (massif barely dips → suite drops to a common floor → kindred never
      joins); sub-peaks are shoulders because their col stays high. Range
      names arc along the spine in a second-read register; range-colored
      beacons stay a separable option (colors still null).
- [x] **Session 10 wired into the tester** — same day. The Indexer grew the
      family API; `src/ranges.js` lays clusters (spine layout, sub-peak
      nesting, child-range groups, extent-aware scatter) and injects
      heightfield-only saddle bumps per the closeness ladder; range names +
      beacon-color plumbing render on the cartography page under a new
      unlocked `ranges (session 10)` tuner section.
- [x] **Range marks re-ruled against real density** — same day, practitioner-
      ruled. The emergent-only synthesis drowned in the crowded field (the
      ambient terrain fills every col, so the binding read nowhere and its
      dials expressed nothing). Ruling: variant B's DRAWN crest is revived —
      `src/range-map.js` draws the spine connectors in the closeness ladder's
      line grammar (bold ticked massif → light shared-code → dashed suite
      tie) — and the beacon color channel goes live with a muted-earth
      fallback palette (`families[].color` still wins when written). The
      tuner section slimmed to JUST the expressing controls: crest weight,
      crest ticks, beacon color mix. Saddle field + placement + names ride
      as fixed support.
- [x] **Density triage** — practitioner-ruled 2026-07-17 evening. (1) The
      ARCHIVED works are off the recto entirely (no massif, town, beacon,
      label, or weight in any threshold) — the five pre-history pieces are
      catalog + verso citizens; the corpus-floor horizon line still marks
      where the record begins, but the visual "pre-history floor" of ho-07.1
      is now verso-only. (2) The sea datum re-referenced: fraction of the
      tallest SINGLE summit, not the summed field max — range stacking had
      raised the waterline ~50% and drowned every low single into open
      water. (3) Town labels relocate (down, then either flank) before
      dropping — the emergence drew every town's name and the resting
      collision pass was silently deleting them ("appeared then
      disappeared"). By-feel landing DONE 2026-07-18 (the saved state landed
      as code defaults).
- [x] **River + city design session** (session 11) — prompt authored
      2026-07-19 (`design/claude-design/session-11-rivers-and-city.md`); RAN
      2026-07-20, exported to
      `design/claude-design/exports/session-11-rivers-and-city/`. Three
      panels on one landform: A Pooled (lake), B Through-flow, C Widening;
      the session recommended A. **RULED 2026-12-02 (practitioner):**
      - **A, with the lake's outline taken from the terrain's OWN CONTOUR** —
        a carved basin, not a drawn ellipse — filled in the existing waterline
        grammar (the Tolkien inland seas are the reference). This is a named
        exception to session 2's "lakes rejected — too geometric, and no
        meaning in the grammar": the lake now has a meaning (where the
        `argues_for` arguments pool) and its shape is the land's.
      - **An inland sea by default**; an outlet is allowed where the terrain
        makes it clearly better.
      - **Rivers** are a tapering line on true descent; the ground must agree
        with them (contours V upstream) — a narrow notch along each river's
        path, not whole flanks tilted. A river that cannot reach the lake
        honestly runs to the sea; the terrain is not forced.
      - **Constructive Interference is the Substack alone — a writing, the
        CAPITAL CITY, never a mountain** — on the lake shore, **seated under
        the Interference range** (below), sized by what it publishes. Medium
        sits beside it as a smaller venue town (LinkedIn possible, needs an
        entry). Every essay keeps its own town.
      - **Resident vs collected:** essays that document no particular work
        live in the capital and draw SOLID; essays with a town of their own
        elsewhere that are published through it draw OPEN (outlined).
      - **Landmarks:** the capital carries one solid landmark of its own plus
        one open landmark per city it publishes (derived from the city-size
        threshold, not a fixed count).
      Sketch of the capital options (real terrain, seed 12345, rough):
      `design/samples/city-capital-vs-districts.html`.
- [x] **Family set — RULED 2026-12-02 (practitioner, via the keisaku
      reconciliation): shoshin's ranges stand, with additions.** Design
      against this; `works.json` is NOT edited here — keisaku delivers it
      through the projection. All ten existing ranges and their nesting stay.
      NEW range **Interference**, nested inside Kekkai: Destructive
      Interference (summit), Kiku, Voice DNA, Superposition, Impedance; Shodō
      and Sutra remain Kekkai's own summits. The interference site is NOT a
      work — its link rides on the Interference range (the site keeps its
      title "Constructive Interference" for now; no rename this week). NEW
      range **Endeavors** (kindred): atmarcus-net as peak, plus the three
      ventures. STILL OPEN, coming separately: the Sageframe peak, and where
      hitoiki, zfs-actually and sageframe-net sit. The distinction this
      carries: the Interference range PRODUCES the writing; the Constructive
      Interference capital is the DISCUSSION of it.
- [x] **Author the rivers / lake / capital ho** — AUTHORED 2026-12-02 and
      SPLIT in two: `ho-process/hos/ho-08.1-the-water.md` (lake, rivers, field
      deformations) and `ho-process/hos/ho-08.2-the-capital-and-the-towns.md`
      (the capital, venues, boroughs). Ruled the same day (practitioner): not
      every river reaches the lake — mountain lakes and other outlets are
      fine; towns never land on one another — towns that would become
      Voronoi neighbourhoods or boroughs of one town; one antagonist review
      covers both hos, after ho-08.2 is built.
- [x] **Build ho-08.1 — the water.** BUILT 2026-12-02 (`176b032`): lake,
      rivers, mountain lakes, the seed proofs, the tester dials. Every
      deformation dial defaults to zero.
- [x] **Land ho-08.1's dials by feel** — LANDED 2026-12-03 (practitioner);
      the page defaults and the proof setting sit at the landed values. Water
      is blue: rivers and lakes the lightest of blues, the sea a pale wash.
- [ ] **ASIDE (practitioner, 2026-12-03): the rune medallion in the wind
      rose's hub is cut off** — only its top half shows. Not looked into yet
      (`src/rose-map.js`, the hub chop).
- [x] **Answers taken ahead of the remaining ho-08 work — practitioner,
      2026-12-04** (each removes a Think question from a later session):
      - **Endeavors — where:** wherever there is room in the sea, or seeded
        at random with room made sure of. Not a fixed side.
      - **Endeavors — one island or several:** OPEN. The practitioner asked
        for thoughts: an archipelago, or a single island with three peaks.
        The agent recommends an archipelago (a main island for atmarcus-net
        with three islets close by, under one range name): the range is
        `kindred`, the grade that never joins, and the sea makes that literal.
        This reopens the 2026-12-03 "ONE ISLAND" wording; not yet ruled.
      - **Endeavors — essays:** there are none today; when there are, they
        become towns there.
      - **Twin peaks (`paired_with`):** wanted, and natural saddles are
        enough — "peaks near one another form natural saddles". Nothing was
        abandoned: the ranges already raise saddle ground between members,
        which covers Sutra ↔ Shodō (Kekkai) and Forteller ↔ Pālana (Shōjiki).
        The third pair, Satori ↔ Glassroom, is in no range, so nothing places
        them together; the build item is to seat a rangeless pair side by
        side so the saddle forms on its own. No new mark.
      - **Beacon colours:** each range its own colour, muted as they are now,
        "super subtle". The fallback palette is the direction; what remains
        is to write the colours into `families[].color` (upstream, keisaku).
      - **Monastery mark:** yes, for v1. What it was: Pink Teaming is a peak
        that is also a place writing is published, so it needs no town — it
        carries a monastery on the mountain instead. No design exists yet.
        The practitioner asked whether it is the Sageframe rune; the rune is
        the cartouche's chop and the rose's hub, not this. Needs a small
        design decision.
      - **Roads and trails over water:** simple bridges — two thin lines, one
        on each side of the route where it crosses. Two dials: line weight
        and offset distance.
      - **The lake's name:** it should have one. It has none today — nothing
        is drawn, and the code calls it "the lake". The name is the
        practitioner's to give.
      - **The lake under a filter:** RULED the same day, once asked in plain
        words — the lake is always there, whatever filter is on.
      - **Endeavors, ruled the same day:** an archipelago, one island for
        each work in the range — "however many islands there are" (four
        today: atmarcus-net and the three ventures) — labelled "the Endeavor
        Archipelago". This supersedes the 2026-12-03 "ONE ISLAND" wording.
      - **Monastery mark, ruled the same day:** "a small town ON the mountain
        there. 100%." So the mark is a settlement seated on Pink Teaming's
        own slope or summit, not a symbol.
      - **The lake's name, ruled the same day: Lake Coherence.** Waves that
        agree are coherent; that is what makes interference constructive, and
        it is why the capital stands on its shore. It has no label on the map
        yet — drawing the name is a build item for the ho-08 remainder.
      - **IDEA (not ruled, "we will visit that later"): the theme chips may
        stop changing the topography and only change what is LABELLED.**
        Today a chip sinks the works that do not match. If chips only chose
        labels, the terrain would be one terrain under every filter — which
        would also retire the whole class of filtered-terrain cases the
        ho-08.1 / ho-08.2 review spent most of its findings on (the lake
        under a filter, filtered outlets, drowned works). It belongs with the
        ho-09 Think, beside the quiet-map and zoom ideas.
- [x] **The Endeavor Archipelago (ho-08.3)** — DONE 2026-12-05: built, landed by feel, reviewed (two passes, Pass) and closed; a chain of small islands in a fixed strip, upper left or lower middle. UPSTREAM before the cutover: keisaku writes the importances as 6 / 5 / 5 / 3. Original entry — RULED 2026-12-03
      (practitioner): a later ho of its own (ho-08.3), after ho-08.2. It
      changes the range layout; the Endeavors works are not in the catalog
      until the cutover, so it is built and proven against the modelled
      catalog. AUTHORED 2026-12-04
      (`ho-process/hos/ho-08.3-the-endeavor-archipelago.md`); its eight Think
      questions RULED the same day, every recommendation taken: a seeded sea
      region the main land is rolled down across; compact islands on an
      `island scale` dial; channels made by the field; Endeavors out of the
      main scatter, by name (`ARCHIPELAGO`); the name in the range register,
      set straight; islands stay islands under a filter; an essay's town
      stands on its island; antagonist review yes. Measured: the projection
      lists three members today (Blueprint at launch), and the ventures carry
      no importance, which this repo's validator requires. IMPORTANCES RULED
      the same day (practitioner): atmarcus.net 10, Blueprint for Creativity
      9, Alone Together 7, Maitri Massage 3 — logged in the ho, the fixture
      uses them, keisaku told to write them upstream. Next: build it.
- [x] **Build ho-08.2 — the capital and the towns.** BUILT 2026-12-04
      (`445791d`, `d982b01`, `7f2e11c`): the venue query, the capital on the
      lake shore, Medium and the hamlet beside it, river towns, boroughs,
      outlined collected essays, the capital's landmarks, six tester dials.
- [x] **Land ho-08.2's dials by feel** — LANDED 2026-12-04 (practitioner),
      with four fixes from the first look (towns kept apart, boroughs sized by
      weight, outlined buildings shaded, clearings drawn before buildings) and
      the capital's name set on the city in italic capitals. ho-08.2 CLOSED.
- [x] **The joint antagonist review of ho-08.1 and ho-08.2** — RAN
      2026-12-04, three passes by an independent Codex reviewer; two repair
      rounds inside the hos (`6c16de1..3894c9e`, tests 662 → 750). ACCEPTED
      by the practitioner; both hos CLOSED. Records:
      `ho-process/reviews/shoshin-ho-08.1-08.2/`.
- [x] **Towns off the summits (ho-08.45).** Andrew accepted the lakeshore spacing on December 10. All 32 standard maps clear the summit cloister. The 48-map spacing check found no overlapping buildings.
- [x] **Land ho-08.7, 08.8 and 08.9 together.** The fixed lake and range
      colours, the slimmer bridges and the water-before-towns opening are on
      local `labs`. The independent review of `99711ff` returned six findings
      and a copy correction. Opus repaired them at `8cedbbc`, and all 1,489
      tests passed. Andrew accepted the slimmer bridge width and the parent closed. [Local inspection page](http://localhost:8788/design/samples/ho-08-finish/#bridges).
- [x] **`paired_with` twin peaks.** Glassroom stands beside Satori. The two
      in-range pairs keep their range seats. Rangeless companion peaks follow
      the same seating rule. Gap landed at 0.65.
- [x] **Monastery on Pink Teaming.** The cloister surrounds the summit beacon.
      Half-width 9 px, pink 0.95. Andrew accepted ho-08.4 on 2026-12-09.
- [x] **Implementation.** The opening uses catalog ordinal, then the
      date fallback, with tied ranks on the same beat. The range placement,
      capital, lake and rivers are built. Range beacons use Shoshin’s muted
      colours until Keisaku supplies a catalog colour for the family.
- [x] **Ho-08 closed December 10.** Bridges account for dry islands. Visibility of filter-sunk peaks carries to ho-09. Wave seams, concave-inlet trimming and road weight by settlement size remain polish.

## Side — the relief sketch (instrument, off the punch-list path)

- [x] The tester grew a second plate: the build as an oblique pen-and-ink DEM.
      Two styles landed: the profile engraving (accepted) and a first
      ridge-and-fall-line attempt (REJECTED 2026-07-18 — outline on empty
      paper, no tonal mass; the practitioner wants it RENDERED: shadow flanks
      as dark wash, white summits, real). An agent rework toward tonal fills
      was stopped mid-flight and discarded — the problem is design, not code.
- [x] **Session 12 design (side-session)** — "how does the relief render?"
      Farmed to Claude Design 2026-07-18: prompt at
      `design/claude-design/session-12-relief-render.md`, and a standalone
      harness with the REAL heightfield (seed 12345) + both current renderers
      inlined uploaded to the design project as
      `Relief Harness - Session 12.html`. CLOSED 2026-07-19 — the pencil relief
      landed behind the toggle (`reliefPencilSvg` in `src/relief-map.js`:
      hachure tone, engraved sea, cased coastline, crest lines, sea margin,
      towns, beacons, draped roads/trails, cardinal quarter-turns, cliff
      emphasis), all dialed and landed by feel.
- [x] **The relief plate's home — RULED 2026-07-25 (practitioner): THE VERSO.**
      The oblique DEM is not instrument-only; it ships on the back of the map.
      This had never been written down — it lived only in conversation — and it
      is a design INPUT to session 14, not a follow-up: "how does a member roll
      read as type" is a different question once the page carries a rendered
      relief plate. Placement work, not build work — `src/relief-map.js` is
      already built, tested and dialed. Open at session 14: how large, where in
      the verso's vertical order, and whether it is one plate or a per-range
      detail. ← FOLDED INTO SESSION 14 BELOW

## 2. The Verso (ho-08.5)

- [ ] **Verso register design session** (session 14 — renumbered 2026-07-19; 11 is the rivers) — typography, density, how a
      member roll reads. Much lighter than the face sessions: type and layout only.
      **Scope now includes the relief plate** (ruled 2026-07-25, above): the
      verso is a text page with a rendered oblique DEM on it, and the prompt
      must say so — size, position in the vertical order, one plate vs
      per-range detail, and how the type register holds beside it.
- [x] **Author the ho-08.5 per-ho doc** — content spec is the practitioner's draft:
      top-to-bottom the way the territory is organized. *The Ranges* (all ten:
      closeness, portfolio-register description, member roll — summit with amber
      beacon, peaks, sub-peaks with anchors; nesting shown; every name links to
      its canonical home; bar = height; left number = emergence position) →
      *Standing Alone* (the rangeless mountains, Pink Teaming at 10 leading) →
      *The Towns* (every essay with its roads: documents with strength-graded
      amber dots, argues_for).
- [ ] **Build** — gazetteer + legend + survey notes/colophon, all from Indexer
      queries; retire the grid (supersedes ho-03's surface, forward-only).

## 2.5 The Survey Office (ho-08.6, inserted 2026-07-19)

- [x] **ho-08.6 authored** (2026-07-19, `5a05b8b`) — `ho-process/hos/ho-08.6-the-survey-office.md`: the
      keisaku status page — status board of all projects (availability +
      in_production from keisaku's public projection, live upstream since
      keisaku ho-09.1) AND the public demonstration of keisaku's data
      design/flow. Linked FROM the keisaku peak on the map; lives on/off the
      verso. Schema cross (schema.json + validate + Indexer) can start now;
      the verso door waits on ho-08.5.
- [ ] **Think decisions** — name/door, verso-section vs sibling surface, how
      much keisaku shows, badge grammar (all logged in the ho doc).

## 3. Interaction layer (ho-09) — ties front and back

- [ ] **The dynamic star (design session 15) — PROMPT AUTHORED 2026-07-19 (`design/claude-design/session-15-theme-navigator.md`)** — the theme navigator:
      the pinkteaming-navigator mechanic as an instrument — eight arms at live
      theme weights, click-an-arm drives the Gate's theme filter, the active
      arm sets full-ink. This is the session-13 prompt's data semantics
      returning as a NEW instrument (ho-09/verso territory), NOT a reopening
      of the furniture rose — the supersession boundary is recorded in
      design/claude-design/session-13-wind-rose-outcome.md.
- [ ] Click-through from map marks to canonical homes.
- [ ] Card overlays; "read more" resolves to gazetteer anchors on the verso.
- [ ] The flip — the gesture that turns the map over and back.
- [ ] **IDEA (practitioner, 2026-12-03, not ruled): the map opens quiet and
      fills in.** The map is very dense, and it has to be readable as a way
      into the work. At rest it shows only the ranges and the major peaks;
      the rest — minor peaks, towns, roads, trails, their names — fades in
      under the pointer or as the reader zooms in. Open questions for its
      Think: what counts as "major" (an importance threshold, or each
      range's summit); whether the trigger is hover, zoom, or both (the map
      has no zoom today); how it combines with the theme filter, which
      already sinks non-matching works but removes nothing from the page;
      what a touch screen does instead of hover. It belongs with ho-09 or as
      its own ho beside it, and likely wants a design session first.
- [ ] **IDEA (practitioner, 2026-12-04, not ruled): zoom, pan, and a
      minimap.** The reader zooms into the map and pans around it. A small
      copy of the whole map sits in a corner with a rectangle marking the
      part now in view. Navigation works both ways: drag the map itself, or
      move the rectangle in the minimap. The wind rose could be the
      navigator button — the control that opens or drives this. And what
      can be READ scales with the view: as the reader moves in, more of the
      map's names and marks appear; pulled back, fewer. This is the same
      thought as the 2026-12-03 idea above (the map opens quiet and fills
      in) and gives it its trigger — zoom — so the two belong in one Think.
      Open questions for it: whether the rose stays furniture and gains a
      second job or becomes a control (session 13 landed it as furniture;
      session 15's dynamic star is a separate instrument); where the minimap
      sits among the cartouche, the key and the rose, which already hold
      three corners; what sets the reading scale — label size held constant
      on screen while the map grows, or thresholds that admit smaller works
      at each zoom; how touch pans and zooms; and what the URL carries, since
      the Gate owns it and a view is a door like a filter is.

## 4. The Chrome

- [ ] Design discussion: what page/frame holds shoshin at sageframe.net — if any.
      New scope, not in the Kamae chain; small.

## 5. Mobile (ho-13, pulled forward of authoring)

- [ ] Decorative cartography on narrow viewports; tap drops into the verso;
      URL state preserved. Required for v1 — practitioner ruled 2026-07-17.

## 6. "How it works" page

- [ ] New ho to author: walkthrough with live slider examples and code.
      Practitioner has samples to show. The one item that may trail publication
      without cost.

## 7. Publish

- [ ] **Record the replan decision** — Phase 3 (Steward/Scribe/Founder,
      ho-10–12.5) deferred to v1.5; the keisaku corpus pipeline did the
      hydration job Phase 3 existed for. Decided out loud, recorded in K6 and
      at the K4 phase-2 checkpoint entry.
- [ ] **The keisaku cutover lands first** (keisaku ho-09.2) — works.json
      comes from the projection: the Interference range (nested in Kekkai),
      Endeavors, the interference site no longer a work, the Sageframe peak
      once ruled. Re-prove the map across seeds on the new arrangement before
      the merge. Launch waits on this (ruled 2026-12-02).
- [ ] **Accessibility floor** — decide what of ho-14 ships in v1 (the verso is
      already the screen-reader surface; that carries much of it).
- [ ] **README Kamae-3 pass** — still describes the grid (queued since ho-08.5
      insertion).
- [ ] **Deploy pipeline** — Cloudflare Pages + domain (deferred since the ho-03
      era; sageframe-dharma account? — decide at setup).
- [ ] **Merge `labs` → `main`, v1.0** (ho-16's moment, pulled forward).
