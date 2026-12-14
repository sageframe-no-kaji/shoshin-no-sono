# Ho-08.55 final repair review

**Return.** F1 and F4 still produce valid catalogs with the wrong public identity or publication date. F6 detects a deck removed from a returned list, but accepts a genuine crossing that the finder incorrectly classifies as too short. F2, F5 and F9 satisfy their repair requirements. The committed catalog itself retains its reviewed bytes.

## Review boundary

| Record | Evidence |
|---|---|
| Dispatch | `shoshin-ho-08.55/pass-3/979e7c9`, ho repair review, cumulative pass 3 of 3. Andrew authorized this final pass and ratified F10 in the ledger’s **Owner rulings**. |
| Revision | Original opening `b01a1869925c3f65585fefa56a7d96edce0062ac`. Repair range `db83bbc65827885acd26ac3179b0e60328999b96..979e7c96d9809c8ae01472df6f9bf949ef5723e6` in the detached checkout at `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08.55`. |
| Independence | Fresh GPT-family Codex reviewer, hc t17p according to the dispatch ledger. No design, implementation, earlier-pass or repair authorship. The context identifies Claude Opus 5.5, hc t16v, as the original and repair builder from the coordinator’s launch and banner checks. |
| Skill | Ho System commit `fd1e6851d6a436c54297b9524e77a4fe6d0429c9`, subdirectory `skills/ho-antagonist-review`. Compared the designated checkout with this revision and its portable package with a Git archive. |
| Scope | The six open findings and direct repair consequences under the [Pass 3 dispatch](review-context.md#pass-3), the [pass 2 report](pass-2-report.md), the [repair handoff](pass-2-builder-response-handoff.md) and the [builder response](pass-2-builder-response.md). The ho’s Decisions 1, 3 and 4, the project’s stable-ID rule and the Ho-08.2 publication ruling govern these cases. The [pass 1 report](pass-1-report.md) records the full initial scope. |

Source references below are relative to the detached checkout at the revision above.

## Findings still open

### F1 · A public ID can change producers after one intervening import

Major implementation defect. Confirmed by reproduction. Must fix. The specific retired `repo/interference` case now stops and names both producers. Two other paths cross the same identity boundary.

1. Starting with the committed 112 works and the unmodified overlay, I imported a copy of the current 79-work export. The valid candidate dropped 33 works, including `essay/describe-first`. I used that candidate as the local input for the next import and added a copy of the Kiku repo to the export with ID `describe-first`, a new name and no family, peak or edges. The importer reported `scaffolded: repo/describe-first` and the candidate validated. The same public link now denotes a different work.
2. Starting with the archived 112-work export and real overlay, I dropped `essay/falcon-cameras` for one import. In the following export I supplied `essay/i-built-a-computer-vision-system-for-harvard-s-falcon-cameras`, the other producer ID covered by the existing plain alias. The importer scaffolded that essay at `falcon-cameras`. Both candidates validated. Making the identical replacement while the old work was still present correctly stopped the import.

At `scripts/build-works-next.mjs:461–470`, a drop is reported and the record leaves the next catalog. The guard at lines 491–496 consults the overlay’s kind and patch entries. It has no record of the first example. In the second it supplies a catalog ID and kind to `sameProducer` at lines 334–337, which accepts the plain alias in the absence of a stored producer ID. A kind alone cannot distinguish those two essays. The live-record guard and the retired-record guard therefore give different answers about the same replacement. The required outcome is stable ownership through absence, including previously scaffolded IDs and same-kind aliases. The choice of where that history belongs remains with the owner.

### F4 · A draft’s date patch can undo publication after the report records success

Moderate implementation defect. Confirmed by reproduction. Must fix. Local and overlay-authored drafts both promoted correctly in the pass 2 examples. A persistent editorial date patch is another supported writer of the same field.

I added a December 1 publication-date patch for The Force Multiplier to a copy of the overlay and imported the draft. On the next import the producer supplied published status and December 13. The report said `date 2026-12-01 → 2026-12-13`, but the candidate carried published status and December 1. A further import retained December 1 without a promotion message. Both the published candidate and its repeat passed validation.

The promotion at `scripts/build-works-next.mjs:440–447` records the producer’s date. Patch application at line 519 overwrites it before validation. The invariant in the repair handoff concerns the emitted work, wherever its prior local date originated. The candidate should retain the supplied publication date through the transition and subsequent import, and the report should describe the emitted value. An intentional editorial correction made later is a different operation from the existing draft patch used here.

### F6 · The bridge test accepts an incorrect refusal for a genuine crossing

Major evidence gap. Confirmed by reproduction. Must fix the proof. The new matrix independently enumerates wet runs and river intersections. Removing a returned sea deck and keeping the real refusal list causes the seed-42 check to fail as intended. An upstream finder error can remove a genuine deck and generate a refusal together.

On imported neutral seed 42, the landed minimum span is 4 px and Three Hours–Ho System has two sea crossings, 6.1700 and 25.4954 px. I kept routes, water and the test’s independent 4 px requirement fixed and gave only the finder a 10 px minimum. It returned six bridges instead of seven and refused the 6.17 px crossing as `short`. The matrix accepted all six. The second sea deck remained available to the named witness.

The independent enumeration at `tests/bridges.seeds.test.js:163` has already measured a run above the minimum. At lines 234–236, the verifier accepts a `short` diagnostic based on its route and position without checking the measured length against that explanation. At lines 419–424 the named witness tests removal only for sea decks that survived the finder. A material crossing can therefore disappear under an internally consistent, incorrect diagnostic. The production finder at the reviewed revision returns both decks. The corrective outcome is independent evidence that a missing deck’s stated exception applies to the geometry and the configured dials.

The delta witness now distinguishes the side channel. On imported neutral seed 7, with the 30 px fan and routes and water fixed, the standing test checks a 12.00 px main-channel deck against a 21.80 px combined deck and pins both far ends. Reflect corrects the earlier seed-1 Craft lake identification and distinguishes the named water-off and emergence checks from the eight-seed loops. One reporting detail remains: the imported archipelago loop uses neutral and Sovereignty (`tests/archipelago.seeds.test.js:27,203–208`), although Reflect groups it under neutral and Craft.

## Disposition of the other findings

| ID | Disposition and independent evidence |
|---|---|
| F2 | Verified. On the 112-work export with a writing medium added to the DI repo upstream, Kiku’s edge kept the bare repo as its target and the aliased essay as its annotation. The final catalog preserved methodology on the repo and writing on the essay. With two aliased nonmembers a family summit cleared, yielding a valid catalog. The standing tests exercise the two-eligible-members stop. Final-record lookup occurs at `scripts/build-works-next.mjs:569–576,626–629`. |
| F5 | Verified. I plotted the archived Eureka College talk at ordinal 1 and again unranked. Both validated, stayed off the floor, arrived as towns on November 1, 2010 and appeared in the final plan. The ranked branch takes the earliest effective date across its tier at `src/emergence.js:141–143`. |
| F9 | Verified. On imported seed 42 a plotted Force Multiplier draft became its own solid town with and without a documents edge. The capital continued to count 16. Giving the essay producer-published status and a date with local status still in development made it a resident and raised the count to 17. The standing city-sized-draft test also checks the open buildings and the capital’s actual landmark count. The publication predicate and its uses are at `src/cartographer.js:186,1449,1498,2297,2327`. |
| F3, F7, F8 | Prior closures stand within this range. Dropping the articulating essay kept the surviving edge and cleared its annotation in a validated candidate. Neither the narrow hold definitions nor the tester’s catalog loader changed. |
| F10 | Andrew ratified the opening-frame guard. The field implementation and its finite-frame test are unchanged in the repair range. |
| F11 and the eight seed cases | Still held for Andrew. The river source rule and the test definitions for the named geometry holds are unchanged. The original cases and values remain in the [pass 1 seed table](pass-1-report.md#seed-evidence-for-andrew). |

## Catalog provenance

The committed catalog remains SHA-256 `65762d27790426eb068af4f77d3326d68ef98bb42d0bd3f4d15232ee00287f5d`. I recovered the exact 112-work export used for the builder’s round-two comparison from the pass-2 scratch evidence and independently verified its hash, `c75e2c78f159956792644d63528cd585847ecd86e7516126745f66c4859f2c71`. The current 79-work copy hashed to `07d578a29a7f3216cf4fe64d21c7b22a2c546246c2dc94c8cc5dec6c9fbab985`. Neither is the original import pin.

I ran the original implementation at `afa99a0` and the endpoint at `979e7c9` as isolated CLIs from the same July base on each input. All four runs wrote valid candidates. For each export the original and repaired candidates matched byte for byte. The 112-work candidate hashed to `419a831081261e592be35d50bbbe3c513c59329c75c7ae464f3a3d54f9db1760` and the 79-work candidate to `de1cf0231b5d60767300204fe961f800f4f8fb8c96c6a362e36450032e3982b4`. On the builder’s comparison export the report lines also matched apart from the scratch output directory. These are candidate comparisons on the day of this review. The committed catalog’s original import reproduction is recorded at pass 1.

## Verification

macOS, Node 25.2.1, npm 11.6.2, Vitest 4.1.12, checkout-local dependencies. I ran one coverage job on the unmodified detached endpoint. Each required command exited 0.

| Command | Result |
|---|---|
| `npm run validate` | 112 valid works. |
| `npm run lint` | ESLint passed. |
| `npm run typecheck` | Strict JSDoc/TypeScript check passed. |
| `npm test` | 43 files passed, 1,781 tests passed, 22 existing holds skipped, 829.57 seconds. Coverage was 96.64% statements, 92.78% branches, 96.77% functions and 97.39% lines. The V8 provider logged that the Python development server could not be parsed and excluded it. Browser entry wiring is excluded by configuration. |
| Individual bridge omissions | Removed each of the 143 decks on the 16 imported plates in turn while preserving the real refusals. The independent accounting caught all 143 omissions. |
| Bridge finder mutation | In a scratch source copy only, changed the finder’s short-span cutoff from the configured minimum to `Math.max(o.minSpan, 10)`. The unmodified bridge test file ran with `vitest run --no-coverage tests/bridges.seeds.test.js -t 'seed 42'`. All three selected tests passed, including the named removal witness. The other 28 were excluded by the name filter. The separate geometry probe identified the missing 6.17 px crossing. |

Scratch evidence is at `/private/var/folders/1t/n7c3pcbs76z7b8df4yj1q29h0000gn/T/shoshin-pass3.r4Ks6eCK7X`. The procedures and results are in `transitions.mjs`, `catalog-valid.mjs`, `rank.mjs`, `venue.mjs`, `bridges.mjs`, `remove-each.mjs` and their matching logs. The first nonmember probe retained an inapplicable donor peak role. Clearing that role yielded the valid F2 candidate reported above. The CLI comparisons used canonical scratch paths because the first invocation through the macOS temporary-directory symlink did not enter the CLI guard or produce a candidate. The four reported CLI runs each produced a file. The isolated mutation is in `mutant` and its result in `mutant.log`. The four required command logs are `validate`, `lint`, `typecheck` and `tests`. The scope of the venue evidence is the settlement and building data consumed by the renderer. No browser appearance assessment was performed in this repair pass.

## Closure

Pass 3 is complete. The review worktree is clean. Both repair rounds and all three reviewer passes are spent. I recommend Andrew keep the Ho open and decide whether to authorize separately scoped work on F1, F4 and F6 or accept the named limitations. Any further work on these recurring findings should first account for identity across removal and return, every writer of the final publication date, and the evidence for each bridge exception. The coordinator owns the ledger and Andrew owns acceptance. [Pass 3 handoff](pass-3-handoff.md)
