# Builder response to pass 1

Repairs `683b565..020ecff` on `ho-09-chips-and-the-map`. Both findings accepted as stated.

| Finding | Change | Evidence |
| --- | --- | --- |
| F01, a return could rebuild a finished map | `src/main.js`: the map is handed to the keeper the moment it rests, with no two-second wait. The keeper compresses asynchronously, so a plain click on a link off the page waits for it, a second at most | `/tmp/claude-1000/s/958245829200/scratchpad/rep.mjs`: the About link clicked in the same task that sets `data-opening=rest`, then the essay's link back. Kept on leaving in all four cases (Chromium and WebKit; first map and after New map); the map stands 148 to 266 ms into the return |
| F02, letting a chip go kept the zoom | `src/main.js`: `toggleChip` clears the zoom whichever way the chip goes, leaving the side and the card. "Show all" did the same and is mended with it | Same script: Craft let go at `?theme=craft&work=shodo&zoom=1` gives no zoom in the URL, the whole ground, no pale mark, the card still open; back restores the zoom and the chip; Show all likewise |

Regressions looked for: the whole browser check (`check.mjs`) passes in Chromium and WebKit at `020ecff`. The commit hook's fast tier passed.

**The eight-garden record** is now in ho-09's Reflect. The pictures are in `/tmp/claude-1000/s/958245829200/scratchpad/g/`.

**Proofs.** At `683b565`: green, `proofs-683b565.log` here. At `020ecff`: running; its log will be `proofs-020ecff.log` here. Ho-08.67's closing revision `db90e9e`: the K4's build record of 16 December records the full proofs green on it.

Residual: navigation that is not a click on a link (a typed address, a bookmark, a new-tab key) inside the few tenths of a second the keeper needs still misses it, and the map is then worked out again as before. Safari itself is Andrew's.
