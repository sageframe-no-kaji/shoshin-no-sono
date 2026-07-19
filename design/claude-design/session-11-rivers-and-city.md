You are doing bounded visual design exploration for a procedurally generated
topographic map. One question only in this session:

HOW DOES WATER RUN ON THIS MAP?

(Session 11 — the rivers and the lake city. The number is older than 12 and
13: this session was reserved while the relief and the wind rose ran as
side-sessions. It is the LAST design unknown on the map face.)

Context (all you need): The map renders a body of creative work as pen-and-ink
cartography on cream paper — hand-surveyed atlas register. Streamline hachures
carry relief; faint iso-lines structure elevation; ranges draw as one relief
surface with drawn crest-line spines; the landmass is bounded by a sea with a
fine ink coastline and engraved wave-combs — crest bands parallel to the
shore, each carrying a feathered comb of fine hair-strokes (session 7; water
ink #8A7B6A). The map's marks are semantic: PEAKS are works, TOWNS are the
writing, TRAILS climb (switchbacking where the grade turns steep), ROADS join
companions, a beacon burns at each summit. Three pieces of furniture hold the
margins (cartouche, face key, wind rose). Everything is deterministic and
DEM-derived.

What the rivers say: an essay that ARGUES FOR a distant work is a river. The
river RISES on the argued-for peak and flows down to the town that argues for
it — the argument is water: it starts at the thing argued for and irrigates
the writing that makes the case. The working intent (Think phase, ruled
2026-07-17): the rivers then run on and CONVERGE, ending as a LAKE at the
Constructive Interference city — the lakeshore city at the confluence, where
the arguments pool. This session tests that intent: lake vs through-flow is
YOURS TO JUDGE on the drawing.

Real content (use exactly these six edges — the real catalog):

  the-same-lever                  argues for   glassroom
  walking-without-google-maps     argues for   ho-system
  prompting-not-programming       argues for   ho-system
  bad-vibes                       argues for   ho-system
  everybody-is-shipping-work-…    argues for   dandori
  thinking-outside-the-skull      argues for   shodō

Note the geography this makes: HO-SYSTEM is a three-river source peak — three
essays argue for it, three rivers rise on one mountain. The confluence city
is `constructive-interference` (a writing, importance 9 — city-scale town).

Hard constraints:
- Output is inline SVG only. Self-contained, no libraries, no webfonts. Each
  variant on a landform panel (~340×340) with enough terrain drawn (a peak, a
  slope, a town, the lake site) to judge the mark IN the register — hachure
  ground at the map's own character, not on bare paper.
- Palette: paper #FDFCF9, ink #2B2B2B→#6B6B6B, water ink #8A7B6A ONLY for
  water marks (the sea's committed color — rivers are the same water),
  terracotta #9A5B3C only where the register already licenses it. No fills
  except cream reserves; tone is line work.
- Deterministic (mulberry32/hashSeed pattern, no Math.random).
- Procedural-honest: WATER RUNS DOWNHILL. Every river must be derivable from
  a heightfield descent from source peak to mouth. Where the real field
  fights the story (the lake wants a basin that doesn't exist), say so and
  design the FIELD DEFORMATION as part of the answer — the ranges already
  inject heightfield-only saddle bumps, so carving a valley or a lake basin
  is licensed machinery, but it must be named, bounded, and dialable.
- The lake (if the lake wins) meets the engraved-sea question: does inland
  water carry the sea's crest-band + feather grammar at smaller scale, a
  quieter ring grammar, or bare cream with a shoreline? The sea's register
  is committed; the lake must read as its kin, not a second vocabulary.

Explore and deliver:
- 3 variants, labeled A–C, each with a one-line caption naming the choice it
  makes. Vary exactly these three axes:
  1. THE RIVER MARK — a single tapering ink-to-water line (thin at the
     source, weight growing downstream) vs a double-bank line (two fine
     banks, cream between) vs the sea's own grammar pulled inland (a crest
     line with sparse feathering). How the mark crosses hachure ground
     without mud is part of the answer (the cream-casing mechanism is
     available).
  2. THE CONFLUENCE — lake at the city (arguments pool; lakeshore city) vs
     through-flow (the rivers braid past the city to the sea) vs a middle
     reading (a widening — the river slows and broadens at the city, no
     closed lake). Judge against the story AND the drawing.
  3. THE CITY'S WATERFRONT — how the CI city meets its water: blocks along a
     drawn shore, a quay line, a bridge where a road crosses. Minimal marks;
     the city is still session-2's block grammar.
- Then your recommendation: which variant makes the argument-as-water read
  at arm's length without a legend, in 3 sentences max.

Judging criteria (design toward these):
1. Water reads as ONE substance: river, lake, and sea are kin at first
   glance (the water ink and a shared line grammar carry it).
2. The story reads unaided: rises on the argued-for peak, feeds the arguing
   town, pools (or passes) at the city of interference.
3. Procedural honesty holds: nothing flows uphill; any field deformation is
   named and bounded.
4. The six real rivers fit the REAL density: ho-system sheds three rivers
   without becoming a drainage diagram; the map stays a map of works.
5. A `rivers` dial could plausibly lerp the whole system from faint to full
   without changing its structure.

Out of scope — do not touch: the sea's committed register, the range marks,
the settlement grammar, the furniture, the relief plate. Anything surfaced
for those goes in one line under "parked" and stops.
