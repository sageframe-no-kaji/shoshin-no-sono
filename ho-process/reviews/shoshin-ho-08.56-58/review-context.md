# Ho-08.56, 08.57 and 08.58 · The plate, the page and the column, the card and the zoom

Independent build review, cycle shoshin-ho-08.56-58, one review of three hos built in sequence. Mode: ho review. Two passes are available. Pass 2, if needed, examines repairs and their direct consequences. The coordinator maintains the ledger. Andrew, the owner, decides the look and final acceptance.

## Authority

Andrew approved the three hos and one joint independent review on 14 December 2026 ("engage"), with Opus for the build. On the same day he added the opening to the front page (ho-08.56 Decision 3a) and confirmed the column as the gazetteer.

- Opening revision: `e69c30d` on `labs` (the three hos authored). Closing revision under review: `49ccea2`.
  - ho-08.56: `4f9dc25`, `cd01e71`, `ee419e4`. Builder Claude Opus 5.5, hc t180.
  - ho-08.57: `36972a3`, `7c47cbb` (`ea093a8` between is documents). Builder Claude Opus 5.5, hc t181.
  - ho-08.58: `5c153bb`, `49ccea2`. Builder Claude Opus 5.5, hc t187.
  Each builder was a fresh session with explicit model selection, confirmed by its session banner.
- Coordinator and ledger owner: Claude Fable 5.2, hc t162. The coordinator authored the three hos and did not write the implementation.
- Reviewer: GPT-family Codex, launched fresh by the coordinator under hc, outside all design and implementation deliberations. The reviewer changes no reviewed code and makes no commits.
- Governing review skill: ho-system commit `fd1e6851d6a436c54297b9524e77a4fe6d0429c9`, subdirectory `skills/ho-antagonist-review`, readable at `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/ho-system/skills/ho-antagonist-review`. Confirm the checkout still matches that commit before relying on it.
- Report to the coordinator by writing the report and handoff in the cycle directory, then `hc send t162 "<cycle, dispatch, assessment, report path>"`.

## Requirements

- The three hos in the review checkout, under `ho-process/hos/`: `ho-08.56-the-plate.md`, `ho-08.57-the-page-and-the-column.md`, `ho-08.58-the-card-and-the-zoom.md`. Their Think decisions and "Done means" are the acceptance criteria. Each Reflect is its builder's account, including a list of differences from the design; check the requirements and the implementation before relying on it.
- Project instructions: `AGENTS.md`. The boundaries bind: the served site is no-build ESM; only the Indexer knows the catalog's shape; only the Garden Gate touches the URL; the Cartographer is a pure renderer.
- Owner rulings: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/pre-work/session-14-portfolio-review/decisions.md` (gitignored; read it in the builder checkout), from "Design ruling 1" onward.
- The approved design boards' sources and the renders Andrew judged: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/pre-work/session-15-design/`. The builders' captures: `…/ho-process/pre-work/ho-08.57/` and `…/ho-08.58/`.

Challenge in particular:

1. **ho-08.56, the move.** Is the identity proof what it claims? The reference hashes were captured at `4f9dc25` before the move; the strip that makes plates comparable grew in ho-08.58 to remove two more inner groups. Does the strip remove only wrappers and `data-work`, or could it hide a real difference? Is the opening trace a proof of the whole opening or of what the stub DOM lets it see?
2. **Purity and the boundaries.** `plate.js`, `opening-player.js`, `column.js`, `filters.js`, `card.js`, `zoom.js`: does any of them read the DOM, the URL, storage or a timer it was not handed? Does anything but the Gate read or write `location`? Does anything but the Indexer read the catalog's shape? The page uses `sessionStorage` to play the opening once per seed per visit: where does that live, and is it within the boundaries?
3. **The Gate.** `fold`, `q`, `work`, `zoom`: round-trip through the URL, behave under back and forward, and ignore unknown or hostile values. A work id or a search string reaches markup: is every interpolation escaped?
4. **The column and the card as data.** Lead feature per door, the index order, search, "part of" for a work with a range and for a family with no `peak_id`, relations in both directions, a related work that is absent from the catalog, a work with no link, a work in the index and not on the map.
5. **The zoom.** Centre and clamp for a work at each edge and corner of the sheet; the furniture unmoved; names at the same size on screen; the name layer re-composed at 1/ZOOM without disturbing the resting plate's identity.
6. **Accessibility as built.** Focus moves and returns as ho-08.58 Decision 1 says; every control is a real button or link; the info notes open on focus; reduced motion skips the flip, the zoom ease and the opening.
7. **What the tests leave out.** `src/main.js` is excluded from coverage as the DOM entry. How much logic now lives there, and is any of it untested behaviour that belongs in a pure module?
8. **The differences the builders listed.** Which are faithful readings of the hos, and which are decisions the hos did not make? In particular: the index drops Keisaku's `sort_order_within_door`, which ho-08.57 Decision 4 does not mention and ho-08.55 Decision 2 ruled.

**Owner-sanctioned, not defects in themselves:** the three accepted limits of ho-08.55 (issues 1 to 3 on the repository) and its 22 held seed skips; line weights scaling with the terrain at 2×; the front page being designed only at 1280 wide; About, How to read and Full map being absent; a chip not changing the map.

**Out of scope:** the look, which Andrew judges; the map's cartography; Keisaku's data, including hero lines and link labels.

## Verification

- Review checkout: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08.55` (the directory keeps its earlier name), a detached worktree at `49ccea2`, clean, with its own `node_modules`. Builder checkout: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono`; read from it, run nothing in it.
- Commands, in the review checkout: `npm run validate`, `npm run lint`, `npm run typecheck`, `npm test`. The suite with coverage takes about 15 minutes; run one coverage job at a time and nothing heavy beside it.
- Permitted: scratch directories, local Node probes, a local static server on a port other than 8788 serving the review checkout, headless Chrome against it, the usual ignored outputs.
- Prohibited: commits, pushes, edits to tracked files in either checkout, any write to the keisaku repository, any external system.
- Reports and handoffs: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono/ho-process/reviews/shoshin-ho-08.56-58/`, as `pass-N-report.md` and `pass-N-handoff.md`.

## Pass 1

- Dispatch `shoshin-ho-08.56-58/pass-1/49ccea2`. Endpoint `49ccea2`. Full scope of the three hos.

## Pass 2

- Dispatch `shoshin-ho-08.56-58/pass-2/1bc01e8`. The same review worktree is detached at `1bc01e8`, clean. Repair range `49ccea2..1bc01e8` (`a0b846c` plate, proofs, tester and lint; `4961eac` page, card and Indexer; `1bc01e8` Reflects, the F08 sentence and the response; `de64a9d` between is records only).
- Read, in this order: [pass 1 report](pass-1-report.md), [the coordinator's rulings](pass-1-builder-response-handoff.md), [the builder's response](pass-1-builder-response.md). Verify the response against the changed implementation. Scope: the ten findings and the direct consequences of their repair. This is the final pass.
- Reviewer: a fresh GPT-family Codex session, not the pass 1 session. Builder of the repairs: Claude Opus 5.5, hc t187.
- **Coordinator rulings to weigh, not to take as settled:** F02 was repaired under an interim rule (a summit is claimed only where the catalog's `peak_id` or an owner ruling names it; otherwise the row names the range in plain words). Andrew has been asked what a range without a summit should link to and has not yet answered; treat the interim rule as the requirement and say only whether it is met. F08 was ruled a clarification of the ho, with no code change.
- **Known and left:** with an empty search the door headings come into view but cannot scroll to the column's top, because the emptied index is shorter than the column. Say whether that meets "See all reaches its door".
- Reports: `pass-2-report.md` and `pass-2-handoff.md` in the cycle directory. Then `hc send t162 "shoshin-ho-08.56-58 pass 2: <assessment>, <report path>"`.
