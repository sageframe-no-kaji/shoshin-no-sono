# Review ledger · ho-08.55

Pass ceiling 2. Opening revision b01a186. Builder Claude Opus 5.5, hc t16v. Coordinator Claude Fable 5.2, hc t162. Review skill pinned in review-context.md. Andrew's unattended-run instruction of 13 December authorises up to two rounds of repairs without asking.

| Pass | Dispatch | Endpoint | Reviewer | State |
| --- | --- | --- | --- | --- |
| 1 | shoshin-ho-08.55/pass-1/909b07d | 909b07d | GPT-6.2-Astra high, hc t16w | Return. F1–F11 open. See [pass 1 report](pass-1-report.md). |
| 2 | shoshin-ho-08.55/pass-2/db83bbc | db83bbc | GPT-6.2-Astra high, hc t17g | Return. F1, F2, F4, F5, F6, F9 open; F10 repaired, awaiting Andrew's ratification. See [pass 2 report](pass-2-report.md). |
| 3 | shoshin-ho-08.55/pass-3/979e7c9 | 979e7c9 | GPT-6.2-Astra, hc t17p | Return. F2, F5, F9 resolved. F1, F4, F6 remain. See [pass 3 report](pass-3-report.md). |

After pass 1, one pass remains. The coordinator reconciled the eleven findings against the report's reproductions and cited code. Repair round 1 of 2, authorised under Andrew's unattended-run instruction, went to Opus in hc t16v: [repair handoff](pass-1-builder-response-handoff.md). Repaired: F1–F8, and F9 by restoring ho-08.2's publication rule. F10 is repaired only as a numerical guard that leaves every resting field unchanged; that scope is the coordinator's call and is Andrew's to overrule. Held for Andrew with no code change: F11, and the seed properties in the report's table.

Repair round 1 returned as `909b07d..db83bbc`; its hook passed. [Builder response](pass-1-builder-response.md). The coordinator confirmed the commits, a clean tree and that the catalog's 112 identities still equal the export's. Keisaku regenerated its export during the repair (now `c75e2c78…2c71`); the catalog was not re-imported, and moving the pin is Andrew's.

Both passes are spent. Pass 2 confirmed F3, F7 and F8 resolved and the catalog's bytes unchanged. Repair round 2 is authorised by Andrew's instruction but was NOT started: the coordinator's session reached its usage limit on 13 December. No reviewer pass remains to check a second round; a third pass needs Andrew. Ho-08.55 stays open.

Later on 13 December Andrew told the coordinator to continue. Repair round 2 of 2 went to Opus in hc t16v for F1, F2, F4, F5, F6 and F9: [repair handoff](pass-2-builder-response-handoff.md). F10, F11 and the seed cases are untouched and remain his.

### Owner rulings · 2026-12-13, evening

- **Third pass authorised.** Andrew: "that is fine." The cumulative limit is three for this cycle only; pass 3 reviews repair round 2 and its direct consequences.
- **F10 ratified.** Andrew: "I am sure that it is fine." The opening-frame guard at `src/field.js` stays as repaired in `c25df93`.

Repair round 2 returned as `db83bbc..979e7c9` (`e354a7b` code, hook passed). [Builder response](pass-2-builder-response.md). The catalog's bytes are unchanged. Pass 3, authorised by Andrew above, was dispatched to a fresh Codex session.

Pass 3 finished 13 December. All three passes and both authorised repair rounds are spent. F2, F5 and F9 are resolved; F3, F7, F8 were resolved at pass 2; F10 is ratified. Open: F1 (an id dropped by one import can be taken by a different producer on a later one), F4 (a standing overlay date patch overwrites the producer's publication date after promotion), F6 (the bridge proof accepts a crossing the finder wrongly refuses as too short). The committed catalog is unaffected by all three. Ho-08.55 stays open for Andrew: authorise separately scoped work, or accept the named limitations.

### Owner disposition · 2026-12-13

Andrew accepted ho-08.55 with F1, F4 and F6 as named limitations: "Accept - log them as issues." They are issues [1](https://github.com/sageframe-no-kaji/shoshin-no-sono/issues/1), [2](https://github.com/sageframe-no-kaji/shoshin-no-sono/issues/2) and [3](https://github.com/sageframe-no-kaji/shoshin-no-sono/issues/3). The reviewer's assessment at pass 3 stands as Return; the acceptance is the owner's. After acceptance the builder re-imported Keisaku's 79-work export inside the ho; that step was not independently reviewed. F11 and the eight held seed cases remain Andrew's to rule.
