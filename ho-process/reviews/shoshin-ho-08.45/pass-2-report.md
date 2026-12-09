# Shoshin ho-08.45 · Towns off the summits · Independent repair review

**Return. Pass 2 of 2 is complete.** The six original witnesses now behave as the builder describes. F1, F3 and F5 still fail on related inputs, and the F4 repair can omit an island building that fits. The four inherited cloisters clear, and every required verification command passed. The island treatment and visual landing remain Andrew’s decisions.

| Review record | Evidence |
|---|---|
| Cycle and dispatch | `shoshin-ho-08.45/pass-2/09aff79`. Ho repair review. Zero passes remain. |
| Revision and scope | Opening `8be5b28844feaf274ef0b392a25059b2ee59b032`. Reviewed the repair from `b5f27e6ddc1637072469f55a880382e6c83177e5` to `09aff79551a7e8e377d8232a62350daa7587ac16` and its direct consequences. All source line numbers below refer to the latter. |
| Independence | Fresh GPT-family Codex reviewer, separate from the design and implementation conversations. The [repair dispatch](pass-1-builder-response-handoff.md) identifies GPT-6.2-Astra high. The [review context](review-context.md) records the running Claude Opus 5.5 builder and repairer. |
| Governing instructions | Ho System `00abe2b6dc1ce685485413c93101ef6f81951147`, `skills/ho-antagonist-review`. Independently compared the dispatched export with a fresh Git archive of the pinned package. The portable file set and contents matched. |
| Authority | Andrew’s December 9 approval in the [ho](../../hos/ho-08.45-towns-off-the-summits.md), [cycle ledger](ledger.md), [first report](pass-1-report.md) and [builder response](pass-1-builder-response.md). The candidate settings and D1 have no recorded owner landing. |

## Disposition by finding

| ID | Reproduced repair | Disposition at the endpoint |
|---|---|---|
| F1 · Lower, clear seats | Four-member 42 neutral, Practice of Reading and Judgment at Scale move 34 and 36 px, reach heights 0.588 and 0.498, and draw 8 and 30 buildings with minimum rule clearances of 15.76 and 15.18 px. Real 12345 neutral, Judgment at Scale moves 22 px and draws 43 at 17.03 px clearance. All three have zero summit exceptions. | **Partial · must fix.** Two standard plates still report a seat unavailable where a fully admissible one exists. |
| F2 · Maximum island move | Four-member 1 neutral at zero spacing moves 0.000, 4.199 and 9.881 px for limits of 0, 5 and 10. Three-member 7 craft moves 0.000 px at a zero limit. Each draws one dry house. The checked limit measures the seat from home. | **Resolved.** The height and footprint consequences have their own findings. |
| F3 · Island ceiling | Four-member 12345 neutral at clearance 1 and ceiling 0.40 moves 4 px to height 0.2975, from 0.6501. Its one dry house clears the requested distance. | **Partial · must fix.** The waiver still misses a feasible lower seat. A ceiling-only conflict also removes buildings. |
| F4 · Dry island footprint | Four-member 12345 neutral at island scale 0.05 and building size 1.4 draws one house at (374.987, 31.899). Its final scaled footprint is 12.62 × 9.52 px. All 48 samples pass the padded dry test. Its rectangle covers the beacon center and the tester names the glow overlap. | **Original wet house resolved. Must fix the directly introduced false empty-island result.** The separate measurement failure is R1 below. |
| F5 · Actual removal counts | Real 1 craft keeps the capital on its shore. With identical city rows its final group goes from 24 buildings to 12, with three landmarks. The readout counts 13 summit rejections of houses and one landmark relocation. The original small-island waiver no longer counts its single retained house as a removal. | **Partial · must fix.** A house placed back on the map is still counted as unbuilt. |
| F6 · Historical spacing | Historical terrain with the pair seated, seed 2226560 neutral, keeps both writings as leads. Their gap goes from 25.320 to 33.191 px. The new test checks every lead pair against 30 px. On the current catalog the named pair goes from 99.736 to 52.018 px, Walking Without Google Maps remains a borough, and the closest leads finish 33.668 px apart. | **Resolved.** The ho’s current-catalog figure of 131.4 px at line 106 belongs to the previous endpoint. |

## Remaining technical findings

### F1 · The tester declares feasible seats unavailable on two standard plates

**Implementation and evidence · moderate · confirmed by final placement · must fix.** The radial search samples at 2 px intervals and deduplicates projected seats. Finishing the samples produces `no-seat`, which the page describes as “no clear seat within the farthest move.” The ho says every seat was tried. See `src/cartographer.js:1771–1785,1825,2186` and `src/cartography-page.js:348–352`.

I sampled more finely for the named settlement alone in a disposable export. I then supplied each discovered point separately to the endpoint’s own ground, ceiling, move, neighbor and deformed-building checks. With just that candidate admitted, ordinary spacing, borough division and final drawing ran to completion. All dials remained at candidate values.

| Plate and settlement | Endpoint | Feasible seat through final placement |
|---|---|---|
| Real 7 craft · Falcon Cameras | 50 px from home, 43 buildings, one house reported unbuilt | (653.658, 412.975), **49 px** from home, height 0.5944, **44 buildings**, 15.083 px minimum rule clearance. Closest other seat at admission 45.32 px. All 850 footprint samples passed. |
| Real 2026 neutral · Judgment at Scale | 2 px from home, 44 buildings, one house reported unbuilt | (664.492, 246.158), 51 px from home, height 0.5421, **41 buildings**, 15.190 px minimum rule clearance. Closest other seat at admission 61.00 px. All 810 samples passed. |

Both alternatives clear without a summit cut. Boroughs and dry ground also affect building count, as the second row shows. Preserve bounded work, handle the demonstrated opportunities and describe any residual sampling limit accurately. The new `budget` classification itself is reachable at seed 42, reach 150, clearance 40 and ceiling 0.10.

The over-ceiling fallback has a distinct gap. At `src/cartographer.js:1810` a clear home with no under-ceiling alternative can skip every other over-ceiling sample. Real 42 neutral, reach 15, ceiling 0.30, spacing 0, leaves Thinking Outside the Skull on its river at height 0.38257. One of its **existing bank samples** 13.964 px away gives height 0.31841, full clearance of 46.44 px and one dry final house. The “lowest” fallback claimed at lines 1720–1723 is feasible more often than the search demonstrates. Both seats exceed this particular ceiling.

### F3 · Failure to seat a house off the glow bypasses the independent height decision

**Implementation · moderate · confirmed by final placement and tester SVG · must fix.** When no one-house seat clears the glow, `src/cartographer.js:1826–1838` tries the offset house at home and returns home. It can hold an island seat over the ceiling even under the same summit waiver.

- Four-member 12345 neutral, island scale 0.05, building size 1.4, ceiling **0.40**. The endpoint returns height **0.45522** and reports a waiver plus an over-ceiling exception. In the same candidate list, (368.477, 33.891) is **2 px** away, on the same island, height **0.29157**. At that seat the endpoint’s own offset-house search and final placement draw the same sized house, all 48 samples dry, with the same beacon-center overlap. The closest other seat is over 185 px away. The height exception is avoidable without a new visual ruling.
- Four-member 12345 neutral, island scale 0.30, building size 0.40, **clearance 0, move 0**. Lowering only the ceiling from 1 to 0.10 leaves the seat fixed at height 0.7941. Its tester SVG changes from **three houses to one** and declares a summit waiver. With movement disabled, only the height exception follows from these controls. The pass-1 island height exemption masked this path.

Keep the island height decision independent of summit relief. Report an unavoidable height excess without discarding otherwise valid houses.

### F4 · An empty island can still hold the existing emergency house

**Direct repair regression · implementation · moderate · confirmed · must fix.** Four-member 5150 neutral, island scale **0.05**, building size **1.4**, remaining dials at candidate values. The actual tester emits zero building rectangles for the essay and reports “NO dry ground on its island for its house.” The selected grown house failed the search. The existing second fallback also failed to find a position for its 6 × 6 block. See `src/cartographer.js:1585–1594,1835–1838,2092–2093,2190–2196`.

The **same 6 × 6 fallback** at the same size is dry at world (285.71496, 29.75000), angle 0°. Giving just that center to the existing final placement retains the original seat (281.57741, 31.61245), draws an 8.4 × 8.4 px house and passes the production home-island, water, river and other-summit checks. All 36 padded footprint samples pass. It overlaps the beacon center under the same waiver. This disproves the empty-ground explanation for this plate. It does not establish that the larger, selected grown house fits.

The adjacent size **1.2** shows why the readout also needs final geometry. The tester draws a dry 7.2 × 7.2 px fallback square. The waiver carries neither clearance nor glow because the earlier search returned no house. The page substitutes 0.0 px and “on the beacon glow” at `src/cartography-page.js:356`. The signed rule clearance is **−3.51 px**. The rectangle-to-summit gap is **0**, so the glow description happens to agree here.

Seat the existing fallback where it fits and measure the mark that actually survives. When a search finds no placement, distinguish that result from proven lack of ground. Andrew retains the decision about how a genuinely unplaceable writing should appear.

### F5 · A relocated house still counts as unbuilt

**Unresolved accounting cause · implementation · moderate · confirmed · must fix.** Real 1 neutral, summit clearance **40**, summit move **0**, town spacing **0**. The Wrong Rand has three dry houses before summit pruning. The tester reports **three houses not built**, yet its final SVG contains one of those houses in a new position. At the same fixed seat the original and relocated rectangle both measure **5.84 × 6.50 px** at angle **−121.16°**. Its local center moves from (−1.73, 1.27) to (−2.00, −27.93).

The trace shows all three increments at `src/cartographer.js:1631–1633`, followed by successful recovery of the first house at lines 1638–1640. The recovery leaves the tally intact. This single-member, landmark-free witness isolates **two removals and one relocation**. Account for the recovery or label the counter as rejections at original locations. Preserve the separate landmark count.

### R1 · The island measurement command aborts on the new empty result

**Newly reachable verification-tool defect · moderate · confirmed · must fix.** `node scripts/measure-settlements.mjs --island --seed 5150 --set islandScale=0.05 --set townBlockScale=1.4` exits **1**. At `scripts/measure-settlements.mjs:133` the script calls `reduce` on the essay’s empty block list. The actual tester completes and emits its empty drawing. Make the measurement print the empty result and continue to the next plate. The CLI error alone says nothing about whether a house fits. F4 supplies that independent evidence.

A separate instrument limit affects the height comparison. At candidate settings the detail script prints **30** “high” entries using a separate continuous climb and a fixed 0.6 threshold (`scripts/measure-settlements.mjs:198–200`). The endpoint and its executable seat-height check agree on **six** over-ceiling exceptions. The 30 diagnostics do not establish 24 additional product violations.

## Verification and visual evidence

Exact detached endpoint on macOS, Node v25.2.1, Vitest 4.1.8, private checkout dependencies. One coverage run. Scratch logs and probes for this pass are under `/private/tmp/shoshin-0845-p2.Fn9xpB`. Coordinates above are in the tester’s 1000 × 620 plate units. Rule clearance subtracts the scaled building’s circumscribed radius and cream clearing. Footprint gap measures distance to the rotated rectangle.

| Procedure | Result |
|---|---|
| `npm run validate`, `npm run lint`, `npm run typecheck` | All exit 0. Validation covered 62 works. Logs `gate0.log` through `gate2.log`. |
| `npm test` | Exit 0. **1,266 tests in 37 files**. Statements **95.47%**, branches **90.99%**, functions **95.86%**, lines **96.39%**. Project exclusions include the browser page wiring. Log `gate3.log`. |
| Measurement on the eight standard seeds and both filters | `--detail --capital`, `--members 3`, and `--island` for both modeled catalogs all exit 0. Real plus four-member model totals **622/957/513/5124 = 7,216** buildings, versus 8,863 on the opening revision as measured in pass 1. Real plus three-member totals **7,238**. Every standard writing retains a building. |
| Four-member shore, river, borough, footprint and spacing assertions | All **16** supplementary plate checks passed against endpoint modules. The first harness launch lacked its catalog path and collected zero tests. Supplying the reviewed catalog path resolved this. Logs `rails.log` and `rails-checked.log`. The committed historical layout and hydrology suites passed in the full gate. |
| Actual tester entry and matched views | Ran the page with local catalog bytes, reduced motion and in-memory DOM, storage and URL adapters. Inspected emitted SVG and readouts for the four original witnesses, both modeled modes and the dial variations above. Compared both supplied 1557 × 965 picture pairs and the 509 × 384 island pair at matched scale. The supplied PNGs are external to the commit. Fresh browser rasterization, physical interaction and animation timing were outside this evidence. [Matched plates](../../../design/samples/ho-08.45/plates.html) |

| Original crowded plate | Repaired buildings, hamlet / village / town / city | Closest drawn footprint to a summit | Cloister |
|---|---|---:|---|
| Real 7 · craft | 17 / 37 / 20 / 148 | 17.2 px | Clear |
| Four-member 1 · neutral | 18 / 37 / 20 / 159 | 11.9 px | Clear |
| Four-member 314 · craft | 22 / 33 / 21 / 119 | 8.4 px | Clear |
| Four-member 5150 · craft | 17 / 37 / 20 / 152 | 10.7 px | Clear |

**For Andrew.** At the candidate dials (clearance 15 px, ceiling 0.60, move 60 px, one city row per side, density 1.4), all 16 four-member island houses clear the bright glow. Six overlap the faint halo, on both views of seeds 7, 42 and 314. Eight of the three-member island plates overlap it. The seed-1 detail shows the single square move from beside the core onto the flank. The extreme-size cases above can cover the core. Andrew decides the one-house/waiver treatment and its visual limits.

The fixed-shore capitals draw **945** buildings across 32 plates against **1,047** at the same rows with summit rules off. The largest single-plate difference is **12**. The candidate tally reproduces **126** house rejections across all settlements, **109** at the capital, plus **three** capital landmark moves. The give-back counterexample was reproduced at other dial settings. The ho’s line 102 still says “up to 14 houses”; use the measured 13 rejections and 12 net difference for the capital decision. Changing the fixed shore would require Andrew’s ruling. Density and the broader visual landing also remain his.

**Workflow stopped at the ceiling.** The coordinator receives the [pass 2 handoff](pass-2-handoff.md) for the owner. The reviewed checkout remained clean. No acceptance, repair assignment or further pass is implied.
