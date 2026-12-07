# Review of shoshin-no-sono ho-08.4 — the pair and the monastery (pass 3, the repairs made after pass 2)

Assessment: Incomplete
Reason: no Must-fix remains. N1 and F5 are repaired and hold under independent reproduction, F6's corrections are true, and F2's ruling is implemented as the owner's quoted words allow. One decision is open and blocks a Pass: the repair to F2 makes the monastery's seat depend on the name's collision box, so the `label glow` dial and the hachure layer switch now move the monastery on about half the plates, against the standing rule that a dial changes only what it names, and nothing records it or puts it to the owner (N2). Beside it, the record does not say that the same repair sets the monastery lower than the landed height on fourteen of the sixteen proof plates (N3).

Cycle: shoshin-ho-08.4; ho review; cumulative pass 3; ceiling 3 by the owner's recorded exception ("Allow a third", ledger in `review-context.md`); no pass remains — the cycle stops with this report
Reviewed state: `9f42eaa0a5e587a65c9cdf91acad9feda26b7460` (HEAD of `labs`; the working tree carries only the pre-existing `.keisaku.json` change and untracked `design/samples/`, before and after the runs)
Governing instructions: ho-system commit `a683e7f`, `skills/ho-antagonist-review/` (SKILL.md, references/standards.md, ho-review.md, cycle.md, report-template.md)
Original scope: `9cd8711..9f42eaa`
This pass: the repair range `96374bd..9f42eaa` (`src/cartographer.js` `seatPairs` and the `keepClear` option of `computeSettlements`; `src/label-map.js` `peakLabelBox`, `peakLabelSize`; `src/cartography-page.js` `settlementOpts`; `tests/pair-monastery.seeds.test.js`; the ho document), the items pass 2 left open (N1, F2, F5, F6), and their direct consequences
Requirements and owner decisions: `ho-process/hos/ho-08.4-the-pair-and-the-monastery.md` as at 9f42eaa; `review-context.md` with its ledger (the budget exception and the F2 ruling); `pass-2-report.md`, `pass-2-builder-response.md`; `pass-1-report.md` and its response; `AGENTS.md`
Independence: fresh reviewer context; it wrote neither earlier report and shares none of the builder's deliberations. The reviewer is of the same model family as the builder (Claude), so a blind spot the two share would not be caught here.

## Findings

### N2 — The repair to F2 lets the label dials and the hachure layer switch move the monastery; nothing records it and no test holds it

- Requirement conflict (the standing rule against a consequence of the ruled fix); Minor; confirmed by reproduction; Decision needed
- Location: 9f42eaa, `src/cartography-page.js` `settlementOpts` (lines 378–387), which builds the box from `nameLayerOpts()`; `src/label-map.js` `peakLabelSize` (lines 308–317), where the box grows by `3 × labelGlow` on every side when the hachure layer is on; `src/cartographer.js`, the `underName` test in `computeSettlements`
- Requirement: the owner's standing constraint in `review-context.md` — "a dial changes only what it names, proven by a test". Pass 1's F2 was this rule broken the other way (the monastery's dials moved names), and the builder then removed the obstacle by citing it.
- Trigger and reachability: the tester, writing layer on, any plate. The monastery's buildings keep out of the name's collision box, and that box is a function of `peak label size`, `importance scale`, `label glow` and whether the hachure layer is shown.
- Expected and actual: expected, by the standing rule, that those controls change labels only. Actual, landed dials, both catalogs:
  - switching the hachure layer off moves the monastery's seat on 67 of 128 plates (32 seeds, no filter and under `craft`);
  - `label glow` from 0.5 to 1 moves it on 52 of 96 unfiltered plates;
  - `peak label size` × 1.4 moves it on 5 of 96.
- Evidence: reproduced (probes F2 and F2b). The towns are unchanged by the box on all 256 plates probed, and the names are unchanged (see F2), so the monastery is the only thing these controls newly move.
- Strongest reading in the builder's favour: the owner approved a fix that moves the monastery out from under the name, and any such fix must follow the name's size. That covers `peak label size` and `importance scale`. It does not obviously cover the halo padding, which is what makes `label glow` and the layer switch move buildings. The quoted ruling does not mention the standing rule, and by the standards an amendment names what it supersedes.
- Consequence and scope: a reader who switches hachures off sees the pink buildings stand somewhere else on about half the plates. The tester boots with hachures on; the state memory records the v1.0 ship default as iso-only, so the shipped plate would carry the other seat. No rule of the ho's Done-means is broken by either seat.
- Owner decision: accept the dependence as part of the fix (Surfacing 13 then says which controls move the monastery), or require the kept-clear box to be independent of the halo and the layer switch. Not prescribing a mechanism; whether a box free of the halo still clears the drawn glow is unverified.
- Behavior change: none if accepted
- Follow-up origin: introduced by the repair to F2

### N3 — With the name's box the monastery stands lower than the landed height on most plates; the ho does not say so, and the suite's main monastery proof runs on a seat the tester does not draw

- Documentation with an evidence gap; Moderate; confirmed by reproduction; Should fix (the record), and the owner's to look at
- Location: 9f42eaa, ho document, "After pass 2" and Surfacing 13; `pass-2-builder-response.md`, row F2; `tests/pair-monastery.seeds.test.js`, the describe "the monastery, proven across seeds" (calls `computeSettlements` with `OPTS`, no box) and the new describe "the monastery keeps out from under its mountain's name"
- Requirement: "The landing" — `monastery height` landed by feel at 0.92; Question 5 as ruled, "HIGH on the mountain"; Done-means, "the monastery stands on Pink Teaming's slope … on dry ground, with no building in water or river ink, and the settlement gap from every other town. A test asserts it"; the standing constraint that proofs run on the plate as the tester draws it.
- Expected and actual: the ho records the fix as "no building in the box, the monastery not crowded, no town moved". What the box also does, landed dials, hachures on (probe F2b):
  - on the sixteen proof plates (eight seeds, both catalogs, no filter) the monastery's seat changes on fifteen and stands lower on fourteen: 0.91–0.92 of the summit's height without the box, 0.76–0.87 with it on those fourteen (real seed 12345: 0.76, 24 px from the summit; model seed 42: 0.81, 37 px). Only the real catalog's seeds 2026 and 42 keep the landed height.
  - over 192 plates (48 seeds, both catalogs, no filter and `craft`): mean height 0.90 → 0.83; under 0.7 on 4 → 25 plates; more than 20 px from the summit on 21 → 68; south of the summit on 90 → 171.
  - crowded on 3 → 7 of 192. Four plates are crowded only because of the box, none of them among the thirty-two proven: real `craft` 41, model 3, model `craft` 43 and 47. On each the crowded seat has a building inside a town building's clearings and a building in the name's box, where without the box a clean seat was found. On model `craft` 43 no town stands on the summit, which is the one condition the suite's crowded allowance admits.
- The evidence gap: the proof of dry ground, river ink, the gap from the towns and "on its own mountain" seats the monastery without the box, so on fifteen of sixteen unfiltered proof plates it certifies a seat the tester does not draw. Surfacing 13 says this honestly ("the seed proofs … do not pass the box; one proof passes it explicitly"). The one proof that passes the box checks the box, `crowded`, a height floor of 0.49 and that no town moved; its title says "still high and clear", which 0.49 does not establish.
- Equivalent evidence taken in this pass: a scratch copy of the suite's monastery proof with the box passed as the page passes it, run by vitest against the repository's `src`: 24 seeds × 2 catalogs × no filter and `craft`, hachures on and then off — all 48 cases pass both times (dry, off river ink, the gap, on its mountain, the height bounds). Probe F2 found no monastery building within a town building's clearings on any uncrowded plate of 256. By reading, the box only adds a refusal to the seat search; every other test a seat must pass is unchanged. So no defect in the drawn monastery is established. The gap is in what the repository's own suite asserts.
- Consequence and scope: the plate the practitioner landed `monastery height` on is not the plate now drawn. The change is of the kind he approved ("the fix that moves the monastery"); its size is not on record, and whether he has seen it is not on record either (the ho says a capture of seed 12345 "was looked at" and "seen", without saying by whom).
- Corrective outcome: the ho states what the box does to the seat (lower on fourteen of sixteen proof plates, crowded more often off the proof seeds, a crowded seat may stand under the name), and the owner looks at the tester. Whether the suite's main proof should seat the monastery as the page does is the builder's and owner's call; the harness above is the witness for this endpoint.
- Behavior change: none
- Follow-up origin: introduced by the repair to F2

## Resolved findings

- N1 — resolved. The seats at 9f42eaa equal those at cd28a00. Reproduced with cd28a00 and 96374bd extracted by `git archive` to scratch and the three module trees run side by side at the landed dials: every peak's position identical to cd28a00 on 272 of 272 plates — 68 seeds (the eight proof seeds and sixty of this reviewer's choosing, the three bed-stretch seeds among them) × the real and the modelled catalog (`modelled(real, { members: 4 })`) × no filter and `craft`. `field.pairs` is identical in content and order on all 272. On 24 plates (the eight proof seeds and four more, both catalogs) the whole heightfield, the water and the towns are identical to cd28a00. Against 96374bd the seats differ on 138 of the 272, which is pass 2's N1 seen from the other side. The builder's claim of 96 identical plates holds and understates nothing. Limit: the probe is not in the suite, as the builder response says; nothing in the repository would catch the seats drifting again except the proofs they happen to break.
- F5 — resolved. `seatPairs` chooses for each rangeless junior one edge (the greatest senior; a twin before a companion; then the Indexer's order), seats in the Indexer's order, and seats a senior's own move first by recursion. Reproduced: pass 2's failing fixture (three equals, a twin under a companion) in four arrangements, a chain of four equals with alternating edge types, an equal pair at importance 8 under Pink Teaming, a triangle of equals and a star of five juniors, each on five seeds (40 plates), then 150 plates of random importances and one to seven random edges among the nine rangeless peaks and three others. On every plate: each edge reported `seated` has its two summits exactly the gap apart; every peak that moved is the junior of a `seated` edge and no other peak moved; no junior is seated beside two seniors; each stands beside the greatest of its partners; two builds agree; nothing threw. The same probe run on the 96374bd tree reports the fault (the twin edge `seated` at 439, 510, 488, 810 and 667 px against 46.8), so it can tell the two apart. The recursion cannot loop: an edge is marked before its senior is followed, and seniority is a strict order (importance, then the earlier id), so no cycle of juniors can be built. A peak cannot be moved after another is seated beside it, because a junior's seating first seats its senior's chosen edge. Surfacing 7 is true of the code. One reading-only note: where a junior's seat beside its greatest partner is refused, it is not then tried beside a lesser one and both edges report `no-room`; the typedef's gloss for `no-room` does not cover that case. It did not arise on any plate probed.
- F6 — resolved. On the real catalog's seed 2226560 with the peaks seated, The Empty Container and Walking Without Google Maps are separate settlements 25.32 px apart, so Surfacing 12 and the `PINNED_REAL` comment in `tests/hydrology.seeds.test.js` are true at 9f42eaa. The misnumbered reference reads "Surfacing 13". Surfacing 7 is true (F5). Surfacing 13 is true as far as it goes (F2). Surfacing 1's numbers were confirmed by pass 2 on cd28a00's ground, which is 9f42eaa's ground on all sixteen plates (N1). The test count is 944. The ho's statements about where the monastery now stands are incomplete — N3, a new item of the F2 repair, not the old one.
- F2 — the pass-1 defect and the pass-2 decision are closed; N2 and N3 carry what the repair left.
  - The reading of the ruling is fair. The owner's quoted words — "The monastery doesn't need its own name. Isn't it the summit name anyway? … if there's just one in your fix is fine" — put one name on the mountain and accept the builder's proposed fix; pass 2 had named exactly this alternative ("the monastery keeps clear of the name by some means that does not move names"). Limit: this reviewer has the words as quoted in the ledger, with their elisions, and what "your fix" referred to is the builder's account.
  - `placeNameLayer` is unchanged in behaviour. By reading, `peakLabelSize` is the same arithmetic lifted out. By reproduction, the layer built from the page's inputs gives the same markup under the 9f42eaa and 96374bd `label-map.js` on 256 of 256 plates (32 seeds, both catalogs, two filter states, hachures on and off).
  - `peakLabelBox` agrees with where `placeNameLayer` first sets the name: the same centre, top, width and height as the first candidate `placeLabels` tests. Checked at the edges: an obstacle a millionth of a pixel outside each of the box's four sides leaves the name at its first position, and one a millionth inside sends it to a fallback.
  - The page passes the box the layer will use: the same name, native script, importance and options, and Pink Teaming is not an island work, so no `scale` is missing.
  - The boundary in `AGENTS.md` holds. `src/cartographer.js` imports nothing from `label-map.js`; `computeSettlements` is handed rectangles in `keepClear`; the page builds them. The Cartographer still fetches nothing and touches no URL.
  - The stated limit matches the code and Surfacing 13. Pink Teaming's name is at its first position on 249 of 256 plates, at a fallback on 5 and dropped on 2. At its first position its box holds no monastery building except on the 3 crowded plates of N3. At a fallback its box crosses a building on all 5 (real 100 with and without hachures, real 2718 with hachures, model 64 with and without): the box pushes the monastery south of the summit, which is where the first fallback sets the name. Before the repair the name's box crossed a building on 215 of the same 256 plates.

F1, F3 and F4, which pass 2 found resolved, show no regression: the repair range does not touch `roomAmong`, the dry proof, or `tests/hydrology.seeds.test.js`; the suite passes; and the scratch harness and probe F2 re-took F1 and F3 with the box in force.

## Nonblocking observations

- `ho-process/kamae-6-shoshin-no-sono-state-memory.md` at 9f42eaa still says F2 is an open decision and, under ACTION ITEMS, that ho-08.4 is not landed or reviewed. It is outside the ho's deliverables and is rewritten at the close.
- Carried from pass 2 and unchanged: the crowded allowance's comment in `tests/pair-monastery.seeds.test.js` still cites the real catalog's seed 314, which is not crowded; `monasteriesSvg`'s doc comment still says "clearing, then buildings".
- The coverage run prints a parse error for `scripts/serve.py` (a Python file under the coverage include). It predates this ho and does not affect the exit status.

## Verification

| Revision and environment | Command or procedure | Result and exit | Counts or measured scope | Evidence path |
|---|---|---|---|---|
| 9f42eaa; macOS, node | `npm run lint` | exit 0 | — | scratch `logs/lint.log` |
| same | `npm run typecheck` | exit 0 | — | `logs/typecheck.log` |
| same | `npm run validate` | exit 0 | — | `logs/validate.log` |
| same | `npm test` | exit 0 | 36 files, 944 tests passed; coverage 98.63 / 94.23 / 99.85 / 99.28 | `logs/test.log` |
| 9f42eaa against cd28a00 and 96374bd (`git archive` extracts in scratch) | Probe N1 — every peak's seat and `field.pairs`, plate by plate, each build run twice | identical to cd28a00 on all; deterministic | 68 seeds × 2 catalogs × 2 filter states = 272 plates | `probeN1.mjs`, `logs/probeN1.log` (its `heightfieldDiff` line is void — the probe hashed a key that does not exist; N1b replaces it) |
| 9f42eaa against cd28a00 | Probe N1b — heightfield, water and towns hashed; seed 2226560's two towns | identical on all; 25.32 px | 12 seeds × 2 catalogs | `probeN1b.mjs`, `logs/probeN1b.log` |
| 9f42eaa, then the 96374bd extract | Probe F5 — fixture chains and a fuzz of random edges and importances | 9f42eaa: no violation on 40 + 150 plates. 96374bd: the pass-2 fault on 5 fixture plates and 1 of 60 fuzz plates | as stated | `probeF5.mjs`, `logs/probeF5-9f42eaa.log`, `logs/probeF5-96374bd.log` |
| 9f42eaa, with 96374bd's `label-map.js` | Probe F2 — the name layer rebuilt from the page's inputs under both modules; the monastery with and without the box; the box's edges | F2, N2, N3 | 32 seeds × 2 catalogs × 2 filter states × hachures on and off = 256 plates | `probeF2.mjs`, `logs/probeF2.log` |
| 9f42eaa | Probe F2b — the monastery's height, distance and bearing with and without the box; plates crowded by the box; the label dials | N2, N3 | 48 seeds × 2 catalogs × 2 filter states = 192 plates; dials on 96 | `probeF2b.mjs`, `logs/probeF2b.log` |
| 9f42eaa | Scratch copy of `tests/pair-monastery.seeds.test.js` with the box passed to the main monastery proof and 24 seeds, run by vitest from a scratch root whose `src`, `works.json`, fixtures and `node_modules` link to the repository | 48 passed, exit 0, hachures on; 48 passed, exit 0, hachures off | 24 seeds × 2 catalogs, each no filter and `craft` | `harness/tests/boxed-monastery.test.js`, `logs/harness-hach.log`, `logs/harness-plain.log` |

Scratch directory: `/private/tmp/claude-501/s/596580095120/scratchpad/review-08.4-pass3/` — outside the repository and not durable. No retry was needed. `git status` after the runs showed only the pre-existing `.keisaku.json` and `design/samples/` entries.

What this did not establish: anything in a browser. Where the name's type falls is computed from the layer's own box and width formula, not seen; the drawn glow may reach further or less far than the box. The capture of seed 12345 the builder cites was not opened (`design/samples/` is outside the review). `src/cartography-page.js` is outside the coverage set, so `settlementOpts` is exercised by no test; this pass read it and rebuilt its inputs in node. The intermediate commit d7a9b9c was not run on its own.

## Scope and acceptance coverage

Pass 1's scope map stands. Areas affected by the repairs made after pass 2:

| Requirement, component, or flow | Inspected implementation | Evidence | Remaining gap or exclusion |
|---|---|---|---|
| The dials landed by feel on the plate as built: the seated peaks | `seatPairs` | Probes N1, N1b | none found; no test pins the seats to cd28a00 |
| The pair rule; a peak moved once, before anything is seated beside it; an honest `seated` | `seatPairs` (`chosen`, `seat`, the report loop) | Probe F5 on both trees; the suite's chain tests | the `no-room` gloss, reading only |
| One name on the mountain, the monastery out from under it, names placed as before | `peakLabelBox`, `peakLabelSize`, `placeNameLayer`, `settlementOpts`, `keepClear` | Probe F2; the suite's new proof | first position only, as recorded; N2 |
| The monastery high on its mountain, dry, clear of the towns, as the tester draws it | the seat search with `keepClear` | Probe F2b; the scratch harness | N3 — lower on most plates, and the suite's main proof seats it without the box |
| Each dial changes only what it names | `settlementOpts` → `nameLayerOpts()` | Probes F2, F2b | N2 |
| Component boundaries | imports of `src/cartographer.js`; the page's call | static | none |
| The ho's record | the ho document, Surfacings 7, 12, 13; the `PINNED_REAL` comment | Probes N1b, F5, F2 | N3; the state memory (observation) |

## Finding ledger

| ID | Previous state | Current evidence | Disposition | Owner ruling or next action |
|---|---|---|---|---|
| F1 | Resolved (pass 2) | no regression: suite; Probe F2, 256 plates with the box | Resolved | none |
| F2 | Decision needed | owner ruled 2026-12-07 (ledger); the fix matches the ruling; the name layer identical to 96374bd on 256 plates; the box agrees with the first position | Resolved — its consequences continue as N2 and N3 | none on F2 itself |
| F3 | Resolved (pass 2) | no regression: suite; scratch harness with the box, 96 plates twice | Resolved | none |
| F4 | Resolved (pass 2) | `tests/hydrology.seeds.test.js` untouched in the repair range; suite | Resolved | none |
| F5 | Should fix or record | fixtures and fuzz clean at 9f42eaa; the fault reproduced on 96374bd by the same probe | Resolved | none |
| F6 | Should fix | Surfacings 7, 12, 13 and the test comment true; 25.32 px; 944 tests | Resolved | none |
| N1 | Must fix | seats identical to cd28a00 on 272 plates; ground, water and towns on 24 | Resolved | none |
| N2 | new (introduced by the F2 repair) | hachure switch moves the monastery on 67 of 128 plates, `label glow` on 52 of 96 | Decision needed | owner: accept and record in Surfacing 13, or the box is made independent of the halo and the layer switch |
| N3 | new (introduced by the F2 repair) | lower than the landed height on 14 of 16 proof plates; 4 of 192 plates crowded by the box; the main proof seats without the box | Should fix (record); owner's look | builder records it; owner looks at the tester; builder and owner decide whether the main proof takes the box |

## Closure

Reviewer assessment and unresolved acceptance questions: Incomplete. Nothing established is Must-fix. N2 needs the owner's ruling and by itself prevents a Pass. N3 is a record correction and a look: the monastery now stands at about 0.76–0.87 of the summit's height on most proof plates where the dial was landed at 0.92.
Workflow state and remaining review budget: stopped at the ceiling of three; no pass remains. A correction made after this report is not independently reviewed, and the record must not say the reviewer passed an endpoint it did not examine.
Owner decisions already recorded, if any: those in the review context and the ho (2026-12-06/07); the budget exception and the F2 ruling in the ledger. None on N2 or N3.
Recommended next action and recipient: the coordinator takes N2 and N3 to the owner together, with the tester open on the real catalog's seeds 12345 and 99 (the monastery lowest there) and the hachure layer switched off and on. If he accepts both, what remains is wording in Surfacing 13 and the "After pass 2" note, which he may accept without re-review under cycle.md's close-by-ruling. This report authorizes no repair and no further pass.
Handoff status: awaiting owner. The reviewer was permitted to write this file only, so no separate `pass-3-handoff.md` was written; the closing message to the coordinator carries the assessment and the finding list.

## Handoff

None written — see Handoff status.
