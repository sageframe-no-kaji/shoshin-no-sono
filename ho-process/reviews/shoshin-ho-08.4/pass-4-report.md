# Shoshin no Sono · Ho-08.4 · Final independent review

**Assessment: Return.** Pink Teaming’s summit beacon paints over monastery buildings on the standing proof seeds (N4). The crowded fallback can also put buildings inside the summit name’s first-choice box while the name actually occupies that position (F2). All 946 tests pass. The owner’s judgment on the monastery’s height remains open.

| Review record | Value |
|---|---|
| Cycle and dispatch | `shoshin-ho-08.4/pass-4/2026-12-07` · bounded ho review · cumulative pass 4, final owner-authorized exception · zero passes remaining |
| Reviewed state | Detached worktree at `01abd2e9d0e22ebff030fd404c7239e21f33de74` |
| Scope | Whole ho, `9cd87119a391ec35859e5a78b778b8d25cd3ed96..01abd2e`, including the post-pass-3 repair `9f42eaa..01abd2e` and the disposition of F1–F6 and N1–N3 |
| Authority | Ho-system `a683e7f:skills/ho-antagonist-review/`, its standards, ho review, cycle and report template. Requirements and rulings are in the Ho-08.4 specification at the reviewed endpoint and the cycle ledger. The owner and pass-3 handoff designate this report as the only checkout write. |
| Independence | Fresh Codex reviewer in the designated hc worktree. The builder and the first three reviewers were Claude. I participated in none of their implementations or assessments. |

## Findings

### N4 — The summit beacon overlaps monastery buildings

**Implementation defect · Moderate · confirmed · Must fix.** Question 5, as approved when the ho opened, requires clearance from both the summit label and the beacon. The seat search checks the towns, water and name box, then accepts a candidate without testing the beacon. At rest the page draws the beacon over the buildings. See `src/cartographer.js:1758–1774`, `src/cartography-page.js:1025–1041` and `src/beacon-map.js:48–62`. This requirement was missed in the earlier passes.

On **real seed 42, unfiltered, landed dials**, the emitted beacon is centered at (416.9, 447.4). Its inner glow has radius 4.1 px. The nearest rotated building rectangle is **2.18 px** from that center, with the monastery reported uncrowded. Over all 32 standing plates, at least one building intersects the 10.8 px outer halo on **25/32** and the 4.1 px inner glow on **7/32**, including four unfiltered plates. On model seed 43 under `craft`, outside the standing list, a building comes within 0.23 px of the center of the 1.6 px core. The proof measures the settlement seat’s distance from the summit and its buildings’ distance from towns and water. None of those distances establishes beacon clearance.

The corrective outcome is a monastery whose drawn buildings clear the beacon at the landed settings, with a witness that measures building footprints. This changes some seats. The owner should judge the resulting height, especially on plates where achieving both clearances requires a lower seat.

### F2 — The crowded fallback can put buildings inside the name’s occupied first position

**Implementation defect · Moderate · confirmed · Must fix under the recorded ruling.** Moving the monastery instead of moving names fixed the original label displacement. The remaining issue is narrower than general label collision. The ho explicitly promises that buildings stay out of the first-position box and defers names relocated by the label layer to Ho-09. In `src/cartographer.js:1762–1786`, intersecting that box contributes a score of −1. An intersecting candidate can still win the fallback. The tester’s readout at `src/cartography-page.js:333` attributes crowding to a town.

On **model seed 3, unfiltered**, two emitted building rectangles intersect the halo-free name box. The actual place-name SVG sets “PINK TEAMING” at y=335.2, its first-choice baseline. The same result occurs on real seed 43 under `craft` and model seeds 43 and 47 under `craft`. All four are flagged crowded. The 32 standing plates have zero such intersections. These are rectangle intersections with the promised box. Actual glyph pixels were not measured.

Pass 3 had already observed first-position intersections on crowded plates under N3. This pass confirms they survive the halo repair, including with the actual name occupying that box. Surfacing 11 records an exception for **town** clearance. Surfacing 13 records fallback **label positions**. Neither describes this case. Honor the first-position box when the seat search exhausts its candidates, or obtain the owner’s explicit acceptance of this additional exception and describe it in the readout and record. On real seed 43 under `craft`, a lower dial setting (0.87) finds an uncrowded, name-clear seat at 0.469 of summit height. That demonstrates the potential cost of a fallback, without establishing that this is the highest feasible seat.

### N3 — The main proof uses the drawn seat; the recorded heights still describe pass 3

**Documentation and owner decision · Moderate · confirmed · correct the record; owner to judge height.** The main monastery test at `tests/pair-monastery.seeds.test.js:309` now uses the same landed options as the tester, including its halo-free name box. Surfacing 13 still says the main seed proofs omit the box. The separate dial-isolation group at line 425 still uses plain town options. I exercised height and size with the page’s box as well.

The ho’s pass-3 note at line 170 gives **14/16** in the 0.76–0.87 band. That measurement used the earlier, halo-padded box. On the current endpoint the eight seeds in order give the following seat heights divided by summit height, unfiltered:

| Catalog | 12345 | 7 | 2026 | 1 | 42 | 99 | 314 | 5150 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Real | .761 | .911 | .919 | .914 | .920 | .817 | .862 | .909 |
| Model | .867 | .919 | .817 | .913 | .862 | .911 | .867 | .862 |

**Eight of sixteen** stand at 0.761–0.867. The other eight stand at 0.909–0.920. The dial remains 0.92. Real seed 12345 is a direct example for the owner’s look. Preserve the earlier measurement as history and use this endpoint’s figures when asking for acceptance. The reviewer cannot settle the visual judgment.

### F6 — Surfacing 10 describes an earlier plate

**Documentation · Minor · confirmed · Should fix.** The ho at line 221 says Reading Instrument stands 109 px east of Pink Teaming on seed 12345 and its name is absent. At the landed settings on the real catalog it stands **88.4 px** away (76.56 px east, 44.20 px north). The page’s resting name layer emits **PINK TEAMING READING INSTRUMENT** at (422.0, 413.4), with hachures on. Attribute the example to its earlier settings or replace it with an endpoint witness. This changes the record only. The earlier corrections to Surfacings 1, 5 and 12 hold.

### N5 — A self-pair moves the senior and reports a pair zero pixels apart

**Implementation defect · Minor · confirmed · Should fix.** Append `{type: 'paired_with', target: 'satori'}` to Satori’s relationships in an in-memory copy of the real catalog. The project validator returns zero errors. On real seed 12345 at landed dials, Satori then moves **88.4 px** from its original seat, and the tester’s source data reports Satori + Satori as `seated`. The two reported endpoints are the same point. The move also changes the anchor for the genuine Satori–Glassroom pair.

The validation at `scripts/validate-works.mjs:243–256` accepts an existing target. The Indexer retains the edge at `src/indexer.js:317`, and the seating pass admits it at `src/cartographer.js:544`. The recursion guard prevents a loop but still seats the peak beside its former position. Both supplied catalogs are clear of this input. This is a missed boundary case of the new generic pair rule. A self-edge should be rejected or ignored before seating, preserving the genuine pair. No current catalog layout needs to change for this finding.

## Verification

| Procedure | Result |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run validate` in the detached worktree | All exited 0. The real catalog validated with 62 works. |
| `npm test` on a Git archive of the reviewed commit with a private copy of the installed dependencies | Exit 0. **946/946 tests, 36/36 files**. V8 coverage 98.63% statements, 94.23% branches, 99.85% functions, 99.28% lines. Node v25.2.1, npm 11.6.2, Vitest 4.1.8. The scratch root kept cache and coverage writes outside both checkouts. The coverage tool warned that it excluded the Python development server. Browser entry wiring is explicitly excluded by project configuration. |
| Current vs landed and opening revisions | Compared every peak and the ordered pair records with `cd28a00` on **50/50** plates, including neutral and `craft` states in both catalogs. No differences. At gap zero on the 16 unfiltered standing plates, all peaks, heightfield sample bytes and complete town records matched the opening revision. The new monastery is independently switched off for the town comparison. |
| Page options and SVG geometry in Node | Evaluated the endpoint’s `settlementOpts` and `placeNamesSvg` function bodies with the actual catalog, landed dials and pure render helpers. Provided layer/dial state directly. Measured the emitted, rounded, translated and rotated building rectangles against the emitted beacon circles and the first-position box on 100 selected plates. Used drawn SVG geometry, without a browser or font rasterizer. The 32 standing plates are the denominator for the N4 counts. |
| Actual dial inputs and pin checks | On real seed 12345 with the page’s box, height 0.5 gave measured height 0.496, size 1.6 gave 20 buildings versus four landed, and size zero gave none. All town records stayed equal. Landed tint was `rgb(197,120,140)`, zero tint was town ink `rgb(121,117,110)`. On seed 2226560 the two towns named in Surfacing 12 were 25.32 px apart. |
| Repeatable evidence | Scratch root for this run: `/private/var/folders/1t/n7c3pcbs76z7b8df4yj1q29h0000gn/T/tmp.ZsQNP5idWx`. The commands `node probe.mjs`, `node geometry.mjs`, and `node follow.mjs` there produced `measures.jsonl`, `geometry.jsonl`, and `follow.log` via stdout redirection. Full suite output is in `suite.log`. The N5 fixture change and inputs are specified above. |

## Scope and acceptance coverage

| Requirement | Evidence and boundary |
|---|---|
| Generic side-by-side pairs, no mark, no injected saddle | Inspected Indexer queries, `seatPairs`, `seatBeside`, ranges, strip selection and the field reference-site key. The seed suite verifies the three juniors, gap, unmoved peaks and fixture relationships. Additional checks found both Satori and Glassroom above the drawn coast, outside standing water, furniture and the island strip on the 32 standing plates. The separate self-edge case is N5. Whether the col reads visually remains with the owner. |
| Monastery, towns, dry footprints and sole summit name | Settlement creation follows town and borough placement. The suite checks footprints at the drawn block scale against coast, standing water and smoothed river channels, and computes both seat and building clearance from towns. No crowded monastery on the 32 standing plates. The rendering carries the filter match, pink tint, and a hamlet on the pencil relief plate. F2 and N4 give the exceptions. |
| Emergence, controls and boundaries | Traced static render and writing-phase entry. The monastery is added after world geography, before the first town builds. Four controls use the landed dials. Raw symmetric relationships stay in the Indexer, seating stays in pure modules, and the ho adds no URL access or build step. Prior captures for seeds 1 and 12345 exist in the main checkout. Their inspection before the owner’s look is builder-recorded. This pass did not run a browser, replay emergence, or assess appearance. |
| Changes inherited from earlier hos | Independently measured Surfacing 1: seven of sixteen lake sites moved, four over 100 px, nine plates changed a river mouth category, and 14–22 town seats changed using the half-pixel threshold or a changed identity. Surfacing 2’s relaxed river assertion is gone. The old hash and bed-stretch witnesses preserve gap zero, the standing seed suites use the landed gap, and the amended archipelago test bounds allowed differences among juniors. Inspected the height fallback order, fixed hue, emergence timing, pairing precedence and crowded readout against Surfacings 4–7 and 11. Surfacing 8 remains an explicit visual exclusion. Corrections to 10 and 13 are above. |
| Ho close | Rulings and the earlier by-feel landing are on record. Reflect and the owner’s close remain pending. The review report is the sole project file written in this pass. |

## Finding ledger

| ID | Previous state | Final disposition at 01abd2e |
|---|---|---|
| F1 | Repaired | Holds for uncrowded seats. Per-building separation includes both clearings. At rest monastery clearing is drawn before town buildings. Crowded fallback remains an explicit limitation. |
| F2 | Ruled and considered resolved | Original name displacement resolved. First-position clearance still fails in the crowded fallback, independently confirmed above. |
| F3 | Repaired | Main footprint proof and landed default checks hold with the page’s box on the 32 plates. |
| F4 | Repaired | River-bound assertion restored. Diff from opening shows pinned inputs isolated from general landed proofs. |
| F5 | Repaired | Holds for distinct peaks. Chains seat the senior first, including ties, and parallel relation types report consistently. N5 separately covers a validated self-edge. |
| F6 | Earlier corrections resolved | Surfacings 1, 5 and 12 verified. Surfacing 10 still needs the record correction above. |
| N1 | Repaired | No seating drift against the landed revision in 50 comparisons. |
| N2 | Decision at pass 3, then repaired | Resolved. The page overrides hachure to false when building the box. Toggling hachure and changing glow gave identical settlement options in the probe. Label size still determines box size as recorded. |
| N3 | Unreviewed proof repair and owner look | Main proof repair confirmed. Record needs current counts and corrected Surfacing 13. Owner’s height judgment pending. |
| N4 | Missed by earlier reviews | Must fix beacon clearance or obtain an explicit owner waiver. |
| N5 | Missed by earlier reviews | Should fix for future catalog input. |

## Closure and handoff

**Workflow stopped at pass 4. Zero passes remain.** The coordinator should take N4, the first-position exception in F2, and the corrected N3 height evidence to the owner before closing the ho. F6 and N5 are nonblocking. The owner can record acceptance with named limitations or accept a later correction with its own evidence. This assessment covers only the reviewed commit.

The incoming [pass-3 handoff](pass-3-handoff.md) specifies return by `hc send t12c` and permits this report as the sole file write. This report is the final handoff artifact for dispatch `shoshin-ho-08.4/pass-4/2026-12-07`.
