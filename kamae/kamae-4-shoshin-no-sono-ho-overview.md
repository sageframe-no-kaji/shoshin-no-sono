# 初心の園 — Shoshin no Sono — Ho Overview

Five phases. Twenty-one planned hos including ho-00, ho-01.5, ho-06.5, ho-08.5, and ho-12.5. Three replan checkpoints, one ship moment. Decisions render inline with the ho that resolves them. Release tags at every phase boundary.

## What this is, and what it is not

This is the build's directional plan, not a contract. The seed and System Design committed to architecture; this document sequences the work that builds it. Hos will split, insert, and reorder as the build reveals what it actually requires — the numbering scheme exists for that. The overview is a living document; the practitioner updates it as hos complete and reveal what the next ones actually need to be.

It is also not a per-ho document. Each ho gets its own scope at session time via `ho-kamae-5-authoring-collaborator`. The overview is the map. The per-ho documents are the bounded scope for individual sessions. Both stay honest to each other.

---

## Where the build stands — 19 December 2026

**At the next session** — On 19 December Andrew stopped closeout because he had yet to inspect the live release. Both hos are deployed and open. His earlier request to close them is withdrawn. Before moving the project forward, ask Andrew “After looking at [live garden 42](https://sageframe.net/?seed=42), do you fully accept ho-09.3 (clicking the map) and ho-09.4 (the glass) as deployed and want to close both now, or should either stay open?” Wait for his explicit answer. Close only the hos he accepts for closeout.

**The site is live at https://sageframe.net,** since 15 December; ho-08.67 went live on 16 December. It shipped out of the planned order: the map, the page and the phone went first, and Phase 3, authoring, has not been started. The sections below keep the plan as it was written; this table says what became of each part.

| Ho | State |
|---|---|
| ho-00 to ho-08, with every inserted ho through ho-08.66 | Done and closed, except the two below |
| ho-08.5, the verso | Overtaken. The column's index is the gazetteer and the grid is gone from the page. Still wanted from it: the **legend** and the **colophon** |
| ho-08.6, the survey office | Draft, not started |
| ho-08.67, New map and the turning compass | Done and live, 16 December. It grew: the line that tells the drawing's story, Garden, About and Cartography in the header, and places that are there when their sheet turns |
| **ho-09, the chips and the map** | Done and live, 17 December. The rest of the planned interaction ho, a map that can be clicked, and moving about the map with what it shows at first, are each to be their own ho, after a talk |
| ho-09.4, the glass | Live 19 December. Awaiting Andrew’s acceptance. A second press brings the glass to a work. Review ended Incomplete after three passes. |
| ho-09.3, clicking the map | Live 19 December. Awaiting Andrew’s acceptance. Press a work or a line for its card. Selecting a work with no relationships leaves one opening. One review pass remains. |
| ho-09.2, a reload draws a new map | Done and live, 18 December. It answers ho-08.67's Decision 5 |
| ho-09.1, the seal | Done and live, 18 December: the seal on the map opens "A bind rune" in the column |
| ho-10, 11, 12, 12.5, authoring | Not started. The catalog comes from Keisaku's export, by hand |
| ho-13, mobile | Met by ho-08.66 in another form: the whole map above the column, and a notice that the site is made for a desktop. Not tried by a builder on a real phone |
| ho-14, performance and accessibility | Not started. Known: the opening takes about 30 s in Chrome and in WebKit on samu. Safari slows any page served over plain `http://`, so judge it only over `https://` (ho-08.67) |
| ho-15, the companion essay | Not started |
| ho-16, ship | Done by ho-08.66, as a Cloudflare Worker laid over the older site. Tagged `v1.0` on 17 December, after ho-08.67 |

Carried, each its own small ho when Andrew wants it:

- In Safari some turns are first seen late (ho-08.66, Reflect). A paired film is ready to run on the Mac: `routes.py pair` in `ho-process/pre-work/ho-08.65/`. Look again over `https://` first: ho-08.67 found that Safari slows plain `http://` pages, and that the garden ran on while it was hidden.
- With no chip on, 12 to 18 works on a map have no room for their name, and work names can cover a range's name. For the talk on what the map shows at first.
- The map drawn to the shape of its sheet (ruled 14 December).
- F11, whether a hidden work keeps its river. Issues 1 to 3 on the repository.

---

## Phase structure

| Phase | Hos | What it produces |
|---|---|---|
| 0. Foundation | ho-00 | The repo exists; the framing documents are committed; schema is finalized; a preview URL serves an empty page |
| 1. Data and visible catalog | ho-01, ho-01.5, ho-02, ho-03 | A shareable MVP catalog: grid view, filter URLs, the MVP sample (~20 entries) of the body of work in `works.json` |
| 2. Cartography | ho-04, ho-05, ho-06, ho-06.5, ho-07, ho-08, ho-08.5, ho-09 | The procedural interference cartography rendering on desktop with full interaction, plus the verso — the all-text back of the map that subsumes the grid |
| 3. Authoring | ho-10, ho-11, ho-12, ho-12.5 | A live, fully-populated catalog: the Steward edits existing works; the Founder adds new ones with AI-assist via the Scribe; ho-12.5 completes the hydration as the Founder's first real stress test |
| 4. Polish and ship | ho-13, ho-14, ho-15, ho-16 | Mobile experience, accessibility, the companion essay, retirement of the prototype, v1.0 |

Three replan checkpoints sit at phase boundaries (end of Phase 1, end of Phase 2, end of Phase 3). One additional decision-trigger checkpoint sits after ho-04 because the visual register exploration commits the aesthetic before procedural generation begins.

---

## Phase 0 — Foundation

Foundation is the scaffold. The repo exists. The Kamae documents — seed, system design, README, this overview — are committed and visible. The schema is finalized with the revisions identified in the System Design. The Cloudflare Pages preview URL serves an empty placeholder page. Nothing renders yet; nothing is supposed to. This phase makes the workspace real so the actual build can begin against committed material.

*Release on phase complete: v0.0.1*

### ho-00 — Scaffold and schema

This ho creates `sageframe-no-kaji/shoshin-no-sono`, tags the existing `sageframe-dharma/sageframe.net` HEAD as `v0-legacy`, opens the `labs` branch, configures Cloudflare Pages to preview-deploy that branch, and commits the documents already produced: `README.md`, `LICENSE`, `docs/architecture.md`, `shoshin-hanko.png`, the seed, the system design, and this overview. The schema revisions from the System Design — renaming `weight` to `importance`, adding `articulated_in` per-edge optional, removing the composite-importance calculation from the rendering block, documenting the `documents`-edge strength convention — happen here. A skeleton `works.json` with one or two sample entries goes in so schema validation can run.

**Depends on:** Nothing (this is the start).

**What's in scope:**
- Repo creation, tag, branch
- Cloudflare Pages preview configuration
- Commit of all framing documents and assets
- Schema revisions
- Skeleton `works.json` with sample entries
- Schema validation working on commit

**What "done" means:**
- Preview URL is live, returns a placeholder page
- README renders on GitHub with the hanko visible at the top
- `schema.json` validates the sample `works.json`
- `v0-legacy` tag exists on the prototype repo

**What's out of scope:** Any actual visualization code, the Indexer, the CMS — all later. No real data; only sample entries to prove the pipeline.

**Possible split:** If schema revisions turn out larger than expected (the `documents`-strength convention or the rendering block cleanup may bring up edge cases), split into ho-00.1 (repo + tag + branch + commits) and ho-00.2 (schema revisions and validation).

---

## Phase 1 — Data and visible catalog

This phase produces the first version of the catalog that someone can actually visit. By the end, an MVP sample of ~20 entries is in `works.json` with relationships and themes — enough to exercise every media type in the schema and every major relationship pattern, not the entire body of work; the Indexer's query API works; the grid view renders cards organized by `work_group`; and the Garden Gate makes URLs into doors. The cartography is still the next phase, but the site is already legible — a stranger sent a URL with `?theme=craft` lands on a filtered grid view of the relevant works. This is the MVP threshold. After this phase, the project could in principle ship as a grid-only catalog; the cartography is what makes it the demonstration the seed describes, but the catalog itself is real after Phase 1. Full hydration of the remaining works happens later through the Founder in ho-12.5.

*Release on phase complete: v0.1*

### ho-01 — Build the catalog from the schema (MVP sample)

The schema (v4) is the contract. This ho inhabits it — builds works.json entry by entry — until enough of the body of work is represented to stress-test the data model. The MVP target is ~20 entries selected to exercise every media type in the schema and every major relationship pattern, not to represent the full body of work. The remaining works hydrate later in ho-12.5, where the Founder makes that its first real-world test. Execution happens conversationally in this Project's chat space — the schema is in project knowledge, the inventory document is in project knowledge, and the work is the practitioner-plus-Claude editorial loop. No Python script, no agent task.

**Depends on:** ho-00.

**What's in scope:**
- ~20 entries covering every media type (software, writing, website, image, talk, methodology)
- At least two instances of each major relationship type (descends_from, paired_with, companion_to, operationalizes, documents at strengths 1/2/3, succeeded_by, validates)
- A handful of entries using the new `articulated_in` field
- A surfacings log capturing schema gaps, vocabulary gaps, and other observations from execution

**What "done" means:**
- `works.json` contains ~20 entries validating against `schema.json`
- The MVP composition exercises every media type and major relationship type
- A surfacings log exists capturing what the data model revealed under real entries
- Commit history on `labs` shows the build-up of entries in identifiable batches

**What's out of scope:** Anything that renders this data (ho-02, ho-03). Full hydration of the body of work (ho-12.5). Any script or automation.

**Decisions required:**
- **Approach to hydration**: conversational in the Project chat space vs Python script vs hybrid. Default: conversational, because the bottleneck is editorial judgment, not throughput, and the chat keeps the editorial loop continuous.
- **MVP scope**: ~20 entries exercising every media type and relationship pattern, with full hydration deferred to ho-12.5. Composition target is the shape (counts per media type), not a fixed list of works.
- **Review and commit cadence**: per-entry edit-and-commit, with batch git commits every 5-7 entries.

**Possible split:** Unlikely. If the surfacings reveal substantial schema revisions that should land before the MVP completes, split into ho-01.1 (first 10 entries + surfacings synthesis) and ho-01.2 (schema revision + remaining entries against revised schema). Otherwise, this is one focused conversational session, possibly across multiple Project chats if token budget warrants.

### ho-01.5 — Environment scaffold (inserted)

Inserted 2026-06-12 at ho-02 authoring, when the Kamae 5 pre-conditions check surfaced that no technical scaffold exists: ho-00 produced the repo, schema, and documents; ho-01 produced the data; neither produced a page, a test harness, a lint stack, or a project CLAUDE.md — and ho-02 is the first code ho. This is the forward-only response, not a reopening of ho-00. The ho encodes the verification discipline into the repo: Vitest with 90% coverage thresholds, JSDoc + `tsc --checkJs` strict as the type layer, ESLint + Prettier, the `works.json` validator promoted from ho-01's ephemeral checks into `scripts/validate-works.mjs`, pre-commit wiring, the placeholder `index.html` that doubles as ho-02's console-verification surface, and a project CLAUDE.md carrying the System Design's component boundaries. The served site stays no-build; all tooling is dev-only.

**Depends on:** ho-01.

**What's in scope / what "done" means:** carried by the per-ho document — `ho-process/hos/ho-01.5-environment-scaffold.md`.

**What's out of scope:** Any Indexer code (ho-02). The deploy pipeline. Cloudflare Pages configuration — deferred until the MVP catalog needs a shareable URL (the ho-03 era); local serving suffices through ho-02.

### ho-02 — The Indexer

The Indexer is a vanilla JS module that loads `works.json` once per page session and builds the derived runtime structures every downstream component depends on: inverse edge index, settlement weights (log-scaled sum of `documents` edge strengths per writing piece), theme membership sets, per-work importance values. It exposes a query API that the Cartographer and Garden Gate will call. By the end of this ho, the data is hydrated into a working query layer; nothing renders yet, but the queries return correct answers in the browser console.

**Depends on:** ho-01.5 (which depends on ho-01).

**What's in scope:**
- Data loading from `works.json`
- Inverse edge index construction
- Settlement weight computation
- Theme membership index
- Query API: `getWork(id)`, `getIncoming(id, edgeType?)`, `getOutgoing(id, edgeType?)`, `worksByTheme(theme)`, `worksByMedia(media)`, `settlementWeight(workId)`, `articulatesEdge(fromId, toId, type)`

**What "done" means:**
- Browser console on the served page (locally; the preview URL once Pages is configured): `indexer.getWork('kanyo')` returns the work
- `indexer.getIncoming('ho-system')` returns Kinhin, Hōzō, Kanyō at minimum
- `indexer.settlementWeight('three-hours')` returns a number consistent with its documents-edge strengths
- The module is hot-reloadable during development

**What's out of scope:** Any visualization. Any UI.

**Possible split:** If derived computations (especially settlement weights and importance handling) reveal subtle correctness issues, split into ho-02.1 (basic indexer with raw access + simple traversals) and ho-02.2 (derived computations including settlement weights).

### ho-03 — Grid view and the Garden Gate

This ho produces the first thing the practitioner can share. A card grid renders all works organized by `work_group`. Filter chips at the top let the visitor narrow by theme, media, or status. The Garden Gate handles URL state — every filter change updates the URL, the URL on load sets the state, the share affordance writes a URL into the clipboard. This is the gates-on-every-side mechanic working end to end: a URL is a door. By the end, the catalog is live in a meaningful sense — the practitioner can paste a URL into a DM and the recipient sees a filtered view of the body of work, even though the cartography is not yet built.

**Depends on:** ho-02.

**What's in scope:**
- Card grid renderer
- Cards organized by `work_group` with section headers
- Filter chips: theme, media, status
- URL state machine in the Garden Gate
- Filter changes → URL updates
- URL on load → render state
- "Share this view" affordance
- Basic responsive layout — adequate on mobile, optimized for desktop

**What "done" means:**
- The MVP catalog renders all works at the preview URL
- Filter to `theme=craft` → URL becomes `?theme=craft`, grid filters live
- Opening the URL in another browser lands on the filtered view
- Dandori appears in the grid (because the data is populated)
- A "share" button copies the current URL to clipboard

**What's out of scope:** Cartography. Card detail overlays beyond a basic click-to-canonical-home CTA.

---

**Phase boundary — replan checkpoint.** The MVP catalog is live and shareable. Three questions to settle before committing to Phase 2: Is the grid view enough? Should the catalog ship now as the v1 surface and the cartography be a later release? Are there changes to the data model or the schema that reviewing the populated grid reveals as urgent? The default answer is *continue to Phase 2* — the cartography is the demonstration the seed describes — but the option to ship the grid as v1 is real, and naming it as an option here is what makes it a real decision rather than an assumed trajectory.

---

## Phase 2 — Cartography

This phase produces the interference cartography on desktop. The work splits into two registers: visual design (what the cartography looks like, settled in ho-04 via Claude Design with bounded prompts) and procedural generation (the math and rendering pipeline, built in hos 05 through 09). By the end of this phase, a visitor on desktop arrives at the preview URL, sees a topographic map render fresh from current data, watches writing-piece towns populate chronologically, clicks through to canonical homes or to the essays that articulate the relationships shown. The map also has a back now — the verso (ho-08.5), the all-text reverse side that carries the gazetteer, the legend, and the survey notes, and subsumes the grid view.

*Release on phase complete: v0.2*

### ho-04 — Visual register exploration (Claude Design pull-off)

This entire ho is Claude Design work. The practitioner runs a sequence of tightly bounded Claude Design sessions, each addressing one specific visual question — no JSON, no architecture, no scope creep, just visual exploration. The sessions explore: a single peak in pen-and-ink contour hatching on cream paper; a town at four sizes (hamlet, village, town, city) with terracotta accent; typography for elevation labels, place names, the cartouche; a single ridge between two peaks; a road between two towns; a trail from a valley to a summit; the cartouche layout. Outputs are SVG snippets, collected into a `design/visual-register.html` page that becomes the aesthetic reference for procedural generation in subsequent hos.

**Depends on:** ho-03 (so the practitioner can context-switch to design work knowing the MVP catalog is live).

**What's in scope:**
- Multiple Claude Design sessions, each with a precise bounded prompt
- An SVG snippet collection at `design/visual-register.html`
- Brief notes in the repo on which snippets are the committed register and which were explored and rejected

**What "done" means:**
- The visual register page exists in the repo
- The practitioner has decided what a peak looks like, what a town looks like, what each relationship feature looks like, and what the cartouche carries
- Subsequent procedural hos have concrete reference material to target

**What's out of scope:** Any procedural generation. Any JavaScript that uses these snippets in real rendering. The snippets are reference art for the procedural pipeline, not the pipeline itself.

**Possible split:** If the aesthetic doesn't converge in one ho, split into ho-04.1 (peaks and contours register) and ho-04.2 (towns and relationship features register). The skill's discipline of "one visual question per prompt" makes individual sessions short, but the total surface area is real.

---

**Decision-trigger checkpoint.** The visual register is committed. Before procedural generation begins, this is the moment to verify that what the practitioner has decided actually reads on screen the way it does in the explored snippets — that contour density at the planned scale, with the planned typography, against the cream paper background, produces the territory the seed describes. If it doesn't, ho-04 needs another pass before ho-05 begins. The procedural pipeline targets the visual register; if the register is wrong, the pipeline produces the wrong territory.

---

### ho-05 — Position computer and heightfield

The Cartographer's first two pipeline stages. Position assignment is procedural and seeded — random by default; an optional URL seed parameter reproduces a specific layout. (Built hand-rolled rather than with d3-force — see the resolved decision below.) The heightfield generator produces a 2D grid of elevation values by summing radial functions (Gaussian by default; wave-interference variants prototyped if Gaussian doesn't read right) centered at each peak with amplitude set by `importance × filter_relevance`. The output of this ho is not the final cartography — it is the math working, rendered as a debug heat map so the practitioner can verify positions and elevations behave correctly across filter states.

**Depends on:** ho-04.

**What's in scope:**
- Position assignment via seeded procedural placement (hand-rolled, not d3-force)
- Optional URL seed → reproducible layout
- Heightfield generation as a 2D grid
- Debug heat-map renderer (transient, not part of the final visualization)
- Filter changes → positions and heightfield update

**What "done" means:**
- Debug page renders the heightfield as a heat map
- Filter changes produce visibly different heightfields
- Refresh produces novel positions (random seed by default)
- A URL with `?seed=...` produces a reproducible layout

**What's out of scope:** Contour extraction (ho-06). Town placement (ho-07). Final visual register (the heat map is debug-only).

**Decisions required:**
- **Position assignment strategy**: pure procedural per render is the default (chosen). Anchored procedural (key works pinned at semantic positions) is available for free if needed. URL-seeded reproducibility is the third tier. Decision: confirm pure procedural in practice; enable anchored variant only if pure procedural doesn't produce recognizable Venices across renders. Criteria: (1) does the Venice remain recognizable across renders for the same filter, (2) does the variation read as deliberate or random, (3) does it render at acceptable performance for the body of work's current size. **Resolved in ho-05:** hand-rolled seeded best-candidate (Mitchell) sampling, *not* d3-force — dropped for self-containment (no-build ESM; no runtime CDN or vendored module tree) and seedability (d3-force's internal jitter isn't cleanly seedable, and `?seed` reproducibility is a hard requirement). Positions are filter-independent — one terrain, non-matching peaks sink (`importance × filter_relevance`). An early force-relaxation attempt pinned peaks to the boundary; best-candidate scatters through the interior. Anchored procedural stayed unbuilt.
- **Heightfield function family**: Gaussian by default. If Gaussian produces terrain that reads as data-viz rather than architectural, prototype wave-interference variants (the Resonance Field family). Criteria: which produces contour patterns that read as topographic at the visual register from ho-04. **Finding from ho-04 session 1:** the "peakiness" of the register lives in contour-spacing *variation* (spacing encodes slope; varied spacing reads as faces and shoulders, uniform spacing reads as a machined cone) — and spacing falls out of the field shape, not the stroke styling. A pure symmetric Gaussian yields radially uniform spacing; the field needs irregularity (low-frequency noise term or asymmetric per-peak falloff), exposed as a tuner. Two further session-1 rules: **(a) crenellation decays with elevation** — low contours carry the drainage-scale complexity, summit contours converge toward simple convex forms, so field noise attenuates with height (also structurally necessary: a Gaussian flattens at its top, where constant noise would distort rings most); **(b) the tuner parameters split across the component boundary** — baseForm/terrain are field-side (ho-05, computed from data + field noise), lineWeight/ink are renderer-side (ho-06). Silhouettes are never authored per-peak; they fall out of the field.
- **Peaks vs towns convention** (surfaced in ho-01): a work's cartographic role is decided by its nature as work-versus-commentary, not by its `media` array. Peaks are works (a substantial piece of work is a peak regardless of whether its media includes writing — Pink Teaming is a peak even though it is website + writing). Towns are writings-about-works. The `media` array describes what a thing is made of, not whether it renders as a peak. Confirm and document this convention before the Cartographer makes the call silently.
- **atmarcus.net as a non-peak landform** (surfaced in ho-01): atmarcus.net is not a work in the catalog — it is the home of Practice History, the pre-2024 work that lives below the visible post-2024 range. Render it as a landform you descend into rather than a peak you climb (a canyon or a mine), placed at an edge or low point of the terrain, linking out to atmarcus.net the way a peak links to its deployment. This is a rendering gesture only; it touches no data and no schema. Decide the exact landform and placement when the cartography exists.
- **Itinerant-writing model** (surfaced in ho-01, parked): an alternative to the static-town model where writings are itinerant — venues are home bases (monasteries), individual writings travel the roads between the works they document (monks in motion). A richer grammar than static settlements, matching how writing actually moves between subjects. Revisit only if the static-town model proves too flat once towns are rendered in ho-07. Default: static towns as designed; this is the fallback if they don't read right.

**Possible split:** If position assignment and heightfield generation each turn out larger than expected, split into ho-05.1 (positions + debug view) and ho-05.2 (heightfield + heat-map debug). The two are tightly coupled but addressable separately.

### ho-06 — Contour extraction

Marching squares takes the heightfield from ho-05 and extracts iso-elevation contour lines as SVG paths. The visual register from ho-04 determines how these paths render — line weight, color (warm grays on cream), spacing of iso-elevation levels. This is the first time the cartography looks like a map.

**Depends on:** ho-05.

**What's in scope:**
- Marching squares implementation (well-documented algorithm; existing libraries available if hand-rolling is unproductive)
- SVG path rendering of contour lines
- Visual register conformance (line weight, color, density)
- Filter changes → re-extracted contours per fresh heightfield

**What "done" means:**
- The debug page renders contour lines instead of (or overlaid on) the heat map
- Contours visibly correspond to the heightfield
- Different filters produce visibly different contour maps
- The visual register from ho-04 is now procedurally generated

**What's out of scope:** Towns (ho-07). Relationship features (ho-08). Interactions (ho-09).

**Resolved in ho-06:** Marching squares reimplemented cleanly as `src/contours.js` (pure geometry) + `src/contour-map.js` (register render), replacing ho-05's transient heat map. The silhouette verdict deferred from ho-05 **passed** — the Gaussian-family field reproduces the frozen session-1 peak's character (faces/shoulders spacing, crenellation decay, lobed silhouette) on real iso-lines, so wave-interference stays the unbuilt fallback. Register weights confirmed at map scale on the real corpus (0.25 regular / 0.7 index, index every fifth). The by-feel tuner pass deferred here landed in ho-06.5.

### ho-06.5 — Tuner landing (inserted)

Inserted 2026-06-13, after ho-06. ho-06 closed declaring the field tuners held on the implementing model's eye; the practitioner's own by-feel pass on the live debug instrument moved every field default — ring spacing, crenellation, summit sharpness, base radius, radius × importance, and the filter sink floor. Forward-only response: ho-06 stays closed with its premature verdict; ho-06.5 records the landing and locks the values across the three files that own them (`contours.js`, `field.js`, `cartographer.js`). A `base radius` slider was added to the debug panel during the pass — the importance-spread lever wasn't reachable. The blessed register: a dense field of individuated hills, importance reading as prominence, softer summits, non-matching works receding under a filter to legible small hills rather than naked dots.

**Depends on:** ho-06.

**What's in scope / what "done" means:** carried by the per-ho document — `ho-process/hos/ho-06.5-tuner-landing.md`.

**What's out of scope:** Any new contour or field capability — this is a values landing, not new behavior. Towns (ho-07).

### ho-07 — Town placement and chronological populate

Writing-piece towns get placed at barycentric positions weighted by their `documents` edge strengths, biased toward strength-3 anchors when present. Settlement size is `log(sum of strengths)` mapped to hamlet, village, town, or city. After the terrain renders, towns fade in sequentially in publication date order — the visitor watches the writing arrive across the territory in the order it was written. The visual register for each settlement size comes from ho-04.

**Depends on:** ho-06.

**What's in scope:**
- Town position computation (barycentric weighted)
- Settlement size mapping (log-scaled, four levels)
- Town SVG rendering per ho-04 register
- Chronological populate animation
- Filter changes → towns reposition along with peaks

**What "done" means:**
- *Three Hours* sits at the foot of Hōzō
- *The Empty Container* sits at the foot of Glassroom
- *The Same Lever* sits in a central trading-hub position
- Reload produces the populate animation across the territory
- Filter changes trigger fresh population in chronological order

**What's out of scope:** Relationship features (ho-08). Click interactions (ho-09).

**Finding from ho-01:** software `created` dates in `works.json` are estimates — the inventory carries no first-shipped dates. Verify them, or reframe the populate animation as intentional editorial order rather than chronology, before this ho renders.

**Finding from ho-02 (practitioner-flagged, major design decision):** the settlement-weight scaling — currently `ln(1 + sum of documents strengths)` in the Indexer; the +1 keeps a single strength-1 documentation distinct from no documentation — is provisional, not the final solution. The log *base* is immaterial (thresholds absorb any constant factor); the curve *family* and the thresholds are the real tuners. When towns render, expose the scaling function and the size thresholds as tunable parameters (Claude-Design-style tuners), iterate by feel against the visual register, and re-decide here. The same tuner posture applies to every data-to-visual mapping this ho and ho-05 introduce.

**Possible split:** If the chronological populate animation turns finicky (timing, easing, cancellation when filter changes mid-populate), split into ho-07.1 (placement and static rendering) and ho-07.2 (populate animation).

**Update (ho-07.1 authoring, 2026-06-14) — the split happened, but not as named.** ho-07 did the static town placement and label tuning under its own number (with by-feel tuner passes through ho-07.5), so the "possible split" above is partly spent: ho-07.1 is **not** placement. It was repurposed as **emergence data** — a forward-only data ho that added two schema fields, `conceived` (origin/rise date, required for non-archived works) and `named` (optional later-naming pulse); authored `conceived` across the corpus and the six writing towns; added the three missing core works (sageframe, shodo, sutra); moved pink-teaming to methodology; and split edelmore into edelmore-diary + edelmore-reader. This is a **schema evolution**: `conceived`/`named` join `created`/`publication_date`, and every future work carries `conceived` so the emergence animation stays current without code changes (ho-12.5 inherits the fields). The lifecycle model clarified here: `conceived` = the idea, `created` = the build start, then the work, then release.

**ho-07.2 — world-then-writing emergence (reframed).** ho-07.2 is no longer towns-only "populate animation." It is the world-then-writing emergence: peaks **rise** in `conceived` order (even beats; same-day conceptions share a beat — ho-system + kanyo, shodo + sutra), renamed works **pulse** on their `named` date (forteller / palana), a pre-history floor handles the 2022 outlier (aspirational-intelligence) and the corpus-floor landmark (first Claude chat, 2025-11-11 — an animation constant, not a `works.json` entry), then the writing towns arrive in dated order. It reads the ho-07.1 data and adds the rendering; the data layer is already in place.

**On the ho-01 `created` finding (above):** partly answered. `conceived` is now the trustworthy origin the animation reads, so the populate no longer depends on the unreliable `created` estimates. The `created` sweep itself (real first-public / build-start dates) remains a later-era followup — and a few `created` estimates now visibly precede `conceived`, which wants fixing in that sweep.

### ho-08 — Relationship features as terrain

The relationship grammar from the System Design becomes visible on the map. Ridges for `descends_from`. Trails for `validates`. Twin peaks for `paired_with`. Roads between towns for `documents` references and writing-to-writing edges. Adjacent towns sharing a road for `companion_to`. Each feature type renders per its visual register from ho-04.

**Depends on:** ho-07.

**What's in scope:**
- All relationship types from the System Design rendered as cartographic features
- Feature rendering against the contour background — visible without dominating
- Per-feature register conformance (ridges vs trails vs roads vs twin peaks)

**What "done" means:**
- Kinhin descends from Kanyō as a visible ridge
- Satori and Glassroom render as twin peaks
- The Constructive Interference range shows its tools as foothills connected by trails
- *Three Hours* has a road to Hōzō; *The Empty Container* has a road to Glassroom
- Different filters produce different feature visibilities (filter to `theme=craft` → only craft-relevant ridges and roads render)

**What's out of scope:** Click interactions (ho-09). Tooltips beyond basic hover.

**Finding from ho-01:** `succeeded_by` grounds only one real instance in the corpus (Aspirational Intelligence → Ho System), so its cartographic feature may not be worth building for v1 — decide at this ho.

**Update (2026-07-11, the banking pass) — most of this ho landed, and it grew a sea.** The per-ho document now exists (`ho-process/hos/ho-08-relationship-features.md`, authored mid-ho; the ho had opened informally from this entry). Landed: roads = `companion_to` town↔town (cased, terrain-routed by least resistance, eating trails); trails = `documents` town→peak plus `validates` peak↔peak hiking trails (routed rail + rungs; the session-5/6 uncased lock amended on corpus ground — clearing landed 1.6); and the sea, which this entry never anticipated — a field-level datum (the shore is zero), coast ruggedness (islands, inlets), hachure shore fade, the coastal-plain iso gap, and the Session-7 engraved water (design session run 2026-07-11, artifact banked in exports). Register amendments and landings recorded in SURFACINGS. **Still open before this ho closes:** the succession carrier (session 4's four candidates) and the `paired_with` twin-peaks call — the "done means" bullets above for ridges and twin peaks remain unmet; everything else is landed and locked.

**Possible split:** If feature rendering reveals six distinct rendering challenges, split into ho-08.1 (structural edges — ridges and twin peaks) and ho-08.2 (linear edges — trails, roads, paths). The visual register from ho-04 should clarify which split, if any, is natural.

**Update (2026-12-04, build record) — the numbers ho-08.1 and ho-08.2 went to a different split.** The structural-versus-linear split above was never taken. The two numbers were issued on 2026-12-02 to the session-11 work instead: ho-08.1, the water (`ho-process/hos/ho-08.1-the-water.md` — a lake carved under Destructive Interference, the six `argues_for` rivers, mountain lakes, ponds, the lake's outlet; built and landed 2026-12-02/03, closed 2026-12-04), and ho-08.2, the capital and the towns (`ho-process/hos/ho-08.2-the-capital-and-the-towns.md` — the Indexer's venue query, Constructive Interference as the capital city on the lake shore, towns that would coincide merged into boroughs, collected essays drawn in outline; built, landed and closed 2026-12-04, `445791d..c2f0dd6`). One antagonist review covers both; acceptance of both waits on it. ho-08.3 (the Endeavors range as one island) is ruled to follow.

**Update (2026-12-04, build record) — ho-08.1 and ho-08.2 reviewed, repaired, accepted and closed.** One joint antagonist review, run by an independent Codex reviewer, took three passes (two, and a third by the practitioner's exception); records in `ho-process/reviews/shoshin-ho-08.1-08.2/`. Both hos had been closed before the review and were reopened: the practitioner ruled the order is review, repair, then close, with repairs made inside the ho. Repairs `6c16de1..3894c9e`, tests 662 → 750. What the review changed: the seed proofs run at the tester's own settings (`src/landed.js`); every town seat and every building's drawn footprint is clear of sea, lake and river; a river town keeps its bank through town spacing; no town moves past the farthest-move dial; the drawn river falls along its whole line; the outlet's rim allowance stops at the rim; and a lake's outlet takes the lowest crossing that works, never above the lake's natural spill. Accepted by the practitioner after the last correction (`3894c9e`) without independent re-review of it.

**Update (2026-12-05, build record) — ho-08.3, the Endeavor Archipelago, built, landed, reviewed and closed.** (`ho-process/hos/ho-08.3-the-endeavor-archipelago.md`; `ccf63f1..` on `labs`, tests 750 → 871.) Not "one island" as the line above has it: an archipelago, one island per work of the Endeavors range, standing as a slightly curved chain in a fixed 300 × 112 strip of sea in the plate's upper left or lower middle — wherever the main land already leaves room, so that on about three seeds in four the main land is exactly what it is without it. The first build (a dialled region with islands packed in it) was replaced after the practitioner's first look. `src/archipelago.js` is new; `ARCHIPELAGO` and `chooseStrip` are in the Cartographer; the works are modelled in `tests/fixtures/modelled-catalog.js` until the keisaku cutover, which must write their importances as 6 / 5 / 5 / 3. Also ruled and built here for ho-08.1: a river bed's corner cut may run a quarter past the notch budget, as a last resort for a step the budget cannot mend. Review: two passes by fresh agents of the builder's model family, Pass at the second; records in `ho-process/reviews/shoshin-ho-08.3/`.

### ho-08.5 — The verso: the back of the map (inserted)

Inserted 2026-07-11, during the ho-08 era. Every serious map has a back — the gazetteer, the legend, the survey notes — and this ho builds it: the full-text reverse side of the cartography, reached by turning the map over. The verso carries three things. The gazetteer indexes every work — name, native script, one-liner, links to canonical homes — and is the routing surface the map face deliberately isn't; it is also what crawlers, screen readers, skimmers, and reduced-motion visitors actually read. The legend explains the map's semantics in a couple hundred words — what elevation means, why writing is a town, what a trail is versus a road, what the beacon is — resolving the map face's reticence without cluttering it. The survey notes and colophon compose largely from data the catalog already carries: the group intros and theme vocabulary in `works.json`, the seed readout, one sentence on the emergence. The verso subsumes the ho-03 grid view — the cards retire; two text surfaces would be one too many, and the gazetteer does the grid's job with more character and less UI. ho-03 stays closed (forward-only); this ho supersedes its surface and says so.

**Depends on:** ho-08 (the map face's full feature vocabulary must exist before the legend can explain it).

**What's in scope:**
- The verso as a Gate door: the anticipated `view` URL key, filter state carrying across the flip in both directions
- The gazetteer: all works, dense and typographic, with canonical-home links
- The legend: every mark on the map face explained
- The survey notes / colophon, composed from existing `works.json` data plus a short authored note
- Grid view retirement — the verso replaces it as the text surface
- Semantic HTML throughout — this is the accessibility and crawler surface

**What "done" means:**
- A `?view=` URL lands on the verso; flipping preserves filter state; flipping back preserves it again
- Every work appears in the gazetteer with working links to its canonical home
- The legend accounts for every mark type the ho-08 map face renders
- The grid view is gone; no second text surface remains
- A screen reader traverses the verso as a sensible document: headings, lists, links

**What's out of scope:** The flip gesture's interaction polish and animation (ho-09 owns interaction). Mobile layout of the verso (ho-13). SEO metadata beyond semantic markup (ho-14).

**Decisions required:**
- **The verso's name and door**: what the surface is called in the UI ("the back of the map," "verso," "index," "gazetteer") and what the URL value reads (`?view=back` or similar). Doors should read clean; the word chosen here is the word visitors share.
- **Grid retirement mechanics**: whether `src/grid.js` is deleted outright or partially reused as the gazetteer renderer's skeleton (the card data-shape and the escape/filter plumbing overlap). Forward-only governs documents, not code; retiring the module is a normal refactor, decided at authoring.
- **Verso composition at v1**: gazetteer + legend + colophon is the committed core. Whether the back also carries a relationship listing in prose (the distance-table analog) is decided by feel once the core three read right.

**Possible split:** Unlikely — the content composes from existing Indexer queries. If the flip mechanics (Gate `view` key, two-surface page orchestration) turn out to fight the content work, split into ho-08.5-a (the verso surface and content) and ho-08.5-b (the flip and grid retirement).

### ho-09 — Interaction layer

**Update (2026-12-16, after ho-08.67).** Two things have changed since the note below. A reload now draws the same garden again, and "New map" draws another; a chip still never redraws it. And moving about the map, with what it shows at first and what appears on the way in, joins this ho's design talk (Andrew, 16 December), because the chips, the clicking and the moving all ask how much the map shows, and when. The chips are built first. The kept map (`src/kept-drawing.js`) is the map's own markup, with each mark still naming its work (`data-work`).

**Update (2026-12-15, at launch).** Much of this is built and some of it is ruled otherwise; read what follows through this note. Cards open in the column, not over the map. A filter does **not** redraw the map: within a visit the map is drawn once and never again unless someone asks (Andrew, 15 December). What is left is one piece of work, because both halves need each mark on the map to know which work it belongs to: **the chips act on the map**, and **the map can be clicked**. Today a type or theme chip only turns the column to Search. Andrew: "Right now the chips do nothing to the map. They should, otherwise why are they there?" It opens with a design talk with him: with a chip on, do the other works fade, do the matches take pins, or both; and what pointing at and pressing a mark does. `src/pin.js` and the plate's `workPosition` already place a mark on any drawn work.

Hover-highlight with dimming of unrelated features. Click on a peak opens an in-place card with the work's name, native script, one-line description, and a primary CTA to the canonical home. Click on a town opens a card with a link to the essay. Click on a relationship feature (ridge, trail, road) — if the edge has `articulated_in` set, the card links directly to the articulating essay; otherwise it shows related-writing options. Changing a filter triggers a fresh render — the map regenerates with new positions, contours, and feature placements.

**Depends on:** ho-08.

**What's in scope:**
- Hover-highlight + dimming
- In-place card overlays per click target type
- Primary CTA leading off-site
- `articulated_in` resolution for relationship features
- Filter change → fresh render

**What "done" means:**
- The desktop cartography is fully interactive
- A URL with `?focus=ho-system&theme=craft` lands correctly in another browser
- All click paths work: peak → canonical home, town → essay, ridge → articulating essay (when present)
- Card overlays close on click-outside

**What's out of scope:** Mobile interaction (Phase 4). Performance polish (Phase 4).

**Update (2026-07-11, ho-08.5 insertion):** the interaction layer now includes the flip — the gesture that turns the map over to the verso and back. The verso surface itself is built in ho-08.5; this ho owns the gesture's affordance and polish, and should design the card overlays knowing the verso exists as the text landing (a card's "read more" path can resolve to a gazetteer anchor rather than growing card scope).

**Possible split:** If the multiple interaction types each turn out non-trivial, split into ho-09.1 (hover behaviors and card overlays) and ho-09.2 (filter change, fresh render, transitions).

---

**Phase boundary — replan checkpoint.** The cartography works on desktop. Three questions to settle before committing to Phase 3: Is the desktop cartography enough as a visitor experience for v1, with authoring infrastructure deferred to v1.5? Are there changes to the data model that the cartography has revealed (relationships that should exist but don't, themes that need adjustment, importance values that need recalibration)? Does the practitioner want to add a companion essay draft now while the cartography is fresh in mind, or hold it for ho-15? Default: continue to Phase 3, because the practitioner has named the Dandori friction explicitly and the CMS-plus-Founder workflow is the mechanism that removes it.

---

## Phase 3 — Authoring

This phase makes the catalog alive. The Steward (Sveltia CMS) handles general editing of existing entries. The Scribe (Cloudflare Worker) holds the Anthropic API key and proxies AI-assist calls. The Founder (custom new-work admin tool) integrates with the Scribe to make adding new works a fifteen-minute practice. Verification of the Founder happens by adding the next real work (ho-12); the bulk hydration of the remaining body of work happens in ho-12.5 — the Founder's first real-world stress test. By the end of this phase, the Dandori test passes at scale: ~40-45 real works in the catalog, each added through the production workflow, with the practitioner having walked the path the production tool was built for.

*Release on phase complete: v0.3*

### ho-10 — Sveltia CMS setup (The Steward)

Install Sveltia at `/admin/`. Register the GitHub OAuth app for `sageframe-no-kaji/shoshin-no-sono`. Configure `admin/config.yml` to match the schema. Verify the editing flow: log in, edit an existing work's description, commit, observe the change deploy through to the preview URL. The Steward handles atomic edits to existing entries; new-work creation is the Founder's job in ho-12.

**Depends on:** ho-09 (so the visualization is in place when the practitioner starts editing real entries; not strictly necessary but helps with end-to-end verification).

**What's in scope:**
- Sveltia install at `/admin/`
- GitHub OAuth app registration
- `admin/config.yml` matching the schema
- Authentication flow working end to end
- Atomic edit-commit-deploy cycle verified

**What "done" means:**
- Log in to `/admin/`, browse all works, edit any field
- Commit lands on the `labs` branch
- Site rebuilds and the change appears at the preview URL in 30-90 seconds
- Sveltia's schema validation prevents commits that violate the schema

**What's out of scope:** New-work creation (ho-12). AI-assist integration (ho-11 and ho-12). Customization beyond what the standard Sveltia config supports.

**Decisions required:**
- **CMS choice in operation**: Sveltia is the committed decision. If during setup Sveltia's beta-state limitations bite hard, the fallback to Decap is one URL change. Criteria for swapping: if Sveltia cannot handle a substantial operational requirement (form rendering, validation, OAuth flow), document the issue and swap.

**Possible split:** Unlikely; this is well-trodden Sveltia setup. If OAuth registration turns out unexpectedly fiddly, split into ho-10.1 (OAuth and authentication) and ho-10.2 (CMS configuration and verification).

### ho-11 — The Scribe (Cloudflare Worker)

Set up the Cloudflare Worker that will proxy AI-assist calls from the Founder to the Claude API. Hold the Anthropic API key as an environment variable. Write the prompt template that lives at `prompts/ai-assist.md` in the repo and gets bundled into the Worker at deploy. The Worker accepts a POST with a partial entry plus the full current `works.json`, calls Claude, returns structured proposals. By the end of this ho, the Worker responds to `curl` requests with sensible proposals for the Dandori test case.

**Depends on:** ho-01 (real data must exist for the prompt template to be developed against).

**What's in scope:**
- Cloudflare Worker setup via wrangler
- Anthropic API key as Cloudflare environment variable
- Prompt template at `prompts/ai-assist.md`
- Worker accepting POST, calling Claude, returning structured JSON
- Iteration on the prompt template until proposals are reliably good

**What "done" means:**
- The Worker has a stable URL
- `curl`ing the Worker with a sample Dandori payload returns well-structured JSON
- Proposals are sensible: Dandori as `descends_from: ho-system`, `paired_with: kinhin` if appropriate, themes including `craft`, work_group `methodology`, sensible importance
- Reverse-direction edge proposals are reasonable (Ho System gets `succeeded_by: dandori`, *Three Hours* gets `paired_with: dandori` if appropriate)

**What's out of scope:** The Founder UI (ho-12). The diff review interface (ho-12). Schema validation of proposals (Founder handles this).

**Decisions required:**
- **Prompt template content**: the actual content of `prompts/ai-assist.md`. Iterated against the Dandori test case and possibly a few other recent additions until proposals are reliably good. Lives at `prompts/ai-assist.md`; version-controlled; improvable over time.
- **Worker subdomain**: likely `assist.shoshin.sageframe.net` or similar. Decision criterion: clean naming, consistent with the existing sageframe.net subdomain conventions.

### ho-12 — The Founder (custom new-work admin tool)

The Founder is the new-work creation flow as a purpose-built single-page tool at `/admin/new/`. Form for the partial entry. AI-assist button that POSTs to the Scribe. Renders the Scribe's response as a structured diff — proposed new entry on one side, reverse-direction edge proposals on the other, each accept/reject/edit-able. On commit, the Founder constructs a single git commit containing all accepted changes. This is the custom-web-tool-orchestrating-API-calls-via-a-Worker pattern the practitioner identified as a learning goal.

**Depends on:** ho-10 (shared OAuth flow), ho-11 (the Scribe must exist).

**What's in scope:**
- Single-page tool at `/admin/new/`
- Form for partial new-work entry
- AI-assist button → POST to Scribe → render response
- Structured diff view: new entry + reverse-direction edits
- Per-proposal accept/reject/edit
- Single commit with all accepted changes
- Shared GitHub OAuth flow with the Steward

**What "done" means:**
- Use the Founder to add the next real work to the catalog (the first not in the MVP sample)
- AI-assist proposes sensible relationships
- The diff review is clear and operable
- Commit lands; site rebuilds; new work integrated
- The Dandori test passes at unit scale: 15-20 minutes from form-open to live for a single new work

**What's out of scope:** Editing existing works (the Steward handles this). Bulk operations (ho-12.5 does that as the Founder's first real stress test).

**Decisions required:**
- **Founder implementation language**: vanilla JS or Svelte. Decision criterion: whichever produces the simplest and most learnable implementation of the in-browser-to-Worker-to-API pattern. Lean vanilla JS unless Svelte's reactivity meaningfully simplifies the diff review UI.

**Possible split:** Likely. The Founder has three distinct sub-problems — form-and-OAuth (ho-12.1), AI-assist call and response handling (ho-12.2), diff review UI and commit (ho-12.3) — and any of them could turn out larger than anticipated. Splitting is anticipated as a normal evolution rather than a fallback.

### ho-12.5 — Complete the hydration via the Founder

The MVP sample from ho-01 covers ~20 entries — enough to exercise the schema and run Phase 2's cartography against real density, but not the full body of work. This ho completes the hydration by using the Founder to add the remaining ~20-25 works. Each work goes through the production workflow: form → AI-assist → diff review → commit. The point is not just to populate the catalog. The point is that the Founder's first real test is bulk operation against real works, not a single hypothetical addition.

**Depends on:** ho-12.

**What's in scope:**
- The remaining ~20-25 works added through the Founder
- Each work's relationships proposed by the Scribe, reviewed by the practitioner, committed
- Reverse-direction edges to existing MVP entries proposed and applied as part of each commit
- Surfacings logged: prompt template issues, Founder UX issues, schema gaps revealed by the broader corpus
- Iteration on the Scribe's prompt template (`prompts/ai-assist.md`) if proposals are uneven

**What "done" means:**
- All currently-shipped/published/in-development works in the body of work are in `works.json` (estimated total: ~40-50 entries)
- Every entry validated against the schema
- The Founder workflow has been exercised at scale — patterns the single-test of ho-12 wouldn't surface have been surfaced
- Prompt template revisions committed to `prompts/ai-assist.md`
- Surfacings log carries the Founder-workflow observations alongside the ho-01 surfacings

**What's out of scope:** Improving the Founder beyond fixes required by what surfaces. Major schema revisions revealed (those become a separate inserted ho if substantial). Photography subsystem (deferred, post-v1).

**Decisions required:** None pre-decided. Decisions emerge during execution: prompt iterations, Founder UX adjustments if needed, whether to defer particular works (archived ones, controversial ones) to post-v1.

**Possible split:** Unlikely. Bulk operation through the Founder is one focused practice. If individual works repeatedly surface prompt-template issues, pause and iterate the template rather than splitting the ho.

---

**Phase boundary — replan checkpoint.** Authoring works. The catalog is fully populated. The Founder has been stress-tested. Three questions to settle before committing to Phase 4: Are there changes to the AI-assist prompt template that bulk hydration revealed? Should the visual register be revised based on what real data has surfaced (e.g., certain relationship features may need adjustment now that the practitioner has been clicking around the cartography with a full corpus)? Is the practitioner ready to commit to a target date for v1.0 or holding open? Default: continue to Phase 4 — the remaining work is polish and ship.

---

## Phase 4 — Polish and ship

This phase carries the project from "working on desktop, alive in authoring" to "live at sageframe.net, replacing the prototype." Mobile gets a decorative cartography and a grid fallback. Accessibility and performance pass real checks. The companion essay gets written and published — the pattern of every major piece in the practitioner's body of work having a companion essay applies here too. The merge to `main` retires the prototype and ships v1.0.

*Release on phase complete: v1.0*

### ho-13 — Mobile decorative cartography and grid fallback

**Update (2026-12-15).** Met by ho-08.66 in another form; see "Where the build stands". The text below is the plan it replaced.

Adapt the cartography to a simplified decorative version at narrow viewport — major peaks only, simplified contours, no relationship features rendered, no towns at low zoom, no interaction with the terrain itself. Tap drops into the grid view, which is the actual navigation on mobile. URL state preserved across modes — a shared `?theme=craft` link lands on a filtered grid view on mobile and a filtered cartography view on desktop. Claude Design pull-off for the mobile aesthetic.

**Update (2026-07-11, ho-08.5 insertion):** the grid view is subsumed by the verso in ho-08.5, so mobile's tap-through navigation surface is the verso, not the grid. The mechanic is unchanged — decorative map, tap drops into the text surface, URL state preserved — but the text surface is the back of the map. Read "grid view" above accordingly; this ho decides the verso's narrow-viewport layout.

**Depends on:** ho-12 (authoring works) — though could be done after ho-09 if mobile is prioritized over authoring. The current order assumes authoring is the priority.

**What's in scope:**
- Mobile decorative cartography (simplified terrain, no interaction)
- Tap-to-grid transition
- URL state preserved between modes
- Grid view's mobile responsiveness verified
- Claude Design pull-off for mobile cartography aesthetic

**What "done" means:**
- Open the site on a phone — decorative map renders
- Tap the map — drops into grid
- Share a desktop URL — open on a phone — lands on the equivalent mobile view
- Mobile grid is genuinely usable (tap targets, type sizing, navigation)

**What's out of scope:** Mobile authoring (Sveltia handles this; not a Phase 4 deliverable to confirm).

**Decisions required:**
- **Mobile aesthetic specifics**: how the decorative cartography simplifies — how many peaks, what contour density, what type sizing, what kind of frame around the simplified map. Decision in the Claude Design sessions of this ho.

**Possible split:** Likely two distinct sub-problems — the simplified cartography (ho-13.1) and the URL state preservation across modes (ho-13.2). Split if either turns out larger.

### ho-14 — Performance and accessibility

Initial payload under 500KB target. Lazy-load the cartography so the grid view is interactive first on slow connections. Keyboard navigation throughout. Screen reader compatibility verified with NVDA or VoiceOver. WCAG 2.2 checks. Lighthouse scores above 90 across categories.

**Depends on:** ho-13.

**What's in scope:**
- Bundle size optimization (target: under 500KB initial payload)
- Lazy-loading of the cartography
- Keyboard navigation through the entire UI
- ARIA labels and roles
- Screen reader test
- Lighthouse audit and remediation

**What "done" means:**
- Lighthouse scores above 90 in performance, accessibility, best practices, SEO
- Tab through the entire UI without a mouse
- VoiceOver or NVDA can navigate the catalog
- Initial payload measured under 500KB

**What's out of scope:** New features. Visual changes beyond accessibility-driven adjustments.

### ho-15 — Companion essay: "Planting the Garden"

Write the companion essay that articulates Shoshin no Sono in the way *The Empty Container* articulates Glassroom and *Three Hours* articulates the Ho System. Publish to Substack. Link from the site's About page. Add the essay as an entry in `works.json` using the Founder (this is itself a use of the production system to register the system's own companion essay — a small recursion).

**Depends on:** ho-14 (so the practitioner can write about a finished thing rather than an in-progress thing).

**What's in scope:**
- Essay draft, multiple revisions
- Publication to Substack
- About page link addition
- Entry for the essay in `works.json` via the Founder

**What "done" means:**
- Essay is published at `sageframe.substack.com`
- Site's About page links to it
- The essay's `works.json` entry has appropriate relationships back to Shoshin no Sono and to the body of work it surveys

**What's out of scope:** Marketing the essay. Translation. Anything beyond the publish-and-link loop.

### ho-16 — Merge to main, retire prototype, ship v1.0

**Update (2026-12-15).** Done by ho-08.66. Deployed by hand from this repository (`wrangler.jsonc`), not through sageframe-dharma. The older site stands beneath and still answers `/camping/` and `/sageframe-mcp`. The tag is not cut.

Final review pass over everything. Merge `labs` → `main` in `sageframe-no-kaji/shoshin-no-sono`. The build pipeline pushes static output to `sageframe-dharma/sageframe.net`. The current 80s-MIT-page prototype is replaced. Tag the release `v1.0`. The new sageframe.net is live.

**Depends on:** ho-15.

**What's in scope:**
- Final review of all surfaces, all flows, all docs
- Merge `labs` → `main`
- Verify production deploy to sageframe-dharma
- Verify the production site at sageframe.net
- Tag `v1.0` on `sageframe-no-kaji/shoshin-no-sono`
- Optional: announce the launch (LinkedIn, Substack)

**What "done" means:**
- sageframe.net renders Shoshin no Sono
- The previous prototype is no longer accessible (the `v0-legacy` tag preserves it in the dharma repo's history)
- `v1.0` tag exists on the source repo

**What's out of scope:** Post-launch features. v1.5 planning.

---

## What's NOT in this sequence

The following are tracked for v1.5 or post-v1. Not part of the v1.0 release.

- **Interactive peak-dragging (visitor-as-Marco-Polo).** The position physics supports it; the UI surface is not built. Available to enable in a focused v1.x ho without architectural change.
- **Animation between filter changes.** Currently filter changes swap maps cleanly. A morphing transition between Venices could be added without changing data or pipeline. Held back to keep the Calvino discipline of each Venice standing on its own legible.
- **Multi-language i18n.** Sveltia supports it; the schema can be made multi-locale. Not built; not planned for v1.
- **Additional view modes.** A chronological timeline. A lineage tree focused on a single work and its descendants. A focused-neighborhood view. The Indexer's query interface supports them; new renderers can be added without changing data or auth.
- **Programmatic Venice export.** Build-time export of canonical Venices as PNG or SVG for social cards, print, or archive. The render pipeline is pure; the export is straightforward.
- **Photography subsystem.** Deferred from the seed. `photography.sageframe.net` (subdomain) vs `sageframe.net/photography` (path). Decision waits until photography is meaningfully populated in the catalog.
- **Resonance Field crosslink with atmarcus.net.** Permanently parked. The Resonance Field on atmarcus.net keeps its hardcoded `HERO_PROJECTS`. The two systems are aesthetic siblings (same wave-interference family) but not data siblings.
- **Practice History cartography for atmarcus.net.** If atmarcus.net ever wants a map of its own — the pre-2024 architecture, education, and teaching work rendered as its own terrain, prior engagements clustered as regions of villages with associated portfolio pieces and writing — reuse the Shoshin cartography engine against a different corpus. Aesthetic sibling, separate data, separate project. Same relationship the Resonance Field has to Shoshin. Post-v1, and only if atmarcus warrants it.

---

## Replan checkpoints

Three phase-boundary checkpoints plus one mid-phase decision-trigger checkpoint:

1. **End of Phase 1 (after ho-03).** MVP catalog is live. Decision: continue to Phase 2 (cartography) or ship MVP as v1 and defer cartography. Default: continue.
2. **After ho-04 (mid-Phase 2).** Visual register exploration is committed. Decision: confirm register reads correctly at planned scale; if not, another ho-04 pass before ho-05 begins.
3. **End of Phase 2 (after ho-09).** Cartography works on desktop. Decision: continue to Phase 3 (authoring) or ship desktop-only as v1. Default: continue, because the Dandori friction is real and Phase 3 fixes it.
4. **End of Phase 3 (after ho-12.5).** Authoring works; the catalog is fully populated. Decision: continue to Phase 4 (polish and ship). Default: continue, no real alternative.

The Phase 4 boundary is the ship moment, not a replan checkpoint. By the time the practitioner reaches it, the decision was made phases ago.

---

## Numbering and insertion

Hos use `ho-NN` numbering. Splits produce `ho-NN.1`, `ho-NN.2`, etc. Insertions between hos produce `ho-NN.5` (or `.3`, `.7` if multiple insertions cluster). This scheme exists because plans evolve — a ho that turned out to be two hos splits in place; a ho that wasn't planned but is needed inserts between numbered neighbors.

The overview is updated when splits or insertions happen. New hos are added to the document; revised dependencies are noted; release tags shift if a phase's content materially expands.

## Anticipated splits and insertions

**Most likely splits:**

- **ho-01 → ho-01.1, ho-01.2** (only if surfacings during MVP hydration reveal substantial schema revisions warranting a midpoint pause; ho-01.1 = first 10 entries + surfacings synthesis; ho-01.2 = schema revision + remaining entries)
- **ho-04 → ho-04.1, ho-04.2** (peaks-and-contours register vs towns-and-features register)
- **ho-05 → ho-05.1, ho-05.2** (positions vs heightfield)
- **ho-08 → ho-08.1, ho-08.2** (structural edges vs linear edges)
- **ho-12 → ho-12.1, ho-12.2, ho-12.3** (form-and-OAuth, AI-assist integration, diff review UI) — splitting is anticipated as normal evolution rather than fallback
- **ho-13 → ho-13.1, ho-13.2** (simplified cartography vs URL state preservation)

**Planned insertions:**

- **ho-01.5 — Environment scaffold.** Inserted (2026-06-12, at ho-02 authoring). The technical scaffold ho-00 didn't produce — test harness, lint/type stack, validator, placeholder page, project CLAUDE.md — landed as its own ho before the first code ho rather than folded into ho-02. See the Phase 1 entry.
- **ho-06.5 — Tuner landing.** Inserted (2026-06-13, after ho-06). The by-feel tuner pass on the field `opts` — deferred through ho-05 and ho-06 — landed in the practitioner's hand and moved every field default; ho-06.5 locks them across `contours.js`, `field.js`, and `cartographer.js`. The forward-only response to ho-06 having closed its tuner verdict on the model's eye. See the Phase 2 entry.
- **ho-08.5 — The verso: the back of the map.** Inserted (2026-07-11, during the ho-08 era). The design conversation that named the map's two tensions — the map is an argument that resists indexing, and its positions are deliberately non-semantic — resolved to a cartographic answer rather than a UI one: the map gets a back, in the genre real maps have (gazetteer, legend, colophon). The verso subsumes the ho-03 grid view; ho-09's flip gesture and ho-13's mobile fallback both re-point to it. See the Phase 2 entry.
- **ho-08.55 — Doors and the Keisaku import.** Inserted (2026-12-12, after the session 14 navigation Think). Keisaku replaced its groups with five doors and now sends every public work; the importer, the schema, the Indexer, the grid's sections and the map's towns move to the door, the map applies the completion rule ruled on 12 December (finished and in progress; published writing only; Keisaku's placement wins), and the tracked catalog is replaced by the import. The column and the rest of the session 14 interface are a later ho. Antagonist review: yes. See `ho-process/hos/ho-08.55-doors-and-the-keisaku-import.md`.
- **ho-08.56 — The plate.** Inserted (2026-12-14). The resting map is composed today inside the tester's entry file, with the dials. The public page needs it without them, so the composition moves to `src/plate.js`, proven identical on the eight seeds, with terrain and furniture as separate groups and each drawn work carrying its id. See `ho-process/hos/ho-08.56-the-plate.md`.
- **ho-08.57 — The page and the column.** Inserted (2026-12-14, from the session 14 and 15 design rulings). `index.html` becomes the page: the map on its sheet, the Five Roads In column with search and an index sorted by door, type and theme chips, the landed sheet edges. Supersedes ho-03's grid as the front page and the gazetteer half of ho-08.5. See `ho-process/hos/ho-08.57-the-page-and-the-column.md`.
- **ho-08.58 — The card and the zoom.** Inserted (2026-12-14). Selecting a work flips the column to its card; the card zooms the map to the work at 2× with the furniture in place; the selection rides in the URL. See `ho-process/hos/ho-08.58-the-card-and-the-zoom.md`. One antagonist review covers ho-08.56, 08.57 and 08.58 together, after 08.58.
- **ho-08.59 — Three sides.** Inserted (2026-12-14, from Andrew's look at the working page). The column has three sides: Five Roads In, search with the index, and a work's card. The roads always fit the column's height, Search is a button that turns to the index, and the fold is retired. See `ho-process/hos/ho-08.59-three-sides.md`.
- **ho-08.61 — What is this**, and **ho-08.62 — The playground.** Inserted (2026-12-14). Two pages built on their own branches by Codex builders and finished by Andrew with them: the essay about the map, with a build timeline derived from the hos and an embedded recursive landscape, and a small instrument of explained dials. See `ho-process/hos/ho-08.61-what-is-this.md` and `ho-08.62-the-playground.md`.
- **ho-08.63 — The pages come home.** Inserted (2026-12-14). Both pages' finished working trees are committed and merged into `labs` with nothing dropped. See `ho-process/hos/ho-08.63-the-pages-come-home.md`.
- **ho-08.635 — Two tiers of verification.** Inserted (2026-12-14). A commit runs the validator, lint, types and the fast tests; the map proofs and coverage run before a ho closes and before any push. See `ho-process/hos/ho-08.635-two-tiers.md`.
- **ho-08.64 — About the Garden and the Cartographer's Table.** Inserted (2026-12-14). Two header buttons; the Table turns the map sheet and the column over together; three chips (Door, Search, Table) replace the arrows; door chips choose what the index shows; chips are terracotta; a blank part of a card turns back; the turn is slower. See `ho-process/hos/ho-08.64-about-the-garden-and-the-cartographers-table.md`.
- **ho-08.65 — The page in Safari.** Inserted (2026-12-15). Every control answers in Safari, where half the column went dead after a full turn; the zoom magnifies the names with the map; a pin stands on the selected work; About the Garden fades. See `ho-process/hos/ho-08.65-the-page-in-safari.md`.
- **ho-08.66 — Open the gates.** Inserted (2026-12-15). The last ho before the site is public: the catalog is imported afresh and an unpublished essay is left out; the page works on a phone, with a notice that it is made for a desktop; the README says what the site is; one command gathers exactly the files that are published. See `ho-process/hos/ho-08.66-open-the-gates.md`.
- **ho-08.67 — New map, and the turning compass.** Inserted (2026-12-15, built 2026-12-16). "New map" beneath the map draws another garden; the compass turns about the seal while a map draws; a line beneath it tells the story, evenly told; a reload draws the same garden again and a return finds it there; the header names Garden, About and Cartography; the Table's island builds on the first turn and is kept; samu is where the proofs run. See `ho-process/hos/ho-08.67-new-map.md`.
- **ho-12.5 — Complete the hydration via the Founder.** Now a planned ho, not a contingency. ho-01 produces an MVP sample of ~20 entries; the remaining works in the body of work (estimated 20-30 more) hydrate through the Founder UI in ho-12.5. This makes the Founder's first real-world test a bulk operation against the production workflow, which is a much stronger validation than adding a single hypothetical new work. Surfacings from ho-12.5 may also drive prompt-template iteration for the Scribe.

**Conditional insertions:**

- **ho-04.5** (recalibration after the visual-register checkpoint, before procedural generation begins)
- **ho-09.5** (cartography performance tuning if needed after the full visualization is live)

The practitioner is not bound to these. They are the patterns the build is most likely to produce, named so they don't surprise.

---

## Other deferred decisions

Decisions that don't tie to a specific v1 ho:

- **Final wording of the gates on the About page.** The seven gates (methodology, political, safety, somatic, craft, family, cosmological) are named; the descriptions of each gate are editorial and can be refined in a polish pass during Phase 4 or post-v1.
- **The operational sentence sharpening.** The hero paragraph carries the soul sentence ("an epistemology of learning, creation, and craft"). The operational sentence — "the practice of building tools, methodologies, and writing that hold the practitioner's presence inside AI-mediated work" — remains in workshop. It may appear in the companion essay (ho-15) or stay in private working notes.
- **Whether to expose the layout-seed mechanism.** The system supports reproducible layouts via URL seed. Whether to surface this in the UI (a "lock this view" button on the share affordance) is a polish-phase decision, not a v1 ho.

---

## Dependency summary

```
ho-00 (scaffold)
  │
  ▼
ho-01 (MVP sample, ~20 entries)
  │
  ▼
ho-01.5 (environment scaffold)
  │
  ▼
ho-02 (indexer)
  │
  ▼
ho-03 (grid + Gate) ───────► v0.1 ★ replan checkpoint
  │
  ▼
ho-04 (visual register) ★ decision-trigger checkpoint
  │
  ▼
ho-05 (positions + heightfield)
  │
  ▼
ho-06 (contours)
  │
  ▼
ho-06.5 (tuner landing)
  │
  ▼
ho-07 (towns + populate)
  │
  ▼
ho-08 (relationship features)
  │
  ▼
ho-08.5 (the verso — subsumes ho-03's grid)
  │
  ▼
ho-08.55 (doors and the Keisaku import)
  │
  ▼
ho-08.56 (the plate) → ho-08.57 (the page and the column) → ho-08.58 (the card and the zoom)
  │
  ▼
ho-08.59 to ho-08.66 (three sides, About, Cartography, Safari, the phone) ───► LIVE, 15 December 2026 ★
  │
  ▼
ho-08.67 (New map, the compass, the story, the three places) ───► LIVE, 16 December 2026
  │
  ▼
ho-09 (interactions, incl. the flip) ───────► v0.2 ★ replan checkpoint
  │
  ├──► ho-10 (Steward)
  │
  ├──► ho-11 (Scribe)
  │
  └──► ho-12 (Founder, single-work verification)
            │
            ▼
       ho-12.5 (Founder bulk hydration, ~20-25 entries) ───► v0.3 ★ replan checkpoint
                                 │
                                 ▼
                              ho-13 (mobile)
                                 │
                                 ▼
                              ho-14 (perf + a11y)
                                 │
                                 ▼
                              ho-15 (companion essay)
                                 │
                                 ▼
                              ho-16 (ship) ────► v1.0 ★
```

Hos 10, 11, and 12 have some independence in execution order. The Founder (12) depends on the Scribe (11) and the Steward (10) — but 10 and 11 can run in either order. The diagram shows them as parallel for clarity.

---

## What to do with this document

The overview lives in the repo at `kamae/kamae-4-shoshin-no-sono-ho-overview.md`. The practitioner returns to it between hos: to confirm what's next, to update what changed, to mark splits and insertions as they happen. After each phase boundary, the practitioner cuts a release tag and notes the actual state of the build against the planned phase content.

When a per-ho document is needed for an upcoming session, the practitioner invokes `ho-kamae-5-authoring-collaborator` against the relevant ho's entry in this overview. The per-ho document gets the depth this overview does not carry — full scope, full acceptance criteria, full implementation notes — bounded for one focused session.

When the architecture reveals a gap during the build, the practitioner returns to the System Design and updates it; this overview gets refreshed downstream. When a scope decision needs revisiting, the practitioner returns to the seed and asks whether the core idea is still right. The chain stays honest by being walked.

The map is the argument. The argument is that the work is one project. The project is Shoshin. The garden is Shoshin no Sono.

## Build record — 2026-12-09 · ho-08.4

- **COMPLETED** — Andrew accepted the pair seating and summit cloister on `labs` at `1f01ffd`. The gap is 0.65, cloister half-width 9 px and pink 0.95. The fourth review returned the earlier monastery. Repairs and the subsequent cloister replacement are recorded in the ho. Acceptance of the cloister was by visual inspection.
- **NEXT** — ho-08.45, towns off the summits and fewer buildings.
- **ACTION ITEMS / BLOCKS** — Six crowded plates and the spacing witness on seed 2226560 carry into ho-08.45. At cutover keisaku raises Pink Teaming to 10 and removes Reading Instrument.
- **PROJECT LIFECYCLE** — dev

### December 9 catalog ruling after close

Andrew rescinded the pending removal of Reading Instrument. It stays shipped with every link and relationship. Shoshin’s per-work editorial patch sets `plot: false`. The current catalog carries the flag and both tester modes read it. Pink Teaming stands at 10 in both. At cutover retain that field in the projected catalog or apply the Shoshin patch when importing it. Ho-08.45 inherits four crowded plates on this terrain.

## Build record — 2026-12-10 · ho-08.45

- **COMPLETED** — 2026-12-10. Andrew accepted the right-hand map on real seed 7. All 226 buildings remain, and the eight overlapping pairs are clear. Opus committed the placement and measurement repairs at `1b7f041` and the building spacing at `732a6ab`. All 1,334 tests passed.
- **NEXT** — Ho-08.7, Lake Coherence under every filter, its name and the range colours.
- **ACTION ITEMS / BLOCKS** — none for ho-08.45.
- **PROJECT LIFECYCLE** — dev

## Build record — 2026-12-10 · ho-08.7, 08.8, 08.9 and ho-08

Lake Coherence holds its shore under filters. Roads and trails bridge crossings of rivers, lakes and the sea. The opening raises rivers with their source peaks and fills the lake before towns appear. Andrew accepted the slimmer 6.8 px road deck with piers spaced at 28 px. The joint independent review covered `99711ff`. Opus repaired its findings at `8cedbbc`, and all 1,489 tests passed. The three hos and their parent are closed. The verso (08.5) starts with design session 14. [Review and repair record](../ho-process/reviews/shoshin-ho-08-finish/ledger.md).

## Build record — 2026-12-13 · ho-08.55

- **COMPLETED** — 2026-12-13. The catalog takes its membership and five doors from Keisaku's public export; group is retired from the schema, the validator, the Indexer, the grid and the map. The Cartographer's `sampled` applies the completion rule (finished and in progress; published writing only; Keisaku's placement wins). `works.json` holds 79 works, 67 drawn, imported from export `07d578a2…b985`. Opus built it (`afa99a0`..`12b7879`); three Codex passes returned it and two repair rounds followed; Andrew accepted it with three findings open as issues 1, 2 and 3 on the repository. The re-import after acceptance was not independently reviewed.
- **NEXT** — The ho for the session 14 and 15 interface: the Five Roads In column, the work card and its flip, the sheet edges, the filter chips and the zoom, authored when the design discussion closes.
- **ACTION ITEMS / BLOCKS** — Held for Andrew: eight seed cases on the new catalog and the fewer-houses question, proposed as one follow-up ho on town spacing; F11, whether a work hidden from the map keeps its river. In Keisaku: the Constructive Interference family sits on the Destructive Interference essay, not the repo, and that essay's draft is still exported.
- **PROJECT LIFECYCLE** — dev

## Build record — 2026-12-14 · ho-08.56, 08.57 and 08.58

- **COMPLETED** — 2026-12-14. The front page exists. Ho-08.56 moved the map's assembly and the opening out of the tester into `src/plate.js` and `src/opening-player.js`, with sixteen plates and three opening traces proven identical. Ho-08.57 made `index.html` the page: the map on its sheet, the Five Roads In column, search, an index sorted by door, type and theme chips, the landed sheet edges, the opening on arrival. Ho-08.58 added the work card with its flip, the zoom to a work at 2× with the furniture fixed and names at reading size, and the selection in the URL. Three fresh Opus builders built them (`4f9dc25`..`2930921`); one Codex review took two passes and two repair rounds; Andrew accepted on the builder's evidence for the last two repairs. After the review: a work's own site leads its links, and no Endeavors work carries its repository.
- **NEXT** — The map discussion with Andrew: how the map shows a selected work and a chosen type or theme. Then its ho.
- **ACTION ITEMS / BLOCKS** — For Andrew: the index does not show on arrival because the roads' text runs long; the index ignores Keisaku's within-door ordering; the four archived essays are hidden from the index; only 1280 wide is designed. Held from ho-08.55: eight seed cases and fewer houses, F11. In Keisaku: hero lines and link labels, the Destructive Interference family and draft.
- **PROJECT LIFECYCLE** — dev

## Build record — 2026-12-15 · ho-08.59 to 08.66, and launch

- **COMPLETED** — 2026-12-15. The site is live at https://sageframe.net (`cfee2ae`, 15:00). Andrew accepted ho-08.59, 08.61, 08.62, 08.63, 08.635, 08.64, 08.65 and 08.66 without an antagonist review. Ho-08.65: every control answers in Safari, where half the column went dead after a full turn; the zoom magnifies the names; a pin on the selected work; one map for a visit. Ho-08.66: the catalog imported afresh, 78 works, with no link a visitor cannot open; the phone and its notice; Full view; the turn to the essay; the published list and the deploy.
- **NEXT** — ho-08.67, New map and the turning compass (small), then ho-09: the chips acting on the map together with a map that can be clicked, after a design talk with Andrew.
- **ACTION ITEMS / BLOCKS** — none blocking. Carried: in Safari some turns are first seen late (a paired film is ready); 11 to 18 works a map have no room for a name, and range names can be covered; the LinkedIn address of "I Knew the Exact Day I'd Get Dumber" is wanted from Andrew; the map drawn to its sheet's shape; ho-08.5's legend and colophon; F11; issues 1 to 3.
- **PROJECT LIFECYCLE** — production

## Build record — 2026-12-16 · ho-08.67

- **COMPLETED** — 2026-12-16. Ho-08.67 is live (`db90e9e`), accepted by Andrew; the full proofs passed on that revision: "New map", the turning compass, the story beneath the map, the three places in the header, the kept maps, and the seal in the rose made whole (its file had been cut off since July). The push rule: a push of notes runs no tests. The map references that differ on samu were taken again there, from the code each was first taken from. The branch `labs` and the recursive landscape's branch and worktree are gone.
- **NEXT** — ho-09, after a design talk with Andrew: the chips acting on the map, a map that can be clicked, and moving about the map with what it shows at first. The chips come first.
- **ACTION ITEMS / BLOCKS** — none blocking. One antagonist review covers ho-08.67 and ho-09, after the chips. Carried as listed under "Where the build stands".
- **PROJECT LIFECYCLE** — production

## Build record — 2026-12-17 · ho-09

- **COMPLETED** — 2026-12-17. The chips act on the map, built in one session after a design talk with working drawings: what does not match recedes under a veil of the sheet's paper, and its towns leave. The map is never drawn again for a chip. Codex reviewed ho-08.67 and ho-09 together in two passes; its three findings are repaired, the last without another look. Andrew then asked for the column's turn, the chips right from the first frame, the Door label and new types and themes for three works; with those it went live as `c697e5a`.
- **NEXT** — A talk with Andrew on a map that can be clicked, then one on moving about the map and what it shows at first.
- **ACTION ITEMS / BLOCKS** — No Keisaku import until Keisaku's branch `catalog-types` is merged. Otherwise as listed under "Where the build stands".
- **PROJECT LIFECYCLE** — production

## Build record — 2026-12-18 · ho-09.2

- **COMPLETED** — 2026-12-18. Any reload draws a garden no one has seen, and moving about the site keeps the map; an address that names a garden still draws it. Built by an Opus builder in its own worktree. Codex reviewed it in two passes, both Return: five findings in all, every one about a page the browser brings back from its cache or a reload behind the Table, all repaired. Andrew chose the last repair without a third pass, and accepted it from the preview.
- **NEXT** — The build plan for ho-09.3, clicking the map, for Andrew's approval. The talk on moving about the map is ho-09.4, in a session of its own.
- **ACTION ITEMS / BLOCKS** — No Keisaku import until Keisaku's branch `catalog-types` is merged. The 23 relationships Andrew approved (`ho-process/classification-logic.md`) are not in the catalog; he has put them off. Otherwise as listed under "Where the build stands".
- **PROJECT LIFECYCLE** — production

## Build record — 2026-12-19 · ho-09.3 and ho-09.4 deployment

- **COMPLETED** — Andrew authorized the release of clicking and the glass. Main at `a0020d5` includes the seal toggle and the Hitoiki repair. The full proof passed with four skips and 98% line coverage. All 70 staged files matched main. Chromium and Playwright WebKit exercised the live map, the two ways to open the glass, both seals, Back and Forward, Escape and Full view. The private paths returned 404.
- **NEXT** — Ask Andrew for full acceptance and closeout of both deployed hos before moving forward. See “Where the build stands” above.
- **ACTION ITEMS / BLOCKS** — BLOCKED: Andrew paused closeout pending his own look at the live release. The clicking review has one pass available and overlapping routes remain a question. The third glass review confirmed both prior repairs and ended Incomplete. The later seal toggle and Hitoiki change have browser and test evidence only.
- **PROJECT LIFECYCLE** — production
