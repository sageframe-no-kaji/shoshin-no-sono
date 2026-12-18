# Builder response · shoshin-ho-09.2 · pass 1

Builder: Claude Opus, in the worktree `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09.2`, branch `ho-09.2-a-reload-draws-a-new-map`. Repairs in `54660bb` ("ho-09.2: repair review pass 1, F01 to F03"). The ho's Reflect records them in the commit after it. Nothing was pushed.

Each finding was reproduced on `93c0d63` before the repair and checked again on `54660bb`. The probe is `/tmp/claude-1000/s/001843985945/scratchpad/ho-09.2/repro.mjs`. It served the worktree from `127.0.0.1:8794` with no cache directives, ran at 1440 × 900, and used reduced motion unless noted. Hashes fold the map's innerHTML as the report does.

## F01: Back restores a superseded garden from the page cache

**Accepted. Repaired in `54660bb`.**

- **Repair.** `src/main.js` listens for `pageshow`. When `persisted` is true, the page is treated as a return, not a reload. `supersededBy` (`src/kept-map.js`) then picks the garden to show. If the visit keeps a different garden and the address names no seed, the page:
  - cancels its own opening and the drawing it had started;
  - asks the Cartographer for the kept seed (`resume`, then `reseed`);
  - draws that garden, at rest if this visit has drawn it before, or with its opening if not.

  `createKeptDrawing().keep` now asks a `wanted` question before it stores anything. A save that finishes after the visit has moved on to another garden therefore stores nothing. A named seed keeps its own garden. The page does not reload itself.
- **Reproduced on `93c0d63`.** Chromium (`channel: 'chromium'`, `--disable-back-forward-cache` left out). Back to the original entry gave `persisted: true` with the stored seed 1513822371, but it showed hash 1656970148, which is garden A.
- **After the repair, three runs in Chromium:**
  - Back and forward both gave `persisted: true`. Both showed the reload's garden (seed 1008633772, hash 72628805, 16,512 elements), set at rest.
  - The `?seed=5` entry, restored after a reload elsewhere, still showed garden 5 (hash −950693057). The tab went on keeping the reload's garden.
  - In this run motion was not reduced. A page was left about 6 s into its opening of 237165553, then a reload elsewhere drew 1635838401. Back restored the old page (`persisted: true`), and it showed 1635838401 at rest. 45 s later the stored seed and the stored drawing's seed were still 1635838401, and the hash was unchanged.
- **WebKit.** Playwright's WebKit here never restored a page from its cache (`persisted: false`, `back_forward` loads). It showed the right garden both before and after the repair.
- **Unit tests.** `supersededBy` is covered in `tests/kept-map.test.js`, and the stale save in `tests/kept-drawing.test.js`.

## F02: Leaving Cartography through About loses the reload's seed

**Accepted. Repaired in `54660bb`.**

- **Repair.** When the address names no seed, the page now keeps the seed it rolls as soon as it chooses it, before anything is drawn. This is `createKeptMap().choose` in `src/main.js`. It marks nothing as drawn, so the garden's first opening is still to come. The island is untouched.
- **Reproduced on `93c0d63`.**

  | Browser | Reload chose | Garden via About showed (at rest) |
  |---|---|---|
  | Chromium | 638372621 | 2106008609 |
  | WebKit | 1070008631 | 767710266 |

- **After the repair.** Garden via About showed the seed the reload chose, drawn rather than set at rest:

  | Browser | Reduced motion | Motion not reduced |
  |---|---|---|
  | Chromium | 680754252 | 727959090 |
  | WebKit | 445250461 | 2106933497 |

  With motion not reduced, the compass was turning one second after the Garden link in both browsers, so the opening plays.
- **Unit tests.** `choose` is covered in `tests/kept-map.test.js`.

## F03: A new roll can equal the previous seed

**Accepted. Repaired in `54660bb`.**

- **Repair.** `seedsFor(kept, reload, roll)` in `src/kept-map.js` replaces `seedsAfter` and `keptFor`. On a reload, if the first roll equals the garden just before, it moves on by one, modulo 0x7fffffff. Later rolls, which "New map" uses, are unchanged.
- **Reproduced on `93c0d63`.**
  - Unit, with stub storage holding 42 and a roll of 42: the reload's seed was 42.
  - Chromium, with the first `Math.random` call from `kept-map` forced to `(previous + 0.5) / 0x7fffffff`: seed 311926644 before and after, the same hash.
- **After the repair.**
  - Unit: the reload's seed was 43.
  - Chromium: 48659712 became 48659713, a different hash.
  - WebKit: 1702001912 became 1702001913, a different hash. A flag confirmed the forced roll was used.
- **Unit tests.** `tests/kept-map.test.js` covers a repeated roll, the wrap at 0x7ffffffe, and a check that the rule applies to the first roll only.

## Regression and proofs

- The builder's Done-means check (`check.mjs`) was run again on `54660bb` and passed every line in Chromium and in WebKit.
- `npm run test:proofs` on `54660bb` passed in 19:29, with exit 0:
  - 69 files; 2,195 tests passed and 4 skipped.
  - Coverage: 97.16% statements, 93.35% branches, 97.8% functions, 97.86% lines.
  - Log: `proofs-54660bb.log` here.
- The ho's Reflect no longer says Decision 3 waits for Andrew. It records his ruling and these repairs.
