# Ho-08.45 · Towns off the summits · independent review, pass 1

**Return.** All four inherited cloisters clear. The standard plates also satisfy the ordinary-building clearance outside the named island exception. Repairs are needed because the placement search discards feasible lower seats, island placement bypasses two tester controls, and one supported combination draws a house in water. The tester also gives incorrect reasons and counts for some exceptions.

| Review record | Value |
|---|---|
| Cycle | `shoshin-ho-08.45`, Ho review, full pass 1 of 2, one pass left |
| Opening → reviewed | `8be5b28844feaf274ef0b392a25059b2ee59b032` → `b5f27e6ddc1637072469f55a880382e6c83177e5`, detached and clean |
| Authority | Andrew's 2026-12-09 approval in the [Ho, lines 25–36](../../hos/ho-08.45-towns-off-the-summits.md) and the [review context](review-context.md). The four dials and the one-house island treatment are provisional. |
| Independence | Fresh GPT-family Codex session under hc, separate from design and build. The dispatch ledger identifies reviewer t13p and the context identifies Claude Opus 5.5 builder t13n from its session banner. |
| Governing skill | Ho System `00abe2b6dc1ce685485413c93101ef6f81951147`, `skills/ho-antagonist-review`. Compared the dispatched copy with a Git export. Its instructions, references and templates match. The dispatched copy omits the portable license and agent metadata, both recovered from that same commit. |

All source locations below refer to the reviewed endpoint. Coordinates and distances are in the tester's 1000 × 620 plate units. The probes use the page's own options, including building scale, clearing, furniture reserves and seed.

## Findings

### F1 · The search declares usable lower seats unavailable

**Implementation defect · Major · Confirmed · Must fix.** In `src/cartographer.js:1748–1758`, the translated home buildings can reject a candidate before its deformed, dry footprint is considered. The 160-evaluation budget can also expire on nearby seats which all fail the height ceiling. The tester describes both outcomes as “no clear seat within reach.”

Four-member model, seed 42, neutral, all candidate dials. I independently enumerated the existing radial samples, applying the same home, allowed ground, other settlements, 60 px limit, ceiling and final dry footprint. I then selected each witness separately in a disposable copy and ran the normal spacing, borough partition and final emission.

| Writing | Shipped result | Feasible lower seat, same dials |
|---|---|---|
| Pink Teaming: The Practice of Reading | Seat (640.21, 375.93), height **0.8222** against 0.60. The Ho cites this as a free town with no lower clear seat in reach. | (668.46, 391.46), **34 px** from home, height **0.5877**. All eight buildings survive, reach clearance **15.76 px**, nearest final lead **128.41 px**. The search had spent all 160 evaluations. |
| Judgment at Scale | Seat (436.01, 171.60), **56 px** from home. Its borough group draws 25 buildings and reports one summit cut. | (420.85, 190.90), **36 px** from home, height **0.4984**. Same two writings, 30 final buildings, reach clearance **15.18 px**, nearest final lead **76.30 px**. The search had spent only four exact evaluations. |

Real seed 12345, neutral, isolates the premature rejection. At (561.793880, 378.580336), 22 px from Judgment at Scale's home, the carried home shape flags **4** buildings, the deformed shape flags **1**, and the dry, deformed shape flags **0**. The chosen seat is 36 px away and requires summit trimming. The alternate avoids that cut. Borough lanes then leave 43 final buildings versus 44 at the chosen seat, so avoiding a summit cut does not predict the final house count.

Honor the lower, clear seat when one is available on these plates. Preserve bounded work and distinguish an exhausted search from a demonstrated geographic conflict. These two named settlements can change position without moving peaks, changing the 60 px limit or revising borough membership.

### F2 · The island fallback exceeds the farthest-move dial

**Implementation defect · Moderate · Confirmed · Must fix.** `src/cartographer.js:1763–1769,1798–1812`. The regular search enforces distance from home. The one-house search receives the island and summit but neither the home nor the move limit.

Four-member model, seed 1, neutral. Set town spacing to 0 to isolate summit movement. With clearance 0 and ceiling 1, the essay sits at **(257.526, 34.141)**. Enable the candidate clearance and ceiling and set the farthest summit move to **0**. The seat becomes **(275.895, 36.316)**, a move of **18.498 px**. A 5 px limit produces the same result. Three-member model seed 7 under craft also moves at zero. The committed zero-move test at `tests/summits.seeds.test.js:142` uses the real catalog, which has no island.

Apply the limit to every returned island seat. If no in-budget seat supports the proposed house, surface that conflict. Andrew's proposed relaxation concerns summit clearance.

### F3 · The island silently ignores its height ceiling even when a lower seat fits

**Implementation defect · Moderate · Confirmed · Must fix.** `src/cartographer.js:1725–1733,1748,2070`. An island can return immediately on building clearance alone. The remaining island search treats every candidate as under the ceiling, and the readout excludes every island from over-ceiling reporting.

Four-member model, seed 12345, neutral, clearance **1 px**, ceiling **0.40**, remaining controls at candidate settings. The essay stays at **(396.996, 41.232)**, height **0.6501**, with no exception. On the identical field the seat **(415.658, 48.388)** is **19.99 px** away and has height **0.2193**. In an isolated probe the ordinary island test at these same dials accepted that seat with one dry building, full requested clearance and more than 208 px to the closest other seat.

Evaluate the ceiling on islands, report genuine conflicts, and demonstrate this reachable lower seat. A blanket island exemption would require a separate owner ruling.

### F4 · The full island waiver can put the house in the sea

**Implementation defect · Major · Confirmed · Must fix.** `src/cartographer.js:1585,1612,1771,1825–1829`. When its placement search fails, `moveDry` returns the block it began with. The caller treats that block as a successful recovery even when it fails the dry-footprint check. Restricting recovery to the home island makes this reachable with the tester sliders.

Four-member model, seed 12345, neutral. Set island scale to **0.05** and building size to **1.4**. The essay receives a summit waiver. Its one final building is centered on its own island at (369.891, 32.477), but **7 footprint samples lie at or below the drawn coastline** and 25 fail the project's padded dry test. At the opening revision the corresponding building stayed dry by ending 79.91 px from the island center, outside the island's 16.13 px reach. The proposed revision trades that earlier failure for a wet building. The committed waiver test checks distance to the island center only.

Validate the returned footprint under the waiver. If the required building cannot fit dry on that island, identify the conflicting plate and ask Andrew how it should be represented. Waiving summit clearance alone cannot authorize drawing in water. Feasibility of a different footprint on this small island is open.

### F5 · The tester reports buildings threatened by the summit rule as houses actually removed

**Implementation defect and evidence gap · Moderate · Confirmed · Must fix.** `src/cartographer.js:1544–1551,2065–2068` and `src/cartography-page.js:348–355`. The readout counts intersections on an intermediate shape. Final placement can relocate a landmark, displace another house, or partition buildings into boroughs. Under a full waiver, squaring a clearance of negative infinity also makes the waived summit count against every building.

- **Fixed capital, real seed 1 under craft.** The reported “14 houses” comprises 13 houses and one **retained landmark** in the intersection test. With identical city rows and shore, turning summit placement on changes the final capital group from 24 buildings to 12. It still has three landmarks. The final drawing, preliminary count and tester wording describe different quantities.
- **Four-member model, seed 12345, neutral, island scale 0.05, default building size.** The waiver reports “1 house not built.” With summit rules on or off, the single building is drawn at the same center (373.891, 32.477). The signed comparison in the placement predicate allows the waived summit. The squared comparison in the counting predicate counts it.

Report the quantity actually measured and distinguish relocation from removal. Recompute the Ho's 167-house total and 111-house capital subtotal if the labeling stays “houses not built.” The directly counted before/after band totals below are independent of this defect.

### F6 · The preserved spacing test misses the historical pair as two independent towns

**Evidence gap · Moderate · Confirmed · Must fix.** `tests/summits.seeds.test.js:180–190` tests the current catalog. `tests/hydrology.seeds.test.js:1083–1089` keeps the bed-stretch case on unseated peaks. Ho step 3 separately calls for the historical **spacing** witness on seated peaks. Both tests can pass if the former 25 px spacing failure returns on its original terrain.

I reproduced all three states at seed **2226560**, neutral, keeping the landed pair gap. With `historicalIndexer(real)` and `BEFORE_SUMMITS`, The Empty Container and Walking Without Google Maps are separate leads **25.32 px** apart. With the same historical terrain and candidate settings, they remain separate and stand **79.61 px** apart. With the current catalog, Walking Without Google Maps belongs to Your Machines Are Not Strangers. The named writings stand **99.74 px** apart at the old dials and **131.37 px** at the new ones. The closest current leads are **33.67 px** apart.

Keep an executable witness that preserves the original two-lead condition and proves spacing on its repaired historical plate, alongside the existing current-catalog and bed-stretch checks. Current behavior already satisfies this witness.

## Verified output and remaining decisions

| Plate | Buildings before → after, hamlet / village / town / city | Closest drawn footprint to any summit, before → after | Cloister |
|---|---|---|---|
| Real 7, craft | 17/40/20/199 → 17/42/20/112 | 5.7 → 17.1 px | Crowded → clear |
| Four-member 1, neutral | 18/38/20/199 → 18/38/20/161 | 0.2 → 11.9 px | Crowded → clear |
| Four-member 314, craft | 25/30/21/180 → 24/34/21/118 | 0.5 → 8.4 px | Crowded → clear |
| Four-member 5150, craft | 17/32/20/156 → 17/29/20/131 | 1.6 → 10.7 px | Crowded → clear |

The closest final building on each modelled plate in this table belongs to the island essay. The footprint column measures the rotated rectangle. The 15 px placement rule measures the more conservative circumscribed radius plus cream clearing.

- **Density and landmarks.** On the original 32 real/four-member plates, I counted **655/998/546/6664 = 8863** buildings. Candidate values of 15 px clearance, 0.60 ceiling, 60 px move, 1 city row per side and 1.4 density yield **626/966/493/4998 = 7083**, a 20.1% reduction. The bands retain **216/165/32/144** settlements. The counts average 2.9, 5.9, 15.4 and 34.7 buildings respectively. On the opening revision at density 0.5 alone, the counts are **357/816/482/5840**, with 242 near-summit approaches. The Ho's density-only figures of 356 hamlet buildings, 5862 city buildings and 244 approaches reproduce with the **three-member** model. Label that comparison or use the four-member counts. It supports the same decision to thin city rows.
- **D1 · Island treatment.** Requirement conflict, moderate, confirmed on the sampled plates, owner decision needed. On the 16 four-member model plates the proposed house stays dry on its home island, 5.97–10.27 px from its summit by the rule measure. The glow is clear on all 16. The faint outer halo overlaps on both views of seeds 7, 42 and 314. Eight of the 16 three-member model plates overlap the halo. The sampled dry-footprint search found no 15 px seat on these islands. Its finite sample is evidence about these plates, not a mathematical maximum. Andrew decides whether to accept the one-house treatment, the lesser clearance and the halo overlap at the landing values. F2–F4 concern independently observable behavior at other supported dial positions.
- **Capital and visual landing.** The capital kept its fixed shore and landmark. Its summit pruning is visible. Use corrected removal counts for Andrew's decision about the tradeoff. I compared both supplied 1557 × 965 before/after PNG pairs at matched scale. On real 7 the houses spread away from the Satori/Glassroom and Kanyō areas. On model 1 the terracotta landmark and house rows move clear of the Pink Teaming mark. Andrew retains the visual landing and final acceptance. [Matched samples](../../../design/samples/ho-08.45/plates.html)

## Verification record

macOS, Node v25.2.1, Vitest 4.1.8. Full gate run against the exact detached endpoint using its private dependencies. Logs and disposable probes for this run are under `/private/tmp/shoshin-0845-review.PzFPfx`. The procedures and measurements above preserve the witnesses after scratch cleanup.

| Command or procedure | Result | Log in scratch |
|---|---|---|
| `npm run validate` | Exit 0. All 62 works valid. | `gate0.log` |
| `npm run lint` and `npm run typecheck` | Both exit 0. | `gate1.log`, `gate2.log` |
| `npm test` | Exit 0. 37 files, 1255 tests. Coverage 95.76% statements, 91.72% branches, 96.82% functions, 96.60% lines. | `gate3.log` |
| `node scripts/measure-settlements.mjs --detail`, `--members 3`, `--island`, and `--island --members 3` | Exit 0. Eight seeds × neutral/craft × real/four-member, plus the three-member projection. Zero crowded cloisters at candidate settings. The real/three-member run counted 7109 buildings. | `after.log`, `three.log`, `islands.log`, `islands3.log` |
| Opening-revision comparison | Exported the opening commit and ran the endpoint measurement script against it, omitting its two unavailable, unused imports for historical overrides and beacon radii. Four crowded cloisters at the original dials. | `base.log`, `density.log`, `density3.log` |
| Four-member water and borough checks | Ran the endpoint's unmodified `proveSeats` and `proveTowns` assertion bodies in a scratch suite against the endpoint modules. All 16 cases passed, supplementing the committed real/three-member suite. Covered shore, Medium's ring before spacing, bank access, dry building footprints, borough membership and spacing displacement. | `railproof.log` |
| Tester and pictures | Ran the real cartography page entry for six states at each endpoint with local catalog bytes, reduced motion and in-memory DOM, storage and URL adapters. It emitted SVG and the four crowded → clear readouts. Inspected the supplied PNGs directly. Independent browser recapture was unavailable because macOS denied the headless browser's Mach port and the in-app browser host was unavailable. Fresh browser interaction and animation were unverified. | `pagebase.log`, `pageafter.log`, `browser.log` |
| Counterexamples | Tested final production outputs, used instrumented Git exports to trace search candidates and kept the detached source unchanged. F1 alternatives were selected individually and verified through final emission. | `fortytwo.log`, `counts.log`, `dials.log`, `height.log`, `smallafter.log`, `smallbase.log`, `historical.log` |

The ten historical layout hashes and the three existing farthest-move regression cases passed. The diff leaves the catalog data, peak-layout algorithm, monastery construction and road-routing rules intact. Road endpoints can follow a moved settlement. The review did not assess external publication or performance across devices.

**Workflow: awaiting fixes.** F1–F6 are open. D1 and visual landing belong to Andrew. The coordinator can route the findings and preserve the remaining pass for the pinned repairs and their direct consequences. [Pass 1 handoff](pass-1-handoff.md)
