# Review of shoshin-no-sono ho-08.3 — the Endeavor Archipelago

Assessment: Return
Reason: one Done-means criterion is false as written (the real catalog's map is not identical to the commit before the ho on seed 99, one of the eight standing seeds, because of `BED_STRETCH`), and the chain leaves its fixed strip at reachable inputs (eight or more members at the landed dials; four members with the tester's channel dial at its top). The always-offshore guarantee itself held on every input probed.

Cycle: shoshin-ho-08.3; ho review; cumulative pass 1; normal ceiling 2; 1 pass remaining
Reviewed state: `labs` at `02eafe5ed071cd8210deab74b969187dfedf8672`. The working tree carried two unrelated uncommitted items before and after the review (`.keisaku.json` modified, `design/samples/ho-08.2/` untracked); neither was touched.
Governing instructions: `ho-antagonist-review` at ho-system `a4516bd`, `skills/ho-antagonist-review/`. The installed skill is a link into the ho-system checkout, whose HEAD is `a683e7f`; `git diff --stat a4516bd HEAD -- skills/ho-antagonist-review` is empty and the directory has no uncommitted change, so the text read is the pinned text.
Original scope: `git diff 8282b50..02eafe5` (18 files, +1928 −82)
This pass: full review
Requirements and owner decisions: `ho-process/hos/ho-08.3-the-endeavor-archipelago.md` at `02eafe5` (scope, the four blocks of rulings, Done means, the landing, Surfacings); `AGENTS.md`; the binding owner decisions listed in the launch message (recorded in `review-context.md`).
Independence: fresh reviewer context; did not build the work. Requirements and implementation were read before the builder's Execution notes.

## Findings

### F1 — The real catalog's map is not what it was before the ho on seed 99; the test that asserts it pins three seeds

- Kind: requirement conflict, with an evidence gap; severity Moderate; confidence Confirmed (reproduced); disposition Decision needed (blocks Pass)
- Location: `02eafe5`, `src/hydrology.js:1235` (`BED_STRETCH = 1.25`) and `:1637` (the bed's `floor`); `tests/archipelago.seeds.test.js:254-279` (the three pinned hashes).
- Requirement: Done means — "On the real catalog, which has no Endeavors, the map is identical to what it is before this ho. A test asserts it." Standing constraint — proofs over the seed list 12345, 7, 2026, 1, 42, 99, 314, 5150. Against it: first-look ruling 8 allows a bed's corner cut to run past the notch budget, and the launch message records that this changes closed ho-08.1 behaviour by ruling.
- Trigger and reachability: `computeField(realIndexer, NEUTRAL, 99, townOptsFor(LANDED_TUNERS))` — the real `works.json`, no filter, a standing seed.
- Expected and actual: expected the same field, water and towns as the code at `8282b50`. Actual: two field samples are cut deeper — (512, 480) 2.2740 → 2.1123 and (516, 484) 2.2704 → 2.1123 — and the rivers' cells differ. Peaks and town seats are unchanged on that seed.
- Evidence: reproduced. The source at `8282b50` was extracted with `git archive 8282b50 src` into the scratchpad and both versions were run side by side (`p4.mjs`, `p5.mjs`, `p6.mjs`). Over 64 (seed, filter) cases on the real catalog — the eight standing seeds under neutral, Agency and Methodology, and 40 further seeds — 4 differ: seed 99 neutral (2 samples); seed 79203 neutral (1 sample; towns `walking-without-google-maps`, `bad-vibes` move); seed 95041 under Methodology (1 sample; `falcon-cameras`, `walking-without-google-maps` move); seed 150474 neutral (1 sample; six towns move). A copy of the current source with `BED_STRETCH` set to 1 matches `8282b50` on all 64, so the stretch is the only cause and the archipelago's own code leaves the real catalog untouched. `water.climbs` was `[]` before and after in every differing case: the stretched allowance is used on beds that already fell inside the old budget, not only on the step that needed it (modelled seed 7).
- Consequence and scope: the criterion fails as written, and the test named "the real catalog … is the map it was before ho-08.3" passes because its three pins (12345 neutral, 7 neutral, 2026 Agency) miss the seeds that changed. The execution note "The real catalog's pinned hashes did not change" is true and narrower than the criterion. The visible effect is small: a bed a fraction of a unit deeper, a river's course altered locally, and on some seeds a few town seats moved.
- Corrective outcome or owner decision: the owner rules which statement governs. Either the criterion is amended to "identical except where a river bed takes the stretched allowance", with seed 99 recorded as a surfacing and the pins extended to all eight seeds (seed 99's hash taken from the current code); or the stretch is confined to steps that would otherwise be left climbing, so beds that already fell are cut as before.
- Behavior change: none under the first; river beds on the affected seeds return to their `8282b50` state under the second.
- Follow-up origin: n/a (pass 1)

### F2 — The chain leaves its strip when the islands cannot fit at the least size

- Kind: implementation defect; severity Moderate; confidence Confirmed (reproduced); disposition Must fix
- Location: `02eafe5`, `src/archipelago.js:297-309` (`seatIslands`: the shrink loop gives up after `SHRINK_TRIES` and "the islands are stood as they are"; `start` is then the strip's near end and the chain runs past the far end); `src/archipelago.js:281,290` (the `MIN_RADIUS` and reach floors that stop the shrink); `src/cartographer.js:516` (`archipelagoReport` indexes the field without a bounds check).
- Requirement: ruling "More islands than fit: all shrink together. The region never grows with the count"; "the code must handle any count"; first-look ruling 5 "Only in the upper left or the lower middle"; Done means "No island or region stands under the cartouche, the key or the rose".
- Trigger and reachability: an island's reach has a floor (a least radius of 7 px, and a reach that follows its height), so a chain of n islands has a least length. At the landed dials that length exceeds the strip's 280 usable px from eight members. With the channel dial raised (tester range 12–60) it happens sooner.
- Expected and actual, measured on the eight standing seeds, neutral filter, `rivers: 0` (`p10.mjs`; px = how far a disc runs past the strip's end):
  - 4 members, landed dials but channel 60: seed 12345 +3 px; the other seven fit.
  - 4 members, scale 0.4, height 1, channel 60: +4 to +15 px on all eight seeds.
  - 5, 6, 7 members, landed dials: fit on all eight.
  - 8 members, landed dials: +12 to +26 px on all eight.
  - 10 members: +85 to +101 px. 12 members: +173 to +191 px, and on seed 42 an island stands under the furniture.
  - 6 members, channel 60: +156 to +166 px on all eight.
  - 16 members (40 other seeds, `p2.mjs`): islands under the furniture on 25 seeds and seated off the plate on 17 (for example seed 47527: `atmarcus-net` at x = 1074).
- Evidence: reproduced. In every case the islands stayed apart from the main land and from each other, and no main-land summit was drowned; what fails is the strip, the upper-left / lower-middle placement and, at higher counts, the furniture and the plate. `proveArchipelago` in `tests/archipelago.seeds.test.js:126` asserts "every disc inside the region" and would fail on these inputs; the dial test at `:219` stops at channel 40 and four members, and `tests/archipelago.test.js:154-158` asserts only that the over-full case returns finite coordinates.
- Consequence and scope: today's catalog has three or four members at the landed dials, where the chain fits on every seed probed (400 seeds), so nothing is wrong on the plate as landed. The failure is reached by the channel dial's upper range in the tester and by growth of the range past seven members. The tester's readout does not report it: for 6 members at channel 60 on seed 2026 it prints "the archipelago: 6 islands, every one offshore, shrunk to 1% to fit" with the chain 159 px outside the strip, and for an island off the plate it reads a wrapped sample and reports "under water".
- Corrective outcome or owner decision: the chain stays inside the strip and clear of the furniture for any count and any dial setting, or the owner rules a ceiling on the count (and the channel's range) beyond which behaviour is undefined and the readout says so. The readout should name a disc outside the strip either way.
- Behavior change: none at three or four members at the landed dials; over-full chains would be seated differently.
- Follow-up origin: n/a (pass 1)

### F3 — The cut-budget proof now allows the stretch on every sample near a river, not only a bed's corners

- Kind: evidence gap; severity Minor; confidence Confirmed (static); disposition Should fix
- Location: `02eafe5`, `tests/hydrology.seeds.test.js:500-501` (`proveBounds`); `src/hydrology.js:1226-1235` (the constant's comment: "The route's own notch keeps the budget as it was").
- Requirement: first-look ruling 8 is about a river bed's corner cut. The proof's job (ho-08.1) is to bound every cut by its budget.
- Trigger: `nearRiver` marks every sample within the notch's width of a routed cell, route cells included, and each is now allowed `notchBudget × tallest × BED_STRETCH`.
- Expected and actual: a route notch cut up to 25% past its budget should fail the proof; it would now pass. No such cut was observed — the route's notch code is unchanged in the diff — so this is a weaker proof, not a demonstrated defect.
- Corrective outcome: allow the stretch only on samples beside a routed cell and keep the plain budget on the routed cells themselves, or record in the ho that the proof's bound is the stretched one everywhere near a river.
- Behavior change: none (test only).

### F4 — Recorded measurements and descriptions that the code does not bear out

- Kind: documentation; severity Minor; confidence Confirmed (reproduced / read); disposition Should fix at Reflect
- Location: `ho-process/hos/ho-08.3-the-endeavor-archipelago.md` ("After the second look", Surfacing 8); `ho-process/kamae-6-shoshin-no-sono-state-memory.md` (COMPLETED items 15 and 17).
- Items:
  - "The main land is then exactly what it is without the archipelago: on 76 of 80 seeds measured." Measured here at the landed dials with four members: 58 of 80 on seeds 1–80, 305 of 400 on a spread of other seeds, 45 of 60 with rivers on (`p9.mjs`, `p10.mjs`). The builder's seed list is not recorded, so the 76 could not be reproduced. The keep-out fallback is taken on about a quarter of seeds, not one in twenty. The seed test's floor (6 of 8) is consistent with either figure.
  - Surfacing 8 gives as its reason that "the region moves that terrain" on every seed. Since the rebuild the main land is unchanged on about three seeds in four. The decision to keep the witnesses on the Interference-only model is still sound (see Scope and acceptance coverage); the reason given is the first build's.
  - The state memory's item 15 gives the strip as 300 × 96; `STRIP` is 300 × 112 (`src/archipelago.js:74`), as the ho itself says later.
- Consequence: the Reflect section and the cutover will read these figures.
- Corrective outcome: restate the figures with the seeds they were taken on when Reflect is written.

### F5 — The region choice's last resort is not witnessed

- Kind: evidence gap; severity Minor; confidence Hypothesis (the path was not reached); disposition Informational
- Location: `02eafe5`, `src/cartographer.js:354-364` ("Should none allow even that, the seed's first choice stands"); `src/ranges.js:313-337` (an item with no legal seat is placed at the default `(emX, emY)`, the upper-left margin corner).
- Trigger: every candidate strip fails the strict keep-out. Not reached on 400 seeds at the landed dials with the modelled catalog: 95 took the keep-out fallback, each found a clear candidate, and the nearest main-land summit was never closer than 40 px to the strip (`p9.mjs`).
- Static reading: on that path the unseated item's summits stand at the upper-left margin corner whichever strip is in force, which can lie in the water sunk for an upper-left strip, and a summit there would be drowned. No test or seed exercises it, and whether the v8 branch coverage counts it was not checked (coverage runs were outside the permitted verification).
- Corrective outcome: none required now. A unit test with keep-outs that defeat every candidate would show what the map does there; a catalog with a much larger range than today's is what would reach it.

### F6 — The tester page reloads through `window.location` and loads a module from `tests/`

- Kind: maintainability (component boundary); severity Minor; confidence Confirmed (read); disposition Decision needed (non-blocking)
- Location: `02eafe5`, `src/cartography-page.js:1476` (`window.location.reload()`), `:91` (`await import('../tests/fixtures/modelled-catalog.js')`).
- Requirement: AGENTS.md — "The Garden Gate is the only component that touches the URL. No other module reads or writes `window.location`."
- Finding: the reload does not read or change the URL, and the switch's state is kept in localStorage as Surfacing 10 says, so the purpose of the rule is kept; the letter of its second sentence is not. The page already read `window.location.search` before this ho (`8282b50`, line 1199), so the page was not clean against that sentence to begin with. The Indexer boundary holds: the fixture reshapes raw catalog data before `createIndexer`, and no `src/` module parses it. The Cartographer stays pure (no fetch, no URL, no DOM in `src/cartographer.js` or `src/archipelago.js`).
- Consequence: a file under `src/` now depends at run time on a file under `tests/`. A publish root that leaves `tests/` out makes the switch's two modelled options fail on load; nothing else is affected, and the ho says the switch is removed at the cutover.
- Owner decision: accept as a tester-only exception until the cutover, or have the Gate own the reload.

## Verification

| Revision and environment | Command or procedure | Result and exit | Counts or measured scope | Evidence path |
|---|---|---|---|---|
| `02eafe5`, macOS, Node v25.2.1 | `npm run lint` | pass, exit 0 | whole repo | terminal |
| same | `npm run typecheck` | pass, exit 0 | whole repo | terminal |
| same | `npx vitest run tests/archipelago.test.js tests/archipelago.seeds.test.js tests/hydrology.seeds.test.js tests/ranges.test.js tests/range-label.test.js tests/landed.test.js --coverage.enabled=false` | pass, exit 0 | 6 files, 182 tests, 26.5 s | terminal |
| same | `p1.mjs`: 60 seeds × members 1, 2, 3, 4, 5, 6, 8, 12, landed dials, neutral, rivers off | members 1–6 clean (360 runs); 8 and 12 leave the strip on all 60 seeds | islands apart, summits dry, discs in strip, furniture, plate | scratchpad |
| same | `p3.mjs`: scale 0.05 / 0.18 / 0.4 × height 0.2 / 0.83 / 1 × channel 12 / 14 / 60 × curve 0 / 7 / 24 × 6 seeds × members 1–6, three filters, partial emergence on a third | 2916 runs; no island joined to the main land or to another; every fault is the chain leaving the strip at channel 60 with 4–6 members | F2 | scratchpad |
| same | `p9.mjs`: 400 seeds, 4 members; region and main-land peaks compared with 1 member at extreme dials; a families-free catalog (the plain-scatter branch) on 150 seeds | 0 faults; region and main-land peaks identical in all 400; nearest main-land summit ≥ 40 px from the strip (58 px in the plain branch); strip in the upper left on 159 of 400 | region choice | scratchpad |
| same | `p7.mjs`: 60 seeds, members 1 / 3 / 4, five filters, rivers on, towns | no town in the sea, none on an island, the essay on atmarcus.net's island and never merged; two runs of each seed equal | towns, determinism | scratchpad |
| `02eafe5` against `8282b50` | `p4.mjs`, `p5.mjs`, `p6.mjs`: old source via `git archive 8282b50 src`; hash of field, peaks, crests, water and towns | real catalog 4 of 64 differ; Interference-only model 1 of 48 differs; all through `BED_STRETCH` | F1 | scratchpad |

The probe scripts are in `/private/tmp/claude-501/s/477084291757/scratchpad/rv/` (`lib.mjs`, `p1.mjs` … `p10.mjs`, with `old/` and `nostretch/` source copies). That directory is temporary; the commands and outputs above are the durable record. One probe (`p4.mjs`) first reported every case as different because it compared `archipelago === null` against the old code's `undefined`; it was corrected and rerun, and the figures above are from the corrected run.

Not run: the full suite (the six files above only), and any coverage run. Not established by anything above: what the plate looks like in a browser.

## Scope and acceptance coverage

| Requirement, component, or flow | Inspected implementation | Evidence | Remaining gap or exclusion |
|---|---|---|---|
| Every Endeavors work on its own island, apart from the main land and from the others; 3 and 4 members; under a filter | `seatIslands`, `regionSink`, `raiseIslands`, `computeField` | seed test; probes over 400+ seeds, members 1–6, five filters, dial extremes, partial emergence: no joined island | holds by construction (the main land's ground is multiplied to zero within reach + 12 px of each disc; discs are spaced by reach + reach + channel ≥ 12) |
| Always offshore at any count | same | holds at every count probed up to 16 | the strip does not hold from 8 members (F2) |
| Adding or removing a member moves no main-land peak | region choice in `computeField` | 400 seeds, 1 against 4 members, with the island dials at extremes: identical | "none" is excluded by Surfacing 6 |
| Real catalog identical to before the ho | `computeField`, `computeTowns`, `hydrology.js` | identical with `BED_STRETCH` = 1 on 64 cases; with it, 4 differ | F1 |
| Nothing under the cartouche, key or rose | `archipelagoRegions` | clear at 1–7 members, landed dials | F2 at 12 and more |
| Upper left or lower middle only; a fixed strip | `archipelagoRegions`, `STRIP` | 29 distinct strips over 400 seeds, all legal | F2 when the chain overflows |
| An island stays an island under a filter | `ISLAND_FLOOR`, `islandsNow` | probes under three filters with the height dial at 0.2 | none found |
| An essay on island works is a town on its island; main-land towns stay on the main land | `computeTowns` (`offshore`, `adrift`, `islandSeat`, `islandTowns`) | 60 seeds, five filters | an essay documenting both an island work and a main-land work is unruled (Surfacing 9) and was not probed; whether a town can end farther than `townShift` from its home was read, not measured |
| The name drawn among the islands | `archipelagoNameSvg`, `archipelagoNameBox` | unit tests read | collisions are open in Surfacings 13 and 16; not reviewed (visual) |
| Existing water, town and capital proofs pass on both catalogs | `tests/hydrology.seeds.test.js` | ran, pass | F3 |
| `BED_STRETCH` | `hydrology.js:1637` | applies to every bed's floor on every catalog | F1 |
| Pinned witnesses stay on the Interference-only model (Surfacing 8, builder's decision) | `PINNED` in `tests/hydrology.seeds.test.js` | sound: each witness names one terrain's cells, the general proofs run on the grown model, and the witnessed code paths are shared | after the cutover no shipped catalog has that shape; the witnesses then guard the mechanism, not the shipped map. Reason text is stale (F4) |
| Dials landed; tester and `src/landed.js` agree | `ARCHIPELAGO_DEFAULTS`, `LANDED_TUNERS` | `tests/landed.test.js` | none |
| Component boundaries | `cartography-page.js`, `cartographer.js`, `archipelago.js` | read | F6 |
| The tester (`cartography-page.js`, `cartography.html`) | read only | excluded from coverage by the project's standing rule | not exercised in a browser; the catalog switch and the readout are unverified in use |
| Reflect filled and the close executed | — | — | pending by design: the ho closes after its review |

Incidental, not from this ho: on the Interference-only model, seed 2618256 under the Methodology filter, the summit `pink-reader` (amplitude 0.90) is under water with and without rivers. The same happens without any archipelago, 376 px from the strip. Recorded for a later audit; it is outside this repair scope.

## Finding ledger

| ID | Previous state | Current evidence | Disposition | Owner ruling or next action |
|---|---|---|---|---|
| F1 | new | reproduced against `8282b50` | Decision needed (blocking) | owner: amend the criterion and pin eight seeds, or confine the stretch |
| F2 | new | reproduced | Must fix | builder repair, or an owner ruling on a count ceiling |
| F3 | new | static | Should fix | builder |
| F4 | new | reproduced / read | Should fix at Reflect | builder |
| F5 | new | hypothesis, path not reached | Informational | none required |
| F6 | new | read | Decision needed (non-blocking) | owner |

## Closure

Reviewer assessment and unresolved acceptance questions: Return. F2 is an established Must fix. F1 needs the owner's ruling on which of two of his own statements governs, and blocks a Pass until it is given.
Workflow state and remaining review budget: awaiting decision (F1, F6) and awaiting fixes (F2); one pass remains of two.
Owner decisions already recorded, if any: those listed in the launch message and in the ho; none on these findings.
Recommended next action and recipient: the owner rules F1 and F6; the builder repairs F2 inside the ho, with F3 and F4, and returns a finding-to-change map. Pass 2 then covers the repairs and their direct consequences. Nothing in this report authorizes a repair.
Handoff status: awaiting owner. This reviewer was limited to two files, so no `pass-1-handoff.md` was written; the coordinator writes it.

## Handoff

Not written by this reviewer (see above). The review context is `review-context.md` beside this report.
