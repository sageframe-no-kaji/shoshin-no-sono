You are doing bounded visual design exploration for a procedurally generated
topographic map. One question only in this session:

WHAT DOES THE WIND-ROSE LOOK LIKE?

(Session 13. Runs after sessions 8 and 9 — the cartouche and the face key —
because the rose is their sibling on the sheet: third of the map's marginal
instruments, subordinate to the cartouche, peer of the key. NOTE ON A
SUPERSEDED CONSTRAINT: session 9 outlawed a north arrow and compass as
fake-semantic marks, because orientation encodes nothing on this map. That
ruling stands for orientation — this rose does NOT claim it. Its arms are
data: the catalog's eight themes, arm length set by each theme's weight in
the body of work. It is a wind-rose in the portolan sense — named winds, not
bearings — and every part of it is generated from the catalog, so it can
never lie. That is the grounds on which the compass form is re-admitted.)

Context (all you need): The map renders a body of creative work as pen-and-ink
cartography on cream paper — hand-surveyed atlas register. Streamline hachures
carry relief; faint iso-lines structure elevation; the landmass is bounded by
a sea with a fine ink coastline and engraved wave-combs (session 7). The map's
marks are semantic: peaks are works (height = importance); towns are the
writing; trails and roads carry relationships; an amber beacon burns at each
summit. The rose sits in open water near a margin, on a cream reserve that
parts the wave texture (the clearing-as-paint-over mechanism the whole
register uses). It is APPARATUS, not ornament — ornament remains licensed to
the cartouche alone. Every flourish on the rose must earn its place as data
or be deleted.

What the rose says: the catalog has exactly eight themes — the eight winds of
the garden. Each theme is one arm. Arm length is set by the theme's weight
(how many works carry it). When a visitor filters the map by a theme
(?theme=craft), that arm becomes ACTIVE — the map's terrain re-weights, and
the rose shows which wind is blowing. The rose is therefore both a reading of
the catalog's composition and, eventually, the face-side indicator of the
active filter.

Real content (use exactly these winds and weights — weights are live counts
from works.json and will change as the catalog grows; design for the range,
not these exact numbers):

  craft            匠    19
  knowledge        知    18
  relationship     縁    16
  agency           志    15
  attention        念    15
  continuity       継    11
  sovereignty      主    10
  infrastructure   礎     7

(The kanji are single-character wind names, one voice of a two-voice label —
the map's native-script convention, as the cartouche and peak labels already
do. Draft glosses, subject to practitioner review before freeze; treat them
as given content, do not restyle or replace them.)

Hard constraints:
- Output is inline SVG only. Self-contained, no external font files — system
  font-stacks only (serif character welcome; CJK on a mincho stack as the
  register already does; flag any webfont desire as one line, don't embed).
  Each variant in a 320×200 viewBox, matching the cartouche and key frames
  so subordination judgments hold.
- Palette: cream ground #FDFCF9, ink in warm grays (#6B6B6B to #2B2B2B).
  NO color by default — the reference roses of the atlases (red, blue, gold)
  must be translated into pure engraved line-work. If one variant wants a
  single accent (terracotta #9A5B3C or beacon amber #D4952A) for the ACTIVE
  arm only, it may argue for it in its caption; never as decoration.
- NO north. No fleur-de-lis, no star of Bethlehem, no N/E/S/W letters
  anywhere. The eight bearings are the eight winds and nothing else. Bearings
  are FIXED at freeze (each theme keeps its angular seat forever, across all
  renders and filters) — so the garden does acquire stable directions, but
  they are named craft, knowledge, relationship… not north. Assume craft
  takes the top seat with the rest descending clockwise by weight; flag if a
  variant wants a different seating logic.
- Arm length encodes weight: longest arm = heaviest wind, with a minimum arm
  length so the lightest wind (7 vs 19) stays legible. The mapping must
  survive the catalog growing — arms are generated from works.json at render
  time, same truth-discipline as the key's swatches: the rose can never
  drift from the data.
- The rose has TWO STATES and both must be designed: REST (no filter; all
  winds equal voice, labels in the quiet gray of the key's register) and
  ACTIVE (one theme filtered; that arm's label set full-ink and emphasized —
  the pinkteaming.net navigator move — and the arm itself may sharpen,
  thicken, or take the single licensed accent). Render your recommended
  variant in both states; other variants may show rest state only.
- Procedurally placeable: a self-contained SVG group, fixed aspect, dropped
  in open water at variable scale, on a cream reserve with a deliberate edge
  against the wave-combs. Subordinate to the cartouche at every pairing;
  peer of the face key — the two must be able to share a sheet without
  competing.
- Typography follows the map's label register (Spectral-class serif, spaced
  caps for the English voice; mincho for the kanji). The rose whispers at
  rest and speaks one word when active.

Explore and deliver:
- 3 variants, labeled A–C, each with a one-line caption naming the choice it
  makes. Vary exactly these three axes:
  1. STAR CONSTRUCTION — classic engraved split-diamond arms (each arm a
     bisected lozenge, one half hatched, à la the atlas roses) vs pure
     spike-and-line portolan star (thin rays, no fill) vs a single
     continuous asymmetric outline through all eight tips (the
     pinkteaming.net polygon — one closed ink line whose silhouette IS the
     weight data).
  2. RING TREATMENT — ringless, labels floating at the tips vs one hairline
     circle with labels set around the rim vs a double ring carrying the two
     voices in separate bands (kanji inner, English outer — the Dutch
     multi-language rose structure).
  3. LABEL VOICE — kanji leads with small English gloss vs English spaced
     caps lead with kanji beside (the peak-label convention) vs kanji-only
     on the rose with the English pairing delegated to the face key.
- Then your recommendation: which variant reads as the working instrument of
  a serious survey — a rose that measures rather than decorates — and why,
  in 3 sentences max. Render the recommendation in REST and ACTIVE
  (theme=craft) states side by side.

Judging criteria (design toward these):
1. It reads as data at a glance: eight unequal arms, and the inequality
   looks deliberate — a measurement, not a wobbly drawing.
2. Honest under the register's law: nothing on it claims orientation;
   every stroke traces back to the catalog.
3. Subordinate to the cartouche, peer of the key, at every plausible scale;
   at half size the winds still read.
4. The ACTIVE state is unmistakable from across the room and silent when
   nothing is filtered.
5. Sitting on open water, its cream reserve holds a deliberate edge against
   the wave-combs.

Parked (one line each, do not pursue): click-an-arm-to-filter interaction
wiring (a ho, not a design question); a calendar/month ring as a second dial;
whether the verso legend explains the winds.
