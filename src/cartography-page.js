/**
 * Cartography page entry (ho-06 contours + ho-07 towns, grown through ho-08
 * features and the ho-A hachure sidequest) — browser wiring plus the
 * timer-driven emergence player, excluded from coverage (vitest.config.mjs)
 * like src/main.js. The pure logic that had accumulated here now lives in
 * tested modules: labels, the glow filter, and collision placement in
 * src/label-map.js; beacons and the corpus-floor marker in src/beacon-map.js;
 * road/trail edge assembly in src/cartographer.js; the settlement ink lerp in
 * src/settlement-map.js. What remains is genuinely wiring: DOM lookups, the
 * tuner panel + layer/chip event handlers, render orchestration that passes
 * explicit tuner/Gate values into the pure modules, and the emergence player's
 * timers / rAF / playToken state machine. Boots the Indexer + Gate +
 * Cartographer and renders, in register order: paper → contour map
 * (src/contour-map.js) → settlements (src/settlement-map.js) → labels.
 *
 * It carries the by-feel tuner instruments: the ho-06 field controls (interval,
 * summit sharpness, crenellation, radius scaling, sink floor) and the ho-07 town
 * controls (seat blend, foot offset, deform, density, size thresholds), each
 * re-rendering the map on input so the values are dialed against the register.
 * A reseed control and seed readout, the theme chips to watch the terrain
 * re-weight and non-matching towns recede, and an off-by-default peak-id overlay.
 * `?seed=N` reproduces a layout; `?theme=...` flows through the Gate.
 *
 * This page persists and grows into the real cartography surface through ho-09.
 */
import { createIndexer, loadWorks } from './indexer.js';
import { createGate } from './gate.js';
import {
  createCartographer,
  computeField,
  computeTowns,
  computeRoadEdges,
  computeTrailEdges,
} from './cartographer.js';
import { contourMapSvg } from './contour-map.js';
import { hachureMapSvg } from './hachure-map.js';
import { settlementSvg, settlementClearingSvg, townInkColor } from './settlement-map.js';
import { revealedBlocks } from './settlements.js';
import { chipVocabulary } from './grid.js';
import { buildEmergenceTimeline, emergencePlan, scaleFn } from './emergence.js';
import { computeRoadRoutes, computeTrailRoutes, roadsSvgFromRoutes, trailsSvg } from './feature-map.js';
import { waterSvg, coastlineOverlaySvg, lakesSvg } from './water-map.js';
import { riversSvg } from './river-map.js';
import { REGISTER } from './register.js';
import {
  labelGlowFilter,
  peakLabel,
  peakNameScale,
  townLabelSvg,
  placeNameLayer,
  elevationLabelsSvg,
  rangeNameLayer,
} from './label-map.js';
import { beaconSvg, corpusFloorSvg, BEACON_AMBER } from './beacon-map.js';
import { rangeCrestSvg, familyBeaconColors } from './range-map.js';
import { reliefSvg, reliefPencilSvg } from './relief-map.js';
import { cartoucheSvg } from './cartouche-map.js';
import { faceKeySvg, KEY_RESERVE } from './key-map.js';
import { roseSvg, ROSE_RESERVE_R } from './rose-map.js';

const indexer = createIndexer(await loadWorks('./works.json'));
const gate = createGate(window);
const carto = createCartographer(indexer, gate);
window.indexer = indexer;

const map = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById('map')));
const seedOut = /** @type {HTMLElement} */ (document.getElementById('seed'));
const chipsEl = /** @type {HTMLElement} */ (document.getElementById('chips'));
const pinned = /** @type {HTMLElement} */ (document.getElementById('pinned'));
const tunersEl = /** @type {HTMLElement} */ (document.getElementById('tuners'));

/** Live tuner values — opened on the field (ho-06.5) and town (ho-07) defaults. */
/** @type {Record<string, number>} */
const tuners = {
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
  seaBlue: 0.2, // strength of the pale-blue tint over the sea (0 = the cream sea)

  roadFollow: 0.7, // road terrain-following strength — least-resistance routing
  roadClear: 3, // road cream casing beyond the rails, per side (locked 2026-07-12)
  trailFollow: 0.35, // trail terrain-following strength — weaker; trails tolerate grade
  trailSwitchback: 1.2, // grade-earned switchbacks on steep runs (ho-08's parked field question; 0 = the pre-switchback lock; landed by feel 2026-07-19)
  trailSwitchTight: 1.6, // the zipper dial — multiplies hairpins per climb (1 = 8px legs; landed 2026-07-19)
  trailWeight: 0.7, // single stroke weight, rail and rungs alike
  trailTick: 2.2, // rung half-length in px
  trailClear: 1.6, // cream halo width — 0 is the session-5 uncased lock; >0 is the legibility dial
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
};

/** The session-8 cartouche dropped into the top-right sea corner (the
 * artifact's placement check). Corner selection is parked in-session. */
const cartoucheG = (/** @type {import('./cartographer.js').CartographyField} */ field) => {
  const cs = tuners.cartoucheScale;
  if (cs <= 0) return '';
  const x = field.heightfield.width - 320 * cs - 16;
  return `<g transform="translate(${x.toFixed(1)},16) scale(${cs})">${cartoucheSvg({ seed: field.seed, border: tuners.cartoucheBorder, chopSize: tuners.cartoucheChop })}</g>`;
};

/** The session-9 face key dropped into the bottom-left corner — the opposite
 * margin from the cartouche (the artifact's placement check), visibly the
 * junior of the two reserves. It draws before the cartouche: the title block
 * still signs last. Margin selection is parked in-session. */
const keyG = (/** @type {import('./cartographer.js').CartographyField} */ field) => {
  const ks = tuners.keyScale;
  if (ks <= 0) return '';
  // Derive the plate transform from the box anchor: the group shifts so the
  // module's local reserve lands exactly on keyRect.
  const r = keyRect();
  const x = r.x - KEY_RESERVE.x * ks;
  const y = r.y - KEY_RESERVE.y * ks;
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${ks})">${faceKeySvg({ seed: field.seed, border: tuners.keyBorder })}</g>`;
};

/** The session-13c wind rose dropped into the bottom-right sea corner —
 * diagonal from the cartouche, across the sheet from the key: each corner of
 * open water carries at most one piece of furniture. Draws after the key
 * (its senior) and before the cartouche (the title still signs last). */
const roseG = (/** @type {import('./cartographer.js').CartographyField} */ field) => {
  const rs = tuners.roseScale;
  if (rs <= 0) return '';
  // Drawn at final size, no transform: the module keeps ink weight and
  // hachure spacing screen-constant while the geometry scales (the 13c
  // scale-floor cure — a smaller rose gets the same burin, not a finer one).
  const r = roseRect();
  return roseSvg({
    cx: r.x + r.w / 2,
    cy: r.y + r.h / 2,
    radius: r.w / 2,
    seed: field.seed,
    border: tuners.roseBorder,
  });
};

/** The rose disc's bounding square in field coordinates — placement anchor
 * and content keep-out, like the key's cream box. */
const roseRect = () => {
  const rs = tuners.roseScale;
  const m = tuners.roseMargin;
  const size = 2 * ROSE_RESERVE_R * rs;
  return { x: 1000 - m - size, y: 620 - m - size, w: size, h: size };
};

/** The face key's cream-box footprint in field coordinates — the BOX is the
 * placement anchor (the module's local plate has generous empty margins, so
 * anchoring the plate left the box floating mid-water): its left and bottom
 * edges sit `keyMargin` px off the plate's corner. Content keep-out uses this
 * same box, so what the reader sees is exactly what content clears. */
const keyRect = () => {
  const ks = tuners.keyScale;
  const m = tuners.keyMargin;
  return {
    x: m,
    y: 620 - m - KEY_RESERVE.h * ks,
    w: KEY_RESERVE.w * ks,
    h: KEY_RESERVE.h * ks,
  };
};

/** The furniture footprints currently on the plate — the cartouche (top-right,
 * its whole local box) and the face key (bottom-left, its cream box). Content
 * keeps out of these; the terrain beneath them generates freely. */
const furnitureReserves = () => {
  /** @type {{ x: number, y: number, w: number, h: number }[]} */
  const rects = [];
  const cs = tuners.cartoucheScale;
  if (cs > 0) rects.push({ x: 1000 - 320 * cs - 16, y: 16, w: 320 * cs, h: 200 * cs });
  if (tuners.keyScale > 0) rects.push(keyRect());
  if (tuners.roseScale > 0) rects.push(roseRect());
  return rects;
};

/** Every field computation shares this opts slice: the tuners, the ho-08 sea
 * datum (sea level as a fraction of the raw field max — the heightfield
 * arrives with the sea already flattened to zero), and the furniture reserves
 * — peaks never seat under the cartouche or the key, but the terrain runs
 * freely beneath both (furniture claims no terrain, only content). */
const fieldOpts = () => {
  const reserves = furnitureReserves();
  return {
    ...tuners,
    seaFraction: tuners.waveThreshold,
    ...(reserves.length > 0 ? { reserves } : {}),
  };
};

/**
 * The range-name layer inputs (session 10): each family with its placed member
 * positions, plus its children's positions so a parent can span its territory.
 * Ranges whose members have not risen (mid-emergence) contribute no points and
 * drop out naturally.
 * @param {import('./cartographer.js').CartographyField} field
 * @returns {string}
 */
const rangeNamesSvg = (field) => {
  if (field.ranges.length === 0) return '';
  /** @type {Map<string, { x: number, y: number }>} */
  const pos = new Map(field.peaks.map((p) => [p.id, { x: p.x, y: p.y }]));
  /** @param {string[]} ids @returns {{ x: number, y: number }[]} */
  const ptsOf = (ids) => {
    /** @type {{ x: number, y: number }[]} */
    const pts = [];
    for (const id of ids) {
      const p = pos.get(id);
      if (p) pts.push(p);
    }
    return pts;
  };
  /** @type {Map<string, string[]>} */
  const childMembers = new Map();
  for (const r of field.ranges) {
    if (r.parent == null) continue;
    childMembers.set(r.parent, [...(childMembers.get(r.parent) ?? []), ...r.memberIds]);
  }
  const inputs = field.ranges
    .map((r) => ({
      id: r.id,
      name: r.name,
      parent: r.parent,
      pts: ptsOf(r.memberIds),
      childPts: ptsOf(childMembers.get(r.id) ?? []),
      // Work names, so an eponymous range (Sageframe, Kanyō) defers to its
      // summit's label instead of printing the same name twice.
      memberNames: r.memberIds.map((id) => indexer.getWork(id)?.name ?? ''),
    }))
    .filter((r) => r.pts.length > 0 || r.childPts.length > 0);
  return rangeNameLayer(inputs, {
    ...labelOpts(),
    rangeNameScale: tuners.rangeNameScale,
    rangeNameInk: tuners.rangeNameInk,
  });
};

/**
 * Per-peak beacon colors — the range color channel (src/range-map.js): the
 * family's catalog color, else its palette hue, mixed toward amber by the
 * `rangeBeaconColor` dial.
 * @param {import('./cartographer.js').CartographyField} field
 * @returns {Record<string, string>}
 */
const beaconColors = (field) => familyBeaconColors(field.ranges, tuners.rangeBeaconColor);

/**
 * Resolve the recto's beacon dials into the relief plate's precomputed list —
 * the same quadratic importance spread beaconSvg applies, done here so the
 * relief renderer stays a pure marks-in/svg-out component.
 * @param {import('./cartographer.js').CartographyField} field
 * @returns {import('./relief-map.js').ReliefBeacon[]}
 */
const reliefBeacons = (field) => {
  const op = tuners.beaconOpacity;
  if (op <= 0) return [];
  const colors = beaconColors(field);
  const dial = tuners.beaconImportance;
  return field.peaks.map((p) => {
    const norm = Math.max(0, Math.min(1, p.importance / 10));
    const glow = op * (1 - dial + dial * norm * norm);
    return { x: p.x, y: p.y, hue: colors[p.id] ?? BEACON_AMBER, glow };
  });
};

/**
 * The rivers (ho-08.1). Drawn BEFORE the sea, so the sea's wash and the
 * coastline close over a river's mouth and it stops at the coast; and before
 * the lakes, so it stops at a lake's shore. Empty while the rivers dial is 0
 * or the world is still rising.
 * @param {import('./cartographer.js').CartographyField} field
 * @returns {string}
 */
const riversLayerSvg = (field) =>
  riversSvg(field.water.rivers, {
    ink: tuners.rivers,
    springWeight: tuners.riverSpring,
    mouthWeight: tuners.riverMouth,
    clear: tuners.riverClear,
    delta: tuners.riverDelta,
    sheet: { width: field.heightfield.width, height: field.heightfield.height },
  });

/** The lakes and mountain lakes (ho-08.1) — over the rivers. @param {import('./cartographer.js').CartographyField} field */
const lakesLayerSvg = (field) =>
  lakesSvg(field.heightfield, field.water.bodies, {
    weight: tuners.lakeWeight,
    rings: tuners.lakeRings,
    ink: tuners.rivers,
  });

/** Where each river ends on the current seed — the ho-08.1 tester readout. @param {import('./cartographer.js').CartographyField} field */
const renderRiversOut = (field) => {
  const el = document.getElementById('rivers-out');
  if (!el) return;
  const { bodies } = field.water;
  const rivers = field.water.rivers.filter((r) => r.kind === 'river');
  const outlet = field.water.rivers.find((r) => r.kind === 'outlet');
  const word = { lake: 'the lake', tarn: 'a mountain lake', sea: 'the sea', outlet: "the lake's outlet" };
  el.textContent =
    rivers.length === 0
      ? ''
      : `${rivers.filter((r) => r.mouth === 'lake').length} of ${rivers.length} rivers reach the lake` +
        `${bodies.some((b) => b.kind === 'lake') ? '' : ' (no lake on this seed at these dials)'} — ` +
        rivers.map((r) => `${r.id} (from ${r.peakId}) → ${word[r.mouth]}`).join('; ') +
        (outlet ? `; the lake drains to ${word[outlet.mouth]}` : '');
};

/** The drawn ridge crests, in the crest dials' grammar. @param {import('./cartographer.js').CartographyField} field */
const crestsSvg = (field) =>
  rangeCrestSvg(field.crests, {
    weight: tuners.crestWeight,
    ticks: tuners.crestTicks,
    seed: field.seed,
  });

/** Gap between consecutive town builds in the writing phase (not a by-feel tuner). */
const TOWN_GAP_MS = 140;
/** Annotation grey for the debug peak-id text — NOT a register color. */
const ANNOTATION_GREY = '#6B6B6B';

/**
 * The label opts every label renderer reads (src/label-map.js) — the tuner
 * dials plus the Gate's hachure-layer flag, resolved here because only the
 * page talks to the Gate.
 * @returns {import('./label-map.js').LabelOpts}
 */
const labelOpts = () => ({
  labelRed: tuners.labelRed,
  labelGlow: tuners.labelGlow,
  hachure: gate.currentLayers().hachure,
});

/** The full opts slice for the place-name layer and town labels. @returns {import('./label-map.js').PlaceNameOpts} */
const nameLayerOpts = () => ({
  ...labelOpts(),
  peakLabelScale: tuners.peakLabelScale,
  importanceScale: tuners.importanceScale,
  townLabelScale: tuners.townLabelScale,
  townLabelGap: tuners.townLabelGap,
});

/**
 * Tuner spec shape. `locked`: landed in a prior ho (frozen register / ho-06.5
 * field / ho-07.5 towns / ho-A landings) — greyed but still movable, so any
 * active dials in the current ho are obvious. `reseed`: a pure-animation
 * timing dial whose effect only shows during the emergence, so it needs a
 * reseed to watch (marked with ★). `tip`: the one-line explanation behind the
 * row's ⓘ (native title tooltip) — no double quotes in the text.
 * @typedef {{ key: string, label: string, min: number, max: number, step: number, locked?: boolean, reseed?: boolean, tip?: string }} TunerSpec
 */

/** Iso-layer terrain field + contour rendering. @type {TunerSpec[]} */
const ISO_TUNER_SPECS = [
  { key: 'interval', label: 'ring spacing', min: 0.3, max: 1.5, step: 0.02, locked: true, tip: 'Elevation between contour rings — smaller = more rings, denser terrain.' },
  { key: 'summitExp', label: 'summit sharpness', min: 1.0, max: 3.0, step: 0.05, locked: true, tip: 'Peak profile falloff. Higher sharpens summits to points; lower rounds them.' },
  { key: 'blendExp', label: 'peak blend (1 = sum)', min: 1, max: 8, step: 0.5, locked: true, tip: 'How overlapping peaks combine. 1 = heights stack (a family towers to the sum of its members); higher = smooth maximum, like real massifs — a summit stays its own height and cols form in the overlap.' },
  { key: 'noiseWeight', label: 'crenellation', min: 0, max: 2.0, step: 0.05, locked: true, tip: 'Low-ground noise that wrinkles the contours. 0 = smooth idealized hills.' },
  { key: 'radiusBase', label: 'base radius', min: 12, max: 60, step: 2, locked: true, tip: 'Massif footprint at importance 0 — the base size of every mountain.' },
  { key: 'radiusScale', label: 'radius × importance', min: 4, max: 40, step: 1, locked: true, tip: 'Extra footprint per importance point — how much the big works spread.' },
  { key: 'relevanceFloor', label: 'sink floor (filtered)', min: 0, max: 0.6, step: 0.01, locked: true, tip: 'How far a non-matching work sinks when a theme chip is active. 0 flattens it away entirely.' },
  { key: 'weightRegular', label: 'line weight (regular)', min: 0.05, max: 1.0, step: 0.05, locked: true, tip: 'Ink weight of the regular contour lines.' },
  { key: 'weightIndex', label: 'line weight (index)', min: 0.1, max: 2.0, step: 0.05, locked: true, tip: 'Ink weight of the heavier index contours (every fifth ring).' },
  { key: 'floorMarkerOpacity', label: 'corpus-floor marker', min: 0, max: 0.8, step: 0.05, locked: true, tip: 'The dashed horizon line at the base — where the dense record begins (2025). 0 hides it.' },
];

/** Hachure-layer streamline rendering (ho-A-6.0). @type {TunerSpec[]} */
const HACHURE_TUNER_SPECS = [
  { key: 'hachureSampleStep', label: 'sample stride (px)', min: 2, max: 14, step: 1, locked: true, tip: 'Grid stride between hachure strokes — smaller = denser field, slower render.' },
  { key: 'hachureSlopeFloor', label: 'flat threshold', min: 0, max: 0.05, step: 0.001, locked: true, tip: 'Slope below which no stroke draws — keeps valley floors and plains clean.' },
  { key: 'hachureSlopeRef', label: 'steep ceiling', min: 0.05, max: 0.8, step: 0.01, locked: true, tip: 'Slope treated as maximum steepness — scales stroke length and weight against it.' },
  { key: 'hachureLenBase', label: 'stroke length (min)', min: 0, max: 6, step: 0.1, locked: true, tip: 'Stroke length on the gentlest drawn slope.' },
  { key: 'hachureLenScale', label: 'stroke length (slope)', min: 0, max: 12, step: 0.1, locked: true, tip: 'Added stroke length as the ground steepens.' },
  { key: 'hachureWBase', label: 'stroke weight (min)', min: 0.05, max: 1, step: 0.01, locked: true, tip: 'Minimum stroke ink weight.' },
  { key: 'hachureWScale', label: 'stroke weight (slope)', min: 0, max: 2, step: 0.05, locked: true, tip: 'Added stroke weight as the ground steepens — steep faces read darker.' },
  { key: 'hachurePosJitter', label: 'position jitter (px)', min: 0, max: 2, step: 0.05, locked: true, tip: 'Random offset per stroke — the hand-drawn scatter.' },
  { key: 'hachureAngleJitter', label: 'angle jitter (rad)', min: 0, max: 0.6, step: 0.01, locked: true, tip: 'Random rotation per stroke, in radians.' },
  { key: 'hachureImportance', label: 'density by importance', min: 0, max: 1, step: 0.05, locked: true, tip: 'Gates density by local peak height — tall works keep dense hachures, low ground thins. 0 = uniform.' },
  { key: 'hachureShoreFade', label: 'shore fade (cliffs keep)', min: 0, max: 0.2, step: 0.005, locked: true, tip: 'Hachures fade out approaching the shore; steep cliffs keep theirs.' },
];

/** Town placement and building rendering. @type {TunerSpec[]} */
const TOWN_TUNER_SPECS = [
  { key: 'anchorBias', label: 'anchor bias (p)', min: 1, max: 6, step: 0.1, locked: true, tip: 'How strongly a writing seats toward its strongest documented peak vs a blend of all its subjects.' },
  { key: 'strengthFull', label: 'strength → seated', min: 1, max: 6, step: 0.5, locked: true, tip: 'The documents-edge strength at which a town seats fully against its peak.' },
  { key: 'footOffset', label: 'foot offset', min: 0, max: 160, step: 4, locked: true, tip: 'How far downhill from the summit a town settles — the walk from peak to foot.' },
  { key: 'elongK', label: 'valley elongation', min: 0, max: 12, step: 0.5, locked: true, tip: 'How much a settlement stretches along the slope it lands on.' },
  { key: 'contourFollow', label: 'contour follow', min: 0, max: 1, step: 0.05, locked: true, tip: 'How much building rows rotate to follow the contour lines.' },
  { key: 'density', label: 'town density', min: 0.5, max: 3, step: 0.1, locked: true, tip: 'Buildings per settlement, before weight scaling.' },
  { key: 'extentScale', label: 'density × weight', min: 0, max: 1, step: 0.05, locked: true, tip: 'Extra buildings with settlement weight — heavier documentation builds bigger.' },
  { key: 't1', label: 'size: hamlet→village', min: 0.2, max: 1.4, step: 0.05, locked: true, tip: 'Settlement-weight threshold between hamlet and village.' },
  { key: 't2', label: 'size: village→town', min: 0.8, max: 1.8, step: 0.05, locked: true, tip: 'Settlement-weight threshold between village and town.' },
  { key: 't3', label: 'size: town→city', min: 1.0, max: 2.2, step: 0.05, locked: true, tip: 'Settlement-weight threshold between town and city (cities get the terracotta landmark).' },
  { key: 'townInk', label: 'building lightness', min: 0, max: 1, step: 0.02, locked: true, tip: 'Building fill from register ink (0) to a light warm grey (1).' },
  { key: 'townBlockScale', label: 'building size', min: 0.4, max: 1.4, step: 0.02, locked: true, tip: 'Building SIZE — each block scales about its own center; seats and street pattern hold.' },
  { key: 'townClear', label: 'town clearing', min: 0, max: 16, step: 0.5, locked: true, tip: 'Cream clearing around each building so towns read against the terrain ink.' },
];

/** The capital, the venue towns, river towns and boroughs (ho-08.2). @type {TunerSpec[]} */
const CAPITAL_TUNER_SPECS = [
  { key: 'boroughGap', label: 'merge distance (0 = never)', min: 0, max: 80, step: 1, tip: 'Towns whose seats are closer than this become one town, divided into a borough for each writing. 0 = towns never merge and can sit on one another.' },
  { key: 'boroughLane', label: 'lane between boroughs', min: 0, max: 12, step: 0.5, tip: 'Width of the empty lane cleared between two boroughs of one town. 0 = no lane.' },
  { key: 'boroughWeight', label: 'borough size by weight', min: 0, max: 3, step: 0.1, tip: 'How much of a merged town each writing holds. 0 = equal shares by nearness. Higher = a writing that documents or publishes more holds more buildings; a light one shrinks to a few.' },
  { key: 'townSpacing', label: 'town spacing (0 = may overlap)', min: 0, max: 2.5, step: 0.05, tip: 'Towns are moved apart until each pair stands clear by this × the sum of their sizes. The capital never moves; the lighter town gives way. 0 = towns stay where they seat and may run into each other.' },
  { key: 'townShift', label: 'town spacing: farthest move', min: 0, max: 200, step: 5, tip: 'The farthest a town may be moved from its seat to clear a neighbour. A town that would need more stays crowded.' },
  { key: 'openShade', label: 'outlined building shade', min: 0, max: 1, step: 0.05, tip: 'How dark the inside of an outlined (collected-essay) building is. 0 = paper, 1 = as dark as a solid one.' },
  { key: 'besideDist', label: 'beside the capital', min: 30, max: 160, step: 2, tip: 'How far Medium and the venue-less hamlet stand from the capital.' },
  { key: 'shoreStandoff', label: 'capital: back from the shore', min: 0, max: 40, step: 1, tip: 'How far the capital stands back from the lake’s edge, toward the range.' },
  { key: 'riverSeat', label: 'river town: along the river', min: 0, max: 1, step: 0.05, tip: 'Where an arguing essay’s town sits on its river: 0 = at the spring, 1 = at the mouth.' },
  { key: 'riverBank', label: 'river town: off the bank', min: 0, max: 30, step: 1, tip: 'How far a river town stands off the channel.' },
];

/** Place names, iso elevation labels, town labels, and label treatment. @type {TunerSpec[]} */
const LABEL_TUNER_SPECS = [
  { key: 'elevationScale', label: 'iso label size', min: 0.4, max: 2.5, step: 0.05, locked: true, tip: 'Size of the USGS-style elevation numerals set along the contours.' },
  { key: 'peakLabelScale', label: 'peak label size', min: 0.3, max: 1.4, step: 0.05, locked: true, tip: 'Base type size of the peak (work) names.' },
  { key: 'importanceScale', label: 'label × importance', min: 0, max: 2, step: 0.05, locked: true, tip: 'How much importance scales a name, like a real map. 0 = every name equal.' },
  { key: 'townLabelScale', label: 'town label size', min: 0.3, max: 1.4, step: 0.05, locked: true, tip: 'Type size of the italic writing names.' },
  { key: 'townLabelGap', label: 'town label gap', min: 0, max: 40, step: 1, locked: true, tip: 'Gap between a settlement edge and its label.' },
  { key: 'labelRed', label: 'label red', min: 0, max: 1.5, step: 0.05, locked: true, tip: 'Label color dial: warm dark (0) through terracotta (1) to vivid red (1.5).' },
  { key: 'labelGlow', label: 'label glow', min: 0, max: 3, step: 0.05, locked: true, tip: 'The cream halo that lifts labels off the ink. On the hachure layer this is the white-box glow — dial down if labels shout.' },
];

/** Beacon (signal-fire) rendering at peak summits. @type {TunerSpec[]} */
const BEACON_TUNER_SPECS = [
  { key: 'beaconOpacity', label: 'beacon weight', min: 0, max: 5, step: 0.05, locked: true, tip: 'Signal-fire strength. 0 hides beacons; past 1 the glow also grows in size.' },
  { key: 'beaconImportance', label: 'beacon by importance', min: 0, max: 1, step: 0.05, locked: true, tip: 'Spreads beacon strength by importance — 0 = all equal, 1 = tall works blaze and low ones ember.' },
];

/** Emergence animation timings (★ reseed to watch). @type {TunerSpec[]} */
const EMERGENCE_TUNER_SPECS = [
  { key: 'beatMs', label: 'rise beat (ms)', min: 80, max: 800, step: 20, reseed: true, locked: true, tip: 'Dwell per rise beat — the tempo of the world coming up.' },
  { key: 'fadeMs', label: 'terrain cross-fade (ms)', min: 0, max: 900, step: 20, reseed: true, locked: true, tip: 'Cross-fade between one rise beat and the next.' },
  { key: 'nameDelayMs', label: 'name: when (ms)', min: 0, max: 1200, step: 20, reseed: true, locked: true, tip: 'Delay before a risen peak begins fading its name in.' },
  { key: 'nameFadeMs', label: 'name: fade (ms)', min: 40, max: 4000, step: 20, reseed: true, locked: true, tip: 'How long a peak name takes to fade in.' },
  { key: 'holdMs', label: 'world→writing breath (ms)', min: 0, max: 2000, step: 50, reseed: true, locked: true, tip: 'The pause between the world finishing its rise and the writing starting to build.' },
  { key: 'perHouseMs', label: 'build: ms / house', min: 4, max: 120, step: 2, reseed: true, locked: true, tip: 'Build time per house — hamlets appear quickly, cities take longer.' },
];

/** Coast, sea level, and waterlines (ho-08). @type {TunerSpec[]} */
const COAST_TUNER_SPECS = [
  { key: 'margin', label: 'coast padding', min: 70, max: 220, step: 5, locked: true, tip: 'Keep-out border around the field — the padding that guarantees a sea exists.' },
  { key: 'waveThreshold', label: 'sea level', min: 0, max: 0.5, step: 0.01, locked: true, tip: 'Sea level as a fraction of the tallest summit. 0 = no sea at all.' },
  { key: 'coastRuggedness', label: 'coast ruggedness', min: 0, max: 1, step: 0.02, locked: true, tip: 'Coast-band noise — inlets, wobble, and offshore islets.' },
  { key: 'isoShoreGap', label: 'iso shore gap', min: 0, max: 0.15, step: 0.005, locked: true, tip: 'Coastal plain: the first contour starts this fraction above the shore so it never doubles the coastline.' },
  { key: 'coastWeight', label: 'coastline weight', min: 0.2, max: 2.5, step: 0.05, locked: true, tip: 'Ink weight of the coastline stroke.' },
  { key: 'waterlineCount', label: 'waterlines (count)', min: 0, max: 10, step: 1, locked: true, tip: 'Survey-register waterlines ringing the shore.' },
  { key: 'seaBlue', label: 'sea blue (0 = cream)', min: 0, max: 1, step: 0.05, tip: 'Strength of the pale-blue tint over the sea. 0 leaves the sea cream; 1 is the full tint.' },
  { key: 'waveOpacity', label: 'waterline ink', min: 0, max: 1, step: 0.02, locked: true, tip: 'Ink strength of the waterlines.' },
];

/** The session-7 engraved sea — wave crests and combs. @type {TunerSpec[]} */
const WAVE_TUNER_SPECS = [
  { key: 'waveWl', label: 'wavelength', min: 40, max: 220, step: 2, locked: true, tip: 'Wavelength of the crest undulation.' },
  { key: 'waveAmp', label: 'amplitude', min: 2, max: 24, step: 0.5, locked: true, tip: 'Amplitude of the crest undulation.' },
  { key: 'waveBand', label: 'band gap', min: 10, max: 40, step: 1, locked: true, tip: 'Gap between crest bands across open water.' },
  { key: 'waveComb', label: 'comb spacing', min: 1.4, max: 4, step: 0.1, locked: true, tip: 'Spacing of the engraved comb strokes along each crest.' },
  { key: 'waveCombLen', label: 'comb length', min: 5, max: 40, step: 1, locked: true, tip: 'Length of each comb stroke.' },
  { key: 'waveWeight', label: 'line weight', min: 0, max: 1, step: 0.02, locked: true, tip: 'Wave line weight — crest slightly heavier, feathers lighter.' },
  { key: 'waveInk', label: 'ink depth', min: 0, max: 1, step: 0.02, locked: true, tip: 'Feather opacity — how deeply the sea is engraved.' },
  { key: 'waveWild', label: 'randomness', min: 0, max: 1.2, step: 0.05, locked: true, tip: 'Per-band variance in wavelength and amplitude — a calmer or wilder sea.' },
];

/** Roads (companion writings) and trails (documents / validates). @type {TunerSpec[]} */
const ROUTE_TUNER_SPECS = [
  { key: 'roadFollow', label: 'road: terrain follow', min: 0, max: 1.5, step: 0.05, locked: true, tip: 'How much roads route around terrain (least resistance). 0 = straight lines.' },
  { key: 'roadClear', label: 'road clearing', min: 0, max: 6, step: 0.05, locked: true, tip: 'Cream casing beside the road rails, per side.' },
  { key: 'trailFollow', label: 'trail: terrain follow', min: 0, max: 1.5, step: 0.05, locked: true, tip: 'How much trails route around terrain — weaker than roads; trails tolerate grade.' },
  { key: 'trailSwitchback', label: 'trail: switchbacks', min: 0, max: 1.5, step: 0.05, tip: "Zigzag legs where a trail's grade turns steep — earned by slope, never drawn on flat ground. 0 restores the straight-climb lock." },
  { key: 'trailSwitchTight', label: 'trail: zipper', min: 0.3, max: 4, step: 0.1, tip: 'Hairpins per climb — divides the switchback leg length. Crank it for a zipper; type past 4 if the zipper must sing.' },
  { key: 'trailWeight', label: 'trail weight', min: 0.2, max: 2, step: 0.05, locked: true, tip: 'Stroke weight of trail rails and rungs alike.' },
  { key: 'trailTick', label: 'trail tick length', min: 0, max: 6, step: 0.1, locked: true, tip: 'Half-length of the trail rungs.' },
  { key: 'trailClear', label: 'trail clearing', min: 0, max: 6, step: 0.1, locked: true, tip: 'Cream halo around trails. 0 is the uncased session-5 lock; raise for legibility.' },
];

/** The inland water — lake, rivers, mountain lakes (ho-08.1, session 11). @type {TunerSpec[]} */
const WATER_TUNER_SPECS = [
  { key: 'rivers', label: 'rivers (0 = off)', min: 0, max: 1, step: 0.05, tip: 'Master dial. 0 = no inland water and an untouched field. Above 0 the lake and rivers draw, at this ink strength.' },
  { key: 'basinDepth', label: 'lake basin depth', min: 0, max: 0.5, step: 0.01, tip: 'How deep the lake basin is carved, as a fraction of the tallest summit. 0 = no lake.' },
  { key: 'basinRadius', label: 'lake basin radius', min: 10, max: 60, step: 1, tip: 'Width of the carved basin in px. Wider = a broader lake.' },
  { key: 'lakeRingMin', label: 'lake: nearest to the range', min: 0, max: 200, step: 5, tip: 'The lake sits no nearer than this to the Destructive Interference summit.' },
  { key: 'lakeRingMax', label: 'lake: farthest from the range', min: 40, max: 320, step: 5, tip: 'The lake sits no farther than this from the Destructive Interference summit.' },
  { key: 'lakeArea', label: 'lake size (px², 0 = free)', min: 0, max: 16000, step: 100, tip: 'The lake fills until it covers this area, and its basin widens to hold it, so it is the same size on every seed. 0 = no target: it fills to the lake level instead.' },
  { key: 'lakeFill', label: 'lake level (when size is 0)', min: 0.05, max: 0.95, step: 0.05, tip: 'Only used when lake size is 0: how full the basin stands, as a fraction of the depth at which it would overflow. With a size set, the size governs.' },
  { key: 'lakeOutlet', label: 'lake drains to the sea (0/1)', min: 0, max: 1, step: 1, tip: '1 = an outlet river runs from the lake to the sea through a cut in its rim. 0 = an inland sea with no outlet.' },
  { key: 'notchBudget', label: 'river notch budget', min: 0, max: 0.3, step: 0.005, tip: 'The deepest cut a river may make through a hollow, as a fraction of the tallest summit. A hollow deeper than this ends the river in a mountain lake.' },
  { key: 'notchWidth', label: 'river notch width', min: 4, max: 24, step: 1, tip: 'Half-width of the valley cut beside a river, in px.' },
  { key: 'tarnArea', label: 'mountain lake size (px², 0 = free)', min: 0, max: 4000, step: 50, tip: 'A mountain lake fills until it covers this area — a pond beside the lake. 0 = no target.' },
  { key: 'tarnFill', label: 'mountain lake level (when size is 0)', min: 0, max: 0.95, step: 0.05, tip: 'The highest a mountain lake may stand in its hollow. 0 = no mountain lakes: the river simply ends at the low point.' },
  { key: 'ponds', label: 'ponds (at most, 0 = none)', min: 0, max: 16, step: 1, tip: 'The most natural hollows that may fill as small lakes, deepest first. An island only has so many hollows, so raising this past what the ground offers does nothing — lower "shallowest hollow" to let more qualify.' },
  { key: 'pondDepth', label: 'pond: shallowest hollow', min: 0, max: 0.2, step: 0.005, tip: 'A hollow must be at least this deep (as a fraction of the tallest summit) to hold a pond. Raise it to keep only the real basins.' },
  { key: 'pondArea', label: 'pond size (px², 0 = free)', min: 0, max: 4000, step: 50, tip: 'A pond fills until it covers this area. 0 = no target: it fills to the pond-level cap.' },
  { key: 'pondFill', label: 'pond level (when size is 0)', min: 0.05, max: 0.95, step: 0.05, tip: 'The highest a pond may stand, as a fraction of the depth at which its hollow would overflow.' },
  { key: 'riverSpring', label: 'river weight: spring', min: 0.1, max: 2, step: 0.05, tip: 'River stroke width where it rises.' },
  { key: 'riverMouth', label: 'river weight: mouth', min: 0.3, max: 4, step: 0.05, tip: 'River stroke width where it ends.' },
  { key: 'riverClear', label: 'river clearing', min: 0, max: 4, step: 0.1, tip: 'Cream casing beside a river, per side.' },
  { key: 'riverDelta', label: 'river delta (0 = none)', min: 0, max: 30, step: 1, tip: 'Where a river meets the sea its last reach fans into three mouths. This is the length of the fan in px.' },
  { key: 'lakeWeight', label: 'lake shoreline weight', min: 0.2, max: 2.5, step: 0.05, tip: 'Ink weight of a lake shore.' },
  { key: 'lakeRings', label: 'lake rings (count)', min: 0, max: 5, step: 1, tip: 'Quiet waterline rings inside a lake shore.' },
];

/** Map furniture — the cartouche and the face key. @type {TunerSpec[]} */
const FURNITURE_TUNER_SPECS = [
  { key: 'cartoucheScale', label: 'cartouche scale', min: 0, max: 1, step: 0.02, locked: true, tip: 'Size of the title cartouche, top-right. 0 hides it.' },
  { key: 'cartoucheBorder', label: 'cartouche border', min: 0, max: 1.5, step: 0.05, locked: true, tip: 'Hairline on the cartouche reserve. 0 is the unframed open-water lock.' },
  { key: 'cartoucheChop', label: 'cartouche chop size', min: 0, max: 60, step: 1, locked: true, tip: 'The red seal (chop) edge length. 0 hides the seal.' },
  { key: 'keyScale', label: 'face key scale', min: 0, max: 1, step: 0.02, locked: true, tip: 'Size of the face key, bottom-left — the cartouche junior. 0 hides it.' },
  { key: 'keyBorder', label: 'face key border', min: 0, max: 1.5, step: 0.05, locked: true, tip: 'Hairline on the key reserve. 0 is the unframed lock.' },
  { key: 'keyMargin', label: 'face key corner gap', min: 0, max: 60, step: 1, locked: true, tip: 'The key box gap from the plate corner — close, not tight.' },
  { key: 'roseScale', label: 'wind rose scale', min: 0, max: 1, step: 0.02, tip: 'Size of the session-13c wind rose, bottom-right open water. 0 hides it.' },
  { key: 'roseBorder', label: 'wind rose border', min: 0, max: 1.5, step: 0.05, tip: 'Hairline on the rose disc reserve — the furniture voice. 0 omits it.' },
  { key: 'roseMargin', label: 'wind rose corner gap', min: 0, max: 60, step: 1, tip: 'The rose disc gap from the plate corner.' },
];

let showPeaks = false;
let showRelief = true;
// The relief plate's mark: false = the profile-line "joy plot" (reliefSvg),
// true = the session-12 pencil relief (reliefPencilSvg) — hachure tonal mass,
// cream-cased coastline, engraved sea, drawn crests. Both read the same
// heightfield and share the relief dials; the pencil style reads the per-row
// dial as its hachure stride and the profile-weight dial as its crest-line
// weight, and takes the field seed for its deterministic jitter.
let pencilStyle = false;
// The writing layer as a whole — towns, their labels, the roads that join
// companion writings, and the climbs from town to documented peak. Off leaves
// the pure world of works (peak-to-peak hiking trails stay: those are
// validates edges between works, not writing).
let showWriting = true;

/**
 * The relief sketch plate — the same heightfield as an oblique profile-line
 * DEM (src/relief-map.js), refreshed on every static render. Hidden entirely
 * when toggled off; the emergence leaves it at its last frame and the settle
 * brings it current. The pencil style also seats the towns and burns the
 * beacons in the oblique world, resolved from the same dials as the recto.
 * @param {import('./cartographer.js').CartographyField} field
 * @param {import('./cartographer.js').CartographyTown[]} [towns]
 */
const renderRelief = (field, towns = []) => {
  const el = document.getElementById('relief');
  const plate = document.getElementById('reliefPlate');
  const turnsRow = document.getElementById('reliefTurns');
  if (!el || !plate) return;
  plate.style.display = showRelief ? '' : 'none';
  if (turnsRow) turnsRow.style.display = showRelief && pencilStyle ? '' : 'none';
  if (!showRelief) return;
  if (!pencilStyle) {
    const r = reliefSvg(field.heightfield, {
      rowStep: Math.max(1, Math.round(tuners.reliefRows)),
      zScale: tuners.reliefHeight,
      shear: tuners.reliefShear,
      weight: tuners.reliefWeight,
      shade: tuners.reliefShade,
    });
    el.setAttribute('viewBox', `0 0 ${r.width.toFixed(0)} ${r.height.toFixed(0)}`);
    el.innerHTML = r.svg;
    return;
  }
  // The pencil style: the same relief dials (rows = hachure stride, weight =
  // crest line), the field seed for jitter, and the recto's own marks — towns,
  // beacons, and the identical routed roads and trails, draped.
  const floor = tuners.waveThreshold > 0 ? 0.02 * field.heightfield.max : undefined;
  const roadRoutes = computeRoadRoutes(computeRoadEdges(indexer, towns), field.heightfield, {
    follow: tuners.roadFollow,
    floor,
  });
  const trailRoutes = computeTrailRoutes(computeTrailEdges(indexer, towns, field.peaks), field.heightfield, {
    follow: tuners.trailFollow,
    switchback: tuners.trailSwitchback,
    switchbackTight: tuners.trailSwitchTight,
    avoid: roadRoutes.map((r) => r.pts),
    floor,
  });
  const baseOpts = {
    stride: Math.max(1, Math.round(tuners.reliefRows)),
    zScale: tuners.reliefHeight,
    shear: tuners.reliefShear,
    crestWeight: tuners.reliefWeight,
    shade: tuners.reliefShade,
    seaPad: tuners.reliefSeaPad,
    coastWeight: tuners.reliefCoast,
    townScale: tuners.reliefTownSize,
    townInk: tuners.reliefTownInk,
    cliff: tuners.reliefCliff,
    towns: towns.map((t) => ({ id: t.id, x: t.seat.x, y: t.seat.y, level: t.level, match: t.match })),
    beacons: reliefBeacons(field),
    roads: roadRoutes.map((r) => ({ id: r.id, pts: r.pts })),
    trails: trailRoutes.map((r) => ({ id: r.id, pts: r.pts })),
    seed: field.seed,
  };
  const r = reliefPencilSvg(field.heightfield, baseOpts);
  el.setAttribute('viewBox', `0 0 ${r.width.toFixed(0)} ${r.height.toFixed(0)}`);
  el.innerHTML = r.svg;
  // The three quarter-turns, smaller and in line below — each lit from its own
  // upper-left, at half hachure density. Deferred behind a short debounce (the
  // session-12 harness pattern: live on the big plate, the turns catch up on
  // release) so dial-dragging stays responsive — four synchronous plates per
  // input tick made the turns lag enough to read as dead.
  clearTimeout(turnsTimer);
  turnsTimer = setTimeout(() => {
    for (let k = 1; k <= 3; k++) {
      const turnEl = document.getElementById(`relief${k}`);
      if (!turnEl) continue;
      const t = reliefPencilSvg(field.heightfield, {
        ...baseOpts,
        turn: k,
        stride: Math.max(2, Math.round(tuners.reliefRows) * 2),
        zScale: Math.max(6, tuners.reliefHeight - 3),
        shear: Math.round(tuners.reliefShear * 0.65),
      });
      turnEl.setAttribute('viewBox', `0 0 ${t.width.toFixed(0)} ${t.height.toFixed(0)}`);
      turnEl.innerHTML = t.svg;
    }
  }, 220);
};
/** Debounce handle for the quarter-turn renders (see renderRelief). */
let turnsTimer = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined);
// ho-A-6.1: showIsos removed. The iso overlay use-case is now "iso layer on
// AND hachure layer on" via independent gate flags.

const themes = chipVocabulary(indexer).themes;

const renderChips = () => {
  const active = new Set(gate.currentState().themes);
  chipsEl.innerHTML = themes
    .map((t) => `<button data-theme="${t}" class="chip${active.has(t) ? ' on' : ''}">${t}</button>`)
    .join('');
};

/** @param {import('./field.js').PositionedPeak[]} peaks */
const peakDotsSvg = (peaks) =>
  peaks
    .map(
      (p) =>
        `<g opacity="0.75"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" fill="${REGISTER.terra}"/>` +
        `<text x="${(p.x + 5).toFixed(1)}" y="${(p.y + 3).toFixed(1)}" font-family="Spectral, Georgia, serif" font-size="9" fill="${ANNOTATION_GREY}">${p.id}</text></g>`,
    )
    .join('');

/**
 * One town at a build fraction (ho-07.6 Decision 1). Houses appear in build order
 * (cathedral last, via revealedBlocks) and each one *fades* in rather than popping:
 * the fully-built houses draw solid, and the one currently going up draws at the
 * fractional opacity between houses — so construction reads smooth. Non-matching
 * towns dim; the label appears once the town essentially stands. `drawLabel` false
 * omits it, so the resting render can place all labels on one collision-checked
 * layer above everything.
 * @param {import('./cartographer.js').CartographyTown} t @param {number} fraction @param {boolean} [drawLabel]
 */
const oneTownSvg = (t, fraction, drawLabel = true) => {
  const ordered = revealedBlocks(t.blocks, 1); // all blocks, build order (houses → cathedral)
  const n = ordered.length;
  const pos = Math.max(0, Math.min(1, fraction)) * n;
  const fullCount = Math.floor(pos);
  const fade = pos - fullCount; // the in-progress house's opacity
  const ink = townInkColor(tuners.townInk);
  const scale = tuners.townBlockScale;
  const visible = ordered.slice(0, fullCount);
  let inner =
    settlementClearingSvg(visible, tuners.townClear, undefined, scale) +
    settlementSvg(visible, { ink, scale, openShade: tuners.openShade });
  if (fullCount < n && fade > 0.001) {
    inner += `<g opacity="${fade.toFixed(2)}">${settlementSvg([ordered[fullCount]], { ink, scale, openShade: tuners.openShade })}</g>`;
  }
  const g = `<g transform="translate(${t.seat.x.toFixed(1)},${t.seat.y.toFixed(1)})">${inner}</g>`;
  if (!t.match) return `<g opacity="0.1">${g}</g>`;
  return drawLabel && fraction >= 0.999 ? g + townLabelSvg(t, nameLayerOpts()) : g;
};

/**
 * All town buildings at full, no labels (the resting render places labels on
 * top). Two passes: every town's cream clearing first, then every town's
 * buildings — drawn town by town, one town's clearing painted over its
 * neighbour's buildings and left them in pieces (practitioner, 2026-12-04).
 * @param {import('./cartographer.js').CartographyTown[]} towns
 */
const townsSvg = (towns) => {
  const scale = tuners.townBlockScale;
  const ink = townInkColor(tuners.townInk);
  /** @param {import('./cartographer.js').CartographyTown} t @param {string} inner */
  const at = (t, inner) => {
    const g = `<g transform="translate(${t.seat.x.toFixed(1)},${t.seat.y.toFixed(1)})">${inner}</g>`;
    return t.match ? g : `<g opacity="0.1">${g}</g>`;
  };
  return (
    towns.map((t) => (t.match ? at(t, settlementClearingSvg(t.blocks, tuners.townClear, undefined, scale)) : '')).join('') +
    towns.map((t) => at(t, settlementSvg(revealedBlocks(t.blocks, 1), { ink, scale, openShade: tuners.openShade }))).join('')
  );
};

/**
 * The collision-checked place-name layer for the resting map (src/label-map.js):
 * this wrapper resolves each peak's and town's work via the Indexer — name,
 * native script, importance — and hands label-map the pure inputs.
 * @param {import('./cartographer.js').CartographyField} field @param {import('./cartographer.js').CartographyTown[]} towns
 */
const placeNamesSvg = (field, towns) => {
  /** @type {import('./label-map.js').PeakLabelInput[]} */
  const peakInputs = [];
  for (const p of field.peaks) {
    const w = indexer.getWork(p.id);
    if (!w) continue;
    peakInputs.push({ x: p.x, y: p.y, name: w.name, native: w.native_script, importance: p.importance });
  }
  /** @type {import('./label-map.js').TownLabelInput[]} */
  const townInputs = towns.map((t) => ({
    seat: t.seat,
    extent: t.extent,
    name: t.name,
    capital: t.capital,
    match: t.match,
    importance: indexer.getWork(t.id)?.importance ?? 0,
  }));
  // The furniture boxes are label obstacles: place names never enter the
  // cartouche or the face key.
  const obstacles = furnitureReserves().map((r) => ({
    x1: r.x,
    y1: r.y,
    x2: r.x + r.w,
    y2: r.y + r.h,
  }));
  return placeNameLayer(peakInputs, townInputs, { ...nameLayerOpts(), obstacles });
};

/** Update the seed / pinned readouts and the theme chips. */
const renderMeta = () => {
  seedOut.textContent = String(carto.activeSeed());
  pinned.textContent = gate.currentSeed() == null ? '(ephemeral — reload reseeds)' : '(pinned by ?seed)';
  renderChips();
};

/**
 * Render the terrain SVG for the active mode (ho-A-6.0). The iso renderer is
 * the committed register from ho-06; the hachure renderer is the sidequest
 * A/B. Both consume the same Heightfield; this wrapper picks which one and
 * passes the right tuner slice.
 * @param {import('./field.js').Heightfield} heightfield
 * @returns {string}
 */
const terrainSvg = (heightfield) => {
  const layers = gate.currentLayers();
  let svg = '';
  // Hachures paint first (under), so the iso scaffold reads on top when both
  // layers are on. When only hachures are on, the hachure renderer emits its
  // own cream paper. When only isos are on, the iso renderer emits paper.
  // When both are on, the iso paper rect is harmless (same color over hachure
  // paper). When neither is on, the page falls back to the corpus floor over
  // bare cream — legitimate "annotated empty paper" view.
  if (layers.hachure) {
    svg += hachureMapSvg(heightfield, {
      sampleStep: tuners.hachureSampleStep,
      slopeFloor: tuners.hachureSlopeFloor,
      slopeRef: tuners.hachureSlopeRef,
      lenBase: tuners.hachureLenBase,
      lenScale: tuners.hachureLenScale,
      wBase: tuners.hachureWBase,
      wScale: tuners.hachureWScale,
      posJitter: tuners.hachurePosJitter,
      angleJitter: tuners.hachureAngleJitter,
      importance: tuners.hachureImportance,
      shoreFade: tuners.hachureShoreFade,
      seed: carto.activeSeed(),
    });
  }
  if (layers.iso) {
    svg += contourMapSvg(heightfield, {
      interval: tuners.interval,
      weightRegular: tuners.weightRegular,
      weightIndex: tuners.weightIndex,
      // Coastal plain (ho-08): the first land contour starts a clearance above
      // the datum so the lowest ring doesn't double the coastline.
      base: tuners.isoShoreGap * heightfield.max,
      // When hachures are also on, suppress the iso paper rect so the hachure
      // ground shows through.
      paper: layers.hachure ? 'transparent' : undefined,
    });
  }
  return svg;
};

/**
 * The terrain for one reveal step — corpus-floor marker, contours, beacons. NO
 * peak names (those live in the persistent overlay so their fades can outlast a
 * beat) and NO towns (the writing phase owns those). Returns the SVG and the
 * step's risen peaks, so the caller can place names for the newly-risen ones.
 * @param {import('./emergence.js').EmergenceStep} step
 * @returns {{ svg: string, peaks: import('./field.js').PositionedPeak[] }}
 */
const stepTerrain = (step) => {
  const field = computeField(indexer, gate.currentState(), carto.activeSeed(), {
    ...fieldOpts(),
    emergenceScale: scaleFn(step),
  });
  let svg = corpusFloorSvg({ floorMarkerOpacity: tuners.floorMarkerOpacity });
  svg += terrainSvg(field.heightfield);
  svg += riversLayerSvg(field) + lakesLayerSvg(field); // the water arrives with the last riser (empty until then)
  svg += crestsSvg(field); // a crest appears with the later of its two risers
  // steady during the cross-fade (no reset)
  svg += beaconSvg(field.peaks, {
    beaconOpacity: tuners.beaconOpacity,
    beaconImportance: tuners.beaconImportance,
    colors: beaconColors(field),
  });
  if (showPeaks) svg += peakDotsSvg(field.peaks);
  return { svg, peaks: field.peaks };
};

/** One peak name, ready to append to the overlay, with its own WHEN/HOW-LONG fade. @param {import('./field.js').PositionedPeak} p */
const nameEl = (p) => {
  const w = indexer.getWork(p.id);
  if (!w) return '';
  const scale = peakNameScale(p.importance, {
    peakLabelScale: tuners.peakLabelScale,
    importanceScale: tuners.importanceScale,
  });
  const label = peakLabel(p.x, p.y - 12, w.name, w.native_script, scale, labelOpts());
  // ease-in-out for a smooth swell rather than a quick pop (ho-07.6).
  return `<g style="opacity:0;animation:emgIn ${tuners.nameFadeMs}ms ease-in-out ${tuners.nameDelayMs}ms forwards;">${label}</g>`;
};

/**
 * Roads and trails for the current field + towns. Edge assembly (Indexer
 * queries, road dedup, trail construction) is the Cartographer's job
 * (src/cartographer.js); src/feature-map.js renders the edges.
 * @param {import('./cartographer.js').CartographyField} field
 * @param {import('./cartographer.js').CartographyTown[]} towns
 * @returns {string}
 */
const featuresSvg = (field, towns) => {
  const floor = tuners.waveThreshold > 0 ? 0.02 * field.heightfield.max : undefined;
  const keepOuts = furnitureReserves();
  const roadRoutes = computeRoadRoutes(computeRoadEdges(indexer, towns), field.heightfield, {
    follow: tuners.roadFollow,
    floor,
    keepOuts,
  });
  // Trails draw FIRST and roads paint over them — roads eat trails; the trail
  // router also keeps a minimal separation from the road corridors, so a trail
  // may run alongside a road but never on it.
  return (
    trailsSvg(computeTrailEdges(indexer, towns, field.peaks), field.heightfield, {
      follow: tuners.trailFollow,
      switchback: tuners.trailSwitchback,
      switchbackTight: tuners.trailSwitchTight,
      weight: tuners.trailWeight,
      tickHalf: tuners.trailTick,
      clear: tuners.trailClear,
      avoid: roadRoutes.map((r) => r.pts),
      floor,
      keepOuts,
    }) + roadsSvgFromRoutes(roadRoutes, { clear: tuners.roadClear })
  );
};

const render = () => {
  // The resting / static path (filter toggles, reseed-less re-render). A fully
  // revealed map: every peak at scale 1, so this equals the emergence end frame.
  const seed = carto.activeSeed();
  const state = gate.currentState();
  const field = computeField(indexer, state, seed, fieldOpts());
  // Writing off → no towns anywhere downstream: no buildings, no town labels,
  // no roads, no town-to-peak climbs (hiking trails between peaks remain).
  const towns = showWriting
    ? computeTowns(indexer, state, field, {
        ...fieldOpts(),
        thresholds: [tuners.t1, tuners.t2, tuners.t3],
      })
    : [];
  const layers = gate.currentLayers();
  let svg = layers.hachure ? labelGlowFilter(tuners.labelGlow) : '';
  svg += terrainSvg(field.heightfield);
  svg += riversLayerSvg(field); // rivers under the sea, so they stop at the coast
  // The sea paints over the terrain below the waterline, so it draws right
  // after the terrain; the corpus-floor marker and labels ride above it.
  svg += waterSvg(field.heightfield, {
    coastWeight: tuners.coastWeight,
    waterlines: tuners.waterlineCount,
    opacity: tuners.waveOpacity,
    seed: carto.activeSeed(),
    waveWl: tuners.waveWl,
    waveAmp: tuners.waveAmp,
    waveBand: tuners.waveBand,
    waveComb: tuners.waveComb,
    waveCombLen: tuners.waveCombLen,
    waveWeight: tuners.waveWeight,
    waveInk: tuners.waveInk,
    waveWild: tuners.waveWild,
    seaTint: tuners.seaBlue,
  });
  svg += lakesLayerSvg(field); // lakes over the rivers (ho-08.1) — under the roads and towns
  svg += corpusFloorSvg({ floorMarkerOpacity: tuners.floorMarkerOpacity });
  // Iso elevation labels are placed on iso lines — they only read when the
  // iso layer is on, regardless of hachures.
  if (layers.iso) svg += elevationLabelsSvg(field.heightfield, { elevationScale: tuners.elevationScale });
  svg += featuresSvg(field, towns);
  svg += townsSvg(towns); // settlement buildings (labels go on the top layer)
  // The island edge always reads: re-stroke the coast ink above the towns —
  // a chart's shore line is never interrupted by its buildings.
  svg += coastlineOverlaySvg(field.heightfield, { coastWeight: tuners.coastWeight });
  svg += crestsSvg(field); // the drawn ridge — the range's categorical mark
  // signal-fire beacons, breathing at rest
  svg += beaconSvg(field.peaks, {
    beaconOpacity: tuners.beaconOpacity,
    beaconImportance: tuners.beaconImportance,
    pulse: true,
    colors: beaconColors(field),
  });
  if (showPeaks) svg += peakDotsSvg(field.peaks); // debug id dots, on toggle
  svg += rangeNamesSvg(field); // range names — read second, under the work labels
  svg += placeNamesSvg(field, towns); // ALL place names, above everything, collision-checked
  svg += keyG(field); // the face key — junior furniture, under the title block
  svg += roseG(field); // the wind rose — the sheet's third furniture
  svg += cartoucheG(field); // the title block signs last — top-most furniture
  map.innerHTML = svg;
  renderRelief(field, towns); // the sketch DEM follows the same field + towns
  renderRiversOut(field);
  seedOut.textContent = String(seed);
  pinned.textContent = gate.currentSeed() == null ? '(ephemeral — reload reseeds)' : '(pinned by ?seed)';
  renderChips();
};

// ── The emergence player ──────────────────────────────────────────────────
// The only stateful, timer-driven piece (ho-07.2 Decision 1). It walks the pure
// plan (src/emergence.js), cross-fading each beat over the previous on the
// compositor while the next beat's field computes on the main thread during the
// hold. Filter changes render statically (Decision 6); a filter/reseed/tuner
// change mid-play cancels cleanly and snaps to the final state.

const timeline = buildEmergenceTimeline(indexer);
window.emergence = { timeline, plan: () => emergencePlan(timeline) };

/** Honour prefers-reduced-motion: the whole animation short-circuits to the end frame. */
const reduceMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bumped on every (re)start or cancel so stale timers from a prior run no-op. */
let playToken = 0;
/** @type {ReturnType<typeof setTimeout> | null} */
let beatTimer = null;

/**
 * The pre-rise baseline: the floor present, nothing risen yet (Decision 5).
 * @returns {import('./emergence.js').EmergenceStep}
 */
const floorStep = () => ({
  index: -1,
  kind: 'hold',
  date: null,
  ids: [],
  peakScale: new Set(timeline.floorIds),
  towns: new Set(),
});

/** Stop any running emergence; subsequent stale ticks see a changed token and no-op. */
const cancelEmergence = () => {
  playToken++;
  if (beatTimer !== null) {
    clearTimeout(beatTimer);
    beatTimer = null;
  }
};

/**
 * Cancel any running emergence and render the fully-emerged static map — the single
 * snap target (filter / reseed / tuner mid-play, reduced-motion, and the
 * post-emergence settle all land here; it equals the proven-equal final frame).
 */
const staticRender = () => {
  cancelEmergence();
  render();
};

/**
 * The whole emergence runs over three persistent sibling layers inside #map:
 *   terr   — terrain (contours + beacons), cross-faded per world beat
 *   towns  — settlements, built house-by-house in the writing phase
 *   names  — peak names, APPENDED once each (insertAdjacentHTML) as their peak
 *            rises, never redrawn — so a name's WHEN/HOW-LONG fade plays its full
 *            length across as many beats as it needs, and standing names never
 *            re-flash (ho-07.6, fixing the truncated/flickering fade).
 * @returns {{ terr: Element, towns: Element, names: Element } | null}
 */
const makeLayers = () => {
  const defs = gate.currentLayers().hachure ? labelGlowFilter(tuners.labelGlow) : '';
  map.innerHTML = defs + '<g id="emgTerr"></g><g id="emgTowns"></g><g id="emgNames"></g>';
  const terr = map.querySelector('#emgTerr');
  const towns = map.querySelector('#emgTowns');
  const names = map.querySelector('#emgNames');
  return terr && towns && names ? { terr, towns, names } : null;
};

/**
 * The writing phase (ho-07.6 Decision 1): the world is frozen, so the heavy field +
 * contours are computed once into `terr` and only the cheap `towns` layer animates.
 * Each arrive beat builds its town(s) house-by-house (oneTownSvg fades each house
 * in; time scales with house count), cathedral last; built towns stand. The `names`
 * layer is left untouched — the peak names placed during the rise stay put.
 * @param {import('./emergence.js').EmergenceStep[]} writeSteps @param {number} token
 * @param {{ terr: Element, towns: Element }} layers
 */
const playWriting = (writeSteps, token, layers) => {
  const seed = carto.activeSeed();
  const state = gate.currentState();
  const field = computeField(indexer, state, seed, fieldOpts()); // full terrain, once
  const allTowns = showWriting
    ? computeTowns(indexer, state, field, {
        ...fieldOpts(),
        thresholds: [tuners.t1, tuners.t2, tuners.t3],
      })
    : [];
  const byId = new Map(allTowns.map((t) => [t.id, t]));
  // Freeze the terrain once (breathing beacons keep their phase); only `towns` redraws.
  layers.terr.innerHTML =
    terrainSvg(field.heightfield) +
    riversLayerSvg(field) +
    waterSvg(field.heightfield, {
    coastWeight: tuners.coastWeight,
    waterlines: tuners.waterlineCount,
    opacity: tuners.waveOpacity,
    seed: carto.activeSeed(),
    waveWl: tuners.waveWl,
    waveAmp: tuners.waveAmp,
    waveBand: tuners.waveBand,
    waveComb: tuners.waveComb,
    waveCombLen: tuners.waveCombLen,
    waveWeight: tuners.waveWeight,
    waveInk: tuners.waveInk,
    waveWild: tuners.waveWild,
    seaTint: tuners.seaBlue,
  }) +
    lakesLayerSvg(field) +
    corpusFloorSvg({ floorMarkerOpacity: tuners.floorMarkerOpacity }) +
    (gate.currentLayers().iso
      ? elevationLabelsSvg(field.heightfield, { elevationScale: tuners.elevationScale })
      : '') +
    featuresSvg(field, allTowns) +
    crestsSvg(field) +
    beaconSvg(field.peaks, {
      beaconOpacity: tuners.beaconOpacity,
      beaconImportance: tuners.beaconImportance,
      pulse: true,
      colors: beaconColors(field),
    }) +
    rangeNamesSvg(field) +
    (showPeaks ? peakDotsSvg(field.peaks) : '') +
    keyG(field) +
    roseG(field) +
    cartoucheG(field);
  // The world is frozen for the writing phase, so the relief plate can come
  // current NOW instead of waiting out the whole house-by-house build (it
  // used to sit empty for the duration on a first visit).
  renderRelief(field, allTowns);

  /** @type {import('./cartographer.js').CartographyTown[]} */
  const built = [];
  /** Build time for a beat scales with its house count: hamlets quick, cities slower. */
  const houseCount = (/** @type {string[]} */ ids) =>
    ids.reduce((n, id) => n + (byId.get(id)?.blocks.length ?? 0), 0);
  const paintTowns = (/** @type {string[]} */ buildingIds, /** @type {number} */ fraction) => {
    let layer = built.map((t) => oneTownSvg(t, 1)).join('');
    for (const id of buildingIds) {
      const t = byId.get(id);
      if (t) layer += oneTownSvg(t, fraction);
    }
    layers.towns.innerHTML = layer;
  };

  let si = 0;
  const buildStep = () => {
    if (token !== playToken) return;
    if (si >= writeSteps.length) {
      beatTimer = setTimeout(() => {
        if (token === playToken) staticRender();
      }, tuners.fadeMs);
      return;
    }
    const ids = writeSteps[si].ids;
    const dur = Math.max(1, tuners.perHouseMs * Math.max(1, houseCount(ids)));
    const start = performance.now();
    const frame = () => {
      if (token !== playToken) return;
      const f = Math.min(1, (performance.now() - start) / dur);
      paintTowns(ids, f);
      if (f < 1) {
        requestAnimationFrame(frame);
      } else {
        for (const id of ids) {
          const t = byId.get(id);
          if (t) built.push(t);
        }
        si += 1;
        beatTimer = setTimeout(buildStep, TOWN_GAP_MS);
      }
    };
    requestAnimationFrame(frame);
  };
  buildStep();
};

/**
 * Play the world-then-writing emergence from the floor (load and reseed; Decision
 * 6). The world walks beat-by-beat: the `terr` layer cross-fades the new terrain
 * while each newly-risen peak's name is appended to the persistent `names` layer to
 * fade in on its own schedule. After the held breath, the writing phase builds the
 * towns over the frozen terrain.
 */
const playEmergence = () => {
  cancelEmergence();
  const token = playToken;
  const plan = emergencePlan(timeline);
  renderMeta();
  const layers = reduceMotion() || plan.length === 0 ? null : makeLayers();
  if (!layers) {
    render();
    return;
  }
  // The rename pulse is retired (ho-07.6 Decision 2 — it never read); pulse beats
  // are simply not played, so renamed peaks rise once and stay like the rest.
  const worldSteps = plan.filter((s) => s.kind === 'rise' || s.kind === 'hold');
  // Writing hidden → the writing phase has nothing to build; the world rises
  // and the emergence settles straight into the townless resting render.
  const writeSteps = showWriting ? plan.filter((s) => s.kind === 'arrive') : [];
  const placed = new Set();

  /** Append names for any not-yet-placed risen peaks; existing names are untouched. */
  const placeNames = (/** @type {import('./field.js').PositionedPeak[]} */ peaks) => {
    let add = '';
    for (const p of peaks) {
      if (placed.has(p.id)) continue;
      placed.add(p.id);
      add += nameEl(p);
    }
    if (add) layers.names.insertAdjacentHTML('beforeend', add);
  };

  let prevTerr = '';
  const showTerrain = (/** @type {import('./emergence.js').EmergenceStep} */ step, /** @type {boolean} */ animate) => {
    const { svg, peaks } = stepTerrain(step);
    layers.terr.innerHTML = animate
      ? `<g>${prevTerr}</g><g style="animation:emgIn ${tuners.fadeMs}ms ease-out;">${svg}</g>`
      : svg;
    prevTerr = svg;
    placeNames(peaks);
  };

  // Baseline: the floor terrain + the floor name(s), present from frame 0.
  showTerrain(floorStep(), false);

  let i = 0;
  const worldTick = () => {
    if (token !== playToken) return; // a newer run (or a cancel) superseded this one
    showTerrain(worldSteps[i], true);
    const dwell = worldSteps[i].kind === 'hold' ? tuners.holdMs : tuners.beatMs;
    i += 1;
    if (i < worldSteps.length) {
      beatTimer = setTimeout(worldTick, dwell);
    } else {
      // The world is up; after the breath, build the writing.
      beatTimer = setTimeout(() => {
        if (token === playToken) playWriting(writeSteps, token, layers);
      }, dwell);
    }
  };
  if (worldSteps.length === 0) playWriting(writeSteps, token, layers);
  else worldTick();
};

/**
 * Render the full tuner panel — one window-shaded section per render class,
 * the old "features" grab-bag split into coast & sea / waves / roads & trails
 * / furniture. Click a section title to shade or unshade it (state persists in
 * localStorage); every row carries an ⓘ whose native tooltip says what the
 * dial does.
 * @type {{title: string, specs: TunerSpec[]}[]}
 */
const TUNER_SECTIONS = [
  // session-10 ranges — JUST the two marks that express at real density (the
  // practitioner's ruling): the drawn crest and the beacon color channel. The
  // layout/saddle/name dials came off the panel — they never independently
  // read; their landed defaults ride along as fixed support.
  { title: 'ranges (session 10)', specs: [
    { key: 'crestWeight', label: 'ridge crest (0 hides)', min: 0, max: 2.5, step: 0.05, locked: true, tip: 'Stroke weight of the drawn ridge line joining a family. 0 removes the crest entirely.' },
    { key: 'crestTicks', label: 'crest ticks (0 none)', min: 0, max: 5, step: 0.1, locked: true, tip: 'Length of the short downslope ticks on bonded and sub-peak crests. 0 = bare line.' },
    { key: 'rangeBeaconColor', label: 'beacon color (amber → range)', min: 0, max: 1, step: 0.05, locked: true, tip: 'Mixes family beacons from default amber (0) to their range hue (1). Rangeless peaks stay amber — amber means alone.' },
    { key: 'rangeNameScale', label: 'range name size (0 hides)', min: 0, max: 2, step: 0.05, locked: true, tip: 'Type size of the range names — the arced spine names, the child names, and the parent spans all scale together.' },
    { key: 'rangeNameInk', label: 'range name opacity', min: 0, max: 1, step: 0.05, locked: true, tip: 'Ink strength of the range names. They are the second-read register — quieter than work labels by design.' },
  ]},
  { title: 'iso', specs: ISO_TUNER_SPECS },
  { title: 'hachure', specs: HACHURE_TUNER_SPECS },
  { title: 'towns', specs: TOWN_TUNER_SPECS },
  { title: 'capital & boroughs (ho-08.2)', specs: CAPITAL_TUNER_SPECS },
  { title: 'labels', specs: LABEL_TUNER_SPECS },
  { title: 'beacons', specs: BEACON_TUNER_SPECS },
  { title: 'emergence', specs: EMERGENCE_TUNER_SPECS },
  { title: 'relief sketch', specs: [
    { key: 'reliefRows', label: 'profile rows (every Nth)', min: 1, max: 8, step: 1, tip: 'Draw every Nth terrain row — smaller = denser engraving, heavier ink.' },
    { key: 'reliefHeight', label: 'relief height', min: 4, max: 30, step: 1, tip: 'Vertical exaggeration — px of lift per unit of elevation.' },
    { key: 'reliefShear', label: 'oblique shear', min: 0, max: 200, step: 5, tip: 'How far the far edge shifts right — the oblique viewing angle. 0 = straight-on profile stack.' },
    { key: 'reliefWeight', label: 'profile weight', min: 0.2, max: 1.5, step: 0.05, tip: 'Base ink weight of the profile lines (the mid tone; shading scales it thinner and heavier).' },
    { key: 'reliefShade', label: 'hillshade strength', min: 0, max: 1, step: 0.05, tip: 'The NW-sun shading: 0 = uniform line work; higher separates lit and shadow line weights and hatches the darkest flanks.' },
    { key: 'reliefSeaPad', label: 'sea margin (pencil)', min: 0, max: 200, step: 10, tip: 'Open sea added around the island on the pencil plate — zoom out to see the whole island framed by water. The profile style ignores it.' },
    { key: 'reliefCoast', label: 'shore weight (pencil)', min: 0.3, max: 3, step: 0.1, tip: 'Ink weight of the drawn coastline ringing the island; its cream casing grows with it.' },
    { key: 'reliefTownSize', label: 'town size (pencil)', min: 0.5, max: 3, step: 0.1, tip: 'Scales the oblique towns — block sizes and cluster spread together.' },
    { key: 'reliefTownInk', label: 'town color (pencil)', min: 0, max: 1, step: 0.02, tip: 'Building fill from register ink (0) to a light warm grey (1) — the same ramp as the recto’s building lightness.' },
    { key: 'reliefCliff', label: 'cliff emphasis (pencil)', min: 0, max: 1, step: 0.05, tip: 'Steep faces read as cliffs: strokes shorten, pack denser, and darken as slope approaches vertical. 0 restores the even hachure.' },
  ]},
  { title: 'water (session 11)', specs: WATER_TUNER_SPECS },
  { title: 'coast & sea', specs: COAST_TUNER_SPECS },
  { title: 'waves', specs: WAVE_TUNER_SPECS },
  { title: 'roads & trails', specs: ROUTE_TUNER_SPECS },
  { title: 'furniture', specs: FURNITURE_TUNER_SPECS },
];

// ── Panel persistence ───────────────────────────────────────────────────────
// Two localStorage keys: the saved tuner state (the "Save state" lock) and the
// shaded-section set. Both are tester conveniences — nothing here ships.
const STATE_KEY = 'shoshin.tester.state.v1';
const SHADE_KEY = 'shoshin.tester.shaded.v1';

/** @returns {any} parsed JSON from localStorage, or null */
const readStore = (/** @type {string} */ key) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const writeStore = (/** @type {string} */ key, /** @type {unknown} */ value) => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — the panel still works, it just forgets */
  }
};

/** The in-code defaults, captured before any saved state is merged in. */
const TUNER_DEFAULTS = { ...tuners };

// Apply a saved state (the practitioner's locked settings) over the defaults.
// Only known keys merge, so a stale save survives schema drift harmlessly.
const savedState = readStore(STATE_KEY);
if (savedState?.tuners) {
  for (const [k, v] of Object.entries(savedState.tuners)) {
    if (k in tuners && typeof v === 'number' && Number.isFinite(v)) tuners[k] = v;
  }
}
// The tester boots with BOTH terrain layers on — the practitioner's landed
// working state (2026-07-18). An explicit ?iso/?hachure/?render URL key wins,
// and a saved state (below) wins over this. The Gate's own default — iso-only,
// the v1.0 visitor experience — is deliberately untouched; revisit at ship.
if (!/[?&](iso|hachure|render)\b/.test(window.location.search)) {
  gate.setLayers({ hachure: true });
}
if (savedState?.layers) gate.setLayers(savedState.layers);

/** @type {Set<string>} section titles currently window-shaded */
const shaded = new Set(Array.isArray(readStore(SHADE_KEY)) ? readStore(SHADE_KEY) : []);

/** The relief dials live in their own strip directly ABOVE the relief plate
 * (practitioner-ruled: you adjust what you can see), not in the main panel. */
const reliefTunersEl = document.getElementById('reliefTuners');

const renderTuners = () => {
  /** @param {TunerSpec} t */
  const tunerRow = (t) =>
    `<label class="tuner${t.locked ? ' locked' : ''}">` +
    `<span class="tname">${t.reseed ? '<span class="star">★</span> ' : ''}${t.label}` +
    `${t.tip ? ` <span class="info" data-tip="${t.tip}">ⓘ</span>` : ''}</span>` +
    `<input type="range" data-key="${t.key}" min="${t.min}" max="${t.max}" step="${t.step}" value="${tuners[t.key]}" />` +
    `<input class="tval" data-val="${t.key}" type="number" step="${t.step}" value="${tuners[t.key]}" /></label>`;
  /** @param {{ title: string, specs: TunerSpec[] }} s */
  const sectionHtml = (s) => {
    const shut = shaded.has(s.title);
    return (
      `<div class="tunersection${shut ? ' shaded' : ''}">` +
      `<span class="tsectiontitle" data-section="${s.title}">${s.title}` +
      `<span class="tcount">${shut ? ` · ${s.specs.length}` : ''}</span></span>` +
      s.specs.map(tunerRow).join('') +
      `</div>`
    );
  };
  const atPlate = (/** @type {{ title: string }} */ s) =>
    reliefTunersEl != null && s.title === 'relief sketch';
  tunersEl.innerHTML = TUNER_SECTIONS.filter((s) => !atPlate(s)).map(sectionHtml).join('');
  if (reliefTunersEl) {
    reliefTunersEl.innerHTML = TUNER_SECTIONS.filter(atPlate).map(sectionHtml).join('');
  }
  const allBtn = document.getElementById('shadeAll');
  if (allBtn) allBtn.textContent = shaded.size >= TUNER_SECTIONS.length ? 'Open all' : 'Shade all';
};
renderTuners();

// Window-shade: clicking a section title folds its rows away (and remembers).
// One handler serves both containers (the main panel and the relief strip).
const onSectionClick = (/** @type {Event} */ ev) => {
  const title = ev.target instanceof Element ? ev.target.closest('[data-section]') : null;
  if (!(title instanceof HTMLElement) || !title.dataset.section) return;
  const name = title.dataset.section;
  if (shaded.has(name)) shaded.delete(name);
  else shaded.add(name);
  writeStore(SHADE_KEY, [...shaded]);
  renderTuners();
};
tunersEl.addEventListener('click', onSectionClick);
reliefTunersEl?.addEventListener('click', onSectionClick);

// Shade all / open all — one button, label follows the state.
document.getElementById('shadeAll')?.addEventListener('click', () => {
  if (shaded.size >= TUNER_SECTIONS.length) shaded.clear();
  else for (const s of TUNER_SECTIONS) shaded.add(s.title);
  writeStore(SHADE_KEY, [...shaded]);
  renderTuners();
});

// Save state: lock the current dials (and layer toggles) so a reload comes
// back exactly here. Clear returns to the in-code defaults immediately.
const stateNote = /** @type {HTMLElement | null} */ (document.getElementById('stateNote'));
// Copy every dial that differs from the in-code defaults, as JSON — the way a
// by-feel landing travels from the tester to the code (paste it to whoever is
// moving the defaults).
document.getElementById('copyState')?.addEventListener('click', (ev) => {
  /** @type {Record<string, number>} */
  const changed = {};
  for (const [k, v] of Object.entries(tuners)) {
    if (/** @type {Record<string, number>} */ (TUNER_DEFAULTS)[k] !== v) changed[k] = v;
  }
  const text = JSON.stringify(changed);
  const btn = /** @type {HTMLElement} */ (ev.currentTarget);
  const done = (/** @type {string} */ msg) => {
    btn.textContent = msg;
    window.setTimeout(() => (btn.textContent = 'Copy changed dials'), 1800);
  };
  navigator.clipboard.writeText(text).then(
    () => done(`Copied ${Object.keys(changed).length} dials`),
    () => window.prompt('Copy these dial values:', text),
  );
});

document.getElementById('saveState')?.addEventListener('click', () => {
  writeStore(STATE_KEY, { tuners: { ...tuners }, layers: gate.currentLayers() });
  if (stateNote) stateNote.textContent = 'saved — reloads come back to these settings';
});
document.getElementById('clearState')?.addEventListener('click', () => {
  writeStore(STATE_KEY, null);
  Object.assign(tuners, TUNER_DEFAULTS);
  renderTuners();
  staticRender();
  if (stateNote) stateNote.textContent = 'cleared — back to the in-code defaults';
});
if (savedState && stateNote) stateNote.textContent = '(running saved settings)';

const onTunerInput = (/** @type {Event} */ ev) => {
  const el = ev.target;
  if (!(el instanceof HTMLInputElement) || !el.dataset.key) return;
  const key = el.dataset.key;
  tuners[key] = Number(el.value);
  const host = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : tunersEl;
  const out = host.querySelector(`input[data-val="${key}"]`);
  if (out instanceof HTMLInputElement) out.value = el.value;
  // Dialing a tuner cancels any run and shows the effect on the full map at once;
  // re-watch the emergence with a new value via Reseed (Decision 7 workflow).
  staticRender();
};
tunersEl.addEventListener('input', onTunerInput);
reliefTunersEl?.addEventListener('input', onTunerInput);

// The typed lane (practitioner-requested: sliders drag a full re-render per
// tick — typing commits once). The value box fires on 'change' (Enter/blur):
// the number lands in the tuners, the sibling slider follows, one render.
// Typed values are NOT clamped to the slider's range — the box is the escape
// hatch past a dial's endstops.
const onTunerType = (/** @type {Event} */ ev) => {
  const el = ev.target;
  if (!(el instanceof HTMLInputElement) || !el.dataset.val) return;
  const key = el.dataset.val;
  const v = Number(el.value);
  if (!Number.isFinite(v)) {
    el.value = String(tuners[key]); // reject garbage, restore the live value
    return;
  }
  tuners[key] = v;
  const host = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : tunersEl;
  const slider = host.querySelector(`input[data-key="${key}"]`);
  if (slider instanceof HTMLInputElement) slider.value = String(v);
  staticRender();
};
tunersEl.addEventListener('change', onTunerType);
reliefTunersEl?.addEventListener('change', onTunerType);

/**
 * Layer checkboxes (ho-A-6.1). Two independent toggles — `iso layer` and
 * `hachure layer` — drive `gate.setLayers`. Replaces the ho-A-6.0
 * render-mode radio; the iso-overlay checkbox is also gone (its job is now
 * "both layers on").
 */
const wireLayerToggles = () => {
  const isoBox = /** @type {HTMLInputElement | null} */ (document.getElementById('toggleIsoLayer'));
  const hachureBox = /** @type {HTMLInputElement | null} */ (
    document.getElementById('toggleHachureLayer')
  );
  const sync = () => {
    const layers = gate.currentLayers();
    if (isoBox) isoBox.checked = layers.iso;
    if (hachureBox) hachureBox.checked = layers.hachure;
  };
  isoBox?.addEventListener('change', () => gate.setLayers({ iso: isoBox.checked }));
  hachureBox?.addEventListener('change', () =>
    gate.setLayers({ hachure: hachureBox.checked }),
  );
  gate.onChange(() => {
    sync();
    renderTuners();
  });
  sync();
};
wireLayerToggles();

// Filter changes are exploration, not re-narration — render statically and snap
// any in-flight emergence to the final state (Decision 6).
gate.onChange(staticRender);

// A fresh layout earns a fresh becoming — reseed replays the emergence (Decision 6).
document.getElementById('reseed')?.addEventListener('click', () => {
  carto.reseed();
  playEmergence();
});

document.getElementById('togglePeaks')?.addEventListener('change', (ev) => {
  showPeaks = ev.target instanceof HTMLInputElement ? ev.target.checked : false;
  staticRender();
});

document.getElementById('toggleRelief')?.addEventListener('change', (ev) => {
  showRelief = ev.target instanceof HTMLInputElement ? ev.target.checked : true;
  staticRender();
});

document.getElementById('togglePencilStyle')?.addEventListener('change', (ev) => {
  pencilStyle = ev.target instanceof HTMLInputElement ? ev.target.checked : false;
  staticRender();
});

document.getElementById('toggleWriting')?.addEventListener('change', (ev) => {
  showWriting = ev.target instanceof HTMLInputElement ? ev.target.checked : true;
  staticRender();
});

// ho-A-6.1: the iso-overlay handler is gone. Both-layers is now expressed by
// ticking both `iso layer` and `hachure layer`.

chipsEl.addEventListener('click', (ev) => {
  const btn = ev.target instanceof Element ? ev.target.closest('[data-theme]') : null;
  if (!(btn instanceof HTMLElement) || !btn.dataset.theme) return;
  const current = gate.currentState().themes;
  const t = btn.dataset.theme;
  gate.setState({
    themes: current.includes(t) ? current.filter((v) => v !== t) : [...current, t],
  });
});

// On load: the map emerges. Reduced-motion and the empty case fall through to
// the static render inside playEmergence.
playEmergence();
