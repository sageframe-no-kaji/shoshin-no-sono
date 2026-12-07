# Review of shoshin-no-sono ho-08.4 — the pair and the monastery

Assessment: Return
Reason: on plates the proof passes, the monastery's buildings stand on a town's buildings (real catalog, seed 99, no filter, landed dials), and the proof named "clear of every town" asserts only the distance between seats (F1). The ho's Done-means also names a test for "no building in water or river ink" that the monastery's proof does not make (F3), and the monastery's label obstacle drops other works' names, and on three plates of 48 the mountain's own, which needs the owner's ruling (F2).

Cycle: shoshin-ho-08.4; ho review; cumulative pass 1; normal ceiling 2; 1 pass remains
Reviewed state: code endpoint `cd28a00f4cce6fef18798fec284bae1bc4a29146`; verification ran on HEAD `51bf5d745a1f45c5b19cd0403a019bfcb01ae29a`, which adds only `ho-process/reviews/shoshin-ho-08.4/review-context.md` (`git diff --stat cd28a00..HEAD`: 1 file)
Governing instructions: ho-system commit `a683e7f`, `skills/ho-antagonist-review/` (SKILL.md, references/standards.md, ho-review.md, cycle.md, report-template.md)
Original scope: `9cd8711..cd28a00` — 14 files, 1027 insertions, 36 deletions
This pass: full review of the range
Requirements and owner decisions: `ho-process/hos/ho-08.4-the-pair-and-the-monastery.md` (rulings, Done means, Surfacings 1–13) as committed at cd28a00; `ho-process/reviews/shoshin-ho-08.4/review-context.md`; `AGENTS.md`
Independence: fresh reviewer context with none of the builder's deliberations. The reviewer is of the same model family as the builder (Claude), so a blind spot the two share would not be caught by this pass.

## Findings

### F1 — The monastery's buildings stand on town buildings, and the proof of "clear of every town" measures seats only

- Implementation defect, and a proof that passes while the claim is broken; Moderate; confirmed by reproduction (geometry computed from the blocks as the page draws them — scaled by `townBlockScale` about their centres, turned by their angle; not seen in a browser); Must fix
- Location: cd28a00, `src/cartographer.js` 1662 and 1696–1701 (`townBodies`, `room`); `tests/pair-monastery.seeds.test.js` 276–283; `src/cartography-page.js` 340–355 and 993 (`monasteriesSvg`, drawn after `townsSvg`)
- Requirement: Done-means, "the settlement gap from every other town"; Question 7 as ruled, "never merged"; Surfacing 5, "seated last, on ground already clear of them"; the code's own comment, "the two bodies not touching"; the test's title, "clear of every town".
- Trigger and reachability: the landed dials, no option changed. Clearance is `reach(pt, town seat) − max(boroughGap, town bodyRadius + monastery bodyRadius)`. `bodyRadius` is a root-mean-square radius plus half a block, so a city's outer buildings stand well outside it; and the monastery's body is measured before `deform` and `keepDry`.
- Expected and actual: expected no monastery building touching a town's. Actual, plates not flagged `crowded`:
  - real catalog, seed 99, no filter: one monastery building overlaps a building of Three Hours (a city of 48 blocks, body 59.6 px, seat 114.0 px away).
  - real catalog, seed 12345, no filter: the monastery's clearing (block + `townClear` 1.5 px) lies over a building of the capital, Constructive Interference (seat 109.2 px away).
  - modelled catalog, seed 1, Craft: one monastery building overlaps a building of Judgment at Scale.
  - Over 32 seeds × 2 catalogs × 5 filter states (320 plates): 25 uncrowded plates have a monastery clearing over a town building; 12 more are `crowded`, with up to 8 town buildings under the clearing and seats 15–24 px apart.
- Evidence: reproduced. Probes B and C (see Verification). The test passes on all of these: lines 278–282 assert `dist(m.seat, t.seat) >= boroughGap` only; `body` is computed on line 277 and used only in `expect(body).toBeGreaterThan(0)`.
- Consequence and scope: on the resting plate a pink building is drawn over a town's building, so the monastery reads as part of that town. `render()` draws `monasteriesSvg` after `townsSvg`, so the monastery's cream clearing is painted over the neighbouring town's buildings — the cut-up-buildings fault `townsSvg` was made two-pass to remove (its comment, practitioner 2026-12-04). In `playWriting` the monastery is in the frozen terrain layer, under the towns, so the two paths stack it differently and the picture changes when the emergence settles. ho-08.45 (towns off the summits, fewer buildings) may make this rarer; it does not address the measure.
- Corrective outcome: the monastery's buildings clear every town's buildings as drawn, or the plate reports the monastery as crowded when they do not; and the seed proof asserts building-to-building clearance. Alternatively the owner accepts the overlap until ho-08.45 and the proof's title and Surfacing 5 say what is held.
- Behavior change: yes — the monastery's seat on the affected plates.
- Follow-up origin: n/a (pass 1)

### F2 — The monastery's label obstacle moves Pink Teaming's name on nearly every plate and drops other names; on three plates of 48 it drops Pink Teaming's own

- Implementation defect against a ruled recommendation, with a question of intent; Moderate; confirmed by reproduction through `placeNameLayer` with the page's inputs rebuilt in node (the page itself was not run; hachure on and off both tried); Decision needed
- Location: cd28a00, `src/cartography-page.js` 812–817 (the obstacle), `src/label-map.js` `placeLabels` (unchanged; a label that collides on every candidate is dropped)
- Requirement: Question 5 as ruled, "clear of the summit's label and beacon"; Question 6, no name of its own because "the mountain's own label names the place"; Done-means, "each of the monastery's dials changes only the monastery".
- Trigger and reachability: the landed dials. At height 0.92 the monastery stands 7–29 px from the summit; a peak's name is set first directly above its summit. The seat search does not look at the label; the label is made to yield.
- Expected and actual: 24 seeds (the eight and 16 more) × 2 catalogs, no filter, the name layer with the obstacle against the same layer without it:
  - the layer differs on 47 of 48 plates; Pink Teaming's name is set at a fallback place or dropped on 44 (39 with hachures off);
  - some name present without the obstacle is absent with it on 35 plates (29 with hachures off) — for example real seed 12345 loses "Everybody is Making Out with AI in the Back of the Bus", real seed 1 loses Reading Instrument, real seed 5150 loses Sage ZFS and one essay;
  - Pink Teaming's own name is dropped on modelled seed 7 (one of the eight), real seed 1000 and modelled seed 32676.
- Evidence: reproduced. Probe D.
- Consequence and scope: on modelled seed 7 the mountain that carries the monastery has no name, which removes Question 6's reason for the monastery having none. `monasterySize` and `monasteryHeight` change the obstacle, so those dials move and drop other works' names; the dial test (lines 301–313) compares towns only. Surfacing 10 attributes Reading Instrument's missing name on seed 12345 to its length; that holds there (it is absent with and without the obstacle), but on real seed 1 the obstacle is the cause.
- Corrective outcome or owner decision: the owner rules whether the monastery may displace and drop names until ho-09's collision layer, or whether Pink Teaming's name (at least) must hold. Either way the ho records it; Surfacing 10 does not cover it.
- Behavior change: depends on the ruling
- Follow-up origin: n/a

### F3 — The monastery's proof asserts less than Done-means names: no river ink, one point a building, and nothing holds the two copies of its dials together

- Evidence gap; Minor (the behaviour holds on every plate probed); confirmed by static reading and by the probe that supplies the missing check; Must fix (Done-means: "no building in water or river ink … A test asserts it")
- Location: cd28a00, `tests/pair-monastery.seeds.test.js` 269–275, 262–267; `tests/landed.test.js` 34–38
- What the test does: each building's centre only, `sampleField > 0` and `isWet` (standing water). No river is consulted. The towns' proof (`proveTowns`, `tests/hydrology.seeds.test.js` 690–760) samples the drawn rectangle's outline against the coast level, the painted water's cells and every river's ink.
- A wrong implementation that would pass: a monastery building across a river that rises on Pink Teaming; a building whose corner is below the drawn coast.
- Evidence that the behaviour holds today: Probe B ran the towns' building proof (outline, coast level, standing-water cells, river ink) and the seat's river clearance on 320 plates: no building wet, none in river ink, no seat in a channel, the monastery present on every plate, inside the mountain's radius and nearer its summit than any other.
- Also: the height bounds (`≥ dial − 0.43`, `≤ dial + 0.1`) would pass a monastery always seated at half the summit's height; the "crowded" allowance skips the gap assertion entirely; and `tests/landed.test.js`'s "the two move together" key list was not given `monasteryHeight` and `monasterySize`, though `src/landed.js` 208–209 says they move with `TOWN_DEFAULTS` (the values agree today: 0.92, 0.1).
- Corrective outcome: the monastery's buildings are proven as the towns' are, river ink included; the landed guard covers the two new keys. No behaviour change.

### F4 — The widened river proof (`cornerOfAnother`) is no longer needed by any plate; Surfacing 2 describes ground the landing left behind

- Evidence gap and documentation; Minor; confirmed by reproduction; Should fix, with a recommendation that the owner reconsider "leave it until I complain" because its premise has changed
- Location: cd28a00, `tests/hydrology.seeds.test.js` 500–520 and 539; ho document, Surfacing 2
- Evidence, reproduced in a scratch copy of the test file run against the repository's `src`:
  - with line 539 put back to `(onRoute[k] ? 1 : BED_STRETCH)`, the whole file passes at cd28a00 (56 of 56), and so does the seed block on 12 further seeds on both catalogs, and at `pairGap: 0.8`;
  - against an extract of `a568a0c` (twins only, gap 0.8, where the allowance was introduced) the unwidened proof fails as the Surfacing says: `cell 19417 at (360, 308) is cut 0.455385, allowed 0.438030 (river 1, rim 0, seed 2026)`.
- Reading: the Surfacing was true when written. Seating the companions and landing the gap at 0.65 changed the ground, and the plate that needed the allowance no longer exists. The narrowest honest change at cd28a00 is none.
- What the widening permits: any sample on one river's route that touches, diagonals included, a sample of another river it is not on — the last samples of every tributary above a confluence — may now be cut 1.25 × the notch budget unnoticed. It hides no defect on the plates run. Note for the owner's reading of the ruling: under the stretch `bedRivers` can also lower on-route samples downstream of a cut corner (`lower` follows every river through the sample), which is wider than "a corner" and wider than this mask.
- Corrective outcome: the proof returns to its ho-08.1 form, or the owner keeps the allowance knowing nothing exercises it; Surfacing 2 says which. No product behaviour change.

### F5 — A peak another was seated beside cannot then be seated itself, so the result depends on id order; and a pair that is seated can be reported "left apart"

- Implementation defect, latent on today's catalog; Minor; confirmed by reproduction on fixture catalogs; Should fix or record
- Location: cd28a00, `src/cartographer.js` 552 and 569–570 (`fixed`), `seatPairs`; ho document, Surfacing 7
- Trigger: (a) the real catalog with `paired_with` added between Reading Instrument (6) and PPTX Builder (2), seed 12345: twins are taken first, PPTX Builder is seated beside Reading Instrument, Reading Instrument becomes `fixed`, and the ruled seating — Reading Instrument beside Pink Teaming — is then reported `no-room` and not made. The same happens inside one edge type whenever the lesser pair sorts first by id. (b) the same two peaks joined by both `paired_with` and `companion_to`: the second edge is reported `no-room`, and the readout prints "left apart — no seat beside the senior partner, or the junior is seated elsewhere" for a pair standing side by side.
- Surfacing 7 is not true of the code as written: "a third twin of an already seated peak stays where it is and is reported `no-room`". A lesser third twin is seated beside it (PPTX Builder as Glassroom's twin: `seated`). Only a greater one is refused.
- Consequence: none on the catalog as it stands (the proof holds `moved` to the three juniors on 48 seeds). A future catalog edge can silently undo a ruled seating.
- Corrective outcome: the order is made a rule that does not depend on spelling (or the limit is recorded as it is), an already-seated pair is not reported as apart, and Surfacing 7 is corrected. Behaviour changes only for chains.

### F6 — Recorded numbers that are not true of the landed code

- Documentation; Minor; confirmed by reproduction; Should fix (the ho is open, so its record can be corrected)
- Surfacing 1: "the lake's site moves on five of sixteen plates (by over 100 px on the real catalog's seed 2026 and the model's seeds 42 and 5150) … 13 to 22 towns shift". At the landed dials against `pairGap: 0`: seven of sixteen; over 100 px on real 12345 (145), real 2026 (140), model 12345 (152), model 5150 (180); 17 to 22 towns; a river ends in a different kind of water on nine. The effect on the canonical seed is larger than the record says.
- Surfacing 5: "tries 0.05 and 0.1 either side, then 0.15 and 0.2 below". `MONASTERY_HEIGHTS` (line 89) goes on to −0.25, −0.3 and −0.4 (the landing note says so; the Surfacing and `computeSettlements`' comment "the heights just below and above it" do not). At the landed 0.92 a monastery may stand at 0.52 of its summit's height and still not be `crowded`; the lowest seen on 320 plates was 0.71.
- Surfacing 2 and Surfacing 7: see F4 and F5.
- Checked and true: the test count (924); Glassroom 0.65 × 128 px from Satori; the monastery's three or four buildings; real seed 314 crowded; seed 2226560's towns 25.3 px apart with the pair seated (Surfacing 12); the amended main-land proof (Surfacing 9).

## Verification

| Revision and environment | Command or procedure | Result and exit | Counts or measured scope | Evidence path |
|---|---|---|---|---|
| 51bf5d7 (code = cd28a00); macOS, node v25.2.1 | `npm run lint` | exit 0 | — | scratch `lint.log` |
| same | `npm run typecheck` | exit 0 | — | scratch `typecheck.log` |
| same | `npm run validate` | exit 0 | 62 works valid | scratch `validate.log` |
| same | `npm test` | exit 0 | 36 files, 924 tests passed; coverage 98.61 / 94.18 / 99.85 / 99.27; one coverage-remap parse warning for `scripts/serve.py` (a Python file under `scripts/**`; pre-existing, outside the ho) | scratch `test.log` |
| same | Probe A — the pair: 48 seeds × 2 catalogs at 0.65, 24 seeds at 0.05, 0.3, 1, 1.5 (`rivers: 0`) | no finding | only the three juniors move at every gap; islands and strip unmoved by the dial; every junior dry, joined to its senior by dry ground, off the furniture and the strip; the seat is the same on a second build; nearest unrelated summit 35 px at the landed gap | `probeA.mjs` |
| same | Probes B, C — the monastery: 32 seeds × 2 catalogs × {no filter, Craft, Attention, medium Writing, Agency}, landed dials, water on | F1; F3's supplementary evidence | 320 plates | `probeB.mjs`, `probeB-wide.log`, `probeC.mjs` |
| same | Probe D — the name layer with and without the monastery's obstacle; the proof's crowded allowance | F2; the allowance holds on 48 plates | 24 seeds × 2 catalogs, hachure on and off | `probeD.mjs` |
| same | Probe E — the amended main-land proof; seating edge cases | no finding on the amendment; F5 | the eight: 5 identical, 2 where only a junior differs, 1 re-laid; 24 more: 11, 6, 7. In all 8 junior-only cases the junior's seat without the islands lies in the strip | `probeE.mjs` |
| same | Probe F — Surfacing 1's numbers | F6 | 16 plates | `probeF.mjs` |
| same | Scratch copies of `tests/hydrology.seeds.test.js`, run with vitest from a scratch root whose `src` links to the repository: without `cornerOfAnother`; pinned plates with the pair seated; 12 further seeds seated, unseated, and without `cornerOfAnother`; gap 0.8 without `cornerOfAnother` | F4; the pinning is honest | Unwidened: all pass. Pinned plates seated: 9 fail — 8 because the plate's premise is gone (hard-coded cells; "no lake under Infrastructure on seed 7"; `could.feasible`), 1 is Surfacing 12 exactly (25.32 px). Further seeds: seated 24 of 24 plates pass; unseated 23 of 24 (seed 64352, two towns 23.4 px apart) | `harness1.log`, `harness2.log` |
| a568a0c, extracted with `git archive` to scratch | the same file without `cornerOfAnother`, the seed block | 1 failure, as Surfacing 2 describes | seed 2026, real catalog | `harness3.log` |

Scratch directory: `/private/tmp/claude-501/s/596580095120/scratchpad/review-08.4/` — outside the repository and not durable; each probe is described above closely enough to be rewritten. No retry was needed. `git status` after every run showed only the pre-existing `.keisaku.json` and `design/samples/` entries.

What this did not establish: anything in a browser — the drawn overlap in F1 and the dropped names in F2 are computed from the same data the page draws, not seen; the emergence; the relief plate's picture; whether the col between the pair reads. `src/cartography-page.js` is outside the coverage set and was read, not run.

## Scope and acceptance coverage

| Requirement, component, or flow | Inspected implementation | Evidence | Remaining gap or exclusion |
|---|---|---|---|
| Satori and Glassroom the gap apart, dry, main island, off furniture and strip | `seatBeside`, `seatPairs`, the seed proof | suite; Probe A on 48 seeds | none found |
| Gap at 0 = the map before the ho; above 0 only the juniors move | `seatPairs` (`on`), the plain branch's rebuild of `positioned`, the pinned hashes at `pairGap: 0` | suite; static; Probe A at five gaps | the hashes are the real catalog only; the modelled catalog's zero rests on the static argument |
| Pair rule read from the Indexer | `twins()`, `companions()`, `symmetricPairs` | suite (fixture pairs) | F5 (chains, doubled edges) |
| Monastery on its mountain, dry, out of water and river ink, the gap from every town, under a filter | the end of `computeSettlements` | suite; Probe B on 320 plates | F1 (buildings), F3 (the proof) |
| Pink at the landed tint; towns' ink at 0 | `monasteryInkColor`, `monasteriesSvg` | suite for the function; page wiring read | not seen drawn |
| Each monastery dial changes only the monastery | the two dials are read only in the monastery block (lines 1660, 1681); `monasteryPink` only in the page | static; suite (towns equal) | F2 — through the label obstacle the size and height dials move names |
| Existing seed proofs pass on both catalogs at the landed dials | the three changed proofs | suite; scratch variants | F4 |
| The pinned plates (`PINNED`, `PINNED_REAL`) at `pairGap: 0` | `builtField` | scratch variant | honest: seated, they fail on lost premises, plus Surfacing 12 |
| The amended main-land proof | `tests/archipelago.seeds.test.js` 230–250 | Probe E | the test admits any difference in a junior, not only one caused by the strip; in practice every one is |
| Monastery in the emergence | `worldStands`; `playWriting` | suite (one case); static | Surfacing 4, accepted; stacking differs from the resting plate (F1) |
| `pairGap` in `SITE_KEYS` | `referenceSite` | static | none |
| Component boundaries (`AGENTS.md`) | Indexer alone reads `relationships`; the Cartographer queries `twins`, `companions`, `getWork` and touches no URL or DOM; `MONASTERIES` a Cartographer convention | static | none found |
| Tester and `src/landed.js` carry the same values | `TOWN_DEFAULTS`, `LANDED_TUNERS` | read | F3 (no test holds them together) |

## Finding ledger

| ID | Previous state | Current evidence | Disposition | Owner ruling or next action |
|---|---|---|---|---|
| F1 | new | reproduced, Probes B and C | Must fix | repair inside the ho, or the owner accepts until ho-08.45 |
| F2 | new | reproduced, Probe D | Decision needed | owner rules on names displaced and dropped by the monastery |
| F3 | new | static; Probe B supplies the missing check for now | Must fix | builder |
| F4 | new | reproduced, scratch variants | Should fix | owner may reconsider "leave it until I complain" — the allowance is unexercised |
| F5 | new | reproduced, Probe E | Should fix or record | builder; Surfacing 7 corrected either way |
| F6 | new | reproduced, Probe F; static | Should fix | builder corrects the record |

Accepted limitations not raised again: Surfacings 3, 4, 6, 9, 11, 12 and 13 were checked against the code and are honestly described. Surfacing 10 is true of seed 12345 and is extended by F2.

## Closure

Reviewer assessment and unresolved acceptance questions: Return. F1 and F3 are Must fix; F2 needs the owner's ruling and blocks a Pass until it is given.
Workflow state and remaining review budget: awaiting fixes and one decision; 1 pass of 2 remains.
Owner decisions already recorded, if any: those in the review context (2026-12-06/07). None on these findings.
Recommended next action and recipient: the coordinator reconciles F1–F6 with the builder and takes F2 (and the reconsideration in F4) to the owner. This report authorizes no repair.
Handoff status: awaiting the coordinator. The reviewer was permitted to write this file only, so no separate `pass-1-handoff.md` was written; the reviewer's closing message to the coordinator carries the assessment and the finding list.

## Handoff

None written — see Handoff status.
