# Review of shoshin-no-sono ho-08.4 — the pair and the monastery (pass 2, repairs)

Assessment: Return
Reason: the repair to F5 changed where the seated peaks stand on the catalog as it stands — on 39 of 96 plates probed, five of the eight proof seeds on the real catalog among them — after the dials were landed by feel, and neither the builder response nor the ho records it (N1). Independently of that, F2 still waits on the owner: the obstacle is gone and the names are back where they were, but the mountain's own name is now set across the monastery's buildings on about half the plates, against Question 5 as ruled, and no ruling on it is recorded. F1, F3 and F4 are repaired and hold.

Cycle: shoshin-ho-08.4; ho review; cumulative pass 2; normal ceiling 2; no pass remains — the cycle stops with this report
Reviewed state: `96374bdeb6ab63a63491612263a042eabe71bf56` (HEAD of `labs`; working tree carries only the pre-existing `.keisaku.json` change and untracked `design/samples/`)
Governing instructions: ho-system commit `a683e7f`, `skills/ho-antagonist-review/` (SKILL.md, references/standards.md, ho-review.md, cycle.md, report-template.md)
Original scope: `9cd8711..96374bd`
This pass: the repair range `cd28a00..96374bd` (`src/cartographer.js`, `src/cartography-page.js`, `tests/hydrology.seeds.test.js`, `tests/landed.test.js`, `tests/pair-monastery.seeds.test.js`, the ho document), findings F1–F6, and their direct consequences
Requirements and owner decisions: `ho-process/hos/ho-08.4-the-pair-and-the-monastery.md` as at 96374bd; `review-context.md`; `pass-1-report.md`; `pass-1-builder-response.md`; `AGENTS.md`
Independence: fresh reviewer context; it did not write pass 1 and shares none of the builder's deliberations. The reviewer is of the same model family as the builder (Claude), so a blind spot the two share would not be caught here.

## Findings

### N1 — The repair to F5 re-seats the juniors on the catalog as it stands; the landed plate is not the plate at 96374bd, and nothing records it

- Implementation defect (a behaviour change outside the repair's stated reach) with a documentation gap; Moderate; confirmed by reproduction; Must fix
- Location: 96374bd, `src/cartographer.js` `seatPairs`, the `edges.sort(...)` at about lines 556–561; `pass-1-builder-response.md`, row F5 and "Residual limits"; ho document, "The review, pass 1", F5, and Surfacings 7 and 12
- Requirement: "The landing" — the dials were landed by feel on the tester at cd28a00's seating; pass 1's F5 named the expected reach of a repair, "Behaviour changes only for chains"; the standing constraint that anything changing landed behaviour is recorded.
- Trigger and reachability: every plate, landed dials, no option changed. At cd28a00 the edges were taken twins first, then companions, each in id order: Glassroom, Audiobook-QC, Reading Instrument. At 96374bd they are taken greatest senior first: Reading Instrument (beside Pink Teaming, 8), Glassroom (beside Satori, 7), Audiobook-QC (beside M4Bookmaker, 6). `seatBeside` picks the bearing with the most room to every other summit, including juniors already moved and juniors still at their scatter seats, so the order decides the bearing even where no chain exists.
- Expected and actual: expected the same seats as cd28a00 on the real and modelled catalogs (no chain exists in either). Actual, 48 seeds × 2 catalogs, no filter, the same module trees side by side:
  - a junior's seat differs on 39 of 96 plates (18 of 48 real, 21 of 48 modelled); only the three juniors differ (Glassroom on 15, Reading Instrument on 15, Audiobook-QC on 22), by 7 to 175 px;
  - of the eight proof seeds, the real catalog differs on five (12345, 7, 2026, 1, 314) and the modelled on two (99, 314);
  - real seed 12345: Glassroom 7 px; 18 of 22 towns shift, one by 137 px; the monastery 6 px. Real seed 2026: Reading Instrument 68 px; 15 towns shift. Real seed 314: Glassroom 7 px and Reading Instrument 23 px; the lake's site moves 41 px; 19 towns shift, one by 205 px; the monastery 15 px.
  - `field.pairs` is identical as a set on all 192 plates compared (both filters); its order differs on all of them (the readout's line order).
- Evidence: reproduced. Probes E and E2 (cd28a00 extracted with `git archive` to scratch, compared with the repository's `src`). With `pairGap` at 0 the field at 96374bd equals the field at 9cd8711 on 48 plates, so the dial's zero is untouched.
- What still holds on the new seats: every proof of the ho (the suite, 927 tests), and this pass's probes of the monastery and the water. No rule of the ho is broken by the new seats. The defect is that the plate changed after it was landed and looked at, and the record says nothing: the builder response claims no seat change and lists none under residual limits.
- Consequence and scope: the practitioner has not seen the plates now drawn on five of the eight real seeds. Recorded facts went stale with the ground: Surfacing 12 and the comment in `tests/hydrology.seeds.test.js` (the `PINNED_REAL` case) say that on seed 2226560 with the peaks seated two towns stand 25 px apart; at 96374bd they stand 119 px apart and the whole proof passes on all three bed-stretch seeds with the pairs seated (scratch harness 2). Pass 1's evidence for F4 on further seeds was taken on cd28a00's ground; it was re-taken here (see F4).
- Corrective outcome or owner decision: either the seats of cd28a00 are kept wherever no chain exists, or the owner looks at the re-seated plate and accepts it and the ho records the change (a Surfacing; Surfacing 12 and the test comment corrected). Not prescribing a mechanism.
- Behavior change: yes, whichever way — back to cd28a00's seats, or none with a recorded acceptance.
- Follow-up origin: repair regression (introduced by the repair to F5)

### F2 — The label obstacle is removed and `placeNamesSvg` is as it was before the ho; the owner's ruling is still open, and what the removal costs is under-recorded

- Requirement conflict; Moderate; the pass-1 defect is resolved by complete static argument, the open consequence confirmed by reproduction (computed, not seen in a browser); Decision needed
- Location: 96374bd, `src/cartography-page.js` `placeNamesSvg` (lines 776–825); ho document, "The review, pass 1" F2 and Surfacing 13; `pass-1-builder-response.md`, row F2
- What was checked and holds: `git diff 9cd8711..96374bd -- src/cartography-page.js` has no hunk inside `placeNamesSvg` or at its call site in `render()`; `src/label-map.js` is untouched by the whole ho. `monasteries` no longer reaches the name layer. So the two monastery dials can no longer move or drop any name, and pass 1's reproduced defect is gone.
- Is the disposition honestly recorded: mostly. The builder response says it is the builder's application of the standing rule and that "the owner has been told and may overrule"; the ho says "the standing rule decides it". Neither claims an owner ruling on F2, and none is recorded. Two things are not said: (a) removing the obstacle gives up a clause of Question 5 as ruled, "clear of the summit's label and beacon"; (b) how often. The ho's F2 note also points to "Surfacing 14"; the Surfacing is 13.
- Expected and actual now: 24 seeds × 2 catalogs, no filter, the name layer rebuilt in node from the page's inputs. Pink Teaming's name is at its first-choice place on 46 of 48 plates and dropped on none. Its line of type, estimated from the layer's own width formula, lies across at least one monastery building on 26 of 48 plates (its collision box on 37 with hachures on, 33 off), the real catalog's seeds 12345, 7, 99 and 314 among them. The name layer draws above everything with a cream halo, so the halo and type cover pink buildings there. Surfacing 13's "may be set across" understates this: it is the mountain's own name, on about half the plates, at the landed height (the monastery stands 8–17 px from the summit and the name is set 12 px above it).
- Consequence: two owner requirements pull against each other — the standing rule (a dial changes only what it names) and Question 5 (the monastery clear of the summit's label). The builder chose the standing rule. That may well be the right call; it is the owner's to make.
- Owner decision: accept the name crossing the monastery until ho-09's label work (and Surfacing 13 then says how often and names Question 5), or require the monastery's seat to keep clear of the name by some means that does not move names. Unverified: whether a seat clear of the first-choice label exists on every plate at height 0.92.
- Behavior change: none if accepted
- Follow-up origin: unresolved original decision

### F5 — The id-order dependence is gone for unequal partners; an equal-importance chain with a twin under a companion is still seated wrongly and reported `seated`; Surfacing 7 overstates

- Implementation defect, latent; Minor; confirmed by reproduction on a fixture; Should fix or record
- Location: 96374bd, `seatPairs` sort comparator; ho document, Surfacing 7
- What holds: seating is deterministic (the same field twice on every plate probed). Pass 1's case (a) — Reading Instrument twinned with PPTX Builder — now seats Reading Instrument beside Pink Teaming and PPTX Builder beside it, on four seeds. A pair joined by both edges reports `seated` twice and moves nothing else. A peak with two partners stands beside the greater. The three fixture tests assert these.
- What does not: three rangeless peaks of equal importance, S ← M by `companion_to` and M ← J by `paired_with`. The comparator ties on both importances and takes the twin first, so J is seated beside M and M is then moved beside S. Fixture (Pink Reader, PPTX Builder, Resonance Field all at importance 3; seeds 12345, 7, 99): the twin edge is reported `seated` with the two summits 439, 510 and 488 px apart against a gap of 46.8. With both edges twins, or with unequal importances, the chain holds. By reading, not reproduced: the last tie-break compares `senior + junior` joined without a separator, so an id that is a prefix of its junior's can put the lower edge first in the same way.
- Record: the builder response discloses that "with equal-importance chains of three or more the order falls to ids". Surfacing 7 says "chains hold" without that limit.
- Consequence: none on the catalog (it has nine rangeless main-land peaks and no chain). A future catalog edge can leave a pair reported seated and standing apart.
- Corrective outcome: Surfacing 7 carries the limit, or the order is completed. See N1 for the repair's effect on the present catalog.
- Follow-up origin: unresolved part of the original cause

### F6 — The record at 96374bd: Surfacings 1, 2, 5 and 11 are true; Surfacing 12 and one test comment are not; one reference is misnumbered

- Documentation; Minor; confirmed by reproduction; Should fix
- True of the code: Surfacing 1 (lake site moves on 7 of 16 plates; over 100 px on real 12345 and 2026, model 12345 and 5150; a river ends in different water on 9; "14 to 22 towns shift" holds counting moves over half a pixel, 17 to 22 counting any move). Surfacing 5's list of heights equals `MONASTERY_HEIGHTS`. Surfacing 2 matches the test file. Surfacing 11 and the review note: crowded on none of the thirty-two proven plates; 8–17 px from the summit on all sixteen unfiltered; three or four buildings. Tests 927.
- Not true: Surfacing 12 and the `PINNED_REAL` comment in `tests/hydrology.seeds.test.js` (25 px on seed 2226560 with the peaks seated; now 119 px and the proof passes seated) — see N1. "Surfacing 14" in the F2 note should read 13. Surfacing 7 — see F5. Surfacing 13 — see F2.
- Follow-up origin: the stale items were introduced by the repair to F5

## Resolved findings

- F1 — resolved. The seat search now builds each candidate's buildings (deformed and kept dry) and measures every one against every town building by circumscribed circles plus both clearings, which bounds the drawn rectangles from outside; the clearing is painted before every town's buildings in both `render()` and `playWriting`. Probe B measured exact turned rectangles at the page's building size: 96 seeds × 2 catalogs × 5 filter states = 960 plates at the landed dials — no monastery building touching, under a clearing of, or within two clearings of any town building on the 958 plates not flagged crowded (least distance 3.28 px against 3.0); 2 crowded, both flagged and both with a town on the summit; no building wet or in a river's channel; present, on its mountain, nearest its own summit and the same on a second build on all 960; the towns unchanged with and without it. At a large monastery (size 1.6, height 0.6) and at the summit (size 0.8, height 1), 80 plates each: still no unflagged contact; crowded on 6 and 4.
- F3 — resolved for what Done-means names. The proof checks each building's whole drawn footprint against the drawn coast, standing water with the shoreline stroke, and every river's ink and casing; `tests/landed.test.js` holds the two new keys. Not changed, and not required by Done-means: the height bound still admits a monastery at half the summit's height (0.51 was the lowest seen on 960 plates), and a crowded plate still skips the gap assertions, now with a count of no more than two.
- F4 — resolved. `git diff 9cd8711..96374bd -- tests/hydrology.seeds.test.js` shows only the `PINNED` / `PINNED_REAL` plates (`builtField`'s `pairGap: 0`, the `PINNED_REAL` constant, and the bed-stretch case); `proveBounds` is byte for byte the ho-08.1 proof. Because N1 moved the ground, the unwidened proof was run again on twelve further seeds on both catalogs: all pass.

## Nonblocking observations

- The page's `town clearing` and building-size dials (`townClear`, `townBlockScale`, landed in earlier hos) now enter the monastery's seat: changing `townClear` alone from 1.5 to 5 moves the monastery on 4 of the 8 real seeds, and the towns not at all. It follows from the repair to F1 and is reasonable; no Surfacing or test mentions it.
- The proof of "clear of every town" uses the same circumscribed-circle measure as the code. Probe B's exact rectangles agree with it on every plate, so nothing is hidden today.
- Comments left behind by the repairs: the crowded allowance in `tests/pair-monastery.seeds.test.js` still cites the real catalog's seed 314, which is no longer crowded; `monasteriesSvg`'s doc comment still says "clearing, then buildings".

## Verification

| Revision and environment | Command or procedure | Result and exit | Counts or measured scope | Evidence path |
|---|---|---|---|---|
| 96374bd; macOS, node | `npm run lint` | exit 0 | — | scratch `lint.log` |
| same | `npm run typecheck` | exit 0 | — | scratch `typecheck.log` |
| same | `npm run validate` | exit 0 | 62 works valid | scratch `validate.log` |
| same | `npm test` | exit 0 | 36 files, 927 tests passed; coverage 98.6 / 94.17 / 99.71 / 99.28 | scratch `test.log` |
| same | Probe B — the monastery's buildings against every town building as exact turned rectangles; dry, river, mountain, determinism, towns unmoved | F1 and F3 hold | 320 plates, then 960; 80 each at two other dial settings | `probeB.mjs`, `probeB.log`, `probeB-96.log`, `probeBd-*.log` |
| 96374bd against cd28a00 and 9cd8711 (both `git archive` extracts in scratch) | Probes E, E2 — peaks, pairs, ground, water and towns compared plate by plate; `pairGap` 0 against 9cd8711 | N1; the dial's zero holds on 48 plates | 48 seeds × 2 catalogs × 2 filter states; towns on the eight seeds | `probeE.mjs`, `probeE.log`, `probeE2.mjs`, `probeE2.log` |
| 96374bd | Probe E3 — fixture chains of equal and unequal importance | F5 | 3 fixtures × 3 seeds | `probeE3.mjs`, `probeE3.log` |
| same | Probe D — the name layer rebuilt from the page's inputs; each peak name's placed box against the monastery's buildings | F2 | 24 seeds × 2 catalogs, hachures on and off | `probeD.mjs`, `probeD.log` |
| 96374bd and cd28a00 | Probes F, F2 — Surfacing 1's numbers | F6 | 16 plates | `probeF.mjs`, `probeF.log`, `probeF2.mjs` |
| 96374bd | Probe G — `townClear` and `townBlockScale` alone | observation | 8 real seeds | `probeG.mjs` |
| 96374bd | Scratch copies of `tests/hydrology.seeds.test.js` run with vitest from a scratch root whose `src` links to the repository: (1) twelve further seeds; (2) the three bed-stretch seeds with the pairs seated | (1) 48 passed; (2) 3 passed; both exit 0 | — | `harness1.log`, `harness2.log` |

Scratch directory: `/private/tmp/claude-501/s/596580095120/scratchpad/review-08.4-pass2/` — outside the repository and not durable. No retry was needed. One probe artifact was discarded: at monastery size 1.6 a sample taken every half pixel with the tolerance meant for two-pixel sampling flagged one building near a pond; at the test's own sampling it is clear. `git status` after the runs showed only the pre-existing `.keisaku.json` and `design/samples/` entries.

What this did not establish: anything in a browser. The name crossing the monastery (F2) is computed from the name layer's own box and width formula, not seen; the type's true width may differ. The drawing order of the monastery's clearing was read, not rendered. `src/cartography-page.js` is outside the coverage set.

## Scope and acceptance coverage

Pass 1's scope map stands. Areas affected by the repairs:

| Requirement, component, or flow | Inspected implementation | Evidence | Remaining gap or exclusion |
|---|---|---|---|
| The monastery clear of every town, as drawn | `computeSettlements` (`roomAmong`, the seat search), `monasteryClearingsSvg`, both render paths | Probe B, 960 plates; suite | none found |
| No monastery building in water or river ink; a test asserts it | the monastery proof | suite; Probe B | height floor and crowded allowance as in F3's note |
| Each monastery dial changes only the monastery | `placeNamesSvg` unchanged from 9cd8711 | static | F2 (the ruling) |
| ho-08.1 bounds proof | `tests/hydrology.seeds.test.js` | diff against 9cd8711; harness 1 | none |
| The pair rule; only the juniors move; gap 0 is the map before the ho | `seatPairs` | suite; Probes E, E2, E3 | N1, F5 |
| The dials landed by feel on the plate as built | — | Probe E2 | N1 — the plate changed after the landing |
| The ho's record | the ho document, the builder response | Probes F, F2, harness 2 | F6 |

## Finding ledger

| ID | Previous state | Current evidence | Disposition | Owner ruling or next action |
|---|---|---|---|---|
| F1 | Must fix | repaired; Probe B, 960 plates, exact rectangles | Resolved | none |
| F2 | Decision needed | obstacle removed, `placeNamesSvg` as at 9cd8711; the name crosses the monastery on about half of 48 plates (Probe D) | Decision needed — still open | owner rules: accept until ho-09, or the monastery keeps clear of the name; Surfacing 13 and its reference corrected |
| F3 | Must fix | repaired; the proof read and the suite run; Probe B | Resolved | none |
| F4 | Should fix | restored exactly; harness 1 | Resolved | none |
| F5 | Should fix or record | order fixed for unequal partners; equal chain with a twin under a companion fails (Probe E3) | Should fix or record — partly resolved | Surfacing 7 carries the limit, or the order is completed |
| F6 | Should fix | Surfacings 1, 2, 5, 11 true; Surfacing 12, one test comment and one reference not | Should fix — partly resolved | builder corrects the record once N1 is decided |
| N1 | new (repair regression) | reproduced, Probes E and E2: 39 of 96 plates re-seated | Must fix | restore cd28a00's seats where no chain exists, or the owner looks and accepts and the ho records it |

## Closure

Reviewer assessment and unresolved acceptance questions: Return. N1 is Must fix. F2 needs the owner's ruling and would block a Pass by itself. F5 and F6 remain open as record corrections.
Workflow state and remaining review budget: stopped at the ceiling; no pass remains. Only the owner can authorize another pass; a repair made after this report is not independently reviewed unless he does.
Owner decisions already recorded, if any: those in the review context and the ho (2026-12-06/07). None on F2 or N1.
Recommended next action and recipient: the coordinator takes N1 and F2 to the owner. N1 is cheapest to settle by a look at the tester on the real catalog's seeds 12345, 2026 and 314. If the owner accepts the plate as it now stands and rules on F2, what remains is record correction (Surfacings 7, 12, 13, the test comment, the misnumbered reference), which the owner may accept without re-review. This report authorizes no repair.
Handoff status: awaiting owner. The reviewer was permitted to write this file only, so no separate `pass-2-handoff.md` was written; the closing message to the coordinator carries the assessment and the finding list.

## Handoff

None written — see Handoff status.
