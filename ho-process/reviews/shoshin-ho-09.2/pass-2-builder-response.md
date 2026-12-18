# Builder response · shoshin-ho-09.2 · pass 2

Builder: Claude Opus, in the worktree `/Users/atmarcus/Vaults/sageframe-no-kaji-dev/shoshin-no-sono-ho-09.2` on the branch `ho-09.2-a-reload-draws-a-new-map`. The repairs are in `e87a05d` ("ho-09.2: repair review pass 2, F04 and F05"). The ho's Reflect records them in the commit after it. Nothing was pushed.

Both findings were reproduced on `0bc9f62` before the repair. After the repair, every sequence from both passes and the ho's Done-means checks were run again: in Chromium with the back/forward cache on, then in WebKit. The scripts are in `/tmp/claude-1000/s/001843985945/scratchpad/ho-09.2/`: `repro.mjs`, `check2.mjs` and `battery.sh`, with the full output in `battery-p2.log`. Chromium ran as `channel: 'chromium'` with `--disable-back-forward-cache` left out. The worktree was served from `127.0.0.1:8794` with no cache directives, at 1440 × 900.

## The repair

A page brought back whole from the cache now asks one pure function what to do: `restored()` in `src/kept-map.js`, unit-tested in `tests/kept-map.test.js`. `src/main.js` carries out its answer:

- **`stay`:** the page's own garden is settled, or nothing is drawn yet. The page is left as it is.
- **`settle`** (F04): the page shows its own garden half drawn. If that garden has since come to rest elsewhere in the tab and its finished drawing is kept, the old opening, compass and line are stopped and the finished garden is set at rest. If not, the opening goes on.
- **`wait`** (F05): the visit has chosen another garden, no one has seen it, and the Table covers it. The page puts away what it drew, draws nothing and spends no opening, so the garden's first view plays its opening, on this page or on another.
- **`draw`:** the F01 case, unchanged. The garden chosen since is drawn, at rest if it has been drawn before.

A named seed keeps its garden, as before. The island is not touched.

## F04: Back resumes a half-drawn garden after the same garden has settled

**Repaired in `e87a05d`.** The sequence is the report's, with motion not reduced.

- **Before** (`0bc9f62`): back restored the reloaded page with `persisted: true`, showing hash 17553786 with 26,775 elements while the compass turned. Three seconds later it showed 1401294410 with 28,929 elements, still opening. The link return had 17,239 elements.
- **After:** back gave `persisted: true` and hash 568929230, 17,599 elements, at rest with the compass still. That is the same hash and element count as the link return. It was unchanged three seconds later. Forward to the link return showed the same, at rest.
- **WebKit:** Playwright's WebKit here never restores from the cache (`persisted: false`). The page loads again and shows the finished garden at rest. The sequence passes, but the cache case cannot be exercised there.

## F05: Restoring Cartography consumes the new garden's opening behind the Table

**Repaired in `e87a05d`.** The sequence is the report's, with motion not reduced.

- **Before** (`0bc9f62`): the reload chose 670197318. On the restored Cartography page (`persisted: true`), `shoshin:opening:670197318` was already `1`, and the hidden garden had 3,332 elements. The first Garden visit after About came straight to rest (`data-arriving`) with no compass.
- **After:** the reload chose 2099554774. On the restored Cartography page (`persisted: true`, still `?table`), the opening key was absent and the hidden garden was empty. After About and then Garden, the compass was turning one second after the link, and the garden 2099554774 came to rest without `data-arriving`, so it drew with its opening.
- **WebKit:** the page loads again rather than being restored. The opening key was absent and Garden via About played the opening.
- **Not measured:** the island's own state was not instrumented beyond the address staying `?table`.

## Every sequence, after the repair

| Sequence | Chromium, page cache on | WebKit |
|---|---|---|
| F01 back/forward to the page from before a reload | pass, persisted | pass, not persisted (no cache in WebKit here) |
| F01 a `?seed=5` page brought back | pass, persisted | criterion not applicable: WebKit loads the `?seed=5` entry again, shows garden 5 at rest, and by Decision 3 a load of a named address makes it the one kept. The check expected the tab to keep the reload's garden, which holds only for a restoration. |
| F01 a page left mid-opening, brought back | pass, persisted | pass, not persisted |
| F02 Table reload, About, Garden, reduced motion | pass | pass |
| F02 the same, normal motion (opening plays) | pass | pass |
| F03 forced repeat of the previous seed | pass | pass |
| F04 | pass, persisted | pass, not persisted |
| F05 | pass, persisted | pass, not persisted |
| Done means, all nine checks | pass (returns by back and forward persisted) | pass |

In Chromium, with the cache on, the Done-means check counts a return as at rest when the page is brought back whole as it was left, or set at rest. Where storage is refused, a page brought back from the cache shows what it showed when it was left; every real load drew a new garden.

## Proofs

`npm run test:proofs` on `e87a05d`: green (exit 0) in 20:24; 69 files, 2,200 tests passed and 4 skipped; coverage 97.16 % statements, 93.36 % branches, 97.8 % functions, 97.86 % lines. Log: `proofs-e87a05d.log` here.
