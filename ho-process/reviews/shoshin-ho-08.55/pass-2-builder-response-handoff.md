# Repair handoff — shoshin-ho-08.55, after pass 2

- **Recipient:** the builder, Claude Opus 5.5, hc t16v. Action: repair round 2 of 2, the last.
- **Review state:** pass 2 of 2 complete, assessment Return. No reviewer pass remains; whether a third checks this round is Andrew's decision, so write the response for a reader who was not here.
- **Report:** `pass-2-report.md` beside this file. Each open finding gives its counterexample; reproduce it before and after your change.
- **Authority:** Andrew's unattended-run instruction allows two repair rounds, and on 13 December he told the coordinator to continue.

## Repair

- **F1** Before a previously published catalog id is reused, or its overlay patch or `source_kinds` entry applied, require a positive producer match, including after an earlier import dropped the work. The counterexample: a new `essay/interference` must not receive the retired repo's name, hero, importance or ordinal. A different producer on a retired id stops the import and names both.
- **F2** Resolve references against the eligible works of the final catalog, using the media the catalog keeps, so lookup and reconciliation agree. When no candidate qualifies for a family summit, clear and report it as F3 rules; stop only when two eligible works really remain.
- **F4** One promotion rule for local and overlay-authored records: on the draft-to-published transition the work takes the producer's status and the producer's `publication_date`, even where a local date exists, and the report names the old and new date.
- **F5** A ranked archived town's beat carries the same date fallback as the unranked branch; no beat date is null.
- **F6** The bridge matrix gets an independent expectation: derive the crossings from the routes and the water, not from the finder's own output, and assert a deck for each, so removing one returned bridge fails the test. Add the discriminating delta witness the reviewer found (imported neutral seed 7, the Three Hours–Hōzō river deck, 12.00 px growing to 21.80 px with a 30 px fan) and correct Reflect's account of the seed-1 crossing, which is a lake deck. Reflect says which checks run on all eight seeds and which on named seeds.
- **F9** Apply the publication rule wherever a venue shows an essay as its publication: residence, the collected-essay outline and the capital's extra landmark each ask whether the venue published that essay. A draft placed on the map is drawn as a town and is neither a resident nor an outlined collected essay. `isPublished` honours `source_status: published` with a date, as the validator does. Test the resulting town and outline, not only the count.

## Not in this round

- **F10** stays as repaired. The reviewer confirmed it and recommends Andrew ratify it; do not touch it.
- **F11** and the eight held seed cases stay held.

## Limits and return

Unchanged from round 1. `works.json` must not change; say so with its checksum (`65762d27…7f5d`). Write `pass-2-builder-response.md` beside this file, update Reflect, do not flip the ho's status. Then `hc send t162 "shoshin-ho-08.55 repair 2: <commit range>, <hook result>, <response path>"`.
