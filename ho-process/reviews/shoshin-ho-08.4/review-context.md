# Review context — shoshin-no-sono ho-08.4

Prepared by the coordinator (the builder's session), 2026-12-07.

## Identity and scope

- Project and repository location: shoshin-no-sono, `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono`, branch `labs`
- Mode: ho review
- Review cycle ID: shoshin-ho-08.4
- Cumulative pass number and normal ceiling: 1 of 2
- Owner budget exception, if any: none
- Current reviewed commit: `cd28a00f4cce6fef18798fec284bae1bc4a29146`
- Ho ID and opening revision: ho-08.4; `9cd87119a391ec35859e5a78b778b8d25cd3ed96` is the commit before the build
- Previous reviewed endpoint and repair range: none (first pass)
- In-scope deliverables: `src/ranges.js` (`seatBeside`, the `pairGap` option); `src/cartographer.js` (`seatPairs` and its call in `computeField`, `field.pairs`, `MONASTERIES`, `computeSettlements` and the monastery seating at its end, `SITE_KEYS`); `src/indexer.js` (`twins`, `companions`); `src/settlement-map.js` (`MONASTERY_PINK`, `monasteryInkColor`); `src/settlements.js` and `src/landed.js` (the new dials); `src/cartography-page.js` and `cartography.html` (the tester's section, readout, drawing, label obstacle, relief towns); `tests/pair-monastery.seeds.test.js` (new); the changes to `tests/hydrology.seeds.test.js` and `tests/archipelago.seeds.test.js`.
- Exclusions and reasons: `works.json` (not edited here); visual taste and the by-feel landing (the practitioner's); browser behaviour (no servers or browsers); the town-on-summit problem and the number of buildings (ruled to ho-08.45, not built); bridges, the lake's name, range colours, the emergence order (later hos). `.keisaku.json` and `design/samples/` are not part of the ho.
- Report and cycle-record destinations: `ho-process/reviews/shoshin-ho-08.4/` inside the repository, by the owner's standing designation (as for ho-08.3)
- Commit authorization: none for the reviewer

## Roles and handoffs

- Active role of the recipient: reviewer
- Coordinator and ledger owner: the builder's session (Claude Code, main conversation)
- Builder: that same session, which made `9cd87119a391ec35859e5a78b778b8d25cd3ed96..cd28a00f4cce6fef18798fec284bae1bc4a29146`. Reviewer: a fresh agent context started by the coordinator; it shares none of the builder's deliberations. The reviewer is of the builder's model family — disclose this limit in the report.
- Governing instructions: ho-system commit `a683e7f`, `skills/ho-antagonist-review/` (15 tracked files, no uncommitted change, checked 2026-12-07)
- Accessible pinned package: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/ho-system/skills/ho-antagonist-review/`
- Handoff mode: authorized agent dispatch; the launch message is the pass-0 pointer
- Existing authorization: the owner ruled "Antagonist review: yes" for this ho (2026-12-07) and the standing rule of 2026-12-04: a ho is reviewed, repaired inside the ho, and then closed. Repairs are made by the builder in the main checkout on `labs`, committed; no push without the owner's word.

## Requirements and decisions

- Ho specification and acceptance criteria: `ho-process/hos/ho-08.4-the-pair-and-the-monastery.md` — its rulings ("Ruled before", "Ruled when the ho opened", "Ruled at the first look", "The landing"), its Done means, and its Surfacings, which record every known departure.
- Project instructions: `AGENTS.md` (component boundaries: the Indexer alone knows the catalog's shape; the Cartographer is pure; no build step).
- Standing constraints (owner): nothing tuned to one seed; proofs over seeds 12345, 7, 2026, 1, 42, 99, 314, 5150, on the real catalog and `tests/fixtures/modelled-catalog.js`, under a filter, at the landed dials through `src/landed.js`; every new visual constant on a tester dial; a dial changes only what it names, proven by a test; closed hos (08.1, 08.2, 08.3) are not edited, and anything that changes their behaviour is a recorded surfacing.
- Owner rulings that bind the review (2026-12-06/07): move one peak, as light as possible, no mark, no injected saddle; the rule read from the Indexer; `MONASTERIES` a named convention; the monastery high, pink, a hamlet, no name, never merged, the three essays keep their own towns; it follows its mountain; companions (`companion_to` between two rangeless peaks) seated as twins are; Audiobook-QC stays beside M4Bookmaker; landed dials 0.65 / 0.92 / 0.1 / 0.95; the widened river proof (Surfacing 2) "leave it until I complain" — an accepted limitation, not a ruling that it is correct; the monastery appearing after the geography and before the towns is what the owner asked for.
- Accepted limitations and evidence boundaries: Surfacings 1, 3, 4, 5, 6, 9, 10, 11, 12 of the ho. Whether each is honestly described and whether the code does what the Surfacing says IS in scope.

## Verification

- Commands, from the repository root: `npm run lint`, `npm run typecheck`, `npm test` (about 70 s; coverage floor 90%), `npm run validate`.
- Permitted: read-only node probes written to a scratch directory outside the repository; no servers, no browsers, no network, no git writes.
- Reviewer independence: fresh context; same model family as the builder (disclosed).

## Cycle state

- Status: ready
- Passes remaining: 2 of 2

## Ledger

| Pass | Endpoint | Instructions | Report | Assessment |
|---|---|---|---|---|
| 1 | `cd28a00` | ho-system `a683e7f` | `pass-1-report.md` | Return (F1–F6) |
| 2 | `96374bd` | ho-system `a683e7f` | `pass-2-report.md` | Return (N1 new; F2 decision open; F5, F6 partly) |

- **Owner budget exception (2026-12-07, in the builder's session, the owner's words): "Allow a third."** Scope: this cycle only. The third pass is the new ceiling; after its report the cycle stops.
- **Owner ruling on F2 (same message):** "The monastery doesn't need its own name. Isn't it the summit name anyway? … if there's just one in your fix is fine. We really are gonna have to handle the labels later on in any case and the cramping … should be handled in the next ho." Read by the builder as: one name, the summit's; move the monastery out from under it (the builder's proposed fix); wider label work and town crowding are later hos.
- Builder responses: `pass-1-builder-response.md`, `pass-2-builder-response.md`. The pass-3 endpoint is the commit that adds this ledger.
| 3 | `9f42eaa` | ho-system `a683e7f` | `pass-3-report.md` | Incomplete (N2 decision; N3 record) |

- **Owner instruction (2026-12-07, after pass 3 was dispatched):** "you should be running antagonists in a worktree controlled by hc, not in some hidden ass way." Passes 1–3 were same-family subagents in the main checkout; they stand as recorded. A further review, by an independent reviewer in a worktree under hc, is run on the owner's instruction. Its endpoint is the commit that adds this entry.
- Builder repairs after pass 3 (unreviewed): N2 — the name box is asked for without the halo; N3 — the monastery proofs use the tester's options.
| 4 | `01abd2e` | ho-system `a683e7f` | `pass-4-report.md` | Return (N4, F2 must fix; N3 owner's look; F6, N5) — Codex, hc `t12r`, worktree `../shoshin-no-sono-review-08.4`; dispatch `shoshin-ho-08.4/pass-4/2026-12-07`, handoff `pass-3-handoff.md`, completed |

- Cycle status: stopped. Zero passes remain. Builder response: `pass-4-builder-response.md` (repairs unreviewed). Owner acceptance: not yet given.
