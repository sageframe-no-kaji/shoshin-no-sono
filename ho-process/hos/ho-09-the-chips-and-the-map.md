---
created: 2026-12-17
status: complete
type: ho-document
project: shoshin-no-sono
ho: "09"
kamae: 5
shape: ha
title: Chips and the map
description: A type or theme chip acts on the map; what does not match recedes, and its towns leave.
builds-on:
  - ho-process/hos/ho-08.67-new-map.md
---

# ho-09 — Chips and the map

Andrew, at launch: "Right now the chips do nothing to the map. They should, otherwise why are they there?" On 16 December he compared three treatments drawn on the real map, garden 42, with working chips: [Chips on the map](https://claude.ai/artifact/KA4ec15LEhvx73NdSQwPgE). He chose B: "B is DEFINATELY better … REALLY fucking good".

This ho builds the chips alone. The K4's ho-09 also holds a map that can be clicked, and moving about the map with what it shows at first. Each is proposed as its own ho after this one, and each still needs its talk with Andrew.

**Out of scope.** Pointing at and pressing the map; what shows at rest and on zoom; works without a name when no chip is on; pins for matches; lowering the mountains; any change to the types in the catalog.

## Think

### Decision 1 — What does not match recedes, and its towns leave (Andrew, 16 December).

With a chip on:

| On the map | Matches | Does not match |
|---|---|---|
| Mountain or island | as drawn | stays; its ground, name and beacon go pale |
| Monastery | as drawn | goes pale with its mountain |
| Town | as drawn | leaves, with its name |
| Road, trail, bridge | as drawn, when both its ends match | leaves if an end is a town that left; otherwise pale |
| Ridge line | as drawn, when both its mountains match | pale |
| Range name | as drawn, when any work in the range matches | pale |
| Height numerals | — | pale, all of them |
| Coast, sea, rivers, lakes, the lake's name, key, rose, cartouche | as drawn | as drawn |

Matching is `matchesFilter` (`src/filter.js`), the rule the index uses, so the map and the list agree. With no chip on, the map is exactly as it was.

### Decision 2 — The map is not drawn again.

This keeps Andrew's ruling of 15 December. Lowering the mountains was drawn as C: the coastline changed and matching towns moved. It is set aside.

### Decision 3 — The ground goes pale under a veil of the sheet's paper.

The veil lies over the hachures and contours and under the rivers and the sea, so the water keeps its ink without being cut out. It opens around each matching mountain with a soft edge; an island's opening keeps to the island.

The map changes once, under a copy of how it was, and the copy fades (`src/recede.js`). Easing the marks themselves was built first and taken out: Safari's engine painted the whole drawing again for every frame, two or three in the whole change. The beacons hold their breath while the copy fades, because each breath is a painting too.

The trial's settings are the starting point: 65 on its slider, which is a veil at 0.65 and pale marks at 0.38; openings 1.25 times a mountain's radius; 450 ms. Andrew, 17 December: "65 is correct". The rest are named constants, his to land.

### Decision 4 — A matching work without a name takes one where others have left.

Names already on the map stay where they are. A new name avoids them, the furniture, and the lake's and archipelago's names. A pale name it would cross leaves. A name set this way has six more places to try round its mark than one set at rest.

The trial's count, at most one work still unnamed under any single chip, was garden 42's alone. Over the eight gardens of the proofs it is none to two under most chips and up to three under Writing, where 12 to 18 works have no name at rest.

### Decision 5 — Where the chips reach (Andrew, 17 December: "yes", "yes!", "YES!").

- **While the map draws,** a chip turns the column at once, and the map recedes when it comes to rest.
- **Door chips act on the map too,** by the same rule, because they narrow the same list. The words typed in the search do not.
- **An open card's pin** stays at full ink, even on a work that has receded or left.
- **Full view and the zoom** show the map as the chips have it. A chip pressed while zoomed, on or off, brings the whole map back, and then the map recedes. "Show all" does the same.
- **With reduced motion** the change is immediate.

### Decision 6 — The column turns first, and then the map recedes (Andrew, 17 December: "whenever it changes it should have the flip").

A chip pressed on Door turns the column to Search. The turn was lost: the same press set every chip again and changed the whole map, and Safari's engine was still painting when the turn's time was up. Now only what differs among the chips is set, and the map recedes once the column has turned. With the column already on Search it recedes at once.

### Decision 7 — The chips are right from the first frame (Andrew, 17 December).

They stood in four rows until the page's type had arrived, and then in three. They are packed before each painting instead. Beside the column each group keeps the height of three rows, so on a wide window where two are enough there is a little empty space beneath them.

### Decision 8 — What the groups of chips mean (Andrew, 17 December).

A door is the one broad category a work lives in; its type is what kind of thing it is; its themes are what it is about. Chips of one group add to each other, and chips of different groups narrow each other. The doors' chips on Search are named "Door".

- Shodō's themes are human/AI collaboration, knowledge and sovereignty, so every work behind the Human/AI Collaboration door carries that theme.
- Constructive Interference is typed instrument and writing, and Sageframe on Medium writing. They remain publications, and their cards name their links as before.
- Aspirational Intelligence has no type until there is more art.

Keisaku holds the same. Shodō's themes are in its own state file; the two types are on Keisaku's branch `catalog-types`, not merged. **Until that is merged and its export made again, an import would take the two types away.**

## Execute

One session, in its own worktree on the branch `ho-09-chips-and-the-map`, from `main`.

- **The marks name their works.** Towns, names and beacons already do. Roads, trails, bridges, ridge lines, monasteries and range names gain the same in the modules that draw them. The plate gains an empty place for the veil.
- **A new module, `src/recede.js`,** decides what each mark does, from the works that match, and sets it on the map. The deciding is pure and tested apart from the page. It never reads the URL or the catalog file; `src/main.js` hands it the matching works.
- **The kept map** (`src/kept-drawing.js`) must also carry what placing a name needs. Its storage key changes, so a map kept by the older code, whose marks do not all name their works, is drawn again rather than used.
- **The finished map is kept at once,** where ho-08.67 waited two seconds, and a link pressed in that moment waits for it. Leaving just after the map settled lost it (review, F01).
- **The kept map is kept unreceded,** so a return puts the chips in force on it afresh.
- **The note beside Type** gets back the clause held for this day, "and the map marks them", in words that fit what the map now does.

### Done means

- Every row of Decision 1's table holds for every single chip, for a type with a theme, and for chips that match nothing.
- Turning every chip off leaves the map as it was drawn.
- It holds on a map just drawn, on a return, after a reload, after "New map", from an address with chips in it, zoomed, in full view, and on a phone.
- Apart from the added names of works and the veil's empty place, the plate's markup is unchanged: the plate identities and the opening traces match once those are taken out.
- The builder has looked at eight gardens, each under Craft, Writing and Method, and recorded what was seen.
- `npm run test:proofs` is green on the closing revision.
- Andrew has seen it in Safari on the preview, and the change moves smoothly there.

**Antagonist review: yes.** One review covers ho-08.67 and this ho, as Andrew ruled on 16 December.

## Reflect

*Filled by the builder, 17 December.*

- **Eight gardens, by eye** (12345, 7, 2026, 1, 42, 99, 314, 5150), each under Craft, Writing and Method, in Chromium. What matches stands out on every one, and the coast, the water and the pale names keep the garden itself. Where a matching mountain stands close to one that does not match, the opening takes in a little of its neighbour's slope. Under Writing one mountain stands, Pink Teaming, and the towns carry the map.
- **Checked in Chromium and in WebKit,** Safari's engine: every case under "Done means" but Safari's own, with quick presses, a chip pressed while the map draws, and a pin on a town that has left.
- **How it moves.** In Chromium about 30 frames in the half second. In WebKit on samu, which draws without a graphics card, 13 to 18, beginning about half a second after the press. Safari itself is Andrew's to look at.
- **Reviewed** with ho-08.67 by Codex, two passes, both Return (`ho-process/reviews/shoshin-ho-08.67-09/`). Three findings, all repaired: a map left just after it settled was lost; letting a chip go kept the zoom; and the repair of the first read the address outside the Gate. The last repair, `c0d5b64`, has not been seen by the reviewer.
- **The proofs** are green at `b8b64d7`, the last revision that changes code or tests: 2,170 passed, the 4 held cases skipped, 97.84% of lines.
- **After the review,** on 17 December: Decisions 6, 7 and 8, built by an Opus builder and checked by the coordinator in Chromium and WebKit. No reviewer has seen them.
- **Accepted** by Andrew, 17 December: "push and go live when the tests pass". That takes in the last repair and Decisions 6 to 8 without another review.

## Surfacings

- **Site lights one island.** Blueprint for Creativity, Alone Together and Maitri Massage have websites but are typed as endeavors only. Andrew, 16 December: leave it for now.
