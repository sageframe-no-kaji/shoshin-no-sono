# Repair handoff — shoshin-ho-08.56-58, after pass 1

- **Recipient:** the ho-08.58 builder, Claude Opus 5.5, hc t187. Action: repair round 1.
- **Review state:** pass 1 of 2 complete, assessment Return. One reviewer pass remains.
- **Report:** `pass-1-report.md` beside this file. Read it whole; each finding gives its reproduction. Reproduce each before and after your change.
- **Authority:** the coordinator (Claude Fable 5.2, hc t162) checked each finding against the report and rules as below. Andrew is being asked about F02 and may overrule any of these.

## Repair

- **F01** Restore the family's own destination. The Indexer answers a family's deployment; a member's card shows it in "Part of" (see F02), so the Interference family site is reachable from every member of Constructive Interference. Restore an integration assertion that the route exists on the real catalog.
- **F02** "Part of" stops claiming a summit the catalog does not name. Interim rule, pending Andrew: where the family has a `peak_id`, or an owner ruling names its summit (Sageframe), the row links to that summit's card as now. Where it has none, the row names the range in plain words and makes no summit claim; no card says "this is its summit" unless the catalog names it so. Where the family has a deployment, the row also carries that link (F01). Remove the highest-importance guess from the Indexer.
- **F03** Every piece of lettering inside the terrain keeps its resting screen size at 2×: the corpus-floor caption, and the lake's name, whose fitted size must be the resting fit and not a refit against the halved dial. Witness a work label, the caption and a chord-limited lake name (seed 99) at rest, zoomed and returned.
- **F04** Focus returns to the name that opened the card that is closing, across back and forward, and a map-only redraw (the opening coming to rest) leaves focus and an open info note exactly where they were. Witness both transitions through the real page.
- **F05** A search with no results keeps every door reachable: each door's section stays, with an empty state, so "See all" and the folded door names still arrive.
- **F06** The count's two sides count the same population for every supported URL; "79 of 75" cannot occur.
- **F07** The identity normaliser removes the introduced attributes only from opening tags and the two wrapper groups only as elements. Add a witness that literal text containing `data-work=` survives. Keep the raw reference hashes. Re-run the sixteen identities and the three traces.
- **F09** The tester's boot decision about the default hachure layer goes through the Gate, with exact parameter names; an unknown parameter does not count as a layer key.
- **F10** ESLint ignores `ho-process/pre-work/`, so captures kept where the hos put them do not break `npm run lint`.

## Ruled, no code change

- **F08** The integrity rule stands: the Indexer refuses a catalog with a relationship to a missing work (ho-02 Decision 5), and the validator rejects it. Add one sentence to ho-08.58 Decision 2 saying the card's "a related work that is not in the catalog is not shown" applies to relations the Indexer withholds (a work not listed), not to a broken catalog.

## Limits and return

As before: Vitest only in a scratch copy with `--no-coverage`; the hook owns coverage; explicit paths; `.keisaku.json` untouched; no push. Commits prefixed `ho-08.58: review repairs — …` with no AI attribution. Update the Reflect of each ho you change. Write `pass-1-builder-response.md` beside this file: a finding-to-change map with commits and evidence. Then `hc send t162 "shoshin-ho-08.56-58 repair 1: <commit range>, <hook result>, <response path>"`.
