# Builder response — shoshin-ho-08.56-58, pass 2 (repair round 2, the last)

- **From:** the ho-08.58 builder, Claude Opus 5.5, hc t187, for the coordinator (hc t162) and for Andrew. No reviewer pass remains. This page is written for a reader who was not here.
- **Answers:** `pass-2-report.md` under the rulings in `pass-2-builder-response-handoff.md`. Also carries two owner rulings made after review, outside the findings.
- **Commits:** on labs after `5e78ff0`:
  - `7c5f342`: F07;
  - `fe01675`: F04 and the main-link ruling;
  - `166b698`: the endeavor ruling and the re-import;
  - the docs commit that adds this file: the Reflects and this response.
- **Hooks:** `7c5f342`, `fe01675` and `166b698` each passed the pre-commit hook: eslint, tsc, and Vitest with the coverage thresholds, which include the sixteen identities and three traces. `166b698` also passed validate. The docs commit is Markdown only, so the hook skips its checks.
- **Suite:** in a scratch copy without coverage, the whole suite passed on the final code and catalog: 50 files, 1,977 tests passed, 22 skipped.
- **Evidence (gitignored):** `ho-process/pre-work/ho-08.58/repair-2/` holds the page witnesses and the F07 probe:
  - `repair-2.mjs`, the script;
  - `repair-2-log.txt`, its run against the checkout;
  - `before/repair-2-log.txt`, the same script against an export of `1bc01e8`, served on its own port;
  - `probe-f07.mjs` and `probe-f07.txt`;
  - `card-shodo-main-link.png`;
  - the endeavor re-import's report, its second run, and the field hashes.

  The witness was run last against the committed `166b698`.

## F04 — the return target belongs to the visit

**Counterexample, before (1bc01e8), seed 99, reduced motion, keyboard.** Open Sutra from its index row and close it; focus returns to the row. Open Shodō from its road. Follow Shodō's related row to Sutra. Back ×3 brings the URLs Shodō, none, then Sutra. Close: **focus on Shodō's road.**

**Change (`fe01675`).**

- *The Gate.* Every entry it pushes carries a fresh visit id in its history state (`shoshinVisit`), and a replace keeps the entry's own id. `currentVisit()` answers it, and null for the arrival entry.
- *The page* (`src/main.js`) keeps the opener per visit:
  - a column name records itself for the visit it opens;
  - a related or Part-of button gives the new visit the opener of the visit it was pressed in;
  - an entry that keeps the same card (a zoom, a chip) inherits the opener too.
- *Closing a visit's card* focuses its own opener. If that control no longer stands, focus goes to the work's row in the index if the index lists it, and otherwise to the column's heading, which is now focusable (`tabindex="-1"`).
- *Tests* in `tests/gate.test.js`: a push names a fresh visit and the arrival none; a replace keeps the visit; back brings it back; a foreign state names none.

**After (the checkout), the same sequence:** close → **focus on Sutra's index row.**

| Case on the page | Before | After |
|---|---|---|
| The reviewer's sequence | Shodō's road | Sutra's index row |
| Shodō → related Sutra → close | Shodō's road | Shodō's road |
| Shodō → zoom → close | Shodō's road | Shodō's road |
| Shodō from its row, a theme chip on the card redraws the index, close | Shodō's road | Shodō's new index row |
| `?q=zzzq&work=shodo` (no opener, not listed), close | Shodō's road | "Five Roads In" |

## F07 — the normaliser parses structure, not text

**Counterexamples, before (1bc01e8).**

- `<g opacity="0.2"><text>A</text></g><g id="plate-names"><text>B</text></g>` and `<g opacity="0.2"><g id="plate-names"><text>A</text></g><text>B</text></g>` both unwrapped to `<g opacity="0.2"><text>A</text></g><text>B</text>`.
- `<text aria-label='Open data-work="Example"'>X</text>` became `<text aria-label='Open'>X</text>`.
- The seed-99 plate with `<g id="plate-names">` moved before the close of the group at `translate(372.3,267.3)` hashed to the reference `c800ac80…`.

**Change (`7c5f342`).** `tests/fixtures/unwrap-plate.mjs` is now a tokenizer. It reads start tags with their attributes and quoting, end tags and text, and matches every start tag to its own end tag by nesting. It removes:

- the two wrappers, only as the plate's two top-level elements, in order;
- `#plate-floor`, `#plate-elevations` and `#plate-names`, only as bare wrappers that are direct children of the terrain, with the names last and the elevations holding only `<text>`;
- `data-work`, only as an attribute of a start tag.

Every other byte is kept. The proof and the opening trace share it.

**After.**

- The first opacity fragment unwraps as before; the second is refused (null), so the two differ.
- The aria-label is left whole.
- The reviewer's seed-99 probe, run on both helpers (`probe-f07.txt`): the old one gives the reference hash for the real and the moved plate; the new one gives it for the real plate and refuses the moved one.
- In `tests/plate.test.js`: the opacity pair, the aria-label, the moved real seed-42 plate, and refusals for a names group that is not last, that carries more than its id, or that is named twice.
- The raw reference hashes are unchanged, and **the sixteen identities and the three opening traces match.**

## Outside the findings — an owner ruling after review

Andrew, 14 December: a work's main link is its own site, not its code. A link to the work's own site or demo leads the road and "Where it goes". GitHub and container-registry links follow, and a work with only a repository links there as before.

**Change (`fe01675`).** The Indexer orders `links(id)`: own sites first, then code links (`isCodeLink`, by host: github.com, ghcr.io, docker.io, hub.docker.com, quay.io), each in catalog order. `mainLink` is the first.

**Tests on the real catalog:**

| Work | Leads with |
|---|---|
| atmarcus.net | `https://atmarcus.net` |
| Alone Together | `https://alonetogethercommunity.org` |
| Shodō | `https://shodo.sageframe.net` |
| Edelmore Diary | `https://edelmore.sageframe.net`, then its repository and its GHCR image |
| Blueprint, Maitri | unchanged |
| Keisaku | its repository |

A further test holds that no work leads with code while it has a site of its own.

**Page:** the roads at seed 42 now lead Pālana with `palana.sageframe.net` and Shodō with `shodo.sageframe.net`; before, both led with GitHub. Each card's "Where it goes" follows the same order. The ruling is recorded in the Reflects of ho-08.57 and ho-08.58.

## Outside the findings — a second owner ruling after review

Andrew, 14 December: no endeavor lists its repository. A work in the Endeavors door shows its own site and no code link, in its road or on its card. Because `works.json` is public, the repository must not be in the served catalog at all.

**Change (`166b698`).** An import rule in `scripts/build-works-next.mjs`, `withoutEndeavorCode`. For a work whose door is `endeavors`, it writes `repo` as null and drops every deployment that is a source repository or a container image (`isCodeLink`, shared with the Indexer). It runs after the producer's links merge, so neither the export nor a scaffold can bring one back, and it reports each removal.

**Re-import.** The frozen export is `ho-process/pre-work/ho-08.55/keisaku-public-2026-12-13.json`, SHA-256 `07d578a29a7f3216cf4fe64d21c7b22a2c546246c2dc94c8cc5dec6c9fbab985`, checked before the run.

- The importer without the rule reproduces the committed `works.json` exactly.
- With the rule, the diff is the four endeavors and nothing else:

| Work | `repo` | Deployments after |
|---|---|---|
| atmarcus.net | → null | `https://atmarcus.net` only (the GitHub row dropped) |
| Alone Together | → null | `https://alonetogethercommunity.org` only (the GitHub row dropped) |
| Blueprint for Creativity | → null | `https://blueprintforcreativity.com` only (unchanged) |
| Maitri Massage | → null | `https://maitrimassage.com` only (unchanged) |

- A second run over the new `works.json` is identical.
- The report's lines are in `repair-2/import-endeavors-report.txt`.

**Map geometry unchanged.** The field hash (peaks and heightfield) and the plate hash, before and after, for the eight proof seeds (`repair-2/field-hashes.txt`):

| Seed | Field (before = after) | Plate (before = after) |
|---|---|---|
| 12345 | `f648b53abbc226c7` | `ef527702ac8586f4` |
| 7 | `4831c225aa3befa8` | `a4b9f26411022740` |
| 2026 | `2dbb1d3d40fe12fc` | `d8bdeed7728eca64` |
| 1 | `b231dbbd373a3392` | `3906e0a470da1bd5` |
| 42 | `52a4a2ebc5ff4a24` | `23ac0eda5fb4651b` |
| 99 | `4256299a2cd31a04` | `cb8a7d7f53b42793` |
| 314 | `cf538b1cf1573e20` | `0378393eb55bd469` |
| 5150 | `9cb9a90ed560ccd5` | `02390540fe13a352` |

**Tests.**

- The rule on its own: a repo is cleared, and a GitHub and a GHCR row are dropped and named; other doors and code-free endeavors are left alone.
- Through the importer: an endeavor whose producer sends an SSH repo and a GHCR image comes out with its site alone.
- On the real catalog: no Endeavors work carries a repo or a github.com link, and each of the four has exactly its own site.

## Left for Andrew

- **F02's interim rule** (no summit unless the catalog or a ruling names one) stands until he rules on peer families.
- **Acceptance of the three hos** is his. No status was flipped.
