# Builder response — shoshin-ho-08.56-58, pass 1

- **From:** the ho-08.58 builder, Claude Opus 5.5, hc t187, for the coordinator (hc t162).
- **Answers:** `pass-1-report.md` under the rulings in `pass-1-builder-response-handoff.md`.
- **Repair endpoint:** the docs commit that adds this file. The code is in `a0b846c` and `4961eac`, on labs after `de64a9d`.
- **Hooks:** `a0b846c` and `4961eac` each passed the pre-commit hook: eslint, tsc, and Vitest with the coverage thresholds; validate skipped, since `works.json` did not change. The docs commit touches Markdown only, so the hook skips its checks.
- **Evidence:** `ho-process/pre-work/ho-08.58/repair-1-log.txt` (gitignored) holds the witnesses through the real page at 1280 × 800, against the checkout. `ho-process/pre-work/ho-08.58/repair-1-before/repair-1-log.txt` holds the same script against an export of `49ccea2`, served on its own port. The script is `repair-1.mjs` beside them, and the screenshots are `repair-*.png`. In a scratch copy without coverage the whole suite passed: 50 files, 1,963 tests passed, 22 skipped.

## Finding to change

| Finding | Change | Commit | Before (49ccea2) | After |
|---|---|---|---|---|
| F01 | `rangeOf` answers the family's `links`. "Part of" ends its leader on the family's link. Integration tests: every Constructive Interference member's card links `https://interference.sageframe.net` (`tests/card.test.js`); the import fixture's card keeps both companion routes (`tests/portfolio-classification.test.js`). | `4961eac` | Impedance: "Part of Constructive Interference range", no link | Impedance: "Part of Constructive Interference interference.sageframe.net", href `https://interference.sageframe.net/` |
| F02 | The highest-importance guess is removed. Summit = `peak_id`, else `RULED_SUMMITS` (Sageframe only, Ruling 3), else none. A family with neither reads "range" with no summit claim. Tests: peers have a null summit; no card says "this is its summit" unless the catalog or the ruling names it. | `4961eac` | CI: "this is its summit"; Blueprint: "range around atmarcus.net" | CI: "… interference.sageframe.net"; Blueprint: "Endeavors range"; Keisaku: "Sageframe range" (button to Sageframe) |
| F03 | `#plate-floor` holds the corpus-floor marker, and `plate.floor(s)` scales the caption but not the line. `lakeNameAt(field, t, s)` keeps the resting fit, scaled. The page swaps the floor with the names and elevations. Tests: the floor at 0.5; the seed-99 lake at 0.5 is the resting fit halved. | `a0b846c` (plate), `4961eac` (page) | On-screen px, rest → 2×: caption 6.54 → 13.09; seed 99 lake 4.35 → 6.2 | Seeds 42 and 99, rest · 2× · return: label 9.09 · 9.09 · 9.09; caption 6.54 · 6.54 · 6.54; lake (99) 4.35 · 4.34 · 4.35; elevation 6.2 · 6.2 · 6.2 |
| F04 | Openers are kept per card (a `Map`); a card opened from a card inherits the first card's column opener. The filters redraw only when the chips or the search change, and an "i" keeps focus by `aria-describedby`. | `4961eac` | Pālana, close, Shodō, Back, Back, close → focus on Shodō's road. An "i" focused mid-opening (seed 314) → focus lost, note `none` at rest | → focus on Pālana's road. The "i" keeps focus, note `block`, through rest |
| F05 | `indexHtml` keeps every door section with "None here match." beneath "No works match.". Tests: an empty search keeps all five sections and every jump's target. | `4961eac` | "zzzq": 0 sections; See all → nothing to reach | 5 sections; Software, Writing, Endeavors and the folded Method headings come into view (the short index cannot scroll them to the search's foot) |
| F06 | `listedCount(indexer, state)`: the works the listing admits under the URL's state is the count's whole. Tests: the review's URL; each single status, part ≤ whole. | `4961eac` | "79 of 75 · Show all" | "79 of 79 · Show all"; plain page "75 works, 67 on the map" |
| F07 | `tests/fixtures/unwrap-plate.mjs`, shared by `tests/plate.test.js` and `tests/fixtures/trace-tester-opening.mjs`, removes the wrappers and inner groups as elements of their shape and `data-work` only from opening tags. Witness: `Shodō data-work="proof"` survives. Raw hashes kept. | `a0b846c` | `<text>Shodō data-work="proof"</text>` normalised equal to `<text>Shodō</text>` | Distinct; 16 identities and 3 traces match |
| F08 | Ruled, no code. One sentence added to ho-08.58 Decision 2. | the docs commit that adds this file | — | — |
| F09 | Gate `hasLayerKeys(search)` / `layersInURL()` by the exact keys `iso`, `hachure`, `render`; the tester asks the Gate. Tests in `tests/gate.test.js`. | `a0b846c` | tester `?render-mode=x` boots without hachure | boots with `hachure=1`; `?iso=1` unchanged |
| F10 | `eslint.config.mjs` ignores `ho-process/pre-work/**`. | `a0b846c` | `eslint .` failed on the capture scripts | `eslint .` passes with them in place |

## Notes for pass 2

- F02 is the coordinator's interim rule. Where a family has both a named summit and a link of its own, the link takes the row's end and "range around …" is not shown; no family in the catalog has both today. Andrew's ruling on peer families may change the row.
- The F05 headings come into view but cannot reach the search's foot, because an index of empty sections is shorter than the column.
- The Reflects of ho-08.56, 08.57 and 08.58 each gain a "Review repairs, pass 1" paragraph, and ho-08.58 Decision 2 gains the F08 sentence. No status was flipped.
