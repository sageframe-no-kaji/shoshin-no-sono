/**
 * The landed plate — every dial at the value the practitioner landed by feel,
 * and the Cartographer options those dials produce. Pure data and arithmetic:
 * no DOM, no Indexer, no URL.
 *
 * One source for two readers. The tester (src/cartography-page.js) opens on
 * these values; the seed proofs (tests/hydrology.seeds.test.js) run at exactly
 * them, through the same `fieldOptsFor` / `townOptsFor`. Before this module
 * the proofs carried their own copy of a few dials and left out the rest —
 * the furniture reserves and the peak blend among them — so they certified a
 * different terrain from the one drawn (joint review of ho-08.1 and ho-08.2,
 * finding F7).
 */

import { KEY_RESERVE } from './key-map.js';
import { ROSE_RESERVE_R } from './rose-map.js';

/** Frozen: a caller that wants to move a dial copies it first. @type {Record<string, number>} */
export const LANDED_TUNERS = Object.freeze({
  // ho-06 field
  interval: 0.34, // by-feel landed 2026-07-18 (practitioner state)
  summitExp: 1.15,
  blendExp: 3.5, // peak composition: 1 = ho-05 sum → higher = smooth max; practitioner landed 3.5 by feel (2026-07-18)
  noiseWeight: 0.3,
  radiusBase: 12,
  radiusScale: 8,
  relevanceFloor: 0.45,
  // register line weights — landed at 0.15 / 0.4 by feel (ho-07.6), locked
  weightRegular: 0.1, // by-feel landed 2026-07-18 (was 0.15)
  weightIndex: 0.35,
  peakLabelScale: 0.5, // peak label BASE type size (ho-07.6)
  importanceScale: 0.6, // how much a peak's importance scales its label, like a real map (ho-07.6)
  townLabelScale: 0.6, // town label type — re-landed by feel 2026-07-18 (ho-07.6's 0.85)
  townInk: 0.62, // settlement building lightness 0 (ink) → 1 (light warm grey) — ho-07.6's 0.32 re-landed lighter at the ho-08 furniture pass (2026-07-15)
  townBlockScale: 0.64, // building SIZE — blocks scale about their own centers; landed 0.64 by feel 2026-07-18
  townClear: 1.5, // cream clearing half-width around the buildings — re-landed 1.5 with the smaller blocks (2026-07-18; was 2.5)

  // ho-07 towns
  anchorBias: 4,
  strengthFull: 3,
  footOffset: 20,
  elongK: 4,
  contourFollow: 0.6,
  density: 1.4,
  extentScale: 0.3,
  t1: 0.7,
  t2: 1.5,
  t3: 1.7,

  // ho-08.2 the capital and the towns. LANDED BY FEEL 2026-12-04 (practitioner).
  // The seed proofs (tests/hydrology.seeds.test.js) run at TOWN_DEFAULTS in
  // src/settlements.js; these mirror them — move the two together.
  boroughGap: 30, // towns whose seats are closer than this become boroughs of one town (0 = never merge)
  boroughLane: 0.5, // the empty lane between two boroughs, px (0 = none)
  boroughWeight: 1.7, // 0 = boroughs share a town equally; higher = a heavier writing holds more of it
  townSpacing: 1.85, // towns are kept apart by this × the sum of their sizes (0 = towns may overlap)
  townShift: 110, // the farthest a town is moved to clear a neighbour, px
  openShade: 0.65, // how dark an outlined building's inside is: 0 = paper, 1 = solid
  besideDist: 82, // how far Medium and the hamlet stand from the capital, px
  shoreStandoff: 10, // how far the capital stands back from the lake's edge, px
  riverSeat: 0.5, // where along its river an arguing essay's town sits (0 spring → 1 mouth)
  riverBank: 9, // how far a river town stands off the channel, px

  // ho-07.2 / ho-07.6 emergence — timing/feel for the world-then-writing populate.
  // Discrete cadence for the world (the perf gate chose it: continuous re-contour
  // is ~158ms): one recompute per beat, beats cross-faded on the compositor. The
  // writing phase freezes the terrain and builds towns house-by-house on the cheap
  // settlement layer (ho-07.6 Decision 1).
  beatMs: 240, // rise beat dwell before the next
  holdMs: 350, // the world→writing breath (ho-07.6 Decision 7 — shrunk from a seam)
  fillMs: 1400, // the lake's fill on the held beat, before the first town (ho-08.9 — by-feel tuner)
  fadeMs: 320, // terrain cross-fade between beats (the rise gesture)
  nameDelayMs: 580, // WHEN a peak name starts fading in, after its peak rises (ho-07.6)
  nameFadeMs: 2000, // HOW LONG the peak name takes to fade in (ho-07.6)
  perHouseMs: 28, // build time PER HOUSE — town build scales with house count (ho-07.6)
  townLabelGap: 0, // gap from a settlement's OUTER edge to its label
  beaconOpacity: 1.85, // the per-peak signal-fire beacon weight (ho-A-6.0: relanded from ho-07.6's 1.0)
  floorMarkerOpacity: 0.45, // the 2025-11-11 corpus-floor horizon marker weight
  elevationScale: 1.5, // size of the USGS elevation (iso) labels (ho-07.6)

  // ho-A-6.0 hachure renderer (sidequest off ho-06) — by-feel landings against the
  // real corpus, screenshot at seed=12345 (Reflect pending).
  hachureSampleStep: 2,
  hachureSlopeFloor: 0.027, // by-feel landed 2026-07-18 (was 0.005 — flats now stay much cleaner)
  hachureSlopeRef: 0.05,
  hachureLenBase: 3.8,
  hachureLenScale: 5,
  hachureWBase: 0.05,
  hachureWScale: 0.4,
  hachurePosJitter: 1.05,
  hachureAngleJitter: 0.15,
  hachureShoreFade: 0.08, // hachure density fades to zero at the shore; cliffs keep theirs (ho-08)

  // Label + beacon + overlay dials (ho-A-6.0) — landed values from the
  // by-feel pass and locked as the sidequest baseline.
  labelRed: 0,           // muted dark — user dialed back from terracotta
  labelGlow: 0.5,        // halo weight — halved by feel 2026-07-18 (the white boxes shouted over hachures at 1.0)
  beaconImportance: 0.6, // landed at 0.6 — full spread was too aggressive on low-imp peaks
  // ho-A-6.1: isoOverlayWeight retired. Independent layers means the iso
  // renderer uses weightRegular/weightIndex directly when its layer is on.
  hachureImportance: 0.6, // density gates at log-scaled local elevation

  // ho-08 features (session-5 register)
  margin: 105, // field keep-out border — re-landed 105 by feel 2026-07-18 (ho-08's 120)
  waveThreshold: 0.08, // sea level × tallest summit — practitioner landed 0.08 by feel 2026-07-18 (bigger island, more land; the earlier 0.16 was the highest-safe bound, anything lower is safer still)
  coastRuggedness: 0.64, // coast-band noise: islets and inlets — re-landed 0.64 by feel 2026-07-18 (ho-08's 0.52)
  isoShoreGap: 0.02, // coastal plain: first iso ring above the datum — re-landed 0.02 by feel 2026-07-18
  coastWeight: 0.7, // coastline stroke weight
  waterlineCount: 10, // survey-register waterlines (locked 2026-07-11)
  waveOpacity: 0.5, // waterline ink strength
  // Session-7 engraved sea (design/claude-design/exports/session-7-ocean-waves/) —
  // the practitioner's locked landing, E-family "Fine ripple".
  waveWl: 42, // wavelength of the crest undulation (locked 2026-07-11)
  waveAmp: 2, // undulation amplitude (locked)
  waveBand: 11, // band gap between crests (locked)
  waveComb: 1.8, // comb spacing along the crest (locked)
  waveCombLen: 7, // comb stroke length (locked)
  waveWeight: 0.14, // line weight — crest ×1.05, feathers ×0.5/×0.42 (locked)
  waveInk: 0.78, // ink depth — feather opacity (locked)
  waveWild: 0.3, // randomness — per-band wavelength/amplitude variance (locked)
  // session-10 ranges. The two marks that carry membership at real density
  // (practitioner-ruled after the emergent-only synthesis drowned in the
  // crowded field): the DRAWN crest and the range-colored beacons. These are
  // the panel's active dials; everything else below is fixed support.
  crestWeight: 0.9, // the drawn ridge crest — master stroke weight (0 hides)
  crestTicks: 2, // crest tick half-length (0 = no ticks)
  rangeBeaconColor: 1, // beacon hue mix: 0 all-amber → 1 full range color
  // Fixed support (not on the panel — they never independently expressed):
  // placement gaps, the saddle field under the crest, the name register.
  rangePeerGap: 0.42, // peer spacing × (rA + rB), scaled by closeness spread
  rangeSubNest: 0.75, // sub-peak nest distance × its anchor's radius
  rangeChildGap: 0.55, // child-range offset × (core extent + child extent)
  saddleSub: 0.75, // col height: sub-peak → anchor (a shoulder's col stays high)
  saddleBonded: 0.62, // col: bonded — the massif barely dips
  saddleShared: 0.48, // col: shared-code — the shared ridge
  saddleSuite: 0.32, // col: suite — peers on a low common floor
  saddleWidth: 0.62, // saddle bump radius × the gap it spans
  rangeNameScale: 1.05, // range-name type size (0 hides) — landed by feel 2026-07-18
  rangeNameInk: 0.8, // range-name ink strength — read second, never first; landed 2026-07-18

  // ho-08.1 the water (session 11). LANDED BY FEEL 2026-12-03 (practitioner,
  // the locked state of that evening); the seed proofs run at exactly these
  // values (PROOF_DIALS in tests/hydrology.seeds.test.js) — move the two
  // together. With `rivers` at 0 there is no inland water at all and the
  // field is untouched.
  rivers: 1, // master: 0 = off; >0 turns the water on and scales its ink
  basinDepth: 0.27, // lake basin depth × tallest summit (0 = no lake)
  basinRadius: 33, // lake basin radius (Gaussian sigma), px
  lakeRingMin: 35, // nearest the lake may sit to the Destructive Interference summit, px
  lakeRingMax: 235, // farthest, px
  lakeFill: 0.6, // highest the lake may stand, as a fraction of the basin's spill depth (below 1 = an inland sea, no outlet)
  lakeArea: 6700, // the lake's target area in px² — keeps it the same lake on every seed (0 = no target)
  lakeOutlet: 1, // 1 = the lake drains to the sea (practitioner-ruled 2026-12-03); 0 = an inland sea
  notchBudget: 0.035, // deepest cut a river may make × tallest summit (0 = no notch)
  notchWidth: 11, // notch half-width, px
  tarnFill: 0.65, // highest a mountain lake may stand, as a fraction of its hollow's spill depth
  tarnArea: 700, // a mountain lake's target area in px² — a pond beside the lake (0 = no target)
  ponds: 15, // how many natural hollows fill as ponds, deepest first (0 = none)
  pondDepth: 0.02, // the shallowest hollow that may hold a pond × tallest summit
  pondArea: 900, // a pond's target area in px² (0 = no target)
  pondFill: 0.9, // highest a pond may stand in its hollow
  riverSpring: 1.2, // river stroke width at the spring
  riverMouth: 1.05, // river stroke width at the mouth
  riverClear: 1.2, // river cream casing beyond the stroke, per side
  riverDelta: 9, // length in px of the fan a river spreads into at the sea (0 = none)
  lakeWeight: 1.55, // lake shoreline stroke weight
  lakeRings: 5, // quiet waterline rings inside a lake's shore
  lakeHold: 1, // ho-08.7 — 1 = under a filter the lake keeps its unfiltered shoreline exactly; 0 = only its site, as before
  lakeName: 1, // ho-08.7 — Lake Coherence's name, its size × 9 px at most, fitted to the water (0 hides). PROVISIONAL
  seaBlue: 0.2, // strength of the pale-blue tint over the sea (0 = the cream sea)

  roadFollow: 0.7, // road terrain-following strength — least-resistance routing
  roadClear: 3, // road cream casing beyond the rails, per side (locked 2026-07-12)
  trailFollow: 0.35, // trail terrain-following strength — weaker; trails tolerate grade
  trailSwitchback: 1.2, // grade-earned switchbacks on steep runs (ho-08's parked field question; 0 = the pre-switchback lock; landed by feel 2026-07-19)
  trailSwitchTight: 1.6, // the zipper dial — multiplies hairpins per climb (1 = 8px legs; landed 2026-07-19)
  trailWeight: 0.7, // single stroke weight, rail and rungs alike
  trailTick: 2.2, // rung half-length in px
  trailClear: 1.6, // cream halo width — 0 is the session-5 uncased lock; >0 is the legibility dial
  // ho-08.8 bridges — the same numbers as BRIDGE_DEFAULTS (src/bridges.js); tests/landed.test.js holds the two together
  bridges: 1, // 0 draws no bridges — the routes cross the water as before
  bridgeWeight: 0.3, // deck edge and wing line weight — a fine line
  bridgeOffset: 3.4, // deck half-width: edges ~1 px outside a road's rails; over the deck the casing gives way (Andrew, 2026-12-10: 6.5 was WAY too wide); trails take 0.65 of it
  pierSpacing: 28, // pier interval, px along the deck — about three deck widths (Andrew: far sparser than the plate)
  pierReach: 1.4, // how far a support stands out from each deck edge
  pierWidth: 1.2, // a support's thickness along the route
  minSpan: 4, // a wet run shorter than this is not a span
  bank: 3, // deck beyond the wet edge at each end
  riverDeck: 12, // the shortest river bridge deck, px — a narrow river's bridge still reads at map scale
  cartoucheScale: 0.75, // session-8 cartouche, top-right corner (0 hides; corner selection parked; landed 2026-07-12)
  cartoucheBorder: 0.45, // hairline on the reserve edge — 0 is the unframed session-8 lock (open-water premise)
  cartoucheChop: 60, // chop edge length in cartouche-local px (0 hides; the seal signs large at right)
  // The relief sketch (2026-07-18) — the oblique pen-and-ink profile DEM of
  // the current build, drawn under the map. Its own toggle; these are its dials.
  reliefRows: 1, // draw every Nth terrain row (1 = the full grid — the tight engraving)
  reliefHeight: 19, // vertical exaggeration (px per field unit) — landed by feel 2026-07-18
  reliefShear: 95, // oblique angle — far-edge rightward shift in px (landed 2026-07-18)
  reliefWeight: 0.55, // base profile stroke weight (the mid tone; landed 2026-07-18)
  reliefShade: 0.7, // hillshade strength — 0 uniform lines, 1 full tonal ink + shadow hatching
  reliefSeaPad: 60, // px of open sea added around the island on the pencil plate — the zoom-out margin
  reliefCoast: 0.8, // pencil-plate shore line ink weight (cream casing rides +2px; landed by feel 2026-07-18)
  reliefTownSize: 1.6, // pencil-plate town scale — clusters and blocks together (landed by feel 2026-07-18)
  reliefTownInk: 0.5, // pencil-plate building fill: 0 register ink → 1 light warm grey (landed by feel 2026-07-18)
  reliefCliff: 0.6, // how hard steep faces read as cliffs — darker, shorter, denser strokes
  keyScale: 0.64, // session-9 face key, bottom-left corner (0 hides; the cartouche's junior sibling; landed 2026-07-12)
  keyBorder: 0.45, // hairline on the key's reserve — matches the cartouche's landing (0 = the session-9 unframed lock; locked 2026-07-12)
  keyMargin: 10, // the cream box's gap from the plate's left/bottom edges — close to tight, not tight (locked 2026-07-12)
  // The session-13c wind rose (B2b "deep cut") — bottom-right open water,
  // subordinate to the cartouche, peer of the key.
  roseScale: 0.3, // 0 hides (landed by feel 2026-07-19)
  roseBorder: 0.6, // hairline on the disc reserve (landed by feel 2026-07-19)
  roseMargin: 10, // disc gap from the plate's right/bottom edges (landed by feel 2026-07-19)
  // ho-08.3 — the Endeavor Archipelago. LANDED BY FEEL 2026-12-05 (practitioner);
  // the same numbers as ARCHIPELAGO_DEFAULTS in src/archipelago.js — the two move together.
  islandScale: 0.18, // an island's footprint: the ordinary radius × this
  islandHeight: 0.83, // an island's summit height: its importance × this
  islandChannel: 14, // px of open water between neighbouring islands
  islandCurve: 7, // px the middle of the chain bows off a straight line (0 = straight)
  islandCrater: 0.35, // the crater in the largest island's summit × its height (0 = none)
  islandLabel: 0.7, // an island work's label size × what its importance would give it on the main land
  // ho-08.4 — gap, summit cloister half-width and pink accepted by eye on 2026-12-09.
  // Keep the monastery values in sync with TOWN_DEFAULTS in src/settlements.js.
  pairGap: 0.65, // a rangeless twin's or companion peak's distance from its partner × (rA + rB); 0 = left where the scatter put it
  monasterySize: 9, // the cloister's half-width in px, on Pink Teaming's summit (0 = none)
  monasteryPink: 0.95, // the monastery's wings: 0 = the towns' ink → 1 = the pink
  // ho-08.45 — towns off the summits. LANDED BY EYE 2026-12-10 (practitioner).
  // The same numbers as TOWN_DEFAULTS in src/settlements.js — the two move together.
  summitClear: 15, // px every building's drawn reach, with its clearing, keeps from every summit (0 = no rule)
  townCeiling: 0.6, // highest a settlement's seat stands × its own mountain's summit height above the coast (1 = no ceiling)
  summitShift: 60, // px: the farthest a settlement is moved off a summit or down its mountain
  cityRows: 1, // flanking rows down each long side of a city's cathedral (2 = the spike's close)
});

/** @typedef {Record<string, number>} Tuners */
/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

/**
 * The rose disc's bounding square in field coordinates — placement anchor
 * and content keep-out, like the key's cream box.
 * @param {Tuners} t @returns {Rect}
 */
export function roseRect(t) {
  const size = 2 * ROSE_RESERVE_R * t.roseScale;
  return { x: 1000 - t.roseMargin - size, y: 620 - t.roseMargin - size, w: size, h: size };
}

/**
 * The face key's cream-box footprint in field coordinates — the BOX is the
 * placement anchor (the module's local plate has generous empty margins, so
 * anchoring the plate left the box floating mid-water): its left and bottom
 * edges sit `keyMargin` px off the plate's corner. Content keep-out uses this
 * same box, so what the reader sees is exactly what content clears.
 * @param {Tuners} t @returns {Rect}
 */
export function keyRect(t) {
  return {
    x: t.keyMargin,
    y: 620 - t.keyMargin - KEY_RESERVE.h * t.keyScale,
    w: KEY_RESERVE.w * t.keyScale,
    h: KEY_RESERVE.h * t.keyScale,
  };
}

/**
 * The furniture footprints on the plate — the cartouche (top-right, its whole
 * local box), the face key (bottom-left, its cream box) and the wind rose.
 * Content keeps out of these; the terrain beneath them generates freely. A
 * piece scaled to 0 is off the plate and reserves nothing.
 * @param {Tuners} t @returns {Rect[]}
 */
export function furnitureReserves(t) {
  /** @type {Rect[]} */
  const rects = [];
  const cs = t.cartoucheScale;
  if (cs > 0) rects.push({ x: 1000 - 320 * cs - 16, y: 16, w: 320 * cs, h: 200 * cs });
  if (t.keyScale > 0) rects.push(keyRect(t));
  if (t.roseScale > 0) rects.push(roseRect(t));
  return rects;
}

/**
 * The Cartographer's options for a set of dials: the tuners (whose keys match
 * FieldOpts and the range, water and town options), the datum (sea level as a
 * fraction of the raw field max — the heightfield arrives with the sea
 * already flattened to zero), and the furniture reserves — peaks never seat
 * under the furniture, but the terrain runs freely beneath it.
 * @param {Tuners} t
 * @returns {import('./cartographer.js').TownOpts & { seaFraction: number }} the dials are
 *   read by name as the Cartographer's options — the tuner keys ARE its option names
 */
export function fieldOptsFor(t) {
  const reserves = furnitureReserves(t);
  return { ...t, seaFraction: t.waveThreshold, ...(reserves.length > 0 ? { reserves } : {}) };
}

/**
 * The options `computeTowns` is called with: the field's, plus the size-band
 * thresholds assembled from their three dials.
 * @param {Tuners} t
 * @returns {import('./cartographer.js').TownOpts & { seaFraction: number, thresholds: number[] }}
 */
export function townOptsFor(t) {
  return { ...fieldOptsFor(t), thresholds: [t.t1, t.t2, t.t3] };
}
