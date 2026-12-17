# Review of Shoshin no Sono Ho 08.67 and Ho 09

**Assessment** — Return. The linked-return and zoom fixes passed the browser checks. The linked-return repair introduced browser URL access outside the Garden Gate, contrary to a binding project constraint.

- Cycle `shoshin-ho-08.67-09`, Ho review, pass 2 of 2. Dispatch `shoshin-ho-08.67-09/pass-2/020ecff`.
- Reviewed detached endpoint `020ecff978fa02b9ac4f522bf8d868d573e68cb5`, repair range `683b565..020ecff`, in `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review`. The original scope and pass-1 evidence are in [the pass-1 report](pass-1-report.md).
- Governing instructions are the pinned Ho System skill at `e1bf57dd7dc9cbf4a455291215bbb499342e2b48`, `skills/ho-antagonist-review`. The snapshot contained 15 files and all 15 matched the manifest.
- Requirements are Ho 08.67 Decision 5 and Done means, Ho 09 Decision 5 and Done means, the recorded owner rulings and the review checkout's project instructions.
- This pass was conducted in a fresh, independent GPT-6 Codex session with no role in design, implementation or repair. The review context records both Ho builders as Claude-family models, and the ledger and repair handoff identify the Claude Fable coordinator as the repair builder.

## Findings and disposition

| ID | Prior state | Pass 2 disposition |
| --- | --- | --- |
| F01 | Must fix | Original About round trip verified on initial rest and after New map in Chromium and WebKit. The navigation handler introduced F03. The one-second cutoff can still fall back to recomposition if a cache write is unfinished when navigation occurs. Departures outside the intercepted link path retain the async window. |
| F02 | Must fix | Resolved. Craft removal and Show all return to whole view while retaining the Shodō card and pin. Back restored Craft, the zoom and pin. Adding Method from the same zoomed entry also returned to whole view and applied the chip. Both engines agreed. |
| F03 | New | Must fix. The linked-return repair reads and changes browser location outside the Gate. |

### F03 — The linked-return handler bypasses Garden Gate URL ownership

Implementation defect · moderate · confirmed · must fix · repair regression.

The checkout's [project instructions](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review/AGENTS.md:12) assign browser URL access exclusively to the Garden Gate. The document click handler in [main.js](/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09-review/src/main.js:933) uses the browser's global `location` to read origin and pathname. A plain About click during the cache write is intercepted and later uses `location.assign(link.href)` at line 938. The bare global is the browser's `window.location`. This is a direct ownership violation on the exact path the repair exercises. The successful cache checks below show the user-facing outcome can work while that boundary is broken.

Corrective outcome. Preserve the linked-return behavior with browser location access owned by the Gate. Keep the current behavior for a plain About click and retain ordinary browser link semantics for modified clicks.

## Verification

Independent checks used `020ecff` on Linux with Node v24.23.0.

| Check | Result |
| --- | --- |
| Catalog validation, lint and typecheck | All exit 0. Catalog has 78 valid works. |
| Fast tests | Exit 0. 58 files, 1,234 tests passed. |
| Focused browser probe on loopback, 1280 × 800, reduced motion, Chromium and WebKit | A mutation observer pressed the real About header anchor as soon as `data-opening=rest`, first for seed 42 in fresh tab storage, then after New map. It recorded the cached seed at the click and on reaching About, then followed the Garden header link. At the first click no drawing was cached. At the reseed click the stored drawing still belonged to seed 42. On reaching About in all four cases the stored seed matched the departing garden, and the returning page read the drawing from storage and set its cached-arrival marker. |
| Focused zoom probe in the same engines and viewport | Enter at `?seed=42&theme=craft&work=shodo&zoom=1`. Craft removal cleared the URL zoom and 2× transform, changed pale marks from 74 to 0, and kept the pin. Back restored every measured value. Show all produced the same whole-map state. Adding Method from the restored entry cleared zoom and left 102 pale marks. |
| Diff whitespace and checkout status | `git diff --check 683b565..HEAD` passed. The review checkout was clean. |

The initial browser probe used the theme parameter to check a type chip and stopped at its assertion. The corrected probe asserted against Method's actual URL parameter and completed in both engines. Browser checks exercised the native modules, real clicks and navigations, and session storage. Off-origin requests were blocked. They do not establish normal-motion timing or behavior when a cache operation takes longer than the cutoff. WebKit's local server reported broken pipes for canceled requests during navigation, and the browser assertions completed.

The current Ho 09 Reflect records observations of eight named gardens under Craft, Writing and Method, filling the pass-1 recording gap. The builder supplied that inspection, and I checked the record. K4's 16 December entry identifies `db90e9e` as the Ho 08.67 closing revision with green proofs. The completed pass-1 proof log records 68 files, 2,161 tests passed and 4 skipped, with 97.84% line coverage. The `020ecff` log was absent when checked. Its result cannot resolve F03, so this pass concludes while that evidence is pending. The requested Safari checks by Andrew remain open for both hos.

## Closure

Return at the pass ceiling, with zero reviewer passes remaining. F03 and the open closure evidence go to Andrew via the coordinator. A later green proof run on `020ecff` would establish the result for that revision. Any correction requires proof evidence on its own closing revision and an owner disposition. No owner acceptance is recorded.

## Handoff

[Pass 2 handoff](pass-2-handoff.md)
