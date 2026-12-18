# Shoshin no Sono · Ho 09.2 · A reload draws a new map

**Return.** All three original reproductions now pass. Two other history sequences fail in Chromium. Back can resume a partially drawn map after that garden has already settled elsewhere. Restoring Cartography can also spend the opening of a garden that nobody has seen.

- Cycle `shoshin-ho-09.2`, ho repair review, dispatch `shoshin-ho-09.2/pass-2/0bc9f62`. Pass 2 of 2. Stopped at the ceiling.
- Opening `ce3a385d10cf09378d2d8f5d0ba7166be1b03dff`. Reviewed `93c0d63524b27d71ba93e572c470eefab562b2a8..0bc9f62ce34c1c55ba8a83557bdd63ef126178a2` against the original scope. The repair is `54660bb4b970a9b5435cf910284ee9b05805d006`. Only the ho text changed afterward.
- Source references resolve at that endpoint in the clean detached checkout `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09.2-review`. Requirements are `AGENTS.md`, `ho-process/hos/ho-09.2-a-reload-draws-a-new-map.md` lines 23–55 and Andrew's 18 December rulings in [the context](review-context.md). Named seeds take precedence.
- Used [the pinned instructions](instructions/SKILL.md), ho-system `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`. All 15 paths and hashes matched [the manifest](instructions-manifest.sha256).
- Fresh GPT-family Codex reviewer. Runtime and hc t46 launch record confirm a separate session with the repair handoff only. The [context](review-context.md) and [builder response](pass-1-builder-response.md) identify Claude Opus for implementation and repairs, Claude Fable 5.2 for the ho and coordination. No inherited deliberations.

## Findings at 0bc9f62

### F04 — Back resumes a half-drawn garden after the same garden has settled

Implementation defect · Moderate · Confirmed by reviewer reproduction · Must fix

Decision 2 and Done lines 50–51 require a return at rest. This is a missed case of persisted restoration adjacent to F01. The old page could already resume its animation before the repair. The new check in `src/kept-map.js:66` and `src/main.js:1246–1253` leaves this case unchanged. Equal seeds tell us which garden the page has, but say nothing about whether its drawing has finished. The handler returns before cancellation or recovery of the finished drawing.

In Chromium with normal motion, open unseeded Garden, reload, then click About about four seconds into the new opening. Click Garden and wait for rest. Go Back through About to the reloaded page, then Forward through About again. The seed stayed 1604921050. The stored finished drawing also named 1604921050 throughout traversal.

| Garden entry | Persisted | SVG hash | Elements | State |
|---|---|---|---|---|
| Link return | false | -1704751192 | 15,560 | Rest |
| Back to reload | true | -763103812 | 22,168 | Compass turning, no rest marker |
| Same page 2.8 seconds later | true | 1332071266 | 24,108 | Still opening |
| Forward to link return | true | -1704751192 | 15,560 | Rest |

The changing element count rules out a momentary stale frame. The visitor goes from a completed map back into construction. The same-seed unit test checks the seed decision alone.

**Required outcome.** On a persisted return to an unfinished drawing whose garden has already settled in the tab, show that finished garden at rest and stop the obsolete animation. Preserve an already settled page and named-seed precedence.

### F05 — Restoring Cartography consumes the new garden's opening behind the Table

Implementation defect · Moderate · Confirmed by reviewer reproduction · Must fix

Decision 1 and Done line 49 require the reload's opening. The [F02 disposition](pass-1-report.md) explicitly preserves it until the first view. This route is introduced by the F01 repair acting on F02's newly saved selection.

1. Let an unseeded Garden settle. Open Cartography and wait for its island. Click About, then Cartography. Reload there and wait for the island again.
2. Go Back twice through About to the earlier Cartography page. Confirm a persisted restore and leave the Table facing up for about two seconds.
3. Click About, then Garden. This is the first time the visitor sees the new garden.

In normal-motion Chromium the reload chose 1179199143. Its opening key was absent and its garden SVG empty. On the restored page the address still ended in `?table`, the island read Seed 11 and the stored drawing still belonged to 1604921050. Yet `shoshin:opening:1179199143` was already 1, the hidden garden had 2,885 elements and its compass was enabled. The first Garden visit went straight to rest with `data-arriving`, 16,229 elements, hash 1296897700 and no compass. A separate run starting at a settled Garden with reduced motion and switching to normal motion before Back produced the same loss for 541806741.

In `src/main.js:1254–1264`, `opened` belongs to the former garden. Because it was true, the handler calls `drawMap()` for the unseen one under the Table. The guard at lines 1157–1163 only defers a previously seen garden. Lines 1171–1184 mark the new opening spent before the held clock can advance it. The next document reads that marker at line 1134 and skips the animation. The seed itself is correct.

**Required outcome.** Keep the selection pending while Cartography covers a newly selected, unseen garden, including on a persisted restore. The first actual view should play its opening even after another trip through About. Continue to restore already drawn gardens at rest and preserve the island.

## Verification and coverage

Reviewer results at `0bc9f62`, 18 December 2026, Node 24.23.0, npm 11.21.3. This section and the observations above are the retained reviewer log. See [pass 1](pass-1-report.md) for the original scope map.

| Procedure | Result and limit |
|---|---|
| `npm run validate`, `npm run lint`, `npm run typecheck`, `npm test` in sequence | Each exited 0. 78 works valid. ESLint and strict TypeScript clean. Vitest 4.1.12 fast tier passed 1,268 tests in 59 files, 3.91 s, no coverage. |
| Builder's `npm run test:proofs` at `54660bb` | [Log](proofs-54660bb.log) records exit 0, 69 files, 2,195 passed, 4 skipped, 1,169.11 s. Statements 97.16%, branches 93.35%, functions 97.8%, lines 97.86%. Browser entry excluded by configuration, Python server excluded after parse warning. Verified unchanged executable inputs through HEAD. No independent slow run per packet. |
| F01 and F03 combined, reduced motion | Garden → About → Garden. Forced only the first roll from kept-map on reload to repeat, using (previous + 0.5) / 0x7fffffff and restoring Math.random. Both engines confirmed the override. Chromium 503310855 → 503310856, hash 874749649 → 2044298276. WebKit 2011078160 → 2011078161, hash -967497513 → 840660056. Back twice and Forward twice both matched the new drawing at rest, 16,559 and 16,267 elements respectively. Chromium persisted both documents. WebKit loaded them again. |
| F01 variations in Chromium | A persisted return to `?seed=0&theme=craft&q=ho&work=ho-system` matched its initial and reloaded hash -1959553060 while the tab kept 2093258483. Leaving 1524265451 mid-opening, completing it elsewhere, then reloading to 1797801599 and returning to the interrupted entry showed the new 17,226-element drawing, hash -1800193534. Drawing, seed and hash remained correct 3.5 s later. The builder's 45-second observation is separate. F04 omits that intervening seed change. |
| F02 indirect and direct returns, reduced motion | Reload at Cartography, wait for Seed 11, return via About, then repeat with direct Garden. Chromium kept 75955953 and 1784700285 respectively, WebKit 791342634 and 2012202207. Opening markers absent before turning, set after drawing. Stored drawing matched the selection each time. F05 adds restoration of another Table before the first view. |
| Repair source, tests and callers | Traced initial and resumed seed consumption through the Cartographer, Gate precedence, held clock, cancellation, drawing lookup and compression. The delayed-save test exercises the wanted check before storage replacement. The repeat test covers wrap to zero. No new URL reader, catalog parser, build step or Cartographer side effect. |

Browser procedures used Node standard input, the packet's Playwright installation and static files served on ephemeral 127.0.0.1 ports without cache directives. Chromium 160.0.8195.19 used channel chromium with the default `--disable-back-forward-cache` argument omitted. WebKit 27.2 used its default launch. Viewport 1440 × 900. Recorded `pageshow.persisted` by init script, traversed one history entry at a time and sampled after navigation plus 500 ms. Rest samples waited for the root opening marker to read rest plus 500 ms. Hashes use the pass 1 fold of the map's innerHTML, counts include all descendants. Four observation runs exited 0, including the counterexamples. Browsers and servers closed.

I did not run Safari, a distinct hard-refresh keyboard command or every original route again. The builder's normal-motion runs and pass 1 retain coverage of ordinary consecutive reloads and storage refusal. WebKit did not exercise persisted restores here. Andrew's Safari check and the coordinator's K4 and K6 remain separate.

## Finding ledger

| ID | Prior state | Current evidence | Disposition |
|---|---|---|---|
| F01 | Accepted | Superseded garden replaced on persisted traversal, including interrupted opening | Original defect resolved. F04 covers equal seeds. |
| F02 | Accepted | Table selection survives About and direct return | Original defect resolved. F05 covers a restored Table. |
| F03 | Accepted | Both forced repeats advanced and changed the drawing | Resolved |
| F04 | New, missed earlier | Equal seed, incomplete restored drawing | Must fix, owner decision at ceiling |
| F05 | New, repair regression | Hidden opening spent on restored Table | Must fix, owner decision at ceiling |

## Closure

Return. Workflow stopped after pass 2 of 2. No owner acceptance recorded. Recommend Andrew authorize a bounded correction for F04 and F05 with both navigation sequences as evidence before accepting. A further independent pass requires his explicit decision. Coordinator owns the ledger. No repairs, tracked edits, commits, pushes or deployment.

## Handoff

[Prepared for Andrew through coordinator t2w](pass-2-handoff.md)
