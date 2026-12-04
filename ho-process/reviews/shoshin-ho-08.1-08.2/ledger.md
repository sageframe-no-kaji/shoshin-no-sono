# Ledger — shoshin-ho-08.1-08.2

One joint ho review of ho-08.1 (the water) and ho-08.2 (the capital and the towns). Coordinator: the builder's Claude Code session, hc terminal `t10n`. Owner: the practitioner. Ceiling: 2 passes. Context: `../ho-08.1-08.2-review-context.md`.

| Pass | Endpoint | Governing instructions | Dispatch | Recipient | Delivery | Report | Assessment |
|---|---|---|---|---|---|---|---|
| 1 | `32b1ded` | `ho-system` @ `a683e7f`, export at `~/.local/state/ho-antagonist-review/a683e7f/` | `shoshin-ho-08.1-08.2/pass-1/d1` | Codex (GPT-6.2-Astra), hc terminal `shoshin-review` (`t110`) | prepared, sent, accepted and running 2026-12-04 (the first launch message was lost to a folder-trust prompt; read, then sent once) | [pass-1-report.md](pass-1-report.md) | **Return** (completed 2026-12-04) |
| 2 | `41ea43b` (repairs `32b1ded..41ea43b`) | same | `shoshin-ho-08.1-08.2/pass-2/d2` | Codex, hc terminal `shoshin-review` (`t110`), the pass-1 session | prepared, sent, accepted, completed 2026-12-04 | [pass-2-report.md](pass-2-report.md) | **Return** (completed 2026-12-04) |
| 3 | `9e2d573` (repairs `41ea43b..9e2d573`) | same | `shoshin-ho-08.1-08.2/pass-3/d3` | Codex, hc terminal `shoshin-review` (`t110`), the same session | prepared, sent, accepted, completed 2026-12-04 | [pass-3-report.md](pass-3-report.md) | **Return** (completed 2026-12-04) |

Builder response to pass 2: [pass-2-builder-response.md](pass-2-builder-response.md). Handoff: [pass-2-builder-response-handoff.md](pass-2-builder-response-handoff.md).

Builder response to pass 1: [pass-1-builder-response.md](pass-1-builder-response.md). Handoff: [pass-1-builder-response-handoff.md](pass-1-builder-response-handoff.md).

## Owner rulings

- 2026-12-04 — "I want you to use herdr and /ho-antagonist-review to fully run the antagonist review." Authorizes coordination and a reviewer in a herdr-core terminal. No repairs.

- 2026-12-04, after pass 1 — "No. The idea is to review on the hos, repair them, then close. That is my bad. Keep them in the hos they are in. I'd say fix everything." And: "with agents then send back." Authorizes: repair of F1–F8 inside ho-08.1 and ho-08.2 (both reopened, `status: draft`), on branch `labs`, by agents the coordinator starts; commits on `labs`; and pass 2 by the same reviewer. Supersedes the coordinator's proposal of a new ho-08.2.1. No push, no deploy.
- F3 and F6 were put to the owner with a recommendation each (F3: the river town keeps its bank and the neighbour moves; F6: a lake that survives a filter keeps its outlet). The owner answered "fix everything" without choosing otherwise; the repairs follow the recommendations, and the builder response says so for pass 2.

- 2026-12-04, after pass 2 — **Budget exception.** The coordinator reported the Return at the two-pass ceiling and recommended one more repair round and a third pass. The owner: "another round". Scope: this cycle only. New limit: one further repair round (F1 residual, F4, F6, F9) and reviewer pass 3; after that report the cycle stops. Commits on `labs` authorized as before; no push, no deploy.
- 2026-12-04 — **F3 ruled.** Asked whether an essay that has its own river may sit away from it when it merges into another town, the owner chose: "Yes, it may." A merged town stands on one spot; only its lead sits on a bank. No code change. This closes F3 without re-review of that point; the reviewer's pass-2 assessment of F3 as a requirement conflict is preserved.

- 2026-12-04, after pass 3 — **F6 ruled.** Asked whether a filtered lake's outlet may use a higher crossing when the lowest rim has no route within the notch budget (the reviewer's recommendation: the lowest feasible crossing up to the natural spill height), the owner: "YES." Changed requirement: the 2026-12-03 lowest-rim ruling stands where the lowest rim has a way out; otherwise the lowest crossing that works, never above the lake's natural spill.
- 2026-12-04 — **Correction after pass 3, NOT independently reviewed.** Coordinator/builder commit `3894c9e` on `labs`: the rim cap is the spill (was spill plus a notch budget); the outlet search goes along the grid, then corner to corner; an outlet found only corner to corner is kept only if its finished drawn line has no unmended climb, else the water is rebuilt along the grid. Evidence, the builder's own: `npm test` 33 files, 750 tests passing; modelled seed 42 Software rim cut 0.494287 → 0.489046 (asserted, with the reviewer's `drawnClimb` and `proveBounds` on that plate); a new assertion in `proveBounds` that no outlet cuts above `spillCut`; the two pre-existing higher crossings (seed 42 Relationship, Near-publication) added to the filtered cases; a scratch sweep of the 336 plates — 313 lakes, 0 undrained, 0 above the spill, 0 climbs. The reviewer has not seen this commit. The owner has not yet said whether he accepts it without re-review.

- 2026-12-04 — **OWNER ACCEPTANCE.** "Accept without a review. All is good." Both hos are accepted after the specified correction (`3894c9e`, F6) WITHOUT independent re-review of that commit. The reviewer's last assessment stands as recorded — Return at `9e2d573`, on F6 alone; the reviewer never examined `3894c9e`. Accepted endpoint: `3894c9e` (later commits are records). Both hos closed, `status: complete`.

## Findings

State after pass 3 (the reviewer's dispositions at repair endpoint `9e2d573`).

| ID | Finding | After pass 3 | Disposition |
|---|---|---|---|
| F1 | A town seat in water | Resolved: all 7,392 final seats on 336 plates clear of sea, standing water and river centrelines. | closed by reviewer |
| F2 | Building footprints in water | Resolved (pass 2). | closed by reviewer |
| F3 | A river town moved off its river | Lead river towns repaired; merged river essays ruled on. | closed by owner ruling 2026-12-04 |
| F4 | The drawn river climbs | Resolved: zero over-tolerance climbs on 2,329 drawn centrelines, segment interiors included. | closed by reviewer |
| F5 | The rim allowance funds cuts downstream | Resolved (pass 2). | closed by reviewer |
| F6 | A surviving lake and its outlet | All 313 standing lakes on 336 plates now drain. OPEN: seven filtered plates on the modelled catalog cross the rim higher than the original lowest-rim route (two of them did so before these repairs); on one, modelled 42 Software, the code cuts above the natural spill (0.494287) although a route at the spill (0.489046, 105 cells) is within budget. The builder's proposed one-argument switch does not do what the builder said: it undrains only Software. | ruled by the owner; corrected in `3894c9e`; accepted by the owner without independent re-review |
| F7 | The proofs certify a different plate | Covers the reported defects; the remaining limit is F6's (the filtered outlet tests allow a higher rim). | closed except as F6 |
| F8 | An ink dial rebuilds the reference terrain | Resolved (pass 2). | closed by reviewer |
| F9 | A seat past the farthest-move dial | Resolved: no displacement over 110 px. | closed by reviewer |

## Budget

Passes consumed: 3 of 3 (the owner's exception). Workflow: CLOSED 2026-12-04. Reviewer assessment: Return at `9e2d573`, on F6 alone. Owner acceptance: accepted after a specified correction (`3894c9e`) without independent re-review.
