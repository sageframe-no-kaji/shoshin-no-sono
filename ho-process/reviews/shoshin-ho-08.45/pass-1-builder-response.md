# Ho-08.45 · Pass 1 · builder response

**All six findings repaired, each with an executable witness on final geometry. D1 (the island treatment) and the visual landing remain Andrew's.**

| Record | Value |
|---|---|
| Builder | Claude Opus 5.5, the same `labs` checkout (`/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono`) |
| Reviewed endpoint | `b5f27e6ddc1637072469f55a880382e6c83177e5` |
| Repair revision | `09aff79551a7e8e377d8232a62350daa7587ac16` on `labs` — `ho-08.45: repair review pass 1 (F1–F6)`, the single commit after `b5f27e6`, through the normal hooks |
| Scope | The approved implementation scope only. No change to the catalog, peak layout, cloister or road routing; no new dial; the candidate dial values unchanged (15 px / 0.6 / 60 px / 1 row / density 1.4) |
| Witnesses | `tests/summits.seeds.test.js`, describe blocks `the review's witnesses` (F1–F5) and `seed 2226560 on its historical terrain` (F6) |

## F1 · The search declared usable lower seats unavailable — repaired

`offTheSummit` (`src/cartographer.js`) now judges every candidate by its own buildings warped to the ground there (`summitCost`). The carried-home prefilter is gone. Only seats under the ceiling are spent on first, lower ground before higher. A clear seat over the ceiling, the lowest first, is tried only when none under it clears.

The bound is now 3000 warped seats. That covers every seat within the candidate 60 px reach (the measured plates never reach it), so the new stage `no-seat` means every seat in reach was tried. `budget` means the bound ran out first. It can only happen at larger reach settings in the tester, and the readout says so. The capital's stage is `fixed`.

`deform`'s overlap relaxation gained an exact broad-phase: pairs whose bounding circles cannot meet skip the rectangle test. Its output is unchanged; the ten pinned hashes and every seed proof still pass. It made the larger search affordable: 11 s for the 32 plates, up to 1.4 s on one plate.

Final geometry, candidate dials:

| Witness | Seat | From the unmoved seat | Height | Drawn | Reach clearance | Exceptions |
|---|---|---|---|---|---|---|
| 4-member 42, The Practice of Reading | (668.46, 391.46) | 34.0 px | 0.5877 | 8 | 15.76 px | none |
| 4-member 42, Judgment at Scale (with its borough) | (420.85, 190.90) | 36.0 px | 0.4984 | 30 | 15.18 px | none |
| real 12345, Judgment at Scale | (561.79, 378.58) | 22.0 px | 0.5913 | 43 | 17.03 px | none |

These are the reviewer's seats. Across the 32 plates, every free town that still loses a house is now `no-seat`: 14 houses on 10 settlements, at most 3 in one. At the first build, `budget`-limited, it was 25 settlements.

## F2 · The island fallback exceeded the farthest-move dial — repaired

`islandHamlet` takes the home seat and accepts only seats within `summitShift` of it. When no one-house seat in reach clears the glow, the town keeps its seat. Its house then goes to the nearest dry ground of its island (`islandHouse`, below).

Witnesses:
- Four-member 1, neutral, spacing 0, move 0: the seat stays at (257.526, 34.141), 0.000 px from where it stands with the rule off. The house is centred at (261.336, 31.017) on the island: no footprint sample below the coast, none failing the padded test, 3.93 px from the summit. The readout names `waived` and `over-ceiling` (0.648).
- Move 5: the seat moves 4.199 px.
- Three-member 7 under Craft, move 0: the seat stays at (87.299, 43.375), 0.000 px, with the house dry on the island.

## F3 · The island ignored its height ceiling — repaired

An island's town is now held to the ceiling like any other. It is no longer exempt in the search, in `islandHamlet` (which prefers seats under the ceiling) or in the readout.

Witness: four-member 12345, neutral, clearance 1, ceiling 0.40. The seat at the rule-off position stands at 0.650. The town takes (392.996, 41.232), 4.0 px off, at height 0.2975, with no exception. That is a nearer lower seat than the reviewer's (415.658, 48.388), which is also valid. Where an island town cannot get under the ceiling within reach, it is now named `over-ceiling` (see F2).

## F4 · The full island waiver could put the house in the sea — repaired

- `moveDry` returns null when it finds nothing; it no longer hands back the unmoved block.
- `keepDry` draws no landmark or given-back building it could not place, so nothing is ever drawn in water.
- The waived island town gets its smallest house from `islandHouse`: on the nearest ground of its island to its seat where the whole footprint is dry, turned whichever of twelve ways fits, off the glow where any ground allows.
- Where no ground of the island holds it dry, the town has no building and the readout says `no-ground`. That would be Andrew's question; no tested combination reaches it.

Witness: four-member 12345, neutral, island scale 0.05, building size 1.4. The 13.1 × 10.7 px house is centred at (374.987, 31.899) on its island, with 0 samples below the drawn coast and 0 failing the padded dry test. Measured before repairing: a full-size dry house fits on this island at building sizes 0.64–1.4 and island scales 0.05–0.18, so no owner choice was needed to keep it dry.

**For Andrew, with D1:** at these extreme dials no dry spot on this island keeps a house this size off the beacon glow. The house stands over the beacon (footprint gap 0.00 px), and the readout names it ("on the beacon glow"). At default building size and island scale 0.05 the house is 3.12 px from the summit, also on the glow edge. Neither happens at the candidate dials, where the glow is clear on all 16 modelled plates.

## F5 · The tester reported threatened buildings as houses removed — repaired

`keepDry` now tallies, in the settlement's final laying-out, the houses that stood dry and were not built because they stood on a summit, and the landmarks moved off one. The exception carries both (`count`, `landmarks`). The readout says "N houses not built and M landmarks moved off a summit". A relief of −∞ no longer counts the waived summit against every building.

Witnesses:
- Real 1 under Craft: the capital reports 13 houses not built and 1 landmark moved. As drawn it holds 12 buildings with the rule on against 24 with it off, at the same city rows, with 3 landmarks in both.
- Four-member 12345, island scale 0.05: the waiver plate reports only `waived`, no house not built.

The Ho's totals are recomputed. 167 houses not built (111 the capital's) becomes **126 on 35 settlements**:
- the capital: 109 houses on 24 plates (at most 13), plus 3 landmarks moved;
- free towns: 14 houses;
- Medium: 3 houses.

The capitals as drawn: 945 buildings against 1047 with the rule off, at most 12 fewer on one plate. `node scripts/measure-settlements.mjs --detail --capital` lists every plate.

The density-only trial in the Ho is now the four-member one, which reproduces yours exactly: 357/816/482/5840 with 242 approaches. The earlier figures are labelled as the three-member model's.

## F6 · The historical two-lead spacing witness — added

`seed 2226560 on its historical terrain` uses `historicalIndexer(real)` with the pair seated.
- At `BEFORE_SUMMITS`, The Empty Container and Walking Without Google Maps are two separate leads 25.32 px apart. That is the original fault, asserted as the witness.
- At the candidate dials they are still separate leads, 33.19 px apart, and every pair of settlements stands at least the 30 px gap apart. (You measured 79.61 at `b5f27e6`; the repaired search seats them differently, still above the gap.)

The current-catalog check and the bed-stretch case stay as they were.

## Results at the candidate dials after the repairs

| | hamlet | village | town | city | all |
|---|---|---|---|---|---|
| 32 plates (real + four-member), before (8be5b28) | 655 | 998 | 546 | 6664 | 8863 |
| after | 622 | 957 | 513 | 5124 | 7216 (−18.6 %) |

- Main-land closest footprint approach: 16.6 px. Crowded cloisters: 0. Every writing keeps a building.
- Exceptions: 35 trimmed (126 houses, 3 landmarks), 6 over the ceiling (the capital twice; the hamlet beside the capital three times and Medium once, held to their ring), 16 one-building island towns (D1, unchanged).
- Matched views: real 7 Craft 17/37/20/148 (closest 17.2 px); four-member 1 unfiltered 18/37/20/159.
- Three-member model: 7238 buildings, 0 crowded cloisters.

## Verification

- Lint, typecheck and the full suite with coverage pass: 37 files, 1266 tests; coverage 95.5 % of statements, 91.0 % of branches. The new test file runs its cases under a 30 s timeout, as the other seed proofs do. A case builds a plate several times over, and two island cases took over 5 s under the parallel suite.
- The commit ran through the normal pre-commit hooks (validate, lint, typecheck, vitest with coverage).
- The ten pinned pre-ho-08.3 hashes pass at `BEFORE_SUMMITS`. That is exact evidence that neither the summit rule at zero nor the relaxation broad-phase changes the old towns.

## Still open

- **D1** (one house versus a full waiver, the lesser clearance, the halo overlap on 6 four-member plates) is Andrew's.
- At extreme tester dials the waived house can stand on the beacon glow (F4 above). That belongs with D1.
- The capital-shore trade (up to 13 houses not built, or a ho-08.1 rule change to let it slide along the shore) is Andrew's.
- The visual landing is Andrew's.
- No review was run, nothing was closed, pushed or deployed.
