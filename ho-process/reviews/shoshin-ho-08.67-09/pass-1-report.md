# Review of Shoshin no Sono Ho 08.67 and Ho 09

**Assessment:** Return. The garden rebuilds on an immediate linked return after it settles, and turning off an active chip leaves the map zoomed.

- Cycle `shoshin-ho-08.67-09`, Ho review, pass 1 of 2. Dispatch `shoshin-ho-08.67-09/pass-1/683b565`. One reviewer pass remains.
- Reviewed endpoint `683b565796bd6cbee59c8f43463dd551e044a708`. Reviewed the changes in `ed804f4..db90e9e` and `98bfee3..683b565` and their integrated behavior in the detached review checkout.
- Governing instructions `skills/ho-antagonist-review` at Ho System `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`. All 15 package files matched the pinned manifest.
- Requirements are the Decisions and Done means in [Ho 08.67](../../hos/ho-08.67-new-map.md) and [Ho 09](../../hos/ho-09-the-chips-and-the-map.md), the review context's owner rulings, and the checkout's project instructions.
- This is a fresh independent GPT-6 Codex session, with no role in design or implementation. The review context records both builders as Claude-family models from the coordinator's own session and the earlier Claude builder's handoff.

## Findings

### F01 — Returning through About can rebuild a finished map

Implementation defect · major · confirmed · must fix.

Ho 08.67 Decision 5 and Done means require the finished plate to be reused when a visitor returns through a link. At `683b565`, [`standMap` and `drawMap`](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review/src/main.js:952) mark the opening as rested immediately but schedule the cache write 2,000 ms later at line 1012. The seed was marked drawn earlier at line 994. A navigation during that window leaves the return with a drawn seed and no cached SVG. The fallback calls the reduced-motion branch of `playOpening`, whose [`rest`](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review/src/opening-player.js:309) composes the whole plate synchronously. A visitor can hit the same window after New map.

Reproduced on Chromium with reduced motion and seed 42. As soon as `html[data-opening=rest]` appears, follow the About link and then the essay's Garden link. Instrumenting the `#map.innerHTML` write showed no cache and a resting-plate write 1,113 ms after the return navigation started. Repeat after the cache is present and the write occurs at 94 ms. The same early cache miss occurred on WebKit under direct page navigation. The comparison is one local run and gives the scale of the delay.

Corrective outcome: a finished plate is available on a same-tab linked return even when the visitor leaves just after it settles. Keep reload and New map behavior.

### F02 — Removing an active chip leaves the map zoomed

Implementation defect · moderate · confirmed · must fix.

Ho 09 Decision 5 says a chip press while zoomed restores the whole map before applying the chip change. At `683b565`, [`toggleChip`](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review/src/main.js:710) clears zoom through `AT_SEARCH` only when the chip opens Search. [`pressChip`](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review/src/filters.js:134) returns false for that transition when an active chip is removed, so the resulting history entry retains zoom and the plate changes at 2×.

Reproduced in Chromium and WebKit with reduced motion. Open `/index.html?seed=42&theme=craft&work=shodo&zoom` and press the active Craft chip. The map drops all 74 pale and 77 hidden marks, but the URL still contains `zoom`, the card remains open, and the terrain keeps `scale(2)`. The same branch covers any other active type or theme chip removed in this state. Letting go of a chip can retain the column's current side while the map returns to whole view.

Corrective outcome: any chip press that changes the filter while zoomed restores the whole map before the recede change, including when the last chip is removed.

## Verification and scope

All independent runs below used `683b565` in the detached review checkout on Linux x86-64, Node v24.23.0.

| Command or procedure | Result and scope |
| --- | --- |
| `npm run validate` | Exit 0, 78 works valid |
| `npm run lint` and `npm run typecheck` | Both exit 0 |
| `npm test` | Exit 0, 58 files and 1,234 tests passed |
| `./node_modules/.bin/vitest run --project proofs tests/opening.trace.test.js` | Exit 0, all three opening traces matched the pinned Linux references |
| Eight-seed plate endpoint probe, using `composePlate` and the catalog at the endpoint | Every emitted tagged connector had two IDs resolving to drawn works. This check did not compare the complete plate identities or assess label placement by eye. |
| Chromium and WebKit, served on loopback, reduced motion, from seed 42 | Verified a filtered deep link with pin and zoom, settled cached restoration with active chip, chip removal, full view entry, New map, same-seed reload, and Craft on a 390px viewport. First attempt at the full-view assertion used an ambiguous selector. The retry addressed the well by ID. |
| Chromium, additional state transitions | Door chip changed the map. Typing in Search preserved the pale, gone and added-name counts. Combining Door and Craft changed them. After New map, Back stripped the previous seed once the popstate handler settled. The second Table visit retained the island DOM, and Reset at the same dials replaced it. |

The implementation review traced seed and history ownership, opening cancellation and held clock, the compass and line, Table reuse, About worker and deferred insertion, module preloads and staged files, per-mark matching and placement, and application to cached/fresh maps, zoom, full view and pin. Neither the working tree nor the builder's browser script was edited. The browser checks did not exhaust every visual treatment or prove smooth normal-motion timing. The builder's browser script is a seed-42 flow check with a new random seed on reseed. A script alone does not establish the required recorded inspection of eight gardens under Craft, Writing and Method.

The full proof tier was excluded from independent execution by the packet. The coordinator's promised endpoint log was unavailable when checked for this pass. Ho 08.67 Reflect reports a green suite at `633d482`, an earlier revision than `db90e9e`. Exact closing-revision proof evidence remains to be reconciled. Andrew's Safari checks in both Ho acceptance criteria remain open in the evidence reviewed. The earlier quoted approval of the compass and seal does not establish the pauses or the turn to the Table, and automated WebKit does not establish the Ho 09 Safari preview check.

## Finding ledger and closure

| ID | Previous state | Current disposition | Action |
| --- | --- | --- | --- |
| F01 | New | Must fix | Builder to verify immediate linked return from a just-finished plate |
| F02 | New | Must fix | Builder to verify both applying and removing chips from a zoomed map |

Return to the coordinator for the authorized repairs and closure evidence. One pass remains for review of the repairs and their consequences. The coordinator owns the ledger and any next dispatch. No owner acceptance is recorded here.

## Handoff

[Pass 1 handoff](pass-1-handoff.md)
