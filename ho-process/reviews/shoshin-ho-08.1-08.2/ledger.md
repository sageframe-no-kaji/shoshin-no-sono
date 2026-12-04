# Ledger — shoshin-ho-08.1-08.2

One joint ho review of ho-08.1 (the water) and ho-08.2 (the capital and the towns). Coordinator: the builder's Claude Code session, hc terminal `t10n`. Owner: the practitioner. Ceiling: 2 passes. Context: `../ho-08.1-08.2-review-context.md`.

| Pass | Endpoint | Governing instructions | Dispatch | Recipient | Delivery | Report | Assessment |
|---|---|---|---|---|---|---|---|
| 1 | `32b1ded` | `ho-system` @ `a683e7f`, export at `~/.local/state/ho-antagonist-review/a683e7f/` | `shoshin-ho-08.1-08.2/pass-1/d1` | Codex (GPT-6.2-Astra), hc terminal `shoshin-review` (`t110`) | prepared, sent, accepted and running 2026-12-04 (the first launch message was lost to a folder-trust prompt; read, then sent once) | [pass-1-report.md](pass-1-report.md) | **Return** (completed 2026-12-04) |

## Owner rulings

- 2026-12-04 — "I want you to use herdr and /ho-antagonist-review to fully run the antagonist review." Authorizes coordination and a reviewer in a herdr-core terminal. No repairs.

- 2026-12-04, after pass 1 — "No. The idea is to review on the hos, repair them, then close. That is my bad. Keep them in the hos they are in. I'd say fix everything." And: "with agents then send back." Authorizes: repair of F1–F8 inside ho-08.1 and ho-08.2 (both reopened, `status: draft`), on branch `labs`, by agents the coordinator starts; commits on `labs`; and pass 2 by the same reviewer. Supersedes the coordinator's proposal of a new ho-08.2.1. No push, no deploy.
- F3 and F6 were put to the owner with a recommendation each (F3: the river town keeps its bank and the neighbour moves; F6: a lake that survives a filter keeps its outlet). The owner answered "fix everything" without choosing otherwise; the repairs follow the recommendations, and the builder response says so for pass 2.

## Findings

From pass 1. No disposition is recorded until the owner rules; the coordinator's notes are the builder's reading, not a ruling.

| ID | Finding | Reviewer | Coordinator's note | Disposition |
|---|---|---|---|---|
| F1 | A town and its only building stand in the drawn sea (seed 42, tester settings) | Major, must fix | Confirmed by reading: `nudgeDry` returns early on any positive elevation and ignores the shore floor it is given | open |
| F2 | Buildings with dry centres still overlap ponds and river ink | Moderate, must fix | Plausible: only the centre point is tested, rivers are not tested at all | open |
| F3 | Town spacing moves a river town 100 px off its river (seed 2026) | Major, must fix | Plausible and listed by the builder as a lead; two owner rulings collide here, so precedence is the owner's | open |
| F4 | The smoothed, drawn river rises where its routed cells do not | Moderate, must fix | Not checked | open |
| F5 | The outlet's rim allowance pays for cuts further downstream | Moderate, must fix | Not checked | open |
| F6 | A lake that survives a filter can lose its outlet | Moderate, fix or rule | Not checked; may be an owner ruling | open |
| F7 | The seed proofs run on different terrain from the tester (no furniture reserves; blend 4 against the page's 3.5) | Major, must fix | Confirmed by reading: the proof passes neither `blendExp` nor the reserves | open |
| F8 | An ink-only dial rebuilds the reference terrain under a filter | Minor, should fix | Not checked | open |

## Budget

Passes consumed: 1 of 2. Workflow: awaiting fixes (repairs authorized 2026-12-04; pass 2 to follow).
