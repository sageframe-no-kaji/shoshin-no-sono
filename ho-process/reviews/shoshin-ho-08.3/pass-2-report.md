# Review of shoshin-no-sono ho-08.3 — the Endeavor Archipelago (pass 2, repairs)

Assessment: Pass
Reason: every pass-1 finding is repaired or ruled, and no Must-fix was found in the repairs. Two things in the repairs need the owner's eye and neither blocks: the F2 repair moved the chain on every seed at the landed dials (N1), and the confined stretch still changes the real catalog on a few seeds outside the standing list, as the F1 ruling entails (N2). No test witnesses the stretch at all (N3).

Cycle: shoshin-ho-08.3; ho review; cumulative pass 2; normal ceiling 2; no pass remains — the cycle stops with this report
Reviewed state: `labs` at `a1db19fd183fc7b85fb05774ec9696388dfde0e7`. The working tree carried the same two unrelated uncommitted items before and after (`.keisaku.json` modified, `design/samples/ho-08.2/` untracked); neither was touched.
Governing instructions: `ho-antagonist-review` at ho-system `a4516bd`, `skills/ho-antagonist-review/`. The installed skill links into the ho-system checkout at `a683e7f`; `git diff --stat a4516bd HEAD -- skills/ho-antagonist-review` is empty and the directory has no uncommitted change, so the text read is the pinned text.
Original scope: `git diff 8282b50..a1db19f`
This pass: the repair range `git diff 02eafe5..a1db19f` (commits `494b81a`, `de54e37`, `a1db19f`): `src/hydrology.js`, `src/archipelago.js`, `src/cartographer.js`, three test files, the ho and the state memory; and their direct consequences.
Requirements and owner decisions: `ho-process/hos/ho-08.3-the-endeavor-archipelago.md` at `a1db19f` (Done means; "The review, pass 1", which carries the rulings: F1 confine the stretch to steps the budget cannot mend; F2 fix; F6 accepted as a tester-only exception; the rest fix); `AGENTS.md`; `pass-1-report.md` and `review-context.md` beside this file.
Independence: fresh reviewer context; did not build or repair the work. The same model family as the builder, which limits the independence. The session scratchpad also holds the pass-1 reviewer's probe directory (`rv/`); it was listed and not opened or run. Every figure below comes from scripts written for this pass.

## Findings

### N1 — The F2 repair moved the chain on every seed at the landed dials

- Kind: implementation defect (unrecorded behaviour change); severity Minor; confidence Confirmed (reproduced); disposition Decision needed (non-blocking)
- Location: `a1db19f`, `src/archipelago.js:349-354` (`seatIslands`: the seeded draws are now end, wobble, bow, slide; at `02eafe5` the place along the strip was the first draw).
- Requirement: none of the rulings is broken — the chain is still a slightly curved line with the largest at one end, in the same strip. Against it: pass 1 recorded the F2 repair as "Behavior change: none at three or four members at the landed dials", the builder's response records no change there, and the dials were landed by feel on the plates as they then stood.
- Trigger and reachability: any seed, three or four members, the landed dials.
- Expected and actual: expected the same seats as `02eafe5`. Actual: on 240 of 240 comparisons (60 seeds, three and four members, an upper and a lower strip each) the islands stand elsewhere along the strip, by up to 221 px, and on 108 the largest island stands at the other end. Sizes are unchanged. Example, seed 12345, three members, upper strip: `02eafe5` x = 350, 291, 248; `a1db19f` x = 423, 365, 322. The strip and every main-land peak are unchanged (240 of 240 fields); the main land's shore facing the chain follows the islands, so it moves with them.
- Evidence: reproduced (`f2a.mjs`, `f5b.mjs`). A scratch copy of `a1db19f` with the slide drawn first gives seats identical to `02eafe5` on 1,600 of 1,600 comparisons (one to four members, 200 seeds, two strips; `f2c.mjs`), so the draw order is the only cause.
- Consequence and scope: every plate with an archipelago differs from the one the practitioner looked at when he landed the dials and said "Good". Surfacings 13 and 16 describe collisions on captures (seeds 2026 and 777) whose chain no longer stands where it did.
- Corrective outcome or owner decision: either draw the place along the strip first again, which restores every one-line plate exactly, or accept the new placement and record it in the ho.
- Behavior change: the first returns the chain to its `02eafe5` seats at one to seven members; the second changes nothing.
- Follow-up origin: repair regression

### N2 — The real catalog still differs from the code before the ho on a few seeds outside the standing list

- Kind: requirement wording against a ruling; severity Minor; confidence Confirmed (reproduced); disposition Informational — follows from the F1 ruling; to be recorded
- Location: `a1db19f`, `src/hydrology.js:1403-1410` (`mendStep`), `:1660` (`bed.stretch`).
- Requirement: Done means — "On the real catalog, which has no Endeavors, the map is identical to what it is before this ho." The F1 ruling — confine the stretch to steps the budget cannot mend — keeps the stretch for such steps on any catalog.
- Trigger and reachability: a real-catalog seed on which the code at `8282b50` left a river step climbing and reported it in `water.climbs`. Three such seeds were found while probing 1,375 real-catalog cases: 1406016, 2226560 and 5064704, each unfiltered. (2226560 was met as the reference field of a filtered case; its filtered map is identical to the old one.) None is a standing seed.
- Expected and actual: at `8282b50` each of those maps has one or two reported climbs. At `a1db19f` the step is mended with the stretched allowance: one or two samples beside the route are cut 0.14 to 0.30 of a unit deeper, `water.climbs` is empty, the rivers' cells are unchanged. On seed 1406016 nothing else changes. On 2226560 fourteen town seats move by up to 2 px, and on 5064704 fourteen move by up to 51 px, because the rivers' drawn points shift.
- Evidence: reproduced against the source at `8282b50` (`f1c.mjs`, `f1d.mjs`, `f1e.mjs`, `f1g.mjs`). With the stretch switched off in a scratch copy, `a1db19f` equals `8282b50` on these seeds, so the stretch is the only cause.
- Consequence and scope: the criterion holds on the eight standing seeds and wherever the old code left no climb, which is what the test pins. It is not true of every seed, and the ho's F1 entry ("now matches the code before the ho on all 72 cases compared") does not say so. On the standing seeds the stretch does nothing at all (see N3), so its whole effect today is on seeds outside the list: 8 of 3,250 cases probed across the four catalogs.
- Corrective outcome or owner decision: record the residual in the ho at Reflect. No code change is asked for; the ruling stands unless the owner reconsiders it in the light of N3.
- Behavior change: none
- Follow-up origin: unresolved original cause (the part of F1 the ruling keeps)

### N3 — No test witnesses the river-bed stretch

- Kind: evidence gap; severity Minor; confidence Confirmed (reproduced); disposition Should fix
- Location: `a1db19f`, `src/hydrology.js:1403-1410`, `:1660`; `tests/hydrology.seeds.test.js`, `tests/hydrology.test.js`, `tests/archipelago.seeds.test.js`.
- Requirement: the F1 repair's claim — the stretch is used only for a step the budget cannot mend, and then mends it — and first-look ruling 8. Project discipline: behaviour without a test is unspecified.
- Trigger: on the eight standing seeds, on all four catalogs (the real one, the Interference-only model, the modelled catalog with three and with four members), unfiltered and under each of the eight themes — 288 fields — the stretched attempt never mends anything. The step of Surfacing 7 (modelled seed 7) is no longer there: with the stretch switched off, `water.climbs` is empty on modelled seed 7 with three and with four members. It went when the chain was rebuilt to stand where the main land leaves room.
- Expected and actual: a test should fail when the stretch is removed or misapplied. In a scratch copy of the repository with the `stretch` line deleted, `tests/hydrology.seeds.test.js`, `tests/archipelago.seeds.test.js` and `tests/hydrology.test.js` pass, 201 of 201, and so do the other 30 test files that could run there.
- Evidence: reproduced (mutation `m1`; `f1c.mjs`). The opposite mutation — the stretch applied to every cut, as at `02eafe5` — fails the new pin for seed 99 (`m2`), so the extended pins do catch the pass-1 defect.
- Consequence: the ho's sentence "The modelled seed-7 step still falls" is true, and true without the stretch. The mechanism ruled at the first look is exercised by nothing in the suite, so a later change could break or remove it unseen.
- Corrective outcome: one pinned case where the stretch is the last resort. Three found here, each with the step named and the plain budget leaving it climbing: the modelled catalog with four members, seed 4351232, unfiltered (river `thinking-outside-the-skull`, cells 22165 → 22417, one corner 0.2486 deeper); with three members, seed 3463488, theme sovereignty (the lake's outlet, two steps); the real catalog, seed 1406016.
- Behavior change: none (test only)
- Follow-up origin: newly visible because of the repair (the stretch is now confined to steps no standing seed has)

### N4 — Comments and one record line the repairs left behind

- Kind: documentation; severity Minor; confidence Confirmed (read / reproduced); disposition Should fix at Reflect
- Items:
  - `src/cartographer.js:339-340`: "Should none allow even that, the seed's first choice stands." Since the F5 repair the emptiest strip and the natural layout stand (`chooseStrip`, `:494`).
  - `src/archipelago.js:258-260` (`seatIslands`' description): "every island is shrunk by the same factor until it fits — so any count is seated". The function now shrinks, closes the channel, breaks into rows and can report `overflow`. `:94-95` (`SHRINK_TRIES`: "before the islands are stood as they are") and the tester's `island scale` tip (`src/cartography-page.js:473`) say the same old thing.
  - `tests/hydrology.seeds.test.js:84-88`: "the archipelago's region moves the main land on every seed" — the reason Surfacing 8 was corrected for; the test's own comment was not.
  - The ho, F2 entry: "rows about ten". Measured at the landed dials with the ruled importances repeated (6 / 5 / 5 / 3), 100 seeds: one line through seven members; rows hold eight on every seed, nine on 85, ten on 9, eleven and twelve on 2, none from thirteen. "At the largest size that fits" is also loose: rows are tried only after the islands are at half size and the channel at its least.
- Consequence: the cutover will read the member ceiling from the ho; it is eight, not ten.
- Corrective outcome: correct the four at Reflect.

## Prior findings — status

**F1 — resolved, as ruled.** `bedRivers` now mends a step inside the budgets first and tries the stretched floor only when that fails (`src/hydrology.js:1403-1410`; `free` at `:1302`; the bed's `floor` is the plain budget again at `:1659`).
- The real catalog against the source at `8282b50`: identical on 206 of 206 cases — the eight standing seeds unfiltered, under each of the eight themes and each of the five media (112), and 70 other seeds unfiltered with 24 of them also under a theme. Compared: the heightfield, the peaks, the rivers' cells, the rivers' drawn points, the water bodies, the town seats and `water.climbs` (`f1.mjs`). The pass-1 seeds 79203, 150474 and 95041 (media methodology) no longer use the stretch.
- The ten pinned hashes in `tests/archipelago.seeds.test.js:254-263` were recomputed from the `8282b50` source: 10 of 10 match (`f2d.mjs`). The pins are all eight standing seeds and two filtered cases, and they fail when the pass-1 behaviour is put back (`m2`). That is enough for the criterion as the standing constraints read it.
- A last resort in practice: across 3,250 fields on the four catalogs the stretched attempt mended a step on 8, and on every one the same code with the stretch switched off left exactly those steps in `water.climbs`. Every sample cut past the plain budget was a corner beside the route; none was on it; no route changed.
- Residual, recorded as N2 (off-list real-catalog seeds) and N3 (no witness).
- A limit, read from the code and not reproduced: the last resort is taken the first time a step fails, not after the plain mending has run to its end. A step that fails now and that a later cut by another river would have brought inside the budget is stretched at once. None of the 8 was such a step.

**F2 — resolved, with a ceiling the readout names.** `seatIslands` (`src/archipelago.js:327-347`) shrinks to about half size for one line, closes the channel to 12 px, then breaks into rows, and returns `overflow` when rows at the least size do not fit.
- 24,300 seatings (island scale 0.05 / 0.18 / 0.4, height 0.2 / 0.83 / 1, channel 12 / 14 / 60, curve 0 / 7 / 24; 1 to 12, 16, 24 and 40 members; mixed, all-10 and all-1 importances; upper and lower strips): with `overflow` false no disc left the strip and no two discs stood closer than 12 px. No coordinate was not a number (`f2a.mjs`).
- The built field, 844 runs (landed dials, 1 to 20 members, 20 seeds under three filters; four sets of dial extremes, 1 to 16 members; with water and towns at 5, 7, 8 and 9 members): with `overflow` false no island was joined to the main land or to another, no summit was under water, no land but an island's own came within 8 px of its disc, and the strip was the fixed strip in the upper left or lower middle, clear of the furniture (`f2b.mjs`). On the 64 runs with water and towns no town stood in the sea, the essay's town stood on atmarcus.net's island, no water body lay on an island, and on the 32 unfiltered ones the strip and main-land peaks equalled the one-member map (`f2d.mjs`).
- `overflow` is true only when the greedy rows do not fit at the least size, and `archipelagoReport` then reads "THE ARCHIPELAGO IS BROKEN: n islands are more than the strip holds" on every such run (`src/cartographer.js:553-556`). With `overflow` true islands do leave the strip, and at 16 and 20 members main-land summits were under water on four runs, all under the sovereignty filter (whether the overflow or the filter sank them was not separated); the readout read "BROKEN" each time. The readout is the tester's. Nothing on a shipped page reports an overfull strip.
- The ceiling is lower than the ho says (N4): eight members on every seed at the landed dials and ruled importances. An island's least size follows its height: with every importance at 10, six members overflowed on 370 of the 540 dial settings and seeds tried.
- The repair changed the four-member layout (N1).

**F3 — resolved.** `proveBounds` holds samples on a route to the plain notch budget and samples beside it to the stretched one (`tests/hydrology.seeds.test.js:486-487`, `:505`). The proof, restated in a probe and run on the 8 fields where the stretch is used, holds on all 8 (`f3.mjs`, `f1e.mjs`). A limit, read from the code and not reproduced: inside the stretched attempt `free` applies the stretched floor to every sample of the cut in hand, and a cut can include route cells — a corner that joins the route (the bend), the cell below (the deepening), and cells downstream on another river (`lower`'s cascade). Such a cut would fail the proof loudly, not pass it; the sentence "The route's own notch keeps the budget as it was" (`src/hydrology.js:1233`) is true of the notch and is not enforced on those three paths.

**F4 — resolved.** The three corrections are in the ho (the 76-of-80 figure, Surfacing 8's reason, the strip's 300 × 112) and in the state memory. Measured again here: the main land equals the no-archipelago layout on 58 of seeds 1–80, as recorded (`f5.mjs`). What the repairs themselves left stale is N4.

**F5 — resolved.** `chooseStrip` (`src/cartographer.js:478-495`) is a pure function with a test for each of its three cases (`tests/archipelago.seeds.test.js:399-431`). Against `02eafe5` the strip and every main-land peak are identical on 240 of 240 fields, so the first two cases are unchanged. The built map is the same on a second build from a fresh indexer (80 seeds, and 300 more with the last resort forced). The last resort was still not reached through `computeField`: on seeds 1–80 the cases were 58 / 22 / 0. Forced in a scratch copy on the 78 seeds (of 380) where no strip is clear, it drowned no main-land summit, stood none on an island, joined no island and seated nothing off the plate. A limit: in the last resort nothing checks the main land, and `archipelagoReport` reads only the islands, so a summit sunk there would not be reported. None was produced.

**F6 — accepted by owner** as a tester-only exception until the cutover. `src/cartography-page.js` is not in the repair range.

## Verification

| Revision and environment | Command or procedure | Result and exit | Counts or measured scope | Evidence path |
|---|---|---|---|---|
| `a1db19f`, macOS, Node v25.2.1 | `npm run lint` | pass, exit 0 | whole repo | terminal |
| same | `npm run typecheck` | pass, exit 0 | whole repo | terminal |
| same | `npx vitest run --coverage.enabled=false --reporter=verbose` | pass, exit 0 | 35 files, 868 tests, 40.9 s | `vitest-all.txt` in the scratch directory |
| same | `npx vitest run tests/archipelago.seeds.test.js --coverage.enabled=false --reporter=verbose` | pass, exit 0 | slowest case 1.7 s alone and 1.6 s inside the whole suite; the real-catalog pins 0.5–1.1 s each | terminal |
| `a1db19f` against `8282b50` (`git archive 8282b50 src`) | `f1.mjs`, `f2d.mjs` | 206 of 206 real-catalog cases identical; 10 of 10 pins reproduced | F1 | scratch |
| scratch copy of `a1db19f`, `hydrology.js` logging each stretched mend | `f1c.mjs`, `f1d.mjs`, `f1e.mjs`, `f1g.mjs`, `f3.mjs` | 3,250 fields; stretched mends on 8; all last-resort; proof holds on all 8 | F1, F3, N2, N3 | scratch |
| scratch copies of the repository at `a1db19f` | `m1` (no `stretch`): three test files; `m2` (stretch on every cut): the same | `m1` 201 pass; `m2` fails "seed 99, case 5" | N3, F1's pins | scratch |
| `a1db19f` and `02eafe5` (`git archive 02eafe5 src`) | `f2a.mjs`, `f2b.mjs`, `f2c.mjs`, `f2d.mjs`, `f2e.mjs`, `f5b.mjs` | as in F2, N1, N4 | F2, N1 | scratch |
| scratch copy of `a1db19f`, `chooseStrip` logging its case and able to be forced to the last | `f5.mjs`, `f5last.mjs` | as in F5 | F5, F4 | scratch |

The scripts and their outputs are in `/private/tmp/claude-501/s/477084291757/scratchpad/rv2/`. That directory is temporary; the commands and figures above are the durable record.

The 30 s limit (`a1db19f`): no case in `tests/archipelago.seeds.test.js` takes more than 1.7 s, against the default 5 s, with the machine's load average between 11 and 21 during the runs. The limit covers a loaded machine and hides nothing slow. It is set twice (`vi.setConfig` for the file and again on one case); either would do.

Probe faults, kept: the first old-against-new run reported every town hash as different because the probe's result object overwrote the hash with the town list under the same key; corrected and rerun, and the figures are from the corrected run. One run of `f1d.mjs` reported the water bodies of real seed 2226560 as different from `8282b50`; three reruns and a separate script found them identical, and the first report could not be explained or repeated. The `m1` run of the whole suite failed two files (`tests/build-works-next.test.js`, `tests/validate-works.test.js`) because the scratch copy has no `scripts/`; the other 33 files, 793 tests, passed.

Not run: any coverage run (the 90% floor at `a1db19f` is the builder's and the pre-commit hook's to show), the pre-commit hooks, a browser. Not established by anything above: what the plate looks like; that the tester's readout and catalog switch behave in use; that the stretched attempt can never cut a route cell; that the last resort of the strip choice can never sink a summit.

## Scope and acceptance coverage

Pass 1's map stands. Changed or re-examined in this pass:

| Requirement, component, or flow | Inspected implementation | Evidence | Remaining gap or exclusion |
|---|---|---|---|
| Real catalog identical to before the ho; a test asserts it | `bedRivers`, `mendStep`, the bed's `floor` and `stretch`; the ten pins | 206 of 206 against `8282b50`; pins reproduced; `m2` fails | N2: three off-list seeds differ, by the ruling |
| A river bed's corner may run past the notch budget (first-look ruling 8), confined (F1 ruling) | same | 8 of 3,250 fields, all last-resort | N3: no test; the two limits under F1 and F3 |
| Always offshore at any count; the strip never grows | `seatIslands` | 24,300 seatings, 844 fields | holds while `overflow` is false; ceiling of eight at the ruled importances (N4) |
| An overfull strip is reported | `archipelagoReport` | every overflow run reads "BROKEN" | tester only |
| A slightly curved line, the largest at one end | `seatIslands` | one line through seven members; rows stand straight | N1: every seed's chain moved |
| Adding or removing a member moves no main-land peak | `chooseStrip` | 1 against 5, 7, 8, 9 members: identical on 32 fields; 3 and 4 against `02eafe5`: identical | "none" still excluded by Surfacing 6 |
| The strip choice and its last resort | `chooseStrip` | three unit cases; forced on 78 seeds | not reached through `computeField` |
| The cut-allowance proof | `proveBounds` | restated and run on the 8 stretched fields | route cells in a stretched cut: unreproduced |
| The records | the ho, the state memory | read | N4 |
| Existing proofs on both catalogs | the whole suite | 868 pass | coverage not run |
| Reflect filled and the close executed | — | — | pending by design |

Incidental, not from this ho: some seeds outside the standing list still leave a river step climbing and report it — 11 of 900 real-catalog seeds in one scan, 9 of 900 on the modelled catalog. That is ho-08.1's rule for a step no allowance can mend. It was not compared with `8282b50`.

## Finding ledger

| ID | Previous state | Current evidence | Disposition | Owner ruling or next action |
|---|---|---|---|---|
| F1 | Decision needed (blocking) | ruled: confine; repaired; 206 of 206 against `8282b50`; pins reproduced | Resolved | residual carried as N2, N3 |
| F2 | Must fix | repaired; 24,300 seatings and 844 fields clean while `overflow` is false | Resolved | ceiling of eight to be recorded (N4) |
| F3 | Should fix | repaired; proof holds on the stretched fields | Resolved | none |
| F4 | Should fix at Reflect | three corrections made | Resolved | none |
| F5 | Informational | `chooseStrip` extracted and tested; corner seat gone | Resolved | none |
| F6 | Decision needed (non-blocking) | owner ruling recorded in the ho | Accepted by owner | ends at the cutover |
| N1 | new | reproduced: 240 of 240 chains moved; cause isolated | Decision needed (non-blocking) | owner: restore the draw order, or accept and record |
| N2 | new | reproduced: three seeds found in 1,375 real-catalog cases | Informational | record at Reflect |
| N3 | new | reproduced by mutation | Should fix | builder: one pinned witness |
| N4 | new | read / measured | Should fix at Reflect | builder |

## Closure

Reviewer assessment and unresolved acceptance questions: Pass. No Must-fix stands. N1 is the owner's to rule and does not block: no ruling or criterion is broken either way. N2 is what the F1 ruling means on seeds outside the list and needs recording, not a decision, unless the owner wants the stretch gone.
Workflow state and remaining review budget: stopped; two of two passes used. Any change made after this report is not reviewed by this cycle.
Owner decisions already recorded, if any: F1 confine; F2 fix (go-ahead); F6 accepted; the rest fix.
Recommended next action and recipient: the owner rules N1. The builder then records N2 and N4 at Reflect and adds N3's witness, inside the ho, and the ho closes as its own text provides. If the owner has N1 or N3 changed in code, that correction is accepted on its own evidence, not on this review. Nothing in this report authorizes a repair.
Handoff status: awaiting owner. This reviewer was limited to this file, so no `pass-2-handoff.md` was written and `review-context.md` was not updated; the coordinator does both.

## Handoff

Not written by this reviewer (see above). The review context is `review-context.md` beside this report; its cycle state is still pass 1's.
