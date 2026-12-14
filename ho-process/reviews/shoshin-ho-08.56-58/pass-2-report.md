# Repair review of Shoshin Ho-08.56 through Ho-08.58

**Assessment — Return.** F04 and F07 remain open. Revisiting the same work through browser history can return keyboard focus to a different work. The identity test can certify two plates as equal when their labels belong to visibly different SVG groups. Eight findings close for this pass, including F02 under the interim ruling.

Pass 2 of 2, dispatch `shoshin-ho-08.56-58/pass-2/1bc01e8`. Workflow stopped at the ceiling. Andrew retains acceptance. Original opening `e69c30d51d2ce5d3936892c3f67826368a4e7e5b`. Reviewed repair range `49ccea256c456e55ba46f5676fd72322b1770f29..1bc01e8fce01a122628720706c37c5c1bdf1a9e7`. Source locations below resolve against the detached checkout at `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-review-08.55`.

The dispatch and session ledger identify the three original builders and the repair builder as Claude Opus 5.5. I reviewed in a fresh GPT-family Codex session independent of pass 1, design and implementation. I used the pinned Ho System skill at commit `fd1e6851d6a436c54297b9524e77a4fe6d0429c9`. The live repository HEAD was `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`; its review skill subtree and the pin both resolve to `5e2071119f8f58958c8707767f83580834e2f1be`, with a clean package diff. The governing requirements are the three endpoint Ho documents, the owner’s design rulings, and the repair rulings in [the packet](review-context.md). The [pass-1 report](pass-1-report.md) carries the original scope map. This pass covers its ten findings and the consequences of their repairs.

## F04 — History loses the opener when the same work is visited twice

Moderate implementation defect, confirmed, must fix. Ho-08.58 Decision 1 assigns return focus to the name that opened the card. At `src/main.js:178` opener identity is indexed by work ID. Clicking in the column records an element at line 357. Selecting a related card records the previous card’s column opener under the related work’s ID at line 383. Returning through history reads the last value for that ID at line 188. Two history entries for Sutra can therefore share one slot while requiring different focus targets.

I reproduced this on the real page at seed 99 with reduced motion and keyboard activation. Open Sutra from its index row and close it. Focus returns to that row. Open Shodō from its road, then follow its related-work button to Sutra. Press Back three times. The observed URL selections were Shodō, no work, then Sutra, and focus was on the restored Sutra heading. Close that card. The browser reports the focused element as the Shodō road button. The earlier Sutra visit had been opened directly from its own index row, which still exists. The builder’s check of a single related-card visit cannot distinguish these two histories.

The distinct-work sequence from pass 1 now succeeds in the builder’s before/after browser record. The info-button branch also closes: the filter rendering key omits map-only changes, so the opening can finish without replacing the focused button. I focused the Theme info button during the seed-417 opening. The same button retained focus at rest and its note remained displayed. The remaining defect concerns repeated visits. Preserve the opener for the particular visit restored by Back or Forward, including inherited openers when selecting a related work. Closing that visit should return to its own column control.

## F07 — The plate comparison can discard the wrong group boundary

Moderate evidence gap, confirmed, must fix. Ho-08.56 Decision 4 requires the comparison to strip only introduced markup. The repair preserves the literal text from pass 1. It locates the names group’s opening tag, then removes the last closing group tag in the terrain without checking nesting (`tests/fixtures/unwrap-plate.mjs:65–67`). The identity suite hashes this output and the opening trace reuses the same helper for its final frame.

The following two terrain fragments are valid SVG. In the first, only A is dimmed. In the second, both labels inherit the opacity of their enclosing group. I passed each fragment to the endpoint’s exported `unwrapPlate` between the same terrain, empty floor and furniture wrappers.

```xml
<g opacity="0.2"><text>A</text></g><g id="plate-names"><text>B</text></g>
<g opacity="0.2"><g id="plate-names"><text>A</text></g><text>B</text></g>
```

Both returned exactly `<g opacity="0.2"><text>A</text></g><text>B</text>`. A second independent input reaches the attribute matcher at line 50: `<text aria-label='Open data-work="Example"'>X</text>` became `<text aria-label='Open'>X</text>`. The apparent attribute occurs inside the accessibility label’s quoted value.

I also tested the actual unfiltered seed-99 plate entirely in memory. Move only the opening token `<g id="plate-names">` immediately before the closing tag of the preceding top-level terrain group whose transform is `translate(372.3,267.3)`. Keep every other character in place. The names group is now empty, and the later label elements are descendants of the translated group. The original and altered markup both produced the stored SHA-256 `c800ac80a954d22d1ff4fb260f9b24df0bdef7c92b1d598190a1bbb2fa2cea83`. This demonstrates a false pass for the actual reference comparison. The alteration exists only in the probe.

The affected claim is the strength of the identity evidence. The comparison should match element boundaries and actual attributes, reject an unexpected wrapper position, and preserve every remaining original byte for the existing hashes. Add a witness where the shifted close changes which label inherits opacity. The raw reference fixtures are unchanged in the repair range.

## Remaining ledger

| ID | Disposition at the repair endpoint | Evidence |
|---|---|---|
| F01 | Closed | I rendered the range section for all seven real Constructive Interference members. Each contains the family homepage anchor. The import-fixture test also restores its companion-route assertion. |
| F02 | Interim rule met | The Indexer checks the family’s named member, then the Sageframe ruling where the family has no declared summit. I checked Pālana, Keisaku, Blueprint and Impedance. Peers have no inferred summit. A family site, where present, remains a separate external destination. |
| F03 | Closed | The lake takes its fitted resting size before the zoom factor is applied. The floor caption and its offset scale with type. The full ground still scales the line. My seed-99 browser measurements, in CSS px at rest / 2× / return, were 9.09 / 9.09 / 9.09 for the work label, 6.54 throughout for the caption, 4.35 / 4.34 / 4.35 for the chord-limited lake name and 6.20 throughout for the elevation. |
| F04 | Open in part | Info note and distinct-card example repaired. The repeated-work history counterexample above still misdirects keyboard focus. |
| F05 | Closed | With a zero-result search I activated all five road jumps and all five folded door jumps at 1280 × 800. All target headings were visible. In the open column their tops ranged from y=461 to 697 between the search foot at 431 and the viewport bottom at 755. In the folded column the corresponding range was 310–546 between 281 and 755. Visibility of the selected door and its empty state meets “See all reaches its door.” Ho-08.57 Decision 4 specifies the destination, with no required alignment to the search field. |
| F06 | Closed | Selection and the denominator use the same eligibility predicate. I exercised all 128 subsets of the seven actual statuses, each with an empty, matching and missing search (384 cases). Every result count was within its denominator. The builder’s page record shows 79 of 79 for the all-status URL and the original 75 works, 67 mapped, at default. |
| F07 | Open in part | The original visible-text counterexample is repaired. The shared comparison still admits false equality for structurally different terrain. |
| F08 | Closed under the clarification | Ho-08.58 Decision 2 now expressly preserves referential integrity. On an in-memory catalog with a new missing relationship target, I observed the Indexer throw and the validator report the dangling target. The card receives only relations returned by the Indexer. |
| F09 | Closed | The tester calls the Gate for the explicit-layer decision, then applies saved layers. Independent probes rejected `render-mode`, `ISO` and a value containing `iso`; bare `iso` and percent-encoded `hachure` were recognized. Builder page evidence confirms the default hachure on the original failing URL. |
| F10 | Closed | The actual endpoint ESLint API reports the builder’s capture path under `ho-process/pre-work/ho-08.58` ignored and `src/main.js` included. The standard lint command passed in the review checkout. |

## Verification and closure

I ran the four required commands once, serially, on the detached endpoint, using macOS and Node v25.2.1. Validate exited 0 with 79 valid works. ESLint and the strict TypeScript check both exited 0. Vitest 4.1.12 with V8 coverage exited 0 after 848.72 seconds. All 50 files passed, with 1,963 tests passed and 22 held skips. Overall coverage was 96.86% statements, 93.18% branches, 97.27% functions and 97.57% lines. This includes the sixteen resting identities and three opening traces; the traces run on the virtual surface and clock. The two browser entries are excluded from coverage.

I ran the focused browser checks after coverage, against the detached checkout served on loopback, with an isolated headless Chrome profile, external requests blocked and focus emulation enabled. The reviewer’s scratch scripts and measurement logs are in `/private/tmp/shoshin-pass2-1bc01e8.Rh8hDL`. The complete Vitest output is in `/private/tmp/shoshin-1bc01e8-pass2-vitest-53262.log`. The procedures and decisive outputs above are sufficient to repeat the findings without those temporary files. The builder’s before/after logs and driver were inspected as supplementary evidence.

The prior limits on the look, cartography and held seed cases carry forward. No subagents, tracked edits or commits. The coordinator owns the ledger. Andrew can accept the two named limitations or authorize a bounded correction. There is no remaining pass in this cycle.

[Pass 2 handoff](pass-2-handoff.md)
