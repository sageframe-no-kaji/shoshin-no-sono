# Repair handoff — shoshin-ho-08.56-58, after pass 2

- **Recipient:** the ho-08.58 builder, Claude Opus 5.5, hc t187. Action: repair round 2, the last.
- **Review state:** pass 2 of 2 complete, assessment Return. Eight findings closed; F04 and F07 remain. No reviewer pass remains, so write the response for a reader who was not here; whether a third pass checks it is Andrew's decision.
- **Report:** `pass-2-report.md` beside this file. Reproduce each counterexample before and after your change.

## Repair

- **F04** The return target belongs to the visit, not to the work. Each history entry that opens a card remembers the control that opened it; closing a card, or arriving at it by back or forward, returns focus to that entry's own opener. Where that control no longer exists (a search has since hidden it), focus goes to the work's name in the index if it is listed, and otherwise to the column's heading. Witness the reviewer's sequence on the real page at seed 99: Sutra from its index row, close; Shodō from its road; Sutra from Shodō's related row; Back three times; close; focus is on Sutra's index row.
- **F07** The unwrap helper parses structure, not text. It removes exactly the wrapper elements it names, matched to their own closing tags by nesting, and removes `data-work` only as an attribute of an opening tag, never from inside another attribute's quoted value. Add the reviewer's two counterexamples as tests that must now differ, and the aria-label case as a test that must be left alone. Re-run the sixteen identities and the three opening traces and state the result.

## Limits and return

As before. Commits prefixed `ho-08.58: review repairs — …`, no AI attribution. Update the Reflects you touch. Write `pass-2-builder-response.md` beside this file, then `hc send t162 "shoshin-ho-08.56-58 repair 2: <commit range>, <hook result>, <response path>"`.
