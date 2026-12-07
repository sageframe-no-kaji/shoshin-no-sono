# Builder response to pass 2 — shoshin-ho-08.4

2026-12-07. Pass 2 was the cycle's ceiling: Return. These repairs were made after it, inside ho-08.4, and have NOT been independently reviewed. Acceptance is the owner's.

| Finding | Disposition | Change | Witness |
|---|---|---|---|
| N1 | Repaired, unreviewed | `seatPairs`: edges are taken in the Indexer's order again (twins, then companions, each in id order); a senior that is itself to be moved is seated first (`chosen`, the recursive `seat`). | A probe compared every peak's seat with `cd28a00` on 96 plates (48 seeds, both catalogs, landed dials): identical on all. The probe is not in the suite; the seed proofs pass. |
| F5 | Repaired, unreviewed | The same change: a peak is moved before anything is seated beside it, equals included; an edge is reported `seated` only when its junior was seated by an edge to that same senior. | `tests/pair-monastery.seeds.test.js`: "a chain of equals holds too", which also checks every `seated` edge's two summits are the gap apart. |
| F6 | Resolved by N1's repair | With the landed seats restored, Surfacing 12 is true again: on seed 2226560 the two towns stand 25.3 px apart. | Recomputed 2026-12-07. |
| F2 | Open — the owner's decision | Recorded in the ho: Question 5's "clear of the summit's label" is given up as built; Pink Teaming's name crosses a monastery building on about 26 of 48 plates (the reviewer's count). | — |

Lint, typecheck and `npm test` pass (928 tests).
