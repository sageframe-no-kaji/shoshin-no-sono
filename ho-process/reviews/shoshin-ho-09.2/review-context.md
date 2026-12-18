# Review context · ho-09.2

## Identity and scope

- Project: Shoshin no Sono, `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono` (GitHub `sageframe-no-kaji/shoshin-no-sono`)
- Mode: ho review, one ho. Cycle ID: shoshin-ho-09.2. Pass 1 of a ceiling of 2.
- Opening revision: `ce3a385` (main). The ho: `ce3a385..93c0d63` on the branch `ho-09.2-a-reload-draws-a-new-map`. Reviewed endpoint for pass 1: `93c0d63`.
- In scope: what the ho changed in `src/kept-map.js`, `src/main.js`, `src/gate.js`, `tests/kept-map.test.js` and `README.md`, and its meeting with the kept map, "New map", the Gate, the chips and the Table's island.
- Out of scope: the map's generation; ho-09.1 (pointing at and pressing the map, a draft on main); the catalog's data; what the ho names as out of scope.
- Reports and ledger: this directory. Nothing in it is committed by the reviewer.

## Roles

- Owner: Andrew Todd Marcus. Coordinator and ledger: Claude Fable 5.2 in Claude Code, hc t2w.
- Builder: Claude Opus in Claude Code, a subagent of the coordinator's session; the ho document was written by the coordinator. Source: the coordinator's own session.
- Reviewer: Codex, a GPT model, in a fresh session under hc. It confirms its own model family and fresh context before it begins.
- Instructions: `instructions/` here, the whole package at ho-system commit `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`; hashes in `instructions-manifest.sha256`.
- Owner's authorization, 18 December 2026: "Get that refresh running on a worktree stat and have it be /ho-antagonist-review". The builder may repair within the ho and commit on its branch. No push to GitHub, no deploy to sageframe.net.

## Workspace

- Review checkout, detached at the endpoint, packages installed: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09.2-review`. Work only there.
- The builder's worktree, not to be touched: `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09.2`. Nor the main checkout.

## Requirements and decisions

- `ho-process/hos/ho-09.2-a-reload-draws-a-new-map.md`, its Decisions 1 to 4 and Done means. It answers Decision 5 of `ho-process/hos/ho-08.67-new-map.md`, which is closed and stays as written.
- Binding rules: `AGENTS.md`. The site is served without a build; only the Indexer knows the catalog's shape; only the Gate touches the URL; the Cartographer is pure.
- Owner's rulings, 18 December: any reload draws a new garden, plain or hard ("I prefer hard refresh, but if reload is fine"); "any internal navigation keeps the map"; an address with `?seed=N` still draws garden N on a reload ("absolutely correct").
- Known and not yet done: K4 and K6 are not yet updated, and Andrew's look in Safari is pending. These follow the review.

## Verification

- Allowed: `npm run validate`, `npm run lint`, `npm run typecheck`, `npm test`, and any single test file by name. Probes and scratch files outside the checkout.
- Do not run `npm run test:proofs` or every slow file: the machine is shared. The builder's run at `a7d2646`, the last revision that changes code or tests, is `proofs-a7d2646.log` here.
- A browser: Playwright with Chromium and WebKit is at `/tmp/claude-1000/s/001843985945/scratchpad/tools/node_modules`. Serve the review checkout on a free port bound to 127.0.0.1, and stop the server afterwards. The builder's own browser check is `/tmp/claude-1000/s/001843985945/scratchpad/ho-09.2/check.mjs`, with `serve.mjs` beside it. The opening takes about half a minute; `prefers-reduced-motion: reduce` brings the map to rest in seconds.
- Not available: Safari itself. WebKit on this machine draws place names without their paper halo; that is the machine's fault and not a finding.
- No subagents, no commits, no edits to tracked files.
