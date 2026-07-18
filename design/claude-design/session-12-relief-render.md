You are doing bounded visual design exploration for a procedurally generated
topographic map. One question only in this session:

HOW DOES THE RELIEF RENDER?

(Session 12 — a side-session, parallel to session 11's rivers. It concerns
the RELIEF SKETCH: a second plate under the map that draws the same terrain
as an oblique 3D view, a debug instrument growing toward a keepsake render.
It does NOT touch the recto map itself.)

Context (all you need): The map renders a body of creative work as
pen-and-ink cartography on cream paper. The terrain exists as a real DEM —
a heightfield grid, sea flattened to exact zero. Two renderers exist and are
your baselines, INLINED WITH THE REAL DATA in the harness file provided
(relief-harness.html — open it, it runs standalone):

- reliefSvg — a profile-line engraving (dense joy-plot rows, hillshade
  carried in line weight + shadow hatching). ACCEPTED as one register, but
  it reads as engraving, not as a rendered landform.
- reliefRidgesSvg — a first attempt at drawn atlas mountains (crest lines +
  sparse fall strokes). REJECTED by the practitioner: "this is NOT solid
  work… I want it rendered, shadow, I want it to look real." It is outline
  on empty paper; there is no tonal mass.

The reference images (uploaded alongside): hand-drawn atlas mountain ranges
(MapEffects style) and an 1800s hillshaded map of Hawaii. What they share
and the current attempts lack: CONTINUOUS TONAL MASS. Shadow flanks carry
near-dark washes; lit faces and summits stay paper-white; crisp crest
silhouettes separate the two; line work (crests, fall-line hatching) rides
ON TOP of the tone. The practitioner's acceptance test, verbatim intent: at
arm's length the shadow flanks read as dark mass, the summits read
near-white, and the whole plate reads as a RENDERED, three-dimensional
mountain range — real, not diagrammed.

Hard constraints:
- Work IN the harness file: draw your variants into the empty #v1/#v2/#v3
  plates. Inline SVG only, self-contained, no libraries, no webfonts.
- The palette is the register: ink #2B2B2B, paper #FDFCF9, water #8A7B6A.
  Intermediate tones are licensed ONLY as mixes of ink toward paper (opaque
  fills — never translucent overlays on unknown ground, never foreign hues,
  never black). An elevation-lightening term (summits bleach toward paper —
  the snow-capped read) is encouraged.
- Deterministic: the harness provides mulberry32/hashSeed — all jitter and
  scatter must be seeded. Math.random is forbidden.
- The DEM is the truth: render what the heightfield says. No hand-placed
  mountains; every mark must be derivable from the grid (the production
  renderer will re-implement your winning system over the same data).
- Occlusion must be honest: nearer terrain hides farther terrain (painter's
  order for fills; a running horizon for strokes — reliefSvg shows the
  pattern).
- Performance sanity: the grid is 251×156; a variant should render in well
  under a second and emit an SVG a browser handles comfortably.

Explore and deliver:
- 3 variants, labeled 1–3 in the harness plates, each with a one-line
  caption naming the choice it makes. Vary exactly these axes:
  1. TONE — how the wash is built: quantized fill bands vs layered
     cross-hatch tone vs stippled/textured tone; how many steps; how the
     elevation-lightening reads.
  2. LINE — what rides on top: crest strokes, fall-line hatching density,
     where line yields to tone entirely.
  3. PROJECTION — the current oblique (foreshorten + shear) vs a steeper or
     flatter angle; how much vertical exaggeration serves the drama without
     breaking legibility of distinct mountains.
- Then your recommendation: which variant passes the arm's-length test and
  why, in 3 sentences max.

Judging criteria (design toward these):
1. Rendered, not diagrammed: tonal mass models the landform; the plate reads
   as a real mountain range drawn by a hand, at arm's length.
2. Warm ink on cream throughout — no muddy grey soup, no visible banding
   artifacts, no black.
3. Distinct mountains stay individually legible: crisp silhouettes, lit/
   shadow separation at every crest.
4. The system is procedural-honest: nothing in the drawing depends on
   knowing what the mountains "should" look like — only on the DEM.
5. A `shade` dial could plausibly lerp the whole system from quiet (pale,
   minimal) to full chiaroscuro without changing its structure.

Out of scope — do not touch: the recto map and all its layers, the profile
engraving baseline (it stays as the other style), the data model, the
tester's dials and wiring (implementation re-lands your system behind the
existing toggle). If you have ideas about those, put them in one line at the
end under "parked" and stop.
