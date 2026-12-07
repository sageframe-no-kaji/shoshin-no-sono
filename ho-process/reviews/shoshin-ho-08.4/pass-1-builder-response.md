# Builder response to pass 1 — shoshin-ho-08.4

2026-12-07. Repairs made in the main checkout on `labs`, inside ho-08.4, under the owner's standing rule (reviewed, repaired, then closed). The repair endpoint is the commit that adds this file.

| Finding | Disposition | Change | Witness |
|---|---|---|---|
| F1 | Repaired | `computeSettlements`: a candidate seat's buildings are built and measured against every town building as drawn (`roomAmong`, both clearings, the page's building size); the `bodyRadius` measure is gone. `cartography-page.js`: `monasteryClearingsSvg` is painted before `townsSvg`. | `tests/pair-monastery.seeds.test.js`, the monastery proof: per-building distance to every town building on 32 plates. |
| F2 | Repaired by the owner's standing rule (a dial changes only what it names) | The label obstacle is removed; `placeNamesSvg` is as it was before the ho. | No page test exists for the label layer; the claim is by inspection: `monasteries` no longer reaches `placeNamesSvg`. Recorded as Surfacing 13 (a name may cross the monastery). The owner has been told and may overrule. |
| F3 | Repaired | The monastery proof checks every building's full drawn footprint against the drawn coast, standing water with the shoreline stroke, and each river's channel. `tests/landed.test.js` includes `monasteryHeight` and `monasterySize`. | The same proof; `tests/landed.test.js`. |
| F4 | Repaired | `cornerOfAnother` removed from `tests/hydrology.seeds.test.js`; the ho-08.1 bounds proof is as at `9cd8711`. Surfacing 2 rewritten. | `git diff 9cd8711 -- tests/hydrology.seeds.test.js` shows only the `PINNED` / `PINNED_REAL` changes. |
| F5 | Repaired | `seatPairs`: edges sorted greatest senior first (then greatest junior, twin before companion, ids); a junior is moved once; the "anchor is fixed" rule is gone; a pair joined by both edges reports `seated` twice. Surfacing 7 rewritten. | Three fixture tests: two partners, a chain with the lesser twin's id before and after, both edges. |
| F6 | Repaired | Surfacings 1 and 5 carry the numbers at the landed dials and the full list of heights. | Recomputed 2026-12-07: lake site moves on 7 of 16 plates, over 100 px on four. |

Residual limits: nothing was run in a browser for these repairs. With equal-importance chains of three or more the order falls to ids. The lint, typecheck and test suites pass (927 tests).
