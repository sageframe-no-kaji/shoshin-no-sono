# Joint repair review of ho-08.1 and ho-08.2

**Return.** At the landed settings, 34 of 112 drawn river paths exceed the permitted uphill rise. Eight filtered lakes still lack outlets. Three have a route within budget from the same rim exit the implementation already selects. The original sea-seat, building-footprint and downstream-cut examples are repaired. A filtered layout exposes a town seat in river ink, and spacing can move a town beyond its 110 px cap.

| Review record | Value |
|---|---|
| Cycle | `shoshin-ho-08.1-08.2/pass-2/d2`, ho repair review, cumulative pass 2 of 2. Zero passes remain. |
| Revisions | Original opening `a563991a1cca9fe43333222434b91283f846ee9c`. Pass 1 endpoint `32b1ded7a06871400e590b7275916a37029f97db`. Repair endpoint `41ea43bb3e0d39adc67d4415d374bceccbdb84f0`. Checkout HEAD `269206f` had subsequent review-record changes only. |
| Basis | [Pass 1 report and original scope](pass-1-report.md), [builder response](pass-1-builder-response.md), [owner rulings](ledger.md), [repair dispatch](pass-1-builder-response-handoff.md). The owner reopened the two hos for repairs and authorized this final pass. |
| Independence | Same independent reviewer as pass 1. I examined the repair range and its direct consequences. The only experimental substitution described below ran in memory. |
| Instructions | Pinned export of `ho-system/skills/ho-antagonist-review` at `a683e7f7b2d4ef377fda3852e6c9333405953da3`. |

## Findings that affect acceptance

### F4 — The river still runs uphill between its drawn vertices

**Implementation defect · Moderate · Confirmed · Must fix.** The original cause remains. [holdLine](../../../src/hydrology.js#L859) and the [new proof](../../../tests/hydrology.seeds.test.js#L155) inspect heights at vertices. Bilinear interpolation along a diagonal segment can have an interior maximum even when its endpoints have equal height.

On the modelled catalog, seed 42, the lake outlet includes the segment from (560, 196) to (564, 192). Both endpoints stand at **0.828360**. The midpoint (562, 194) stands at **1.020375**. A single drawn segment climbs **0.192015**, against a tolerance of **0.010**. This is visible to the terrain computation even if the mark's endpoints are pinned to their cells.

I checked all eight neutral seeds on both catalogs. Each plate had at least one failing path. For each segment emitted by `smoothRiver`, I split it at every terrain grid crossing. Within each grid square the bilinear height along the straight segment is quadratic, so the two endpoints and any interior stationary point give its extrema. I evaluated them in downstream order against the lowest preceding elevation. **34 of 112 paths failed**. Sampling separately at intervals of at most 0.25 px gave the same failure count. Preserve the fall tolerance over the rendered path and use a witness that includes segment interiors.

### F6 — A surviving lake can lose an outlet that fits its budget

**Implementation defect · Moderate · Confirmed · Must fix.** The real seed 99 Craft case is repaired. The [outlet search](../../../src/hydrology.js#L745) follows two drainage choices and reports the smaller obstruction when both fail. The [proof](../../../tests/hydrology.seeds.test.js#L195) accepts that number as evidence for an exception.

I reproduced the builder's count across the 20 single filters, eight seeds and two catalogs. All eight undrained standing lakes were on the modelled catalog. Starting at the first cell beyond the **same lowest-rim exit** and retaining its rim cut, I found these alternative tails. Each uses only horizontal and vertical steps, ends in a boundary-connected sea cell, and reaches it without raising the water level.

| Seed and filter | Reported obstruction | Ordinary cut budget | Deepest cut on alternative tail |
|---|---:|---:|---:|
| 1, Craft | 0.412081 | 0.315 | 0.296443 |
| 7, Infrastructure | 0.287251 | 0.245 | 0.128006 |
| 314, Methodology | 0.339328 | 0.315 | 0.312663 |

For seed 1 I also substituted **only the tail's downstream pointers** in an in-memory copy of the reviewed module. The existing routing, notching, spring routing, pond filling and line drawing then produced a 64-cell outlet. It started in the 255-cell lake at field index 18242 and reached the sea at 10230. The rim cut was 0.038289. The greatest outlet-centerline rise measured at intervals of 0.1 px was 0.008544 or less, below this filtered plate's 0.009 tolerance. This was a feasibility probe of the outlet, separate from the assessment of the unmodified endpoint.

For the other five lakes, my search did not find a tail from the first beyond-rim cell of that chosen route. Other rim crossings remain unverified. The owner can rule on a genuinely unavoidable conflict between drainage and the cut budget. For at least the three cases above, the two requirements are compatible at the routing-grid boundary. Seek a budget-feasible outlet before presenting the lake as an exception.

### F1 — The sea cases are fixed, but spacing puts a seat in a river

**Implementation defect · Moderate residual · Confirmed · Must fix.** The original Major sea defect is repaired. At real seed 42, `the-same-lever` now stands at 1.661667 against a coast of 0.183950. On modelled seed 2026, Medium stands at 0.205327 against 0.182899. Both final seats are outside the drawn sea mask.

[Decision 3](../../hos/ho-08.1-the-water.md#L71) also requires seats to clear river water. The [final-seat predicate](../../../src/cartographer.js#L773) tests the coast and standing bodies. The new channel checks apply to buildings. On modelled seed 99 with Agency active, the final seat of `everybody-is-lying` is (47.051, 392.998). It is **0.112 px** from the drawn centerline of `walking-without-google-maps`, on the segment (47.7, 392.7) to (47.1, 393.1). Even the smaller landed half-stroke is 0.525 px. The town is filter-dimmed and still has four buildings. The seat was 25.774 px from the river on the previous endpoint with identical inputs. This is a newly reachable consequence of the spacing changes. Check the final seat against drawn channels as well as the existing water boundaries.

### F3 — A lead river town keeps its bank; a merged river essay can lose its own

**Requirement conflict · Major consequence for the affected essay · Confirmed · Owner decision needed.** Real seed 2026 `thinking-outside-the-skull` now stays exactly 9.00 px from its river after spacing. On real seed 99, `the-same-lever` merges into `judgment-at-scale`. The lead seat is 104.19 px from the essay's river. The essay's **own borough seat is 117.67 px away**. The lead and borough measurements describe different positions.

The [spacing pass](../../../src/cartographer.js#L1037) constrains the lead. The [proof](../../../tests/hydrology.seeds.test.js#L405) skips a non-river lead and uses the lead's river where the lead is a river town. The conflict also reaches two essays with different rivers. On modelled seed 314, `everybody-is-shipping-work-nobody-asked-for` merges into the river town `walking-without-google-maps` and finishes **30.26 px from its own river**. The builder's proposed exception covers only a non-river lead.

The owner should decide whether a merged river essay may give up its own bank or whether grouping and borough placement must preserve that bank. Apply the ruling to each member's own essay and river, including river-led mergers. The previously accepted crowding limit still applies.

### F9 — The final adjustment can exceed the farthest-move dial

**Implementation defect · Moderate · Confirmed · Must fix.** Newly observed in the repaired spacing path. [spreadSeats](../../../src/settlements.js#L969) caps the proposed position, then calls `settle` for free towns. That final adjustment can put the seat outside the capped radius. The rail branch checks the distance again. The accepted spacing limitation allows residual crowding once movement reaches its cap.

On real seed 12345 with Agency active, compare `the-fourth-boundary` with spacing at 0 and 1.85. The initial seat is (327.672, 455.206) at both revisions. The final move was **110.000 px** before repair and **113.340 px** after repair, at the same 110 px cap. On modelled seed 5150 with Sovereignty, `judgment-at-scale` changed from **109.997 to 117.117 px**. Both are free settlement leads. On real seed 7 with Knowledge, Medium also exceeds 117 px at both endpoints, establishing that the underlying defect predates these two regressions. Keep the final dry seat inside its movement budget and allow the recorded crowding limit to take effect.

## Other repairs and proof boundaries

| ID | Disposition at the repair endpoint | Evidence |
|---|---|---|
| F2, building footprints | Resolved on the required plates | The suite tests the final scaled and rotated footprints, including landmarks. I checked the two original counterexamples. Real 12345's pond point (541.079, 202.108) remains wet and is clear of the essay's buildings. On real 2026 the minimum footprint-to-centerline distance for `everybody-is-lying` is 5.569 px. Open capital landmarks matched eligible cities on all 16 neutral plates. No browser visual review was performed. |
| F5, downstream cuts | Resolved | The rim and tail now receive separate allowances. With ordinary notch budget zero, toggling the outlet leaves index 28474 at 1.377911 on real seed 12345 and index 7688 at 0.549754 on seed 7. Both retain the lake and omit the blocked outlet. The suite separately checks successful outlets at the landed budget. F6 covers drainage. |
| F7, proof inputs | Input mismatch and zero baseline resolved. Acceptance evidence remains partial under F1, F3, F4 and F6. | The page and tests share landed options and reserves. All 16 water-at-zero comparisons ran against the documented, current dry field. The filtered summit test also excludes sunk peaks from its sea check. Real seed 2026 Craft puts `pptx-builder` at height zero inside the sea mask with water both on and off. This confirms the [older parked filter case](../../hos/ho-08-relationship-features.md#L72). The test establishes dry full-height summits and does not establish that every filtered summit is dry. |
| F8, reference cache | Resolved | At the tester's resolution under Craft, changing outlined-building shade through 0.65, 0.65, 0.66, 0.66 now costs 124, 62, 62, 62 outgoing-edge queries, with the same site (328, 392). The earlier third call cost 124. The suite also exercised eviction and terrain-setting invalidation. |

## Reproduction and verification

Use `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono` at `41ea43b`, `townOptsFor(LANDED_TUNERS)`, and `createIndexer` on the root catalog or the seed test's exact `modelled()` fixture. Start with empty filter arrays. Use one named filter and leave the others empty for the filtered examples. Pass the same options to `computeField` and `computeTowns`. All distances above are field pixels.

For the F6 witness, start with the water-off field, apply the reviewed Gaussian at the reported site and basin radius, and flatten the lake mask to its level. Retain the outlet's original rim prefix. For the tail, carry the lowest ground reached so far. A land step is admissible when lowering it to that running level costs at most the ordinary budget. Enter a sea cell only at or below the running level. On revisiting a cell, a higher feasible running level dominates a lower one. Check the resulting cells in order against the actual cuts. For the in-memory seed-1 replay, retain the rim prefix `18242, 17990, 17738` and point consecutive cells of this tail at one another before the existing `route(down)` call:

```text
17486 17487 17488 17489 17238 17239 16988 16989 16738 16487 16236
15985 15734 15483 15232 14981 14730 14479 14228 13977 13726 13727
13476 13225 12974 12723 12722 12721 12720 12469 12468 12217 11966
11715 11464 11213 10962 10711 10460 10209 10210 10211 10212 10213
10214 10215 10216 10217 10218 10219 10220 10221 10222 10223 10224
10225 10226 10227 10228 10229 10230
```

| Required command | Result on the unmodified repair endpoint |
|---|---|
| `npm run validate` | Passed, 62 catalog works |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | Exit 0, 33 files, 713 tests, 47.08 s. Statements 98.52%, branches 93.57%, functions 99.82%, lines 99.25%. The known parse warning for the Python development server persisted. |

Node v25.2.1, npm 11.6.2, existing dependencies. Command results are transcribed from the review terminal. Geometry probes exercised the 16 neutral plates, all 320 single-filter plates for drainage, and 128 single-theme plates for spacing and channel seats. Those 128 plates had no settlement-lead pair below the 30 px merge gap. This does not measure clearance between the buildings of different towns.

## Closure

The reviewer assessment is **Return**. The workflow is **stopped at the pass ceiling**. Owner acceptance is outstanding. The coordinator should record the result and return the open findings to the owner. The owner can authorize more work or accept named limitations. The current authorization is exhausted.

[Pass 2 handoff](pass-2-handoff.md)
