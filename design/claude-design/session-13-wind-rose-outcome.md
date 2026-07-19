# Session 13 — wind rose: outcome record

The session ran as a three-file chain in the Claude Design project ("Shoshin"),
2026-07-18/19. The artifacts live there; this records what was decided and
what changed relative to the prompt (`session-13-wind-rose.md`).

## The chain

1. **Wind Rose — Session 13.html** — variants A–C against the prompt.
   Variant B set the thesis that survived: **eight equal gates, no privileged
   north, the terracotta spread evenly, a chop where the fleur would go** —
   the cartouche's motto ("the garden has gates on every side") made
   instrument.
2. **Wind Rose B — Six Stylizations — Session 13b.html** — six drawing
   vocabularies for the B thesis, each after a historical rose (portolan
   rhumb-star, engraved chiaroscuro, filigree medallion, the literal flower,
   stella maris, modern compass card). The session leaned B4 (the flower);
   B2 named the show piece.
3. **Wind Rose — B2 & B4 Studies — Session 13c.html** — four ways each of
   putting the hand back in. The anti-CAD cures on B2: concave carved
   flanks, hand tremble, varied/breaking hachure, per-point length jitter.

## The decision (practitioner, 2026-07-19)

- **B2b "Deep cut" wins** — sharper bow, tight hachure with a second
  cross-lay driving the shadow facets near-solid, chop at the hub.
- **B4 (the botanical flower) rejected**: "a nice idea, it just never
  materialized — feels too CAD-like." The metaphor argument lost to the
  drawing.

## Supersession, named

The prompt (`session-13-wind-rose.md`) specified arms carrying live theme
weights with bilingual wind names — the rose as apparatus. The design chain
superseded that with the **equal-gates thesis**: all eight seats equal, no
labels, no data in the arm lengths. The rose is *furniture* (licensed like
the cartouche and key), not a chart; the register's rule against
fake-semantic marks is satisfied by the rose claiming nothing at all rather
than by carrying data. The theme wind-rose idea returns to the pool — if it
comes back, it is a new session, not a reopening of this one.

## Frozen parameters

In `src/rose-map.js` (the implementation is the freeze): sixteen carved
points (8 major ink / 8 minor terracotta), bow 0.42, tremble 0.35, length
jitter 4 (minors 0.7×), valley 34, major 126 × 12.5°, minor 74 × 8.5°,
hachure 1.15/1.7 px varied 0.7–1.4×, cross-lay ×1.15 at +34°, edges 1.0,
hub ring 34 with the terracotta chop (`sf-chop-terra.png`) at r 25.
Seed = the field seed (13c's parked "shared hand" wish, honored). Local
plate 340², cream disc reserve r 142.

## Parked (from 13b/13c, still open)

- A scale floor before the tremble muddies (the rose currently lands at
  0.4× ≈ 114 px disc; judged fine by eye — revisit if it ever draws smaller).
- Placement pass against the cartouche (landed pragmatically bottom-right;
  the corner is a dial away from moving).
