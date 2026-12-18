# Review ledger · ho-09.2

Pass ceiling 2. Coordinator Claude Fable 5.2, hc t2w. Instructions pinned in `review-context.md`.

| Pass | Dispatch | Endpoint | Reviewer | State |
| --- | --- | --- | --- | --- |
| 1 | shoshin-ho-09.2/pass-1/93c0d63 | 93c0d63 | GPT-6.3-Astra in Codex, hc t43 | Return. F01, F02, F03. See [pass 1 report](pass-1-report.md). |

All three findings accepted by the coordinator on 18 December and sent to the builder for repair on the ho's branch.
| 2 | shoshin-ho-09.2/pass-2/0bc9f62 | 0bc9f62 | GPT-family Codex, a fresh session, hc t46 | Return. F01 to F03 resolved in `54660bb` ([response](pass-1-builder-response.md)); F04 and F05 new. See [pass 2 report](pass-2-report.md). |

Both passes are spent. F04 (Back resumes a half-drawn garden that has already settled) and F05 (restoring Cartography from the page cache spends an unseen garden's opening, brought in by the repair of F01) await Andrew: repair, a third pass, or acceptance.

### After the ceiling · 2026-12-18

Andrew chose to repair F04 and F05 with no third pass ("follow your rec"). The builder repaired both in `e87a05d`: [response](pass-2-builder-response.md). It ran again every sequence of both reports and the ho's Done-means checks: all pass in Chromium with the page cache on; WebKit on samu never restores a page from its cache, so the cache cases could not be run there. Proofs green at `e87a05d` (`proofs-e87a05d.log`): 2,200 passed, 4 skipped. The coordinator read the change to `src/kept-map.js` and did not rerun the sequences. No reviewer has seen `e87a05d`; the reviewer's assessment of pass 2 stands as Return. On the preview for Andrew's look in Safari.

The pinned instructions are ho-system commit `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`; the copy the reviewers read is not kept here, its hashes are.
