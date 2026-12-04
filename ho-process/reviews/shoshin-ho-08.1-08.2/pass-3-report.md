# Pass 3 — the water, the capital and the towns

**Return.** All 313 standing lakes in the 336 plates examined now drain. Seven filtered plates take a higher crossing than the original lowest-rim route. On one of them the fallback cuts even higher than the basin's natural spill height, although a route at that height reaches the sea within budget. F6 remains open under the owner's [lowest-rim ruling](../../hos/ho-08.1-the-water.md#L188). The uphill-river, wet-seat and farthest-move findings close on the reviewed evidence.

| Review record | Value |
|---|---|
| Dispatch and scope | `shoshin-ho-08.1-08.2/pass-3/d3`. Remaining findings and direct consequences of the repairs to ho-08.1 and ho-08.2. |
| Revisions | Original opening `a563991a1cca9fe43333222434b91283f846ee9c`. This pass reviews `41ea43bb3e0d39adc67d4415d374bceccbdb84f0..9e2d5731f66e594c754646d8e30ca3ef22333840`. Checkout HEAD `c2776dc5fda65d367aa330e4e8f63ad956dee302` adds process records only. |
| Authority | [Review context](../ho-08.1-08.2-review-context.md), [owner's one-pass exception and F3 ruling](ledger.md), [previous assessment](pass-2-report.md), [builder response](pass-2-builder-response.md) and [dispatch handoff](pass-2-builder-response-handoff.md). |
| Independence and budget | Same independent reviewer as passes 1 and 2. Pass 3 of 3. Governing skill at ho-system commit `a683e7f7b2d4ef377fda3852e6c9333405953da3`. |

## F6 — which rim the outlet cuts

**Implementation defect and requirement conflict · Moderate · Confirmed · Must fix under the current ruling, or accept by explicit owner decision.** The three feasible routes reported in pass 2 now work over the original rim. Modelled 1 Craft, 7 Infrastructure and 314 Methodology reach the sea in 56, 43 and 55 cells, respectively. The previous failure to drain is resolved on all eight named cases.

Three quantities matter for the remaining decision. The **original rim** is the highest ground on the initial drainage path between its last lake cell and the first cell back at lake level or below. The **natural spill** is the height water must reach to overflow the basin along an uncut path to a sink. A higher barrier farther downstream can set that height. The **chosen rim** is the ground the implementation actually cuts down to lake level. The first two quantities differ on every row below. Values are cut depths measured from lake level. All rows use the modelled catalog.

| Seed and filter | Original rim | Natural spill | Chosen rim | Outlet cells |
|---|---:|---:|---:|---:|
| 7 Shipped | 0.166335 | 0.357987 | 0.357987 | 42 |
| 42 Software | 0.314388 | 0.489046 | **0.494287** | 154 |
| 42 Image | 0.233597 | 0.339600 | 0.339600 | 132 |
| 42 Archived | 0.233597 | 0.339600 | 0.339600 | 132 |
| 42 Published | 0.362422 | 0.373061 | 0.373061 | 107 |
| 42 Relationship | 0.323637 | 0.360387 | 0.360387 | 51 |
| 42 Near-publication | 0.451231 | 0.481614 | 0.481614 | 83 |

Image and Archived produce the same lake. The first five plates had no outlet at the previous endpoint. I replayed the previous production modules on the last two and confirmed the same cuts and route lengths they have today. These are two additional instances of the existing rim question. Their earlier fallback succeeds [before the new search runs](../../../src/hydrology.js#L969).

**A lower feasible crossing on Software.** The [fallback search](../../../src/hydrology.js#L751) takes horizontal and vertical steps. The plate's [ordinary drainage](../../../src/hydrology.js#L297) also takes diagonal steps. In a process-local counterfactual I gave the fallback those same eight neighbours and limited its rim to the natural spill height. All later production operations, including cutting the bed and forming the final drawn line, ran as written. The outlet ran from lake cell 16171 to sea cell 12496 in 105 cells. Its rim cut was **0.489046**. Its deepest ordinary downstream cut was **0.313361** against a **0.315** budget. The maximum rise on its drawn centreline was **0.004167** against the **0.009** tolerance. All seven drawn paths on the plate passed the continuous rise check, and the full-field cut-bounds check passed. This demonstrates an avoidable cut above natural spill on the reviewed endpoint. The alternative still crosses higher than the original rim of 0.314388.

**The builder's proposed switch has a different effect from the one described.** I ran the same five formerly undrained cases with only the [rim cap](../../../src/hydrology.js#L981) changed from `spill + b` to `spill`. Only Software lost its outlet. Shipped, Image, Archived and Published kept their existing higher crossings because those crossings equal the natural spill height. Relationship and Near-publication also kept theirs through the earlier fallback. Separately, a search capped at the original rim found no route on the five formerly undrained cases, with either four or eight neighbours. That is evidence about these searches and their ordinary cut budget. It does not establish that every possible terrain treatment is infeasible.

**Owner decision.** Decide whether a surviving lake may use a higher crossing when the original rim cannot supply a route within budget. I recommend allowing the lowest feasible crossing up to the natural spill height on these plates. The Software witness shows that all seven can drain under that ceiling. If the owner retains the original local rim, both the earlier fallback and the new search must honor it, and the owner should specify how to present lakes that then lack an outlet. The current implementation and the proposed one-argument switch have the measured consequences above.

## Other finding dispositions

| ID | Evidence and disposition |
|---|---|
| F1 — wet town seat | **Resolved on the reviewed plates.** All 7,392 final lead and borough seats cleared every drawn river centreline by at least 1.8 px, stood above the coast, and cleared both the drawn sea mask and standing water. The named modelled 99 Agency seat is now 13.279 px from its nearest river. The centreline check excludes the delta's side strokes. |
| F4 — drawn river climbs | **Resolved on the reviewed plates.** The new [continuous-height proof](../../../tests/hydrology.seeds.test.js#L133) checks extrema inside segments as well as vertices. My separate downstream sampler, at intervals of at most 0.25 px, found zero over-tolerance climbs on 2,329 drawn centrelines, including the original modelled 42 outlet. |
| F9 — farthest move | **Resolved on the reviewed plates.** Compared every final seat with the same town at zero spacing. No displacement exceeded the 110 px dial beyond floating-point tolerance. The three pass-2 examples now measure 110.000, 109.026 and 109.093 px in report order. Every pair of settlement leads retained the 30 px merge gap. |
| F7 — proof boundary | The plate-input, zero-baseline, seat and continuous-river evidence now covers the reported defects. The remaining limitation belongs to F6. The [filtered outlet tests](../../../tests/hydrology.seeds.test.js#L930) expressly allow a higher rim. They cannot establish owner approval for that rule or show that the selected crossing is the lowest feasible one. |
| F3 | Closed by the recorded owner ruling. A merged river essay may sit away from its own river. |
| F2, F5, F8 | The pass-2 closures stand. The F6 counterfactual also passed the existing F5 terrain cut-bounds check. |

## Verification

I used the existing dependencies on the practitioner's Mac, Node v25.2.1 and npm 11.6.2. The four required commands ran against production and test content identical to the repair endpoint.

| Command | Result |
|---|---|
| `npm run validate` | Exit 0, 62 catalog works |
| `npm run lint` | Exit 0 |
| `npm run typecheck` | Exit 0 |
| `npm test` | Exit 0, 33 files, 748 tests, 65.42 s. Statements 98.42%, branches 93.91%, functions 99.66%, lines 99.22%. The existing coverage warning for the Python development server persisted. |

For the plate survey I used `townOptsFor(LANDED_TUNERS)`, both catalogs, all eight specified seeds, and neutral plus each of the 20 single filters. I measured `computeField`, `smoothRiver`, and the final seats from `computeTowns`. The real catalog yielded 162 lakes and 1,170 drawn paths, the modelled catalog 151 lakes and 1,159 drawn paths. I observed the route choices inside `stage` without changing its output. For the Software counterfactual, add the four in-bounds diagonal neighbours to `seekOutlet`'s neighbour list and use `spill` as its cap, then run modelled seed 42 with only the Software medium selected. Use `drawnClimb` on the returned lines and `proveBounds` against the same plate with rivers disabled. All substitutions were in memory. The first historical replay used an observer that referenced a variable absent from the old code and stopped before producing evidence. I repeated that replay with the unmodified historical modules. No visual comparison, multi-filter sweep or claim about other dial settings is part of these results.

## Closure

The reviewer assessment is **Return** at `9e2d573`. Workflow **stopped** at the owner's exceptional ceiling. Zero passes remain. Owner acceptance is pending. The coordinator should record the F6 evidence and return the rim decision to the owner.

[Pass 3 handoff](pass-3-handoff.md)
