# Joint review of ho-08.1 and ho-08.2

**Return.** The resting map puts a town in the sea, moves a river town more than 100 px from its river, and draws river segments uphill. The suite passes because several proofs stop at intermediate geometry or run on a different terrain from the tester. The outlet also exceeds its downstream cut budget and can disappear while a filtered lake remains.

| Review record | Value |
|---|---|
| Cycle and dispatch | `shoshin-ho-08.1-08.2/pass-1/d1`. First full ho review, cumulative pass 1 of 2. |
| Reviewed range | `a563991a1cca9fe43333222434b91283f846ee9c..32b1ded7a06871400e590b7275916a37029f97db` on `labs` |
| Governing version | `ho-system/skills/ho-antagonist-review` at `a683e7f7b2d4ef377fda3852e6c9333405953da3`, read from the pinned export in the [dispatch](pass-0-handoff.md) |
| Requirements | [The water](../../hos/ho-08.1-the-water.md), Decisions 1–5, Done means and subsequent owner rulings. [The capital and the towns](../../hos/ho-08.2-the-capital-and-the-towns.md), eight opening rulings, Done means and landed dials. [Joint context and permissions](../ho-08.1-08.2-review-context.md). |
| Independence | Fresh Codex reviewer. I did not build either ho or share the builder's deliberations. |
| Checkout used | `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono` at `57f14eb`. Commits since the reviewed revision changed only review records. I checked the executable inputs against the pinned endpoint. |

## Findings

All locations and measurements below refer to `32b1ded7`. Measurements are in the map's 1000 × 620 coordinate system. Block numbers and grid-cell indices are zero-based.

### F1 — A town and its only building stand in the drawn sea

**Implementation defect · Major · Confirmed by reproduction · Must fix.** In [nudgeDry](../../../src/hydrology.js#L973), the early return accepts any positive elevation. Its caller [passes the drawn shore floor](../../../src/cartographer.js#L654), which is higher than zero. If every building is rejected, [dropWet](../../../src/cartographer.js#L775) restores one at that same seat.

On the real catalog, seed 42, `the-same-lever` stands at (694.46, 508.85). Its elevation is 0.017362, the drawn sea threshold is 0.183950, and the seat's cell is in the boundary-connected sea mask used for the blue wash. The town has exactly one block, at local (0, 0). Both the town and its building therefore occupy the sea. I also found a sea-mask seat for Medium on the modelled catalog, seed 2026.

Both hos require dry seats. Apply the plate's water boundary to the final seat, including after spacing and when restoring a settlement that lost its buildings. Assert the final seat against the rendered sea mask.

### F2 — Dry building centers still produce buildings across ponds and rivers

**Implementation defect · Moderate · Confirmed by reproduction · Must fix.** [dropWet](../../../src/cartographer.js#L775) checks a single point and exempts landmarks. [isWet](../../../src/hydrology.js#L936) checks standing bodies. The page draws rotated rectangles with area and rivers with width. The owner's ruling covers buildings.

On real seed 12345, block 2 of `everybody-is-lying` has a dry center at (540.12, 198.93). At the page's 0.64 building scale, (541.08, 202.11) lies within the rotated building and in a painted pond cell. On real seed 2026, the center of block 11 of the same town is 0.284 px from the smoothed lake outlet's centerline, within its ink stroke. These examples occur on different water features and both buildings are already in the final town data. The seed proof checks centers, skips landmarks and omits river geometry.

Keep the drawn footprint of each final building clear of standing water and channels, including landmarks and fallback buildings. A dry seat alone cannot establish that outcome.

### F3 — Town spacing breaks the river-bank placement rule

**Implementation defect · Major · Confirmed by reproduction · Must fix.** [River seating](../../../src/cartographer.js#L700) places the essay on its bank. The [spacing pass](../../../src/cartographer.js#L819) subsequently moves it with no river constraint.

On real seed 2026, `thinking-outside-the-skull` has no documents edge and forms its own settlement. With spacing at zero its seat is (495.49, 327.78), 8.35 px from its drawn river. At the landed spacing of 1.85, its final seat is (564.85, 413.16), **101.65 px from the nearest point anywhere on that river**. The bank dial is 9 px. Merging and borough membership do not explain this case.

Preserve the bank relationship through final placement while keeping settlements apart. If a crowded layout requires one of those owner rulings to yield, the owner should decide the precedence. The existing acceptance of capped spacing permits residual crowding.

### F4 — The drawn river climbs even when its routed grid cells descend

**Implementation defect · Moderate · Confirmed by reproduction · Must fix.** [smoothRiver](../../../src/river-map.js#L42) discards intermediate cells and cuts corners. [riversSvg](../../../src/river-map.js#L122) draws that geometry. The [fall proof](../../../tests/hydrology.seeds.test.js#L104) samples the original cell sequence. The change of geometry matters to Decision 4's requirement that the ground agree with the river.

On real seed 2026, two consecutive emitted vertices of the outlet run from (327.0, 251.9) to (325.0, 250.9). Bilinear field samples rise from 1.306521 to 1.354295, a **0.047774 rise against a tolerance of 0.010**. On real seed 12345, the essay river `walking-without-google-maps` rises 0.014775 between (435.0, 202.8) and (437.0, 201.3). I rounded the vertices to the SVG renderer's precision before sampling. Neither underlying cell route rose at a step.

Make the rendered line and the finished ground satisfy the fall tolerance together. Exercise the centerline that ships, including the outlet.

### F5 — The lake rim exception funds new cuts downstream

**Implementation defect · Moderate · Confirmed by reproduction · Must fix.** [stage](../../../src/hydrology.js#L699) gives the entire outlet trace a budget of rim height plus ordinary notch budget. The December 3 ruling allows cutting the lake rim to lake level. Beyond the rim an outlet is subject to the ordinary river budget.

On real seed 12345, set `notchBudget=0` and compare `lakeOutlet=0` and `1`. Both lakes have level 2.908456. By outlet cell 9 the uncut ground has fallen to 2.770107, below lake level. At cell 18 (field index 28474) the outlet cuts a later rise from 1.377911 to 1.348880. With a zero ordinary budget, the permitted downstream cut is zero. The result persists with ponds and tarn filling turned off. Real seed 7 independently gives a 0.036923 downstream cut at zero budget.

Restrict the exceptional cut to the lake's rim. Measure later cuts against the ordinary budget separately. The existing field-wide bound adds the basin and rim allowances to every cell, which conceals this failure.

### F6 — A visible lake loses its outlet under a filter

**Implementation defect · Moderate · Confirmed by reproduction · Must fix or obtain an owner ruling.** On real seed 99, enable the Craft theme at the landed settings with `lakeOutlet=1`. A 405-cell lake remains, with 106 shoreline segments. One essay river enters it. There is no river of kind `outlet`. On the modelled catalog, seed 1 with Craft, a 255-cell lake remains without an outlet.

[stage](../../../src/hydrology.js#L700) drops the outlet if its chosen trace cannot reach the sea, then still returns the lake. The accepted filter limitation concerns a lake disappearing. Here the lake visibly persists. The [outlet assertion](../../../tests/hydrology.seeds.test.js#L226) accepts its absence whenever the recorded outlet cut is zero.

Honor drainage for a surviving lake with the dial on, within the cut constraints in F5. If filtering is intended to leave a visible inland lake, record that exception and its effect on the tester readout.

### F7 — The required seed proofs certify a different plate

**Evidence gap · Major · Confirmed by inspection and paired measurements · Must fix.** The [seed fixture](../../../tests/hydrology.seeds.test.js#L38) supplies three terrain settings alongside water dials. The [tester](../../../src/cartography-page.js#L345) also supplies the three furniture reserves and uses a blend exponent of 3.5. The proof omits the reserves and inherits the field default of 4. Both inputs affect terrain. The proofs can pass while the shipped settings produce F1–F4.

There are three additional gaps in Decision 4's witnesses. The tests accept positive elevation as dry, compare cuts against the sum of three allowances everywhere, and run the [zero-deformation comparison](../../../tests/hydrology.seeds.test.js#L241) on two real seeds only. Both sides of that comparison use the post-change field implementation.

The practitioner explicitly approved approximate peak skipping in ho-08.1's December 3 Surfacings. On real seed 12345 the opening and reviewed dry fields differed in 28,571 samples, with a maximum difference of 0.000107. I observed differences on all 16 catalog/seed combinations. Preserve the approved optimization. State which dry-field baseline the zero proof uses and prove that water adds no deformation to it across the complete matrix. Use the actual page settings and distinguish basin, ordinary notch and rim cuts; cover the rendered water boundaries identified above.

### F8 — An ink-only dial change recomputes the reference terrain under a filter

**Maintainability/performance · Minor · Confirmed by reproduction · Should fix.** [referenceSite](../../../src/cartographer.js#L381) keys a per-catalog map on the entire options object, including display-only settings. Each new key also retains an entry for the lifetime of the Indexer.

On real seed 12345 with Craft active, I wrapped the real Indexer's `getOutgoing` with a counting delegate. Four successive field calls with outlined-building shade 0.65, 0.65, 0.66, 0.66 made 124, 62, 124, 62 outgoing-edge queries and returned the same lake site (328, 392). Changing the shade repeated the reference build. The first 0.66 call took 177 ms against 38 ms on repeat in this run. These timings characterize this probe only. Restrict reference-site reuse to its actual terrain and water inputs and bound its retention. The plate's geometry should stay the same.

## Verification and reproducibility

macOS, Node v25.2.1, npm 11.6.2, existing dependencies. I ran each required command once. The table records the command results from the review terminal. No standalone log files were created.

| Command | Exit | Observed result |
|---|---:|---|
| `npm run validate` | 0 | 62 catalog works validated |
| `npm run lint` | 0 | ESLint passed |
| `npm run typecheck` | 0 | Strict JavaScript/JSDoc type check passed |
| `npm test` | 0 | 31 files, 662 tests, 40.60 s. Statements 98.40%, branches 93.02%, functions 99.80%, lines 99.21%. |

Vitest reported a parse error while trying to read the Python development server as JavaScript and excluded it from coverage. That file was introduced in this joint range. I loaded the actual handler with Python on an ephemeral loopback port and issued `HEAD /cartography.html`. It returned HTTP 200 with `Cache-Control: no-store`.

**To repeat the geometry probes**, use Node ESM from the reviewed checkout. Create the Indexer from the root catalog, or from the exact `modelled()` fixture in the seed test. Use the literal `tuners` object and `fieldOpts()` from the tester, including its computed reserves. At defaults those rectangles, in (x, y, width, height), are (744, 16, 240, 150), (10, 522.32, 158.72, 87.68), and (904.8, 524.8, 85.2, 85.2). Supply `[0.7, 1.5, 1.7]` as town thresholds. Start with empty theme, media and status arrays and apply only the variations in each finding.

1. Call `computeField(indexer, state, seed, opts)`, then `computeTowns(indexer, state, field, opts)`. For F1, look up the final seat in `seaMask(hf, 0.02 * hf.max)` using the nearest grid cell. For F2, add the block's town-local offset to its final seat and apply its rotation and the page's 0.64 scale.
2. For F3, take the minimum point-to-segment distance from the final seat to the output of `smoothRiver(river.pts)`. For F4, round its vertices to one decimal and call `sampleField` on consecutive vertices in spring-to-mouth order. The two witnesses start at vertex indices 10 and 39 respectively.
3. For F5, index both heightfields with the outlet's ordered cell list from the outlet-on run. For F6, check the lake's mask count and outline alongside the returned river kinds. For F7's historical comparison, load the opening revision's Cartographer and field sampler with the same catalog, terrain inputs and seed, with water off.

## Acceptance coverage

| Area | Evidence and limits |
|---|---|
| Lake, ponds, routing and dry summits | Reviewed candidate selection, flood/drainage, carving, pooling, notching and outlet routing. At full tester defaults all eight neutral seeds on both catalogs had a drawn lake, an outlet and six drawable essay routes. No peak seat lay in the drawn sea mask. Unit and seed tests also exercised hollows, standing-water masks, filtered fields and emergence. F4–F7 qualify the water proofs. |
| Capital and boroughs | Reviewed venue queries, dependency seating, merging, spacing, partition, growth, outlined blocks and labels. The neutral 16-case probe placed the capital 13.74–15.46 px from its lake contour. Medium remained a separate settlement in each case. Every lead pair cleared 30 px. Returned counts of open capital landmarks matched the eligible published cities in all 16 cases. The capital label survived collision placement at the page defaults. F1–F3 concern final settlement geometry. |
| Component boundaries and delivery | Traced the tester's resting and emergence paths, sea/lake/river SVG, town SVG, capital label and river-mouth readout. Venue text is resolved inside the Indexer. The additions run as native ESM. The main catalog entry still delegates URL state to the Gate. The dry field cache makes a private copy for deformation. |
| Evidence limits and accepted scope | Reviewer measurements used the actual math, masks, settlement and SVG geometry in Node. I did not conduct a browser screenshot or timed animation review. Borough legibility and dial values remain the practitioner's visual judgments. The accepted emergence timing, crowded-town displacement cap, roads/trails across water, relief and ho-09 interaction do not drive this Return. |

## Disposition and handoff

F1–F7 are open acceptance findings from pass 1. F8 is nonblocking. The workflow is **awaiting decision**. One pass remains under the ceiling of two. Owner acceptance, repairs and a further dispatch have not been authorized. The coordinator should record this assessment and bring the findings to the owner.

[Pass 1 handoff](pass-1-handoff.md)
