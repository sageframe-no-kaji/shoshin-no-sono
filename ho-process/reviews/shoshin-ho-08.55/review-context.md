# Ho-08.55 · Doors and the Keisaku import

Independent build review, cycle shoshin-ho-08.55. Mode: ho review. Two passes are available. Pass 2, if needed, examines repairs and their direct consequences. The coordinator maintains the ledger. Andrew, the owner, decides final acceptance and the close.

## Authority

Andrew approved the ho-08.55 plan and an independent review on 13 December 2026, specifying Opus for the build, and left the build and review to run unattended. His recorded instruction, in the ho under "Unattended run": the coordinator may create the review worktree and may approve up to two rounds of repairs from the reviewer's findings without asking; anything further, and any seed property that fails on the new catalog, is left written for him.

- Opening revision: `b01a186` on `labs`. Closing revision under review: `909b07dd` (`afa99a0` implementation, `909b07d` Reflect).
- Builder: Claude Opus 5.5, hc terminal t16v (`shoshin-0855-opus`), explicit model selection, confirmed by its session banner.
- Coordinator and ledger owner: Claude Fable 5.2, hc terminal t162. The coordinator authored the ho and did not write the implementation.
- Reviewer: GPT-family Codex, launched fresh by the coordinator under hc, outside all design and implementation deliberations. The reviewer changes no reviewed code and makes no commits.
- Governing review skill: ho-system commit `fd1e6851d6a436c54297b9524e77a4fe6d0429c9`, subdirectory `skills/ho-antagonist-review`, readable at `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/ho-system/skills/ho-antagonist-review`. The coordinator checked that the installed skill resolves to that checkout and has no local changes.
- Report to the coordinator by writing the report and handoff in the cycle directory, then `hc send t162 "<cycle, dispatch, assessment, report path>"`.

## Requirements

- The ho: `ho-process/hos/ho-08.55-doors-and-the-keisaku-import.md` in the review checkout. Its five Think decisions and "Done means" are the acceptance criteria. Its Reflect is the builder's account; check the requirements and the implementation before relying on it.
- Project instructions: `AGENTS.md` in the review checkout. The component boundaries bind: only the Indexer knows the catalog's shape, the Cartographer is a pure renderer, the served site is no-build ESM.
- Owner rulings behind the ho: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/pre-work/session-14-portfolio-review/decisions.md`, the sections "Session 14" and "Session 15 · What belongs on the map" (gitignored, so read it in the builder checkout).
- The imported export: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/keisaku/aggregate/public.json`, SHA-256 `22f30a943cfa42c2f3035f23f4448022ca6336609cf0bcf5a45e5fd9d57cba2e`, 112 works. Read-only. If its checksum has changed since, say so and review against the committed `works.json`.
- Expected under the completion rule: 67 works drawn (Software 22, Human/AI Collaboration 7, Method 8, Writing 26, Endeavors 4).

Challenge in particular:

1. Membership and identity. Is a work matched by source kind and id together, everywhere? The Destructive Interference repo and essay share an id; the builder gave the essay the catalog id `destructive-interference-essay`. Do relationships, venues and families that name either still point at the right one?
2. What the import lost. Compare the July catalog with the imported one for the 59 kept works: did any editorial field Keisaku does not carry (colour, images, ordinal, conceived, named, personal stake, embed URL) change or vanish?
3. Decision 3 as written, including `plot` true on a seed, `plot` false on a finished work, archived works, a missing bucket, and Writing against the other doors. Is `sampled` the only place the rule lives?
4. Group fully retired: schema, validator, Indexer, grid, Cartographer, tester, fixtures.
5. Decision 4. The builder kept the July catalog as a fixture and left pinned witnesses on it, adding the imported catalog to each seed loop. Is every property the ho names actually proven on the imported catalog on all eight seeds, or did some proof stay on the fixture only?
6. The held failures. Each is skipped by name ("HELD at ho-08.55"). Is each skip as narrow as the failure it names, and is anything skipped or weakened that Reflect does not list?
7. The builder's own choices listed in Reflect: `modelled()` as a no-op, the capital sized by drawn publications only, `publication_date` required only once published, `venture` added to media. Does each follow from the ho, or is it a decision the ho did not make?
8. The NaN ground on the emergence floor frame, which the builder reports as pre-existing. Is it pre-existing at `b01a186`, and does the import make it reachable on the real catalog where it was not before?

**Owner-sanctioned, not defects in themselves:** recording and skipping a failed seed property without repairing the cartography (Decision 4); importance defaulting to 1 and `conceived` falling back to `created` for scaffolded works; the three dropped works (`interference`, `shoshin-no-sono`, `pink-reader`).

**Known and outside this ho:** in Keisaku's export the Constructive Interference family is attached to the Destructive Interference essay and not to the repo, so the summit stands outside its range. That is Keisaku's data and is noted for Andrew. Report it only if Shoshin's importer makes it worse.

**Out of scope:** the Five Roads In column and the rest of the session 14 interface; the look of the map; any change to Keisaku.

## Verification

- Review checkout: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08.55`, a detached worktree at `909b07d`, clean, with its own copy of `node_modules`. Builder checkout: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono`; read from it, run nothing in it.
- Commands, in the review checkout: `npm run validate`, `npm run lint`, `npm run typecheck`, `npm test`. The test suite with coverage takes about 15 minutes; run one coverage job at a time and nothing else heavy beside it.
- Permitted: scratch directories, local Node probes, a local static server and headless Chrome against the review checkout, the usual ignored outputs.
- Prohibited: commits, pushes, edits to tracked files in either checkout, any write to the keisaku repository, any external system.
- Builder's capture: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/pre-work/ho-08.55/cartography-seed-42.png`. Judging the look is Andrew's.
- Reports and handoffs: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/reviews/shoshin-ho-08.55/`, as `pass-N-report.md` and `pass-N-handoff.md`. These are the only files the reviewer writes outside scratch.

## Pass 1

- Dispatch `shoshin-ho-08.55/pass-1/909b07d`. Endpoint `909b07d`. Full ho scope.

## Pass 2

- Dispatch `shoshin-ho-08.55/pass-2/db83bbc`. The same review worktree is detached at `db83bbc`, clean. Repair range `909b07d..db83bbc` (`c25df93` code and tests, `db83bbc` Reflect).
- Read, in this order: [pass 1 report](pass-1-report.md), [the coordinator's rulings on each finding](pass-1-builder-response-handoff.md), [the builder's response](pass-1-builder-response.md). Then verify the response's claims against the changed implementation. Review the repairs, the unresolved items and their direct consequences; this is the final pass of the cycle.
- Reviewer: a fresh GPT-family Codex session, not the pass 1 session. Builder of the repairs: Claude Opus 5.5, hc t16v.
- **Coordinator rulings to weigh, not to take as settled:** F9 was repaired by restoring ho-08.2's publication rule and was not taken to Andrew. F10 was repaired as a numerical guard under the condition that no resting field changes; the cartography hold of Decision 4 was read as not covering a NaN on the opening frame. Say whether each ruling stays inside what Andrew authorised.
- **Held for Andrew, with no code change, and not findings against the repair:** F11, and the seed properties in pass 1's table. Check only that each hold is now as narrow as F7 required and that nothing else is skipped.
- **The export moved.** Keisaku regenerated `public.json` at 05:16 on 13 December; it is now SHA-256 `c75e2c78f159956792644d63528cd585847ecd86e7516126745f66c4859f2c71`, with the same 112 identities. The bytes pinned at pass 1 (`22f30a94…ba2e`) no longer exist on disk. The committed `works.json` is unchanged from pass 1, where it was verified byte-identical to an import of the pinned export. Do not treat the catalog's difference from the current export as a defect; do check the builder's claim that the old and the repaired importers write the same candidate from the current export.
- Reports: `pass-2-report.md` and `pass-2-handoff.md` in the cycle directory. Then `hc send t162 "shoshin-ho-08.55 pass 2: <assessment>, <report path>"`.

## Pass 3

- **Authority.** On 13 December Andrew authorised a third cumulative pass for this cycle only ("that is fine"), and ratified the F10 opening-frame guard ("I am sure that it is fine"). Both are recorded in `ledger.md` under "Owner rulings". The limit is three; there is no fourth.
- Dispatch `shoshin-ho-08.55/pass-3/979e7c9`. The same review worktree is detached at `979e7c9`, clean. Repair range `db83bbc..979e7c9` (`e354a7b` code and tests, `979e7c9` Reflect; `ad0a56f` between them is review records only).
- Read, in this order: [pass 2 report](pass-2-report.md), [the round 2 repair handoff](pass-2-builder-response-handoff.md), [the builder's response](pass-2-builder-response.md). Verify the response against the changed implementation. Scope: the six findings pass 2 left open (F1, F2, F4, F5, F6, F9), and direct regressions from their repair. This is the final pass.
- Reviewer: a fresh GPT-family Codex session that wrote neither earlier pass. Builder of the repairs: Claude Opus 5.5, hc t16v.
- **Settled or held, not for this pass:** F10 (ratified by Andrew); F3, F7, F8 (verified at pass 2); F11 and the eight seed cases (held for Andrew). Check only that nothing in this range disturbed them.
- `works.json` is unchanged since pass 1 (SHA-256 `65762d27…7f5d`). Keisaku's export has moved again on Andrew's rulings and now holds 79 works; the catalog has not been re-imported. Probe the importer with copies of an export, as the earlier passes did; do not treat the catalog's difference from today's export as a defect.
- Reports: `pass-3-report.md` and `pass-3-handoff.md` in the cycle directory. Then `hc send t162 "shoshin-ho-08.55 pass 3: <assessment>, <report path>"`.
