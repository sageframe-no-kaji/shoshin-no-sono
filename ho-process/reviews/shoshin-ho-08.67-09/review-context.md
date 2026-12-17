# Review context · ho-08.67 and ho-09

## Identity and scope

- Project: Shoshin no Sono, `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono` (GitHub `sageframe-no-kaji/shoshin-no-sono`)
- Mode: ho review, two hos in one cycle, as the owner ruled on 16 December 2026 ("One review covers this ho and ho-09 together, after the chips")
- Cycle ID: shoshin-ho-08.67-09. Pass 1 of a ceiling of 2.
- Opening revision of ho-08.67: `ed804f4`. Its closing revision, live at https://sageframe.net: `db90e9e`.
- ho-09: `98bfee3..683b565`. Reviewed endpoint for pass 1: `683b565796bd6cbee59c8f43463dd551e044a708`.
- In scope: what the two hos changed in `src/`, `tests/`, `index.html`, `about.html`, `styles.css`, `scripts/`, `README.md`, and its meeting with the Gate, the card, the zoom, the pin, the Table and the kept map.
- Out of scope: the map's generation before ho-08.67; what either ho names as out of scope; the catalog's data.
- Reports and ledger: this directory. Nothing in it is committed by the reviewer.

## Roles

- Owner: Andrew Todd Marcus. Coordinator and ledger: the builder's session, Claude Fable 5.2, hc t2b.
- Builders: Claude models in Claude Code for both hos (ho-09 by the session above; ho-08.67 by an earlier Claude Code session). Source: the coordinator's own session, and the earlier session's hand-off to it.
- Reviewer: Codex, a GPT model, in a fresh session under hc. It confirms its own model family and fresh context before it begins.
- Instructions: `instructions/` here, the whole package at ho-system commit `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`; hashes in `instructions-manifest.sha256`.
- Owner's authorization, 17 December 2026: "build it ALL run al the tests, do everything … i want to see it ready to push when i am back". The builder may repair within the two hos and commit on the branch `ho-09-chips-and-the-map`. No push to GitHub, no deploy to sageframe.net. The owner is away and cannot answer; a question for the owner goes in the report.

## Workspace

- Review checkout, detached at the endpoint, packages installed: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review`. Work only there.
- The builder's worktree, not to be touched: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09`.

## Requirements and decisions

- `ho-process/hos/ho-08.67-new-map.md` and `ho-process/hos/ho-09-the-chips-and-the-map.md`, their Decisions and Done means.
- Binding rules: `AGENTS.md`. The site is served without a build; only the Indexer knows the catalog's shape; only the Gate touches the URL; the Cartographer is pure.
- Owner's rulings on ho-09: treatment B; "65 is correct" (the veil); all of Decision 5; the map is never drawn again for a chip; the catalog's types stay as they are. By eye and not findings: the other constants.
- Known and not yet done in ho-09: Reflect is unfilled, K4 and K6 are not yet updated, Andrew's look in Safari is pending. These follow the review.

## Verification

- Allowed: `npm run validate`, `npm run lint`, `npm run typecheck`, `npm test`, and any single test file by name. Probes and scratch files outside the checkout.
- Do not run `npm run test:proofs` or every slow file: the machine is shared and the builder's run of it at this endpoint is in `proofs-683b565.log` here once it ends.
- A browser: playwright-core with Chromium and WebKit is at `/tmp/claude-1000/s/958245829200/scratchpad/node_modules`. Serve the review checkout on a free port bound to 127.0.0.1, and stop the server afterwards. The builder's own browser check is `/tmp/claude-1000/s/958245829200/scratchpad/check.mjs`. `prefers-reduced-motion: reduce` brings the map to rest in seconds; the opening takes about half a minute.
- Not available: Safari itself.
- No subagents, no commits, no edits to tracked files.
