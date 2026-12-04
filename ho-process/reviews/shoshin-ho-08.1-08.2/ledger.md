# Ledger — shoshin-ho-08.1-08.2

One joint ho review of ho-08.1 (the water) and ho-08.2 (the capital and the towns). Coordinator: the builder's Claude Code session, hc terminal `t10n`. Owner: the practitioner. Ceiling: 2 passes. Context: `../ho-08.1-08.2-review-context.md`.

| Pass | Endpoint | Governing instructions | Dispatch | Recipient | Delivery | Report | Assessment |
|---|---|---|---|---|---|---|---|
| 1 | `32b1ded` | `ho-system` @ `a683e7f`, export at `~/.local/state/ho-antagonist-review/a683e7f/` | `shoshin-ho-08.1-08.2/pass-1/d1` | Codex (GPT-6.2-Astra), hc terminal `shoshin-review` (`t110`) | prepared, sent, accepted and running 2026-12-04 (the first launch message was lost to a folder-trust prompt; read, then sent once) | [pass-1-report.md](pass-1-report.md) | **Return** (completed 2026-12-04) |
| 2 | `41ea43b` (repairs `32b1ded..41ea43b`) | same | `shoshin-ho-08.1-08.2/pass-2/d2` | Codex, hc terminal `shoshin-review` (`t110`), the pass-1 session | prepared, sent, accepted, completed 2026-12-04 | [pass-2-report.md](pass-2-report.md) | **Return** (completed 2026-12-04) |
| 3 | `9e2d573` (repairs `41ea43b..9e2d573`) | same | `shoshin-ho-08.1-08.2/pass-3/d3` | Codex, hc terminal `shoshin-review` (`t110`), the same session | prepared 2026-12-04 | — | — |

Builder response to pass 2: [pass-2-builder-response.md](pass-2-builder-response.md). Handoff: [pass-2-builder-response-handoff.md](pass-2-builder-response-handoff.md).

Builder response to pass 1: [pass-1-builder-response.md](pass-1-builder-response.md). Handoff: [pass-1-builder-response-handoff.md](pass-1-builder-response-handoff.md).

## Owner rulings

- 2026-12-04 — "I want you to use herdr and /ho-antagonist-review to fully run the antagonist review." Authorizes coordination and a reviewer in a herdr-core terminal. No repairs.

- 2026-12-04, after pass 1 — "No. The idea is to review on the hos, repair them, then close. That is my bad. Keep them in the hos they are in. I'd say fix everything." And: "with agents then send back." Authorizes: repair of F1–F8 inside ho-08.1 and ho-08.2 (both reopened, `status: draft`), on branch `labs`, by agents the coordinator starts; commits on `labs`; and pass 2 by the same reviewer. Supersedes the coordinator's proposal of a new ho-08.2.1. No push, no deploy.
- F3 and F6 were put to the owner with a recommendation each (F3: the river town keeps its bank and the neighbour moves; F6: a lake that survives a filter keeps its outlet). The owner answered "fix everything" without choosing otherwise; the repairs follow the recommendations, and the builder response says so for pass 2.

- 2026-12-04, after pass 2 — **Budget exception.** The coordinator reported the Return at the two-pass ceiling and recommended one more repair round and a third pass. The owner: "another round". Scope: this cycle only. New limit: one further repair round (F1 residual, F4, F6, F9) and reviewer pass 3; after that report the cycle stops. Commits on `labs` authorized as before; no push, no deploy.
- 2026-12-04 — **F3 ruled.** Asked whether an essay that has its own river may sit away from it when it merges into another town, the owner chose: "Yes, it may." A merged town stands on one spot; only its lead sits on a bank. No code change. This closes F3 without re-review of that point; the reviewer's pass-2 assessment of F3 as a requirement conflict is preserved.

## Findings

State after pass 2 (the reviewer's dispositions at repair endpoint `41ea43b`). Stable IDs; F9 is new in pass 2.

| ID | Finding | After pass 2 | Disposition |
|---|---|---|---|
| F1 | A town seat in the drawn sea | Sea cases repaired. Residual, new: spacing can put a seat in river ink (modelled seed 99, Agency: `everybody-is-lying` 0.112 px from a river centreline). Must fix. | repaired in round 2, awaiting pass 3 |
| F2 | Building footprints in water | Resolved on the required plates. | closed by reviewer |
| F3 | A river town moved off its river | Repaired for a river town that leads its settlement. A river essay MERGED into another town can lose its own bank (real 99 `the-same-lever` 117.67 px; modelled 314, 30.26 px in a river-led merger). | closed by owner ruling 2026-12-04: it may |
| F4 | The drawn river climbs | Not repaired: the fix and its proof test vertices; between vertices 34 of 112 drawn paths still exceed the tolerance (worst single segment 0.192 against 0.010). Must fix. | repaired in round 2, awaiting pass 3 |
| F5 | The rim allowance funds cuts downstream | Resolved. | closed by reviewer |
| F6 | A surviving lake loses its outlet | Real seed 99 Craft repaired. Of the 8 undrained filtered lakes left, the reviewer found an outlet within budget for 3 (modelled 1 Craft, 7 Infrastructure, 314 Methodology); 5 unverified. Must fix before any exception is ruled. | repaired in round 2, awaiting pass 3 |
| F7 | The proofs certify a different plate | Input mismatch and zero baseline resolved; the acceptance evidence stays partial where F1, F3, F4, F6 are open. | partly closed |
| F8 | An ink dial rebuilds the reference terrain | Resolved. | closed by reviewer |
| F9 | The final dry-seat adjustment can exceed the farthest-move dial (113.3 and 117.1 px against 110; one case predates the repairs) | New in pass 2. Must fix. | repaired in round 2, awaiting pass 3 |

## Budget

Passes consumed: 2. Ceiling raised to 3 by the owner's exception of 2026-12-04 (this cycle only); pass 3 reserved. Workflow: reviewing. One owner decision is open: F6's outlets over a rim crossing other than the lowest (see the pass-2 builder response).
