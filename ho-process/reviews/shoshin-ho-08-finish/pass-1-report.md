# Shoshin ho-08.7–08.9 · Independent review, pass 1

**Return.** The real map draws bridges over dry ground, misses bank-to-bank river crossings, and moves the capital when its anchor disappears. The inspection page can also show Andrew the wrong catalog while reporting that the map is ready. The slimmer bridge symbols and the water-before-towns opening were independently reproduced. All four required checks passed.

## Review record

| | Record |
|---|---|
| Cycle and dispatch | Joint initial ho review, `ho-08-finish/pass-1/99711ff843105a319b0a9bd837c3dfa725b7f8fa`. Pass 1 of 1, stopped at the owner-selected ceiling. |
| Product range | `11e057d518508b42b61288b92acc52ee79a4abe3` through `99711ff843105a319b0a9bd837c3dfa725b7f8fa`, detached at the latter in `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish`. All findings below apply to this endpoint. |
| Requirements | The committed [lake](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/ho-process/hos/ho-08.7-lake-coherence.md), [bridge](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/ho-process/hos/ho-08.8-bridges.md) and [opening](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/ho-process/hos/ho-08.9-opening-order.md) documents, including the later ruling to narrow both deck and supports, and the [accepted town-spacing and cloister conditions](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/ho-process/hos/ho-08.45-towns-off-the-summits.md). Read the three requirements before examining the implementation or builder exhibits. |
| Independence | Fresh GPT-6.2-Astra Codex session in Herdr `t14s`. Launch arguments independently confirmed Claude Opus in all three builder terminals, `t145`, `t146` and `t147`. The review checkout had its own dependencies and no inherited builder conversation. |
| Authority | [Review context](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/reviews/shoshin-ho-08-finish/review-context.md). The governing antagonist skill is the immutable export of ho-system `00abe2b6dc1ce685485413c93101ef6f81951147`. All 15 governing files matched the commit. Local report and verification only. |

## Findings

### F1 · Suppressing Destructive Interference moves the capital to another shore

**Implementation defect · Moderate · Confirmed in Chromium and Node · Must fix.** On real seed 7, set the tester’s sink floor to 0 and compare unfiltered with Agency. Lake Coherence retains its 418 cells and level 1.30609433. The capital moves from (586.74, 380.50) to (589.20, 297.60), a displacement of **82.94 map px**. In the four-member model it moves 22.54 px on the same seed. In both cases the original seat remains on dry ground above the drawn coast.

The capital is bound to the shore nearest the reference summit. When the filtered summit disappears from the active peaks, `shoreSeat` instead measures from the lake site inside the basin. The new hold preserves the water without preserving the reference used to pick its shore. Retain the capital’s intended shore when the anchor is absent. The existing seat-equality tests run with the landed sink floor of 0.45, where the nonmatching summit still has amplitude 3.15. [src/cartographer.js line 1047](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/cartographer.js:1047) · [tests/lake-coherence.seeds.test.js line 74](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/tests/lake-coherence.seeds.test.js:74)

### F2 · Enclosed low ground receives sea bridges and piers

**Implementation defect · Major · Confirmed on rendered routes · Must fix.** Open the real catalog, seed 2026, Agency, landed dials. The Pink Teaming: How the Page Reads trail has a 34.17 px deck and one pier over terrain the bridge readout calls 28.17 px of sea. At the pier, the nearest painted sea cell centre is 43.94 px away and the nearest drawn freshwater cell centre is 91.07 px away. Across 36 samples covering the entire SVG deck, the closest such centres are respectively 30.57 and 90.85 px away. The cells are 4 px wide. An unfiltered example is the road between The Empty Container and The Same Lever on real seed 19. Its 23.18 px deck stays at least 12.39 px from the nearest sea cell centre.

The bridge predicate treats low elevation as sea everywhere. The map renderer floods inward from the sheet boundary and leaves enclosed low pockets dry. Use the visible water boundary for spans and pier placement. Retain the actual bank-to-bank length on crossings that do meet water. The bridge unit test supplies only an edge-connected low strip, so it cannot distinguish the two definitions. [src/bridges.js line 836](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/bridges.js:836) · [src/water-map.js line 130](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/water-map.js:130) · [src/water-map.js line 320](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/water-map.js:320)

### F3 · A shallow bank-to-bank crossing loses its deck

**Implementation defect · Moderate · Confirmed on rendered routes · Must fix.** Real catalog, seed 5150, unfiltered, landed dials. The Fourth Boundary trail crosses the river from Thinking Outside the Skull at (732.00, 496.07). Signed distances to the drawn river centreline at 3 px before and after the hit are +0.81 and −0.90 px, already outside the roughly 0.6 px half-width of the water ink. At 12 px they are +4.77 and −4.26 px. The nearest deck centreline is 40.95 px away. Real seed 99 has the same failure on the Ho System–Hōzō trail at (532.00, 279.34).

The 25° angle cutoff discards these intersections before testing whether the trail actually reaches the other bank. The test labelled “running nearly along the river” itself goes from one side to the other. Distinguish a true side change between dry banks from a touch or a route that stays alongside the river, including at shallow angles. [src/bridges.js line 411](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/bridges.js:411) · [tests/bridges.test.js line 108](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/tests/bridges.test.js:108)

### F4 · Crossings of the drawn delta branches are absent from bridge detection

**Implementation defect · Moderate · Confirmed in Chromium · Must fix.** On real seed 1 under Craft, set the existing river delta control to 30 px. The Judgment at Scale–Glassroom trail crosses a painted branch at (591.40, 124.57), at 32.29°. The intersection is 7.21 px back from the end of the branch, outside standing water. The nearest deck is 135.82 px away. On real seed 7 under Continuity at the same setting, the Judgment at Scale–Satori trail crosses another branch at (474.75, 97.79), 11.68 px back from its end. The nearest deck is 12.93 px away.

The SVG renderer paints the two curved side channels, but the bridge finder receives only each river’s central polyline and never receives the delta setting. The probes intersected the actual SVG branch geometry with the routed trail. Include the visible branches when determining crossings, preserving the single main-channel result when the delta is off. [src/cartography-page.js line 1117](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/cartography-page.js:1117) · [src/bridges.js line 812](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/bridges.js:812) · [src/river-map.js line 113](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/river-map.js:113)

### F5 · The inspection page can mark the wrong catalog ready

**Implementation defect · Major · Confirmed with controlled local navigation latency · Must fix.** Open the joint inspection page with the real catalog, seed 7 and reduced motion. Select the four-member model in the lake panel, leaving the seed at 7. In an isolated browser, delay the iframe’s next tester document response by 600 ms and let every request finish. The selector reads `4` and the panel is ready, while its own Indexer reports **zero** Endeavors members. Local storage has already been restored.

After 50 ms the loader accepts any frame whose URL contains the seed and whose window has an Indexer. The previous document meets both conditions. It returns early and restores the shared catalog setting before the requested document reads it. The owner can therefore land a visual decision on the wrong catalog. Mark the panel ready and restore the setting only when the newly requested document has initialized with the requested catalog and filter. Both live panels use this loader. [design/samples/ho-08-finish/index.html line 298](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/design/samples/ho-08-finish/index.html:298) · [src/cartography-page.js line 87](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/cartography-page.js:87)

### F6 · The inspection controls bypass the catalog and URL owners

**Architecture constraint · Moderate · Confirmed by source inspection · Must fix.** The inspection page fetches and parses the raw catalog to enumerate `theme_vocabulary`. An on-disk schema change absorbed by the Indexer would leave the inspection selector with only “none” and no error. The tester already provides the working theme options from Indexer data. The same wrapper reads the tester window’s URL to infer readiness, contributing to F5 and crossing the Garden Gate’s URL boundary. Source filter choices and readiness from the tester’s supported state. The expected visible controls stay the same. [design/samples/ho-08-finish/index.html line 337](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/design/samples/ho-08-finish/index.html:337) · [design/samples/ho-08-finish/index.html line 306](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/design/samples/ho-08-finish/index.html:306) · [src/grid.js line 41](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/src/grid.js:41) · [AGENTS.md](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/AGENTS.md)

### D1 · The tester still explains the opening as date-ordered

**Documentation · Minor · Confirmed in the browser · Should fix.** The introductory paragraph says dates set the order. For example, Kanyō and Ho System share a conception date and now rise on separate ranked beats. Update the visible description to give ordinal precedence, tied ranks and the date fallback. The timeline itself passed. [cartography.html line 288](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/cartography.html:288)

## Verification

All commands ran once on the reviewed endpoint, macOS 27.2.1 arm64, Node v25.2.1, npm 11.6.2. The working tree was clean before and after verification. The temporary local baseline export used for timing had the opening revision’s browser code and catalog.

| Check | Result |
|---|---|
| `npm run validate` | Exit 0. All 62 works valid. |
| `npm run lint` | Exit 0. |
| `npm run typecheck` | Exit 0. |
| `npm test` | Exit 0. **1,473 of 1,473 tests passed in 41 files**, 528.01 s. Statements 96.43%, branches 92.04%, functions 96.74%, lines 97.25%. |
| Coverage boundary | Browser entry modules are explicitly excluded. The coverage collector also reports a parse warning for the Python development server and excludes it. The existing 90% thresholds and coverage configuration are unchanged. |
| Interactive verification | Playwright with Chromium 153.0.8010.12, private local browser contexts. Initial scratch-server requests reset and the first page-readiness probes timed out. The same checkout served from a loopback Node static server loaded successfully. All reported browser observations use successful loads. |

Raw command logs are `check0.log` through `check3.log` in `/var/folders/1t/n7c3pcbs76z7b8df4yj1q29h0000gn/T/shoshin-08-review.GEzNf2qH86`. Browser measurements, SVG-state hashes, captured maps and probe sources are in the same scratch directory. The inputs and decisive measurements are recorded here for use after scratch cleanup.

## Acceptance evidence

**Lake, colour and towns.** At landed settings, real seed 7 kept the same drawn lake outline, name and capital under Agency. The unfiltered and filtered modelled maps at seed 7 also matched under Continuity, with 283 lake cells and the capital at (639.79, 426.93). At zero sink floor the outline remains and F1 applies. The actual catalog range order matched every hue in the committed handoff. The catalog-supplied colour override, eight-theme lake comparisons, dry building footprints and the inland-water-off path passed. Keisaku owns the upstream field. No upstream modification or transfer was part of this review.

**Held outlet.** Real seed 314 under Continuity has a 138.77 px drawn outlet ending at sea. An independent quarter-pixel walk found all 556 samples before its mouth above the drawn coastal threshold, and no reported climbs. The full suite also passed its explicit half-pixel witness on this plate.

**Retained spacing and cloisters.** The full suite builds the summit and spacing matrix at `townOptsFor(LANDED_TUNERS)`, which now includes `lakeHold: 1`. Its 48 plates cover eight seeds, unfiltered and Craft, across the real catalog and both three- and four-member models. Every cloister cleared, each plotted writing retained a building, and the final rounded footprints met the existing within-town overlap and 1 px between-town gap checks. The named island relief remains part of those checks. Historical rank/distance and house-count counterexamples that require the old terrain explicitly set `lakeHold: 0`. Their original numerical assertions remain, alongside the current-terrain invariants. The older hydrology witnesses similarly retain their original inputs and acquire held-water companions. No coverage floor was lowered. The new bridge angle assertion in F3 is a substantive test expectation that conflicts with the requirement. [tests/summits.seeds.test.js line 58](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/tests/summits.seeds.test.js:58) · [tests/hydrology.seeds.test.js line 1118](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08-finish/tests/hydrology.seeds.test.js:1118)

**Bridge width and supports.** I inspected fresh screenshots of the tester’s normal 1,000-unit map at approximately 1.04 CSS px per map unit and compared the joint exhibit’s map and detail crops. The short trail deck is small but distinguishable at normal scale. The road crossing has two fine outer edges, a continuous deck and short pier ends on each side. At the landed settings its 9.63 px approach casing is masked to a 6.80 px deck. Across the supports, the road spans approximately 9.83 px of ink or 11.03 px including the paper halo. The trail deck is 4.42 px wide, approximately 7.45 px across pier ink or 8.65 px with halo. Andrew owns the final visual ruling.

| Real catalog, unfiltered, landed dials | Water / deck length in map px | Observed supports |
|---|---:|---|
| Seed 19, The Fourth Boundary → Destructive Interference, trail over river | 1.07 / 12.00 | Paired edges and wings, no pier |
| Seed 21, The Empty Container–The Same Lever, road over lake | 97.51 / 103.51 | 3 piers |
| Seed 2026, The Fourth Boundary → Destructive Interference, trail over lake | 98.55 / 104.55 | 3 piers |

Both long examples retain 28 px between supports measured along the route. The pier interval control is `pierSpacing`. The suite independently exercises resampling, routes running beside water, dry synthetic terrain, water-off and two channels separated by an island. F2–F4 explain where the real water and route inputs invalidate the detector’s assumptions.

**Opening.** Using the joint page’s real Replay and Skip buttons, the first three observed rising frames had no river. On the Ho System beat, river ink appeared. At the fill beat the clip radius went from zero to 247.1 px before the lake name appeared, with no town rectangles. The first town rectangle appeared afterwards beside the named lake. For real seed 7, normal replay, reduced-motion replay and skipping during the fill all ended with the same SHA-256 of the finished map SVG, `b2eed1da8291ad718f65aad900099a23e534136298296dcff7fe28738b65acb9`. An independent normal opening and replay for the four-member model, seed 7 under Continuity, also matched byte for byte (`873c5d1f37ec9952b08b9fa7eb886a5958fcedb4955ed390f1f73f486bead600`). With inland water off on a filtered run, the writing frame had zero river groups and no lake name. The pure timeline checks cover tied ranks, historical dates and unranked fallback. F5 concerns how the inspection page selects its input.

**Interactive cost.** On real seed 7, one warm-up followed by five paired, alternating browser runs measured the synchronous input handler. Median Craft-chip activation rose from 975 to 1,283 ms. A shoreline-weight input on the filtered map rose from 973 to 1,266 ms. Unfiltered input was 850 versus 845 ms. On the candidate alone, with bridges on, the filtered redraw took a median 1,249 ms with the hold enabled and 944 ms with it disabled after warm-up. Turning bridges off while keeping the hold enabled left that median at 1,266 ms. The extra roughly 0.3 s on this plate tracks the held-lake path. This measures work before the handler returns, excludes subsequent paint, and establishes no universal timing or acceptance threshold.

## Disposition and handoff

F1–F6 are open at the reviewed endpoint. D1 is nonblocking. The narrower mark, seed-314 outlet, town and cloister matrix, and opening sequence all have positive evidence independent of those findings. The coordinator owns disposition. The recommended next action is an owner decision on a bounded correction of F1–F6. The one authorized pass is spent, and the review grants no repair, integration, deployment or further pass.

[Pass 1 coordinator handoff](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/reviews/shoshin-ho-08-finish/pass-1-handoff.md)
