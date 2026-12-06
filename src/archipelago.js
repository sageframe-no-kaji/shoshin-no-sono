/**
 * The archipelago — a range that leaves the main island and stands in the sea,
 * one island per work (ho-08.3, the Endeavor Archipelago). Pure geometry and
 * field math, seed-deterministic:
 *
 *   archipelagoRegions the strips of sea the chain could stand in — against
 *                      the top edge in the upper left, or the bottom edge in
 *                      the lower middle — in the seed's order of preference
 *   seatIslands        stands one island per work in a line along the strip,
 *                      slightly curved, the largest at one end
 *   regionSink         the factor the Cartographer multiplies the main land's
 *                      raw ground by, to sink it around the chain
 *   raiseIslands       raises the islands' own profiles into that field, the
 *                      largest with a crater
 *
 * The strip is a FIXED size (the practitioner's first look, 2026-12-05: with
 * its size on dials a small change re-arranged the whole map and could leave
 * the main land tiny). The islands' dials — scale, height, channel, crater —
 * change the islands and nothing else; islands too large for the strip are
 * all shrunk together.
 *
 * Why the sea between islands comes from the field and not from placement
 * (measured at the ho's authoring): the main land's slopes, the open-country
 * noise and the coast noise raise the ground between closely seated peaks
 * above the sea level on every seed. So inside the strip the field is the
 * islands' own profiles and nothing else, and each island's land is confined
 * to the disc it was seated with.
 *
 * No DOM, no Indexer, no Gate. Which range is the archipelago is the
 * Cartographer's convention (`ARCHIPELAGO` in src/cartographer.js).
 */

import { mulberry32, hashSeed, preparePeaks, buildHeightfield, applySeaDatum, makeNoise } from './field.js';

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

/**
 * @typedef {Object} ArchipelagoOpts
 * @property {number} [islandScale] An island's footprint: the ordinary massif radius × this.
 * @property {number} [islandHeight] An island's height: its importance × this (a 9 in the
 *   archipelago is not a 9 on the main land — practitioner, 2026-12-04).
 * @property {number} [islandChannel] Open water kept between neighbouring islands, in px.
 * @property {number} [islandCurve] How far, in px, the middle of the chain bows off a straight line (0 = straight).
 * @property {number} [islandCrater] The crater in the largest island's summit, as a fraction
 *   of its height (0 = no crater).
 * @property {number} [islandLabel] An island work's label size, as a fraction of the size its
 *   importance would give it on the main land. Read by the page, not here.
 */

/**
 * The archipelago's dials. LANDED BY FEEL 2026-12-05 (practitioner). The
 * tester's defaults (`LANDED_TUNERS` in src/landed.js) are the same numbers —
 * the two move together.
 */
export const ARCHIPELAGO_DEFAULTS = Object.freeze({
  islandScale: 0.18,
  islandHeight: 0.83,
  islandChannel: 14,
  islandCurve: 7,
  islandCrater: 0.35,
  islandLabel: 0.7,
});

/** The dials that decide the archipelago — for callers that key a memo on them. */
export const ARCHIPELAGO_KEYS = Object.freeze(Object.keys(ARCHIPELAGO_DEFAULTS));

/** An island's summit never stands lower than this many sea levels, so it keeps dry land under any filter and wherever it falls between the field's samples. */
export const ISLAND_FLOOR = 3;
/** The least an island may be: a massif radius and a disc that always hold a sample of the field, px. */
const MIN_RADIUS = 7;
const MIN_REACH = 9;

/** The strip the chain stands in: its length along the plate's edge and its depth in from it, px. */
export const STRIP = Object.freeze({ length: 300, depth: 112 });
/** The width, in px, of the main land's roll down to the sea facing the islands. */
export const SHORE_FEATHER = 14;
/** Water kept between an island's disc and the plate's edge, the strip's ends, and its inner (main-land) side, px. */
const EDGE_INSET = 8;
const END_INSET = 10;
const OFFSHORE = 12;
/**
 * More water on the chain's landward side, for its name: the name is set on
 * an arc there, and with only the offshore distance the main land's shore
 * and hachures ran through it (practitioner, 2026-12-05: "can't read
 * Endeavor").
 */
export const NAME_BAND = 24;
/** The least channel between islands: three samples of the field, so two shores never touch. */
const MIN_CHANNEL = 12;
/** The step, in px, between the candidate positions a strip is tried at along an edge. */
const REGION_STEP = 20;
/** Each failed fit shrinks every island by this factor and tries again. */
const SHRINK = 0.92;
/** Fits tried before the islands are stood as they are. */
const SHRINK_TRIES = 60;
/** The width, in px, of the band at the edge of an island's disc over which its land is rolled off. */
const DISC_EDGE = 6;

/**
 * @typedef {import('./field.js').FieldOpts & ArchipelagoOpts & { coastRuggedness?: number }} IslandOpts
 */

/** @param {IslandOpts} [opts] */
const withDefaults = (opts) => ({
  width: 1000,
  height: 620,
  radiusBase: 12,
  radiusScale: 8,
  summitExp: 1.15,
  coastRuggedness: 0,
  ...ARCHIPELAGO_DEFAULTS,
  ...opts,
});

/**
 * Where the archipelago may stand (practitioner, 2026-12-05: the upper left
 * or the lower middle — the only places for it): every position of the strip
 * against the top edge in the plate's left half, and against the bottom edge
 * about the plate's middle, that clears the furniture by the sinking's
 * reach, shuffled by the seed. The caller takes the first the main land can
 * make room for (the Cartographer: the first its scatter can keep every
 * summit out of). The seed and the main land decide it — never the number of
 * islands, nor any of their dials. Empty when no position clears the furniture.
 * @param {number} seed
 * @param {Rect[]} reserves the furniture footprints
 * @param {IslandOpts} [opts]
 * @returns {Rect[]}
 */
export function archipelagoRegions(seed, reserves, opts) {
  const o = withDefaults(opts);
  const w = Math.min(STRIP.length, o.width);
  const h = Math.min(STRIP.depth, o.height);
  const pad = sinkReach();
  /** @param {number} x @param {number} y */
  const clear = (x, y) =>
    reserves.every((f) => x + w + pad <= f.x || f.x + f.w + pad <= x || y + h + pad <= f.y || f.y + f.h + pad <= y);
  /** @type {Rect[]} */
  const found = [];
  /** @param {number} x @param {number} y */
  const tryAt = (x, y) => {
    if (x >= 0 && x + w <= o.width && clear(x, y)) found.push({ x, y, w, h });
  };
  // The upper left: against the top edge, wholly in the plate's left half.
  for (let x = REGION_STEP; x + w <= o.width / 2 + REGION_STEP; x += REGION_STEP) tryAt(x, 0);
  // The lower middle: against the bottom edge, its centre within a fifth of the plate's width of the middle.
  const mid = o.width / 2 - w / 2;
  for (let x = Math.ceil((mid - o.width / 5) / REGION_STEP) * REGION_STEP; x <= mid + o.width / 5; x += REGION_STEP) {
    tryAt(x, o.height - h);
  }
  const rng = mulberry32(hashSeed('archipelago', seed));
  for (let i = found.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [found[i], found[j]] = [found[j], found[i]];
  }
  return found;
}

/** The value-noise sampler's greatest reach (makeNoise: 0.9 coarse + 0.4 fine). */
const NOISE_MAX = 1.3;

/**
 * The factor the main land's raw ground is multiplied by so that it yields
 * the islands their water: 0 within the offshore distance of every island's
 * disc, and all the way from each island out to the plate's edge; rising
 * smoothly to 1 over one feather beyond a seeded, wandering margin. So the
 * main land's facing shore follows the chain — a bay scalloped around the
 * islands — instead of a rectangle cut out of it (the first look's strip
 * showed as one where the land was thick). The margin wanders outward only,
 * so the islands always keep the offshore distance. Beyond `sinkReach` of an
 * island's water the ground is untouched.
 * @param {Rect} region the strip — which edge of the plate the chain stands against
 * @param {{ x: number, y: number, reach: number }[]} islands as seated
 * @param {number} seed
 * @param {IslandOpts} [opts]
 * @returns {(x: number, y: number) => number}
 */
export function regionSink(region, islands, seed, opts) {
  const o = withDefaults(opts);
  const feather = SHORE_FEATHER;
  const atBottom = region.y + region.h >= o.height - 0.5;
  const noise = makeNoise(hashSeed('archipelago-shore', seed));
  /** Depth in from the plate's edge the chain stands against. @param {number} y */
  const depth = (y) => (atBottom ? o.height - y : y);
  const moats = islands.map((i) => ({ x: i.x, v: depth(i.y), r: i.reach + OFFSHORE }));
  return (x, y) => {
    const v = depth(y);
    let outside = Infinity;
    for (const m of moats) {
      const dx = Math.abs(x - m.x);
      // Seaward of the island the water runs straight out to the plate's edge.
      // Landward, the water is wider by the band the name is set in.
      const d = v <= m.v ? dx - m.r : Math.hypot(dx, v - m.v) - m.r - NAME_BAND;
      if (d < outside) outside = d;
    }
    if (outside <= 0) return 0;
    if (outside >= 2 * feather) return 1;
    const wander = feather * Math.max(0, Math.min(1, 0.5 + (0.5 * noise(x / o.width, y / o.height)) / NOISE_MAX));
    const t = Math.max(0, Math.min(1, (outside - wander) / feather));
    return t * t * (3 - 2 * t);
  };
}

/**
 * How far beyond an island's own water the sinking reaches: the wandering
 * margin's farthest, plus the feather it rises over. The islands' water lies
 * within the strip but for a few px at its ends, so a summit this far from
 * the strip, and a little more, is untouched.
 * @returns {number}
 */
export function sinkReach() {
  return 2 * SHORE_FEATHER;
}

/**
 * @typedef {Object} Island One work's island as seated.
 * @property {string} id
 * @property {number} importance
 * @property {number} x
 * @property {number} y
 * @property {number} radius its massif radius — the ordinary radius × the island scale (× any shrink)
 * @property {number} height its full summit height — importance × the island height, never under the floor
 * @property {number} reach the radius of the disc its land is kept inside
 */

/**
 * @typedef {Object} Seating
 * @property {Island[]} islands in the order given
 * @property {number} shrink 1 when the islands fit at the landed scale; below 1 when all were shrunk to fit
 * @property {boolean} overflow true when even at their least size, in rows, the islands are more than the strip holds
 */

/**
 * The land reach of one island: how far from its summit its own profile, at
 * its widest bulge, stands above the sea. The coast noise can lift a little
 * ground beyond this; raiseIslands confines the land to the disc, so what
 * lies beyond never surfaces.
 * @param {import('./field.js').PreparedPeak} p @param {number} height @param {number} sea
 * @param {number} summitExp
 * @returns {number}
 */
function landReach(p, height, sea, summitExp) {
  let bulge = 0;
  for (let a = 0; a < 72; a++) {
    const ang = (a / 72) * 2 * Math.PI;
    let wob = 1;
    for (const term of p.harm) wob += term.a * Math.sin(term.k * ang + term.phi);
    if (wob > bulge) bulge = wob;
  }
  return p.radius * bulge * Math.max(1, p.ell) * Math.pow(Math.log(Math.max(height, sea * 1.01) / sea), 1 / summitExp);
}

/**
 * Stand one island per work in a slightly curved line along the strip — an
 * island chain, the largest at one end and the rest trailing off it by size.
 * Neighbours keep their two reaches plus the channel between their summits;
 * every disc keeps clear of the plate's edge, of the strip's ends and of its
 * inner side, where the main land's shore begins. The seed chooses which end
 * the largest stands at and where along the strip the chain lies. When the chain is too long or too deep for the strip, every
 * island is shrunk by the same factor until it fits — so any count is
 * seated, and the strip never grows. Deterministic from the seed; nothing
 * here depends on the filter.
 * @param {{ id: string, importance: number }[]} works
 * @param {Rect} region the strip, against the top or the bottom edge of the plate
 * @param {number} seed
 * @param {number} sea the sea level the islands stand in, in field units
 * @param {IslandOpts} [opts]
 * @returns {Seating}
 */
export function seatIslands(works, region, seed, sea, opts) {
  const o = withDefaults(opts);
  const ch = Math.max(MIN_CHANNEL, o.islandChannel);
  const atBottom = region.y + region.h >= o.height - 0.5;

  /** @param {number} f the shrink factor @returns {Island[]} */
  const sized = (f) => {
    const raw = works.map((w) => ({
      id: w.id,
      importance: w.importance,
      amplitude: Math.max(w.importance * o.islandHeight, ISLAND_FLOOR * sea),
      x: 0,
      y: 0,
      radius: Math.max(MIN_RADIUS, (o.radiusBase + w.importance * o.radiusScale) * o.islandScale * f),
    }));
    return preparePeaks(raw, seed, o).map((p) => ({
      id: p.id,
      importance: p.importance,
      x: 0,
      y: 0,
      radius: p.radius,
      height: p.amplitude,
      reach: Math.max(MIN_REACH, landReach(p, p.amplitude, sea, o.summitExp)),
    }));
  };
  const room = { along: region.w - 2 * END_INSET, deep: region.h - EDGE_INSET - OFFSHORE - NAME_BAND };

  // Fit the chain to the strip. One line is wanted: every island is shrunk
  // together, down to half the landed size, and then the channel closed to
  // its least, to get one. A count no line can hold at that size is broken
  // into rows instead, at the largest size whose rows the strip's depth
  // holds. The strip never grows and no island is seated outside it while
  // it can hold them at their least size (review F2: at eight members the
  // chain once ran out of the strip's end, and at sixteen off the plate).
  const sorted = (/** @type {Island[]} */ list) => [...list].sort((a, b) => b.reach - a.reach || (a.id < b.id ? -1 : 1));
  /**
   * The islands in rows: as many to a row as the strip's length holds, largest first.
   * @param {Island[]} list @param {number} g the channel
   * @returns {{ rows: Island[][], deep: number }} `deep` = the rows' depth, edge inset to the last row's far side
   */
  const inRows = (list, g) => {
    /** @type {Island[][]} */
    const rows = [];
    let used = Infinity;
    for (const isl of sorted(list)) {
      if (used + g + 2 * isl.reach > room.along + 1e-9) {
        rows.push([]);
        used = -g;
      }
      rows[rows.length - 1].push(isl);
      used += g + 2 * isl.reach;
    }
    const deep = rows.reduce((sum, row) => sum + 2 * row[0].reach, 0) + g * Math.max(0, rows.length - 1);
    return { rows, deep };
  };
  /** Does the layout fit the strip's depth (and each row its length)? @param {ReturnType<typeof inRows>} lay */
  const holds = (lay) => lay.deep <= room.deep + 1e-9 && lay.rows.every((row) => 2 * row[0].reach <= room.along + 1e-9);

  let f = 1;
  let gap = ch;
  let islands = sized(f);
  let lay = inRows(islands, gap);
  const oneLine = () => lay.rows.length <= 1 && holds(lay);
  while (!oneLine() && f * SHRINK >= 0.5) {
    f *= SHRINK;
    islands = sized(f);
    lay = inRows(islands, gap);
  }
  while (!oneLine() && gap > MIN_CHANNEL) {
    gap = Math.max(MIN_CHANNEL, gap - 2);
    lay = inRows(islands, gap);
  }
  // Rows, where one line cannot be had: shrink on until the rows fit.
  for (let n = 0; n < SHRINK_TRIES && !holds(lay); n++) {
    f *= SHRINK;
    islands = sized(f);
    lay = inRows(islands, gap);
  }
  const overflow = !holds(lay);

  const rng = mulberry32(hashSeed('islands', seed));
  const rowsOf = lay.rows;
  // The draws in this order — the place along the strip first — so the chain
  // stands where it stood when the dials were landed (review pass 2, N1).
  const slide = rng();
  const leftward = rng() < 0.5; // the largest stands at the strip's right end, the chain trailing left
  const wobble = [0, 1, 2, 3].map(() => (rng() - 0.5) * 3);
  const bow = rng() < 0.5 ? 1 : -1; // the curve bows toward the main land, or toward the plate's edge
  const single = rowsOf.length === 1;
  const curve = single ? Math.max(0, o.islandCurve) : 0; // rows stand straight
  let depth = EDGE_INSET; // the plate-edge side of the current row
  for (const row of rowsOf) {
    const total = row.reduce((sum, i) => sum + 2 * i.reach, 0) + gap * (row.length - 1);
    const start = region.x + END_INSET + Math.max(0, room.along - total) * slide;
    // The depth of the line: the row's largest island, a curve's depth in from the row's edge side.
    const line = depth + row[0].reach + curve;
    let u = 0;
    row.forEach((isl, n) => {
      u += isl.reach;
      const along = leftward ? total - u : u;
      // A slight curve (practitioner, 2026-12-05: not a volcanic arc, which
      // makes no geological sense beside the main land, and not a ruled line
      // either): the summits follow a shallow bow off the depth the largest
      // island stands at, by the curve dial, a px or two of wobble on top.
      const lo = depth + isl.reach;
      const hi = Math.max(lo, region.h - OFFSHORE - NAME_BAND - isl.reach);
      const t = row.length > 1 ? n / (row.length - 1) : 0;
      const bowed = line + bow * curve * Math.sin(Math.PI * t) + (single && n > 0 ? wobble[n % wobble.length] : 0);
      const v = Math.max(lo, Math.min(hi, bowed));
      isl.x = start + along;
      isl.y = atBottom ? region.y + region.h - v : region.y + v;
      u += isl.reach + gap;
    });
    depth += 2 * row[0].reach + gap;
  }
  return { islands, shrink: f, overflow };
}

/**
 * Raise the islands into a heightfield whose sea datum is already applied
 * (and whose main land is already sunk across the strip). Each island's
 * field is its own profile alone — no main land, no open-country noise —
 * with the same datum and the same coast noise, so its shore is roughened
 * like any other; its land is then confined to the disc it was seated with,
 * rolled off over the disc's last few px, which is what keeps the channels
 * open under every filter and every seed. The tallest island is a volcano:
 * a crater is cut into its summit, never to below half its height. Mutates
 * and returns `hf`.
 * @param {import('./field.js').Heightfield} hf
 * @param {(Island & { amplitude: number })[]} islands seated islands with the height each stands at now
 *   (filter and emergence applied); one at zero is absent
 * @param {number} seed
 * @param {number} sea the sea level, in field units
 * @param {IslandOpts} [opts]
 * @returns {import('./field.js').Heightfield}
 */
export function raiseIslands(hf, islands, seed, sea, opts) {
  const o = withDefaults(opts);
  const standing = islands.filter((i) => i.amplitude > 0);
  if (standing.length === 0 || sea <= 0) return hf;
  const own = applySeaDatum(
    buildHeightfield(
      standing.map((i) => ({ id: i.id, importance: i.importance, amplitude: i.amplitude, x: i.x, y: i.y, radius: i.radius })),
      seed,
      { ...opts, noiseWeight: 0 },
    ),
    1,
    { refMax: sea, ruggedness: o.coastRuggedness, seed },
  );
  // The volcano is the island that is tallest as seated — by its full height,
  // so a filter or the emergence never moves the crater to another island.
  const volcano = islands.reduce((best, i) => (i.height > best.height ? i : best), islands[0]);
  const craterDepth = Math.max(0, Math.min(0.5, o.islandCrater));
  const craterR = Math.max(hf.cell, 0.3 * volcano.radius);
  const { cols, rows, cell } = hf;
  let max = hf.max;
  for (const isl of standing) {
    const i0 = Math.max(0, Math.floor((isl.x - isl.reach) / cell));
    const i1 = Math.min(cols - 1, Math.ceil((isl.x + isl.reach) / cell));
    const j0 = Math.max(0, Math.floor((isl.y - isl.reach) / cell));
    const j1 = Math.min(rows - 1, Math.ceil((isl.y + isl.reach) / cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i * cell - isl.x, j * cell - isl.y);
        const inside = isl.reach - d;
        if (inside <= 0) continue;
        const t = Math.min(1, inside / Math.min(DISC_EDGE, isl.reach * 0.4));
        let v = own.field[j * cols + i] * t * t * (3 - 2 * t);
        if (isl.id === volcano.id && craterDepth > 0) v *= 1 - craterDepth * Math.exp(-(d * d) / (craterR * craterR));
        if (v > hf.field[j * cols + i]) hf.field[j * cols + i] = v;
        if (v > max) max = v;
      }
    }
  }
  hf.max = max;
  return hf;
}
