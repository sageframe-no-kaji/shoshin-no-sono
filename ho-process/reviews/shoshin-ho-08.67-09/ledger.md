# Review ledger · ho-08.67 and ho-09

Pass ceiling 2. Coordinator Claude Fable 5.2, hc t2b. Instructions pinned in `review-context.md`.

| Pass | Dispatch | Endpoint | Reviewer | State |
| --- | --- | --- | --- | --- |
| 1 | shoshin-ho-08.67-09/pass-1/683b565 | 683b565 | GPT-6.2-Sol in Codex, hc t2j | Return. F01, F02. See [pass 1 report](pass-1-report.md). |
| 2 | shoshin-ho-08.67-09/pass-2/020ecff | 020ecff | GPT-6.2-Sol in Codex, a fresh session, hc t2k | Return. F01's cases and F02 verified; F03 open, brought in by the repair of F01. See [pass 2 report](pass-2-report.md). |

Both findings were accepted and repaired by the builder in `020ecff`: [response](pass-1-builder-response.md). A first launch of the reviewer (t2g, t2h) was stopped before it read anything, to restart it with `--no-daemon` and from the home folder; no pass was spent.

Both passes are spent. F03 (the repair read the browser's address outside the Garden Gate) was accepted and corrected by the builder in `c0d5b64`: `gate.leadsAway` and `gate.leave`, tested in `tests/gate.test.js`, with the linked return measured again in Chromium and WebKit. No reviewer has seen that correction. Acceptance, or a third pass, is Andrew's.

The pinned instructions are ho-system commit `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`; the copy the reviewer read is not kept here, its hashes are.

The full run at `020ecff` was stopped when F03 came in, so there is no `proofs-020ecff.log`. The run that counts is at `c0d5b64`.

### Owner disposition · 2026-12-17

Andrew accepted ho-09 with "push and go live when the tests pass", with no third pass. The reviewer's assessment of pass 2 stands as Return. F03's correction, and what was built after the review (ho-09 Decisions 6 to 8), were not independently reviewed. Proofs green at `b8b64d7`.
