# Ho-08.45 · Pass 2 · builder response

**F1, F3, F4, F5 and R1 are repaired at their causes, each with an executable witness on final geometry. F2 and F6 hold. The candidate settings, D1, the fixed shore and the visual landing are untouched and remain Andrew's.**

| Record | Value |
|---|---|
| Builder | Claude Opus 5.5, hc t13n, the `labs` checkout (`/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono`) |
| Authority | [Third pass authorization](pass-2-repair-authorization.md): Andrew's "engage", December 9 |
| Repaired from | `09aff79` (reviewed), with the coordinator's documentation commit `cb6032a` |
| Repair revision | `02ab86be3414308c7c34c1d1bbac1e43eee5e6db` on local `labs`. The coordinator committed the staged Opus repair after a successful normal hook run on December 10. |
| Witnesses | `tests/summits.seeds.test.js`, describe block `the review's witnesses (ho-08.45, independent review pass 2)`. The pass-1 witnesses and every standard-plate proof are kept. |

## F1 · Feasible seats missed on two standard plates — repaired

**Cause.** The search sampled a 2 px × 4 px grid, so clear seats between samples were invisible. Separately, the "lowest clear seat over the ceiling" fallback ran only when the best seat had a summit cut. A clear home over the ceiling therefore skipped it.

**Repair** (`offTheSummit`, `src/cartographer.js`):
- The seats in reach are sampled coarsely (2 px × 4 px). Where that finds no clear seat under the ceiling, they are sampled finely (1 px × 2 px; `SEAT_GRIDS`).
- A city whose cathedral would stand on a summit is turned down without the warp. That shortcut is exact: deform leaves the cathedral on its seat, and the relaxation never moves a landmark.
- The over-ceiling fallback now runs whenever no clear seat is under the ceiling, and takes the lowest clear seat, its own included.
- The bound is 6000 warps. No standard plate reaches it; a test asserts that every standard-plate exception reports a search that judged all its samples.
- The readout and the Ho say "among those sampled". A clear seat between the fine samples is not ruled out, and nothing claims it is.

| Witness | Now | Your feasible seat |
|---|---|---|
| Real 7 Craft · Falcon Cameras | (653.658, 412.975), 49.000 px from the unmoved seat, height 0.5944, 44 buildings, all dry, no exception | (653.658, 412.975), 49 px, 44 buildings |
| Real 2026 · Judgment at Scale | (664.492, 246.158), 51.000 px, height 0.5421, 41 buildings, all dry, no exception | (664.492, 246.158), 51 px, 41 buildings |
| Real 42, reach 15, ceiling 0.30, spacing 0 · Thinking Outside the Skull | (607.437, 436.165), 14.998 px down its bank, height 0.3134, one dry house; named `over-ceiling` at 0.3134 | bank sample 13.964 px away at 0.31841 |

**Budget.** `budget` is reachable and named: four-member 42 at reach 150, clearance 30, ceiling 0.30 (Pink Teaming: How the Page Reads). Your reach 150 / clearance 40 / ceiling 0.10 combination no longer exhausts the larger bound. Four-member 7 at that combination still does (Three Hours).

## F3 · Island height bypassed by the summit relief — repaired

**Cause.** One branch handled both the summits and the height. A clear island town over the ceiling fell into the summit relief. The waiver kept its seat whatever the ceiling said.

**Repair.** The summits are decided first and the height apart from them:
- a clear seat over the ceiling keeps the whole town and names the height;
- the waiver takes the nearest seat in reach under the ceiling (its own first) where its one house stands, and keeps its own seat over the ceiling only where none does.

Witnesses:
- **Four-member 12345, island scale 0.05, building size 1.4, ceiling 0.40.** The seat moves to (368.477, 33.891), 2 px away, at height 0.2916; this is your seat. One 12.6 × 9.5 px house is drawn, dry. Only `waived` is named, with no height exception.
- **Four-member 12345, island scale 0.30, building size 0.40, clearance 0, move 0.** At ceiling 0.10 the seat stays at height 0.7941 and all three houses are drawn, identical to ceiling 1. Only `over-ceiling` is named.

## F4 · A false empty island — repaired

**Cause.** The waived island town tried only its own smallest house. The general give-back `moveDry` searches a coarse grid at one angle, so it could not seat the 6 × 6 house either. The readout then said "no dry ground", and took the clearance and glow from the search rather than from the drawing.

**Repair.**
- `islandHouse` tries the smallest house and then the 6 × 6 house a settlement is given back, each on a fine grid (0.25 px, twelve turns), nearest the seat, off the glow where any ground allows.
- The waiver and one-building exceptions are measured on the building as drawn: `clear` (the rule's measure), `gap` (the footprint to the summit) and `glow`.
- A town for which the search samples no dry place is `unplaced`. The readout says "the search found no dry place", not that no ground exists.

Witnesses: four-member 5150, island scale 0.05.
- **Building size 1.4:** one 8.4 × 8.4 px house, dry on the island. The seat is unchanged at (281.577, 31.612).
- **Building size 1.2:** one 7.2 × 7.2 px house, dry, measured as drawn: rule clearance −4.04 px, footprint gap 0, on the glow. The test recomputes `clear` and `gap` from the drawn rectangle.

## F5 · A relocated house counted as unbuilt — repaired

**Cause.** `keepDry` counted the rejection, then gave the first house back elsewhere and never corrected the tally.

**Repair.** A house rejected on a summit and given back elsewhere is counted as moved (`moved`), not unbuilt. The readout says "N houses not built, M houses moved, L landmarks moved".

Witness: real 1, clearance 40, move 0, spacing 0. The Wrong Rand reports 2 houses not built and 1 moved, and draws that one house.

## R1 · The island measurement aborted — repaired

- `node scripts/measure-settlements.mjs --island --seed 5150 --set islandScale=0.05 --set townBlockScale=1.4` exits 0 and prints the drawn house.
- At building size 4, where the search places nothing, it prints `unplaced, 0 building | nothing drawn` and continues to the next plate. The test runs the command itself.
- The `--detail` height diagnostic now uses the product's own measure (`heightOnMountain`) and the dial's ceiling. It agrees with the exceptions: 6 and 6.

## Adjacent repairs and protections

- **River test.** It now uses `pointNear`, the same arithmetic `footprintGap` uses for a point, without the rectangle's frame. It runs for every sampled seat.
- **Island search.** It stops at the island's edge (`islandFar`). It is skipped where the island's measured dry reach, plus a 1 px margin, is shown too small for any building to keep the clearance. That is reported as stage `no-room` on 2 of 16 modelled plates (seed 42).
- **Output unchanged.** Both shortcuts leave the output as it was: the ten pinned pre-ho-08.3 hashes still pass at `BEFORE_SUMMITS`.
- **Kept as they were:**
  - F2's move limit: its three witnesses pass;
  - F6: on the historical 2226560 plate the two writings stay separate leads 33.19 px apart, every settlement at least the 30 px gap apart; on the current plate they stand 52.02 px apart, the closest leads 33.67 px;
  - the capital's shore, rivers on their banks, Medium's ring, the island home, borough membership;
  - the candidate settings.

## Results at the candidate dials (re-measured)

| 32 plates (real + four-member) | hamlet | village | town | city | all |
|---|---|---|---|---|---|
| before (8be5b28) | 655 | 998 | 546 | 6664 | 8863 |
| now | 621 | 966 | 515 | 5121 | 7223 (−18.5 %) |

- **Summits and cloisters.** The closest main-land footprint to a summit is 16.6 px. 0 crowded cloisters. Every writing keeps a building.
- **Houses not built: 120.**
  - The capital: 109 houses on 24 plates, at most 13 on one, plus 3 landmarks moved. The capitals draw 945 buildings against 1047 with the rule off, at most 12 fewer on one plate.
  - Free towns: 11 houses on 7 settlements, all `no-seat`.
  - None is moved; none is caused by spacing.
- **Over the ceiling: 6** — the capital twice; the hamlet beside the capital three times; Medium once, at 0.86, keeping its three houses.
- **Island:** 16 one-building, unchanged: 5.97–10.27 px, glow clear on all 16, halo overlapped on seeds 7, 42 and 314.
- **Three-member model:** 7239 buildings.
- **Matched views:** real 7 Craft 17/37/20/149; four-member 1 unfiltered 18/37/20/159.

## Verification

Against the staged repair (the same implementation in every run below):

| Gate | Result |
|---|---|
| `npm run validate` | Pass: 62 works valid |
| `npm run lint`, `npm run typecheck` | Pass; and Passed again in each commit hook below |
| `npm test` (full suite, coverage) | **Pass: 37 files, 1276 tests**, 332 s. Coverage 95.80 % statements, 91.32 % branches, 96.04 % functions, 96.66 % lines (thresholds 90 %) |
| Commit hook, run 1 | Interrupted by the Mac's overnight sleep; timeouts only |
| Commit hook, run 2 | Ran concurrently with run 1's hook; 48 timeouts, 0 assertion failures |
| Commit hook, run 3 (alone, idle-sleep assertion active) | **Failed on timeouts only**: 26 tests (7 at 120 s, 19 at 30 s) in `archipelago.seeds`, `hydrology.seeds`, `pair-monastery.seeds` and `summits.seeds`; **0 assertion, type or reference errors**; 1250 passed. Duration 6093 s, against 332 s for the passing run. The load average stood at 80–88 throughout, driven by system processes (`contactsd`, `hybridsearchd`, `photolibraryd`, Mail), none of them this build's |

Coordinator verification on December 10: the lid had been closed on battery during the overnight attempts. With the Mac awake, the normal commit hook passed lint, typecheck and the coverage suite on the same staged code. The explicit catalog validation passed separately.

## Open, and not mine

D1 (one house versus a full waiver, the lesser clearance, the halo and the extreme-dial beacon overlap), the fixed-shore trade, and the visual landing are Andrew's. No review was run; nothing was closed, pushed or deployed.
