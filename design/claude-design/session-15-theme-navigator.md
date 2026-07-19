You are doing bounded visual design exploration for a procedurally generated
topographic map's INSTRUMENT panel. One question only in this session:

WHAT DOES THE THEME NAVIGATOR LOOK LIKE?

(Session 15 — the dynamic star. Lineage, so nothing is relitigated: the
session-13 chain produced the map face's compass rose — B2b, sixteen equal
gates, FURNITURE that claims nothing; that decision is closed. THIS object is
the other half of the original session-13 brief, returning as a NEW
instrument: the data-driven star whose arms ARE the catalog's themes and
whose active arm IS the live filter. It is a control, not furniture — the
visitor steers the map with it. Reference mechanic: the pinkteaming.net
navigator — a star whose arms are the site's sections, labels at the tips,
the active one set full-ink.)

Context (all you need): The map renders a body of creative work as pen-and-ink
cartography on cream paper — Spectral-class serif, ink #2B2B2B→#6B6B6B on
paper #FDFCF9, terracotta #9A5B3C under strict license, beacon amber #D4952A
rarer still. The site filters by theme: `?theme=craft` re-weights the whole
terrain — matching peaks stand, others sink. The navigator is the instrument
for that: EIGHT ARMS, one per theme, arm length set by the theme's live
weight in the catalog; click an arm and that theme becomes the filter; the
active arm answers. It may live beside the map, on the verso masthead, or
both — placement is parked; design the instrument.

Real content (live counts from works.json; design for the range, not the
exact numbers):

  craft            匠    19
  knowledge        知    18
  relationship     縁    16
  agency           志    15
  attention        念    15
  continuity       継    11
  sovereignty      主    10
  infrastructure   礎     7

(The kanji are single-character wind names, draft glosses still pending the
practitioner's review — treat as given content, do not restyle or replace.)

Hard constraints:
- Output is inline SVG only. Self-contained, no libraries, no webfonts
  (Spectral-class via system serif stacks; kanji on a CJK mincho stack).
  Each variant in a 340×340 panel.
- The mark is DATA: arm length from weight (minimum arm so infrastructure at
  7-vs-19 stays clickable and legible); arms regenerate from works.json so
  the instrument can never drift. Bearings fixed forever — each theme keeps
  its seat (assume craft top, descending clockwise by weight at freeze).
- No bearing claim: no N/E/S/W, no fleur. The register outlaws fake-semantic
  marks; this star's semantics are composition + state, nothing else.
- THREE STATES, all designed and shown:
  1. REST — no filter; all eight labels in the quiet gray register.
  2. ACTIVE — one theme filtered (show theme=craft): that arm's label
     full-ink and emphasized, the arm itself sharpened/thickened; one accent
     (terracotta or amber) may argue for itself on the active arm only.
  3. HOVER — the in-between: enough response to invite the click, quieter
     than active.
- It is a CONTROL: hit targets are the arms + labels (note them; do not
  design tooltips or menus). The silhouette redrawing between states should
  be plausible as a CSS/SVG transition — name what animates, one line.
- Register-true but INSTRUMENT-voiced: this may sit on the verso (a text
  surface) — it can be cleaner-edged than the map's engraved marks (the
  pinkteaming polygon is a single crisp closed line), but palette and
  typography stay the map's. No UI chrome, no buttons, no boxes-with-
  borders except label plates if a variant argues for them.
- Deterministic; no Math.random.

Explore and deliver:
- 3 variants, labeled A–C, each with a one-line caption naming the choice it
  makes. Vary exactly these three axes:
  1. STAR CONSTRUCTION — the single continuous asymmetric polygon through
     all eight tips (the pinkteaming silhouette-as-data) vs eight separate
     spike arms from a small hub vs a hybrid (polygon silhouette with a
     drawn spine per arm).
  2. LABEL VOICE — English spaced caps at the tips with kanji beside (the
     peak-label convention) vs kanji leading with small English gloss vs
     labels on a surrounding ring, arms bare.
  3. STATE GRAMMAR — how rest→hover→active escalates: weight-only (gray →
     half-ink → full-ink) vs weight+accent (active takes the one licensed
     color) vs geometric (the active arm alone lengthens/sharpens past its
     data length — flag the honesty question this raises and answer it).
- Render your recommended variant in ALL THREE states side by side; other
  variants may show rest + active.
- Then your recommendation: which variant reads as an instrument a first-time
  visitor understands and clicks without instruction, in 3 sentences max.

Judging criteria (design toward these):
1. Read as data at a glance: eight unequal arms, deliberately unequal.
2. The active state is unmistakable across the room; rest whispers.
3. A stranger clicks it unprompted — it looks like a control, not a diagram.
4. Kin to the sheet: same palette, same typography; sibling of the compass
   rose without being confusable with it (that one is furniture; this one
   moves).
5. Honest under the register's law: every stroke traces to the catalog or
   the state, nothing claims orientation.

Parked (one line each, do not pursue): placement (map corner vs verso
masthead vs both); the wiring (Gate/URL mechanics are implementation); a
media- or status-facet variant of the same instrument; the compass rose
stays exactly as landed.
