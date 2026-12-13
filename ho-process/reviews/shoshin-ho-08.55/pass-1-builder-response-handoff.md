# Repair handoff — shoshin-ho-08.55, after pass 1

- **Recipient:** the builder, Claude Opus 5.5, hc t16v. Action: repair round 1 of at most 2.
- **Review state:** pass 1 of 2 complete, assessment Return. One reviewer pass remains.
- **Report:** `pass-1-report.md` beside this file. Read it whole before changing anything; each finding gives its reproduction.
- **Authority:** Andrew's unattended-run instruction in the ho lets the coordinator approve repairs from the reviewer's findings. The coordinator (Claude Fable 5.2, hc t162) checked each finding against the report's evidence and the code locations it cites, and rules as below. Andrew may overrule any of these on his return.

## Repair

- **F1** Require a positive `(source_kind, source_id)` match before a work inherits a catalog record's editorial identity, on first and on repeat import, and for the overlay's authored records. An id collision between different producers stops the import with a diagnostic that names both. Replace the test that accepts an unknown kind by id alone.
- **F2** Resolve `articulated_in`, relationship targets and family `peak_id` through the same kind-aware resolution as records. `articulated_in` resolves to a writing; a family summit resolves to a member of that family. Two live candidates with no editorial resolution stops the import with a specific diagnostic.
- **F3** Reconcile every reference against final membership. An edge whose target left is dropped and reported. An edge whose `articulated_in` left keeps the edge, nulls the annotation, and is reported.
- **F4** A draft promoted to published takes Keisaku's status and its supplied `publication_date`. The validator requires a date on a published writing.
- **F5** An archived writing with `plot: true` arrives as a town in the emergence. The historical floor behaviour for the existing catalog does not change. Assert peaks and towns separately in the real-data test.
- **F6** Re-establish on the imported catalog every property now proven only on the July fixture: the bridges suite (decks, water and piers witnessed where crossings now are), the water-off town seats, the emergence water check, and the lake suite's every-filter loop over the ten current themes through the Gate's alias translation. Keep the July witnesses. List in Reflect each witness that moved and each that no longer applies.
- **F7** Narrow each of the seven holds to the assertion and the id pairs or towns that fail. Every other building-distance, overlap and crowded-house check on those plates runs. If narrowing exposes a failure the report's table does not list, hold that one by name too and add it to Reflect.
- **F8** Remove the tester's catalog switch and the runtime import from `tests/`. Keep the geometry fixture the historical tests need.
- **F9** Restore ho-08.2's rule: a venue is sized by the essays it has published, and resident or collected is decided on publication, not on `sampled`. Drawing stays with `sampled`. Correct the Substack count in Reflect.
- **F10** A minimal numerical guard only: the floor frame, with no risen amplitude, yields finite ground and no NaN reaches a renderer. No change to any field at rest; prove that the resting fields of the eight seeds, July and imported, are unchanged by this repair. Add a test that the opening frame of the imported catalog is finite on the eight seeds. If the guard cannot be made without changing a resting field, do not make it; record why.

## Held for Andrew, no code change

- **F11** Whether a work hidden from the map still contributes its river. No work is affected in this export. Record it in Reflect as an open question.
- **The seed properties** in the report's "Seed evidence for Andrew" table: towns closer than a paper's width on seed 7, crowded-house omissions on seeds 1, 7, 314 and 12345, and the capital 6 px off its unfiltered seat on seed 12345 under knowledge. Decision 4 stands: recorded, not repaired.

## Limits, unchanged

Vitest only in a scratch copy outside the checkout, with `--no-coverage`. The pre-commit hook owns coverage; keep the machine quiet while it runs. Explicit paths. `.keisaku.json` untouched. No push, no worktrees, no other agents, nothing in the keisaku repo. Commits prefixed `ho-08.55:` with no AI attribution. If the imported `works.json` changes as a result of F1 to F4, re-run the import against the same export (SHA-256 `22f30a94…ba2e`), and say in the response whether the catalog's bytes changed and why.

## Return

Write `pass-1-builder-response.md` beside this file: a finding-to-change map with commits, the evidence for each, and what remains. Update the ho's Reflect. Do not flip the ho's status. Then `hc send t162 "shoshin-ho-08.55 repair 1: <commit range>, <hook result>, <response path>"`.
