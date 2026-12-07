# Builder response to pass 4 — shoshin-ho-08.4

2026-12-07. Pass 4 (Codex, hc terminal `t12r`, worktree `../shoshin-no-sono-review-08.4` at `01abd2e`) was the cycle's last: Return. These repairs were made after it, inside ho-08.4, and are NOT independently reviewed. Zero passes remain; acceptance is the owner's.

| Finding | Disposition | Change | Witness |
|---|---|---|---|
| N4 | Repaired, unreviewed | `src/beacon-map.js`: `beaconRadii`, used by `beaconSvg` (drawing unchanged). `src/cartography-page.js` `settlementOpts`: the square of the beacon's glow joins `keepClear`. | `tests/pair-monastery.seeds.test.js`, main monastery proof: every corner sample of every building's drawn footprint lies outside the glow, on 32 plates. Capture of real seed 42 looked at. Limit: the glow, not the outer halo. |
| F2 | Repaired, unreviewed | `computeSettlements`: a candidate in `keepClear` is never the fallback; the fallback is the clearest of the towns among all seats tried; none → no monastery. The tester's readout names a mountain left without one. | Same proof (no footprint sample in the name's box, crowded or not); "crowded, it still keeps out…" covers the fallback and the no-ground case. |
| N5 | Repaired, unreviewed | `seatPairs` skips an edge whose two ends are one work. | "a work paired with itself is no pair". The validator is unchanged. |
| N3 | Record corrected; owner's look pending | The ho carries this endpoint's heights: 0.76–0.87 on all sixteen unfiltered proof plates with both clearances. | Recomputed 2026-12-07 with the tester's options. |
| F6 | Record corrected | Surfacings 10 and 13 rewritten. | — |

Lint, typecheck and `npm test` pass (949 tests).
