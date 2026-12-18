# Shoshin no Sono · ho-09.2 · A reload draws a new map

**Return.** Two ordinary navigation sequences bring back the garden from before the reload. A third, very rare case lets the new roll repeat the immediately preceding seed.

- Cycle `shoshin-ho-09.2`, ho review, full pass 1 of 2. Dispatch `shoshin-ho-09.2/pass-1/93c0d63`. One pass remains.
- Reviewed `ce3a385d10cf09378d2d8f5d0ba7166be1b03dff..93c0d63524b27d71ba93e572c470eefab562b2a8` in the clean detached checkout `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09.2-review`. Source paths below resolve there. All findings apply to that endpoint.
- Governing package `ho-system` commit `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`. Verified all 15 files and the file set against [the manifest](instructions-manifest.sha256). Used [the pinned copy](instructions/SKILL.md).
- Requirements at the endpoint are `AGENTS.md` and `ho-process/hos/ho-09.2-a-reload-draws-a-new-map.md` lines 19–57, superseding ho-08.67 Decision 5 for reloads. [Review context](review-context.md) records Andrew's rulings for plain and hard reloads, internal navigation and named seeds.
- Fresh GPT-family Codex reviewer, hc t43. My runtime and the launch record confirm an independent session with the initial handoff only. The coordinator's session record in the context identifies Claude Opus as builder and Claude Fable 5.2 as coordinator and ho author. I read requirements and implementation before Reflect.

## Findings

### F01 — Back restores a superseded garden from the browser's page cache

Implementation defect · Moderate · Confirmed by reproduction · Must fix

`src/main.js:72–74,1091–1092,1230–1240` and `src/gate.js:500`. Decisions 1–2 and Done lines 50–51 require the garden the reload drew on a return, at rest.

In full Chromium, start on unseeded Garden A. Let it settle, click About, then Garden, then reload to draw B. Wait for B to settle. Go Back twice through About to the original Garden entry, then Forward twice. Both Garden addresses are identical and unseeded.

| Step | pageshow.persisted | Stored seed | SVG hash | Elements |
|---|---|---|---|---|
| Original and link return | false | 384230762 | 1947630014 | 17297 |
| Reload | false | 1277399305 | 1824082936 | 17219 |
| Back to original | true | 1277399305 | 1947630014 | 17297 |
| Forward to reloaded | true | 1277399305 | 1824082936 | 17219 |

Back showed A while the tab held B. The browser restored a whole live document, so the module never chose a seed again. The history listener renders the view without reconciling the existing plate with storage. The builder's route creates the other Garden entry *after* reload, so both entries already have B. A seed check alone also misses this discrepancy.

Reproduce with Playwright `chromium.launch({channel:'chromium', ignoreDefaultArgs:['--disable-back-forward-cache']})`, a static loopback server without cache directives and reduced motion. Record the persisted flag on each pageshow via an init script. Use browser `history.back()` and `history.forward()` one step at a time. Confirm actual persisted restoration. The headless shell control with the same switch omitted from default arguments reloaded the document on traversal (`back_forward`, persisted false) and correctly showed B both ways.

**Required outcome.** On restoration of a superseded unseeded page, show the current garden at rest. Preserve a named seed's precedence and prevent an older opening or save from reclaiming the garden. Verify the displayed drawing on a real persisted restoration without making the page reload itself.

### F02 — Leaving Cartography through About loses the reload's seed

Implementation defect · Moderate · Confirmed by reproduction in Chromium and WebKit · Must fix

`src/main.js:72–74,559,1128,1175–1178,1239–1240`. Decisions 1–2 cover a reload without a garden seed and navigation through Cartography. The island's own seed is separate under Decision 4.

Let Garden settle, click Cartography, wait for the island, reload at `?table`, then wait for the island again. Click About and use its Garden link. Compare with a second Table reload followed by Garden directly. Reduced motion, island status Seed 11 throughout. Waited a further 700 ms in Chromium and 3 s in WebKit after island markup and status appeared.

| Engine | Original seed | Reload logged | Garden via About | Second reload logged → direct Garden |
|---|---|---|---|---|
| Chromium | 1748043741 | 1373050025 | 1748043741 | 514263415 → 514263415 |
| WebKit | 1103520479 | 1037310237 | 1103520479 | 980363416 → 980363416 |

The unseeded reload chooses a fresh seed but the page keeps it only when drawing starts. While the Table faces up, `atRest()` is false on reload, so the page skips even the delayed call. The garden SVG stayed empty and storage still held the original seed. About discards the pending selection. The Garden link restored the old drawing (same hash and node count as before). Going straight to Garden starts the opening in the same document and keeps the new selection.

**Required outcome.** Carry the reload's selection across internal navigation even when the garden has yet to appear. Preserve its first opening and the separate island rebuild. Simply marking an unseen opening spent would lose the opening.

### F03 — A new roll can equal the previous seed

Implementation defect · Minor · Confirmed with controlled input · Must fix against Done line 49

`src/kept-map.js:23–29,38`, wired at `src/main.js:74`. The first roll may legally return the seed already in the tab. The new helper discards that comparison value. The increasing rolls in `tests/kept-map.test.js:52–63` cannot expose the case.

With an in-memory storage stub, call `tab.keep(42)` then `seedsAfter(keptFor(tab, true), () => 42)()`. Observed 42. In Chromium, after an unseeded first load, an init script supplied `(previous + 0.5) / 0x7fffffff` for just the first Math.random call from `src/kept-map.js` on reload and immediately restored the original function. Both draws had seed 332912963, hash 1947824139 and 15749 elements. The collision was forced, not observed by chance. A uniform roll repeats the previous in-range seed about once in 2.15 billion draws.

**Required outcome.** Ensure an unseeded reload differs from the immediately preceding known seed even if the first candidate repeats. This concerns only the adjacent pair with usable storage. It does not require global uniqueness or changing the New map control.

## Verification

Samu, 18 December 2026, Node 24.23.0, npm 11.21.3. Reviewer results below are the retained log summary for `93c0d63`. Inline browser probes ran from the review checkout via Node standard input using the context's Playwright installation, 1440 × 900, static files on ephemeral 127.0.0.1 ports. All probes exited 0 and closed their servers and browsers. They logged observations, so exit 0 includes the counterexamples above. At rest I waited for the root opening state to read `rest` plus 500 ms. Hashes fold the map's innerHTML from zero with `(Math.imul(h,31)+c.charCodeAt(0))|0` for each character. Counts are all descendant elements.

| Command or procedure | Result | Evidence and limits |
|---|---|---|
| `npm run validate`, `npm run lint`, `npm run typecheck`, `npm test` in sequence | Each exited 0 | 78 works valid, ESLint and strict TypeScript clean, Vitest 4.1.12 fast tier 59 files, 1262 passed, 4.95 s, no coverage |
| Reload twice in Chromium 160.0.8195.19 and WebKit 27.2 | Both showed a visible compass and nonempty map before rest on each reload | Reduced-motion first visit, normal motion on reload, second reload during the first opening. Chromium 2051075612 → 627384584 → 1161540677. WebKit 897401646 → 1606536338 → 863953426 |
| After second reload, About → Garden, Back twice, Forward twice | Link and both history returns at rest with the same stored seed, arriving marker and SVG hash | Chromium 1252256236 / 17352 nodes, WebKit 1814105324 / 17319 nodes. Earlier history entry tested separately in F01 |
| Load and reload `?seed=0&theme=craft&q=ho&work=ho-system`, press New map, reload | Both pinned draws matched within each engine. New map dropped seed. Reload changed it again and retained the chip, search “ho” and Ho System card | Chromium 0 → 0 → 173214986 → 1855961465, 143 pale/gone marks on last draw. WebKit 0 → 0 → 1930831219 → 87401583, 145 marks. Reduced motion |
| Make sessionStorage getter throw SecurityError, navigate unseeded and reload | Distinct maps without storage in both engines | Chromium 27661211 → 1465827152, WebKit 525471253 → 26863809. Reduced motion |
| Builder's `npm run test:proofs` at `a7d2646105efc87020c8079850fc11552a033046` | Builder reports success. [Log](proofs-a7d2646.log) shows 69 files passed, 2189 tests passed, 4 skipped, 97.15% statements, 93.33% branches, 97.79% functions, 97.86% lines | Only ho text changed afterward. No numeric exit in log. Browser entry excluded by configuration, Python server excluded after parse warning. No independent proof rerun per context |

## Scope and acceptance coverage

- Inspected all changed production, test and README lines, the Gate's seed precedence and history writes, the Cartographer's initial and subsequent seed calls, the opening, storage, compressed drawing recovery and Table entry. No new URL access outside the Gate, catalog parsing, build step or Cartographer side effect. The timeline change records the open ho.
- Decisions 1–2 remain blocked by F01–F03. F01 and F02 concern different points in the lifecycle. F01 restores an obsolete document after a completed draw. F02 loses a selection before drawing starts.
- Decisions 3–4 held in the named seed, New map, chip, search and card probes. The Table showed its island again. Inspected the reload bypass of the island cache at `src/main.js:463–464` and the Table start path. Did not instrument worker counts.
- The builder reports two completed normal openings per engine. I exercised supersession and completion. I did not separately drive a hard-refresh keyboard command, Safari itself or every essay link. The same navigation timing check handles both reload types. Andrew's Safari look, K4 and K6 remain outside this pass.
- Record clarification only. Decision 3 at line 31 and the context carry Andrew's ruling. The earlier pending language at lines 72 and 76 of the ho is stale. No new ruling is needed.

## Finding ledger

| ID | Previous | Current | Disposition |
|---|---|---|---|
| F01 | New | Persisted document shows the old garden | Must fix, verify real cache restoration |
| F02 | New | About discards the Table reload selection | Must fix, compare direct and indirect returns |
| F03 | New | Controlled repeated roll reproduces the old map | Must fix, cover adjacent repeat |

## Closure

Return · awaiting fixes · one reviewer pass remains. No owner acceptance recorded. The coordinator owns reconciliation and builder dispatch. The review checkout remained clean. No repairs, commits, pushes or deployment.

## Handoff

[Prepared handoff for the coordinator and builder](pass-1-handoff.md)
