# How the waves work — the Session-7 engraved sea

Reference for design sessions that need to mock the water. This is the
committed production system (`src/water-map.js`), described faithfully —
mock-ups should reproduce this grammar or knowingly diverge from it.

## The sea itself

The terrain heightfield arrives *datumed*: sea level is subtracted and
clamped, so the shore is EXACTLY elevation 0 and the sea is dead flat. The
sea is the flat-zero region connected to the map boundary (flood fill —
interior flat basins are valley floors, not lakes). The terrain renderers
draw nothing below the coastline; everything the sea carries is its own
layer.

## The coastline

A single ink stroke at the shore (the elevation-0 contour), cream-cased so
buildings and marks never interrupt it, weight `coastWeight` (landed 0.7).
It re-strokes ABOVE the towns at the end of the paint order — a chart's
shore line is never broken.

## The engraved sea (the committed register)

Think of an engraver working outward from the coast:

1. **Distance field.** Every sea point knows its distance from the shore.
   Crest lines are iso-lines of that field — bands running PARALLEL to the
   coast, marching outward. First crest stands off the shore by a fixed
   13px coast gap; bands repeat every `waveBand` px (landed 11), up to 80
   bands or the plate edge.

2. **Crest undulation.** Each crest is not a smooth offset — it undulates.
   The displacement rides the coast normal as a sine parameterized by arc
   length along the crest: wavelength `waveWl` (landed 42), amplitude
   `waveAmp` (landed 2). Per band, wavelength and amplitude are jittered by
   `waveWild` (landed 0.3) through a seeded PRNG — every band slightly its
   own swell, exactly reproducible per `?seed=`. The crest ink also carries
   a sub-pixel vertical tremble (±0.45px) so it reads pulled by hand, not
   plotted. Crests on closed loops (islets) handle their phase seam;
   concave inlets trim crests that would collide.

3. **Feather combs.** Off each crest hangs a comb of fine quadratic
   hair-strokes curving TOWARD THE NEXT BAND OUT (away from shore) — the
   engraver's feathering that gives the water its lie. Comb teeth are
   spaced `waveComb` px along the crest (landed 1.8), each tooth
   `waveCombLen` px long (landed 7), drawn as a shallow quadratic (not a
   straight tick). Under the main comb sits a second, fainter under-comb —
   the doubled feather that deepens the tone near the crest.

4. **Weights and inks.** One master line weight `waveWeight` (landed 0.14)
   with fixed ratios: crest ×1.05, main feathers ×0.5, under-comb ×0.42.
   One master ink `waveInk` (landed 0.78): feathers at full, under-comb
   ×0.55. Color is the register's water ink #8A7B6A — a muted warm sienna,
   never blue. `waveInk: 0` hides the sea entirely.

5. **Waterlines (the alternate register).** Independent of the engraved
   sea, a survey-chart waterlining dial (`waterlines`, landed 10) draws
   simple offset lines hugging the coast, fading with distance — the Upolu
   plate's register. It exists for A/B; the engraved sea is the committed
   look. Both can be on.

## Landed dial values (2026-07-18 state)

wavelength 42 · amplitude 2 · band gap 11 · comb spacing 1.8 · comb length
7 · line weight 0.14 · ink 0.78 · randomness 0.3 · coastline 0.7 ·
waterlines 10 at 0.5 ink · sea level 0.08 × the tallest summit.

## Mock-up pseudo-code (the grammar in ~20 lines)

```
for k in 0..N:                       # bands, marching offshore
  level = 13 + k * waveBand
  crest = isoLineOfShoreDistance(level)          # ordered point chain
  wl  = waveWl  * (1 + (rand()-0.5) * 0.5 * waveWild)
  amp = waveAmp * (1 + (rand()-0.5) * waveWild)
  for each point P on crest (with arc length s, coast normal n):
    P' = P + n * amp * sin(2π s / wl)            # the swell
  draw crest through P' (weight w*1.05, ink waveInk, ±0.45px tremble)
  for s along crest step waveComb:               # the feather comb
    tooth = quadratic from P'(s), bowing toward next band out,
            length waveCombLen
    draw tooth (weight w*0.5, ink waveInk)
    draw under-tooth slightly offset (weight w*0.42, ink waveInk*0.55)
```

Determinism: every random draw comes from a seeded PRNG (mulberry32);
`Math.random` is forbidden — the same seed always engraves the same sea.

## For the relief sketch (session 12) specifically

The relief plates currently rule the sea with plain sparse horizontal
waterlines — a placeholder, not the committed register. A relief mock-up
may either (a) carry the engraved-sea grammar into the oblique projection
(crest bands + feather combs foreshortened, hidden behind nearer terrain
like every other stroke), or (b) argue for a quieter sea in the 3D view so
the mountains own the drama. Either way, say which and why — the flat map's
sea register above stays the committed truth for the recto.
