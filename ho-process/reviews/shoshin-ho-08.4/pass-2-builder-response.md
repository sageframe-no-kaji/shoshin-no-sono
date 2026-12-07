# Builder response to pass 2 — shoshin-ho-08.4

2026-12-07. Pass 2 was the cycle's ceiling: Return. These repairs were made after it, inside ho-08.4, and have NOT been independently reviewed. Acceptance is the owner's.

| Finding | Disposition | Change | Witness |
|---|---|---|---|
| N1 | Repaired, unreviewed | `seatPairs`: edges are taken in the Indexer's order again (twins, then companions, each in id order); a senior that is itself to be moved is seated first (`chosen`, the recursive `seat`). | A probe compared every peak's seat with `cd28a00` on 96 plates (48 seeds, both catalogs, landed dials): identical on all. The probe is not in the suite; the seed proofs pass. |
| F5 | Repaired, unreviewed | The same change: a peak is moved before anything is seated beside it, equals included; an edge is reported `seated` only when its junior was seated by an edge to that same senior. | `tests/pair-monastery.seeds.test.js`: "a chain of equals holds too", which also checks every `seated` edge's two summits are the gap apart. |
| F6 | Resolved by N1's repair | With the landed seats restored, Surfacing 12 is true again: on seed 2226560 the two towns stand 25.3 px apart. | Recomputed 2026-12-07. |
| F2 | Ruled by the owner 2026-12-07, then repaired, unreviewed | The owner: one name, the summit's; the fix that moves the monastery is fine. `src/label-map.js` `peakLabelBox`; `computeSettlements` takes `keepClear` and seats no monastery building in it; the page passes Pink Teaming's name box (`settlementOpts`). Names are placed as before. | `tests/pair-monastery.seeds.test.js`: "the monastery keeps out from under its mountain's name", eight seeds, both catalogs. A headless capture of seed 12345 was looked at. Limit: only the name's first-choice position is kept clear. |

Lint, typecheck and `npm test` pass (944 tests).
