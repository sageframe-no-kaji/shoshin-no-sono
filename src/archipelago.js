/**
 * The archipelago — a range that leaves the main island and stands in the sea,
 * one island per work (ho-08.3, the Endeavor Archipelago). Pure geometry and
 * field math, seed-deterministic:
 *
 *   archipelagoRegions the stretches of the plate's edge, clear of the
 *                      furniture, the islands could stand in — in the seed's
 *                      order of preference
 *   seatIslands        packs one island per work inside it, each kept its own
 *                      land reach plus a channel from the others and from the
 *                      region's edge
 *   regionSink         the factor that sinks the main land's raw ground to
 *                      the sea floor across the region (applySeaDatum's `sink`)
 *   raiseIslands       raises the islands' own profiles into that field
 *   labelSeat          the widest water among the islands for the name
 *
 * Why the sea between islands comes from the field and not from placement
 * (measured at the ho's authoring): the main land's slopes, the open-country
 * noise and the coast noise raise the ground between closely seated peaks
 * above the sea level on every seed. So inside the region the field is the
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
 * @property {number} [islandChannel] Open water kept between islands, and between an island
 *   and the region's edge, in px.
 * @property {number} [islandRegionW] The region's width in px.
 * @property {number} [islandRegionH] The region's height in px.
 * @property {number} [islandFeather] The width, in px, of the main land's roll down to the
 *   sea facing the islands. The sunk ground's edge wanders up to this far outside the
 *   region and the land rises over as much again; the main scatter keeps its summits beyond both.
 */

/**
 * The archipelago's dials. PROVISIONAL until the by-feel landing; the tester's
 * defaults (`LANDED_TUNERS` in src/landed.js) are the same numbers — the two
 * move together.
 */
export const ARCHIPELAGO_DEFAULTS = Object.freeze({
  islandScale: 0.3,
  islandHeight: 0.7,
  islandChannel: 28,
  islandRegionW: 360,
  islandRegionH: 300,
  islandFeather: 32,
});

/** The dials that decide the archipelago — for callers that key a memo on them. */
export const ARCHIPELAGO_KEYS = Object.freeze(Object.keys(ARCHIPELAGO_DEFAULTS));

/** An island's summit never stands lower than this many sea levels, so it keeps dry land under any filter. */
export const ISLAND_FLOOR = 2;

/** The step, in px, between the candidate positions a region is tried at along an edge. */
const REGION_STEP = 20;
/** Darts thrown per island when seating. */
const SEAT_DARTS = 240;
/** Each failed packing shrinks every island by this factor and tries again. */
const SHRINK = 0.92;
/** Packing attempts before the islands are stood at the region's middle as they are. */
const SHRINK_TRIES = 60;
/** The width, in px, of the band at the edge of an island's disc over which its land is rolled off. */
const DISC_EDGE = 10;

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
 * Where the archipelago may stand: every rectangle against one of the
 * plate's four edges (in steps along each edge) that clears the furniture by
 * the feather, shuffled by the seed. The caller takes the first the main
 * land can make room for (the Cartographer: the first its scatter can keep
 * every summit out of). The seed and the main land decide it — never the
 * number of islands — so a work joining the range moves nothing else. Empty
 * when no position clears the furniture.
 * @param {number} seed
 * @param {Rect[]} reserves the furniture footprints
 * @param {IslandOpts} [opts]
 * @returns {Rect[]}
 */
export function archipelagoRegions(seed, reserves, opts) {
  const o = withDefaults(opts);
  const w = Math.min(o.islandRegionW, o.width);
  const h = Math.min(o.islandRegionH, o.height);
  const pad = o.islandFeather;
  /** @param {number} x @param {number} y */
  const clear = (x, y) =>
    reserves.every((f) => x + w + pad <= f.x || f.x + f.w + pad <= x || y + h + pad <= f.y || f.y + f.h + pad <= y);
  /** @type {Rect[]} */
  const found = [];
  /** @param {number} x @param {number} y */
  const tryAt = (x, y) => {
    if (clear(x, y)) found.push({ x, y, w, h });
  };
  for (let x = 0; x <= o.width - w; x += REGION_STEP) {
    tryAt(x, 0); // the top edge
    tryAt(x, o.height - h); // the bottom edge
  }
  for (let y = REGION_STEP; y < o.height - h; y += REGION_STEP) {
    tryAt(0, y); // the left edge
    tryAt(o.width - w, y); // the right edge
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
 * the region to the sea: 0 across the region and out to a seeded, wandering
 * edge beyond it, then rising smoothly to 1 over one feather. The edge
 * wanders between the rectangle itself and one feather outside it — never
 * inward, so the islands keep their channel — which gives the main land's
 * facing shore a bay's outline instead of a ruled one (the first build sank
 * the ground from the rectangle's own edge, and the shore stood on it).
 * Beyond `sinkReach` from the rectangle the ground is untouched.
 * @param {Rect} region
 * @param {number} seed
 * @param {IslandOpts} [opts]
 * @returns {(x: number, y: number) => number}
 */
export function regionSink(region, seed, opts) {
  const o = withDefaults(opts);
  const feather = Math.max(1, o.islandFeather);
  const noise = makeNoise(hashSeed('archipelago-shore', seed));
  return (x, y) => {
    const dx = Math.max(region.x - x, 0, x - (region.x + region.w));
    const dy = Math.max(region.y - y, 0, y - (region.y + region.h));
    const outside = Math.hypot(dx, dy);
    if (outside <= 0) return 0;
    if (outside >= 2 * feather) return 1;
    const wander = feather * Math.max(0, Math.min(1, 0.5 + (0.5 * noise(x / o.width, y / o.height)) / NOISE_MAX));
    const t = Math.max(0, Math.min(1, (outside - wander) / feather));
    return t * t * (3 - 2 * t);
  };
}

/**
 * How far outside the region the sinking reaches: the wandering edge's
 * farthest, plus the feather it rises over. A summit this far out is untouched.
 * @param {IslandOpts} [opts]
 * @returns {number}
 */
export function sinkReach(opts) {
  return 2 * Math.max(1, withDefaults(opts).islandFeather);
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
  const shore = sea;
  let bulge = 0;
  for (let a = 0; a < 72; a++) {
    const ang = (a / 72) * 2 * Math.PI;
    let wob = 1;
    for (const term of p.harm) wob += term.a * Math.sin(term.k * ang + term.phi);
    if (wob > bulge) bulge = wob;
  }
  return p.radius * bulge * Math.max(1, p.ell) * Math.pow(Math.log(Math.max(height, shore * 1.01) / shore), 1 / summitExp);
}

/**
 * Seat one island per work inside the region. Largest first, each the
 * roomiest of a set of seeded darts; an island keeps its own reach plus the
 * channel from every other island and from the region's edge. When the
 * islands do not all fit, every one is shrunk by the same factor and the
 * packing is run again — so any count is seated, and the region never grows.
 * Deterministic from the seed; nothing here depends on the filter.
 * @param {{ id: string, importance: number }[]} works
 * @param {Rect} region
 * @param {number} seed
 * @param {number} sea the sea level the islands stand in, in field units
 * @param {IslandOpts} [opts]
 * @returns {Seating}
 */
export function seatIslands(works, region, seed, sea, opts) {
  const o = withDefaults(opts);
  const ch = o.islandChannel;
  const inner = { x: region.x + ch, y: region.y + ch, w: region.w - 2 * ch, h: region.h - 2 * ch };

  /** @param {number} f the shrink factor @returns {Island[]} */
  const sized = (f) => {
    const raw = works.map((w) => ({
      id: w.id,
      importance: w.importance,
      amplitude: Math.max(w.importance * o.islandHeight, ISLAND_FLOOR * sea),
      x: 0,
      y: 0,
      radius: (o.radiusBase + w.importance * o.radiusScale) * o.islandScale * f,
    }));
    return preparePeaks(raw, seed, o).map((p) => ({
      id: p.id,
      importance: p.importance,
      x: 0,
      y: 0,
      radius: p.radius,
      height: p.amplitude,
      reach: landReach(p, p.amplitude, sea, o.summitExp),
    }));
  };

  /** @param {Island[]} islands @param {number} attempt @returns {boolean} whether every island found a seat */
  const pack = (islands, attempt) => {
    const rng = mulberry32(hashSeed(`islands:${attempt}`, seed));
    const order = [...islands].sort((a, b) => b.reach - a.reach || (a.id < b.id ? -1 : 1));
    /** @type {Island[]} */
    const placed = [];
    for (const isl of order) {
      const spanX = inner.w - 2 * isl.reach;
      const spanY = inner.h - 2 * isl.reach;
      if (spanX < 0 || spanY < 0) return false;
      let best = -Infinity;
      for (let d = 0; d < SEAT_DARTS; d++) {
        const px = inner.x + isl.reach + rng() * spanX;
        const py = inner.y + isl.reach + rng() * spanY;
        let room = Infinity;
        for (const q of placed) {
          room = Math.min(room, Math.hypot(px - q.x, py - q.y) - (isl.reach + q.reach + ch));
        }
        if (room >= 0 && room > best) {
          best = room;
          isl.x = px;
          isl.y = py;
        }
      }
      if (best === -Infinity) return false;
      placed.push(isl);
    }
    return true;
  };

  let f = 1;
  for (let attempt = 0; attempt < SHRINK_TRIES; attempt++) {
    const islands = sized(f);
    if (pack(islands, attempt)) return { islands, shrink: f };
    f *= SHRINK;
  }
  // A region with no room at any size (narrower than two channels): the
  // islands stand at its middle as specks, rather than not at all.
  const islands = sized(f).map((isl) => ({ ...isl, x: region.x + region.w / 2, y: region.y + region.h / 2 }));
  return { islands, shrink: f };
}

/**
 * Raise the islands into a heightfield whose sea datum is already applied
 * (and whose main land is already sunk across the region). Each
 * island's field is its own profile alone — no main land, no open-country
 * noise — with the same datum and the same coast noise, so its shore is
 * roughened like any other; its land is then confined to the disc it was
 * seated with, rolled off over the disc's last few px, which is what keeps
 * the channels open under every filter and every seed. Mutates and returns
 * `hf`.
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
  const { cols, rows, cell } = hf;
  let max = hf.max;
  for (const isl of standing) {
    const i0 = Math.max(0, Math.floor((isl.x - isl.reach) / cell));
    const i1 = Math.min(cols - 1, Math.ceil((isl.x + isl.reach) / cell));
    const j0 = Math.max(0, Math.floor((isl.y - isl.reach) / cell));
    const j1 = Math.min(rows - 1, Math.ceil((isl.y + isl.reach) / cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const inside = isl.reach - Math.hypot(i * cell - isl.x, j * cell - isl.y);
        if (inside <= 0) continue;
        const t = Math.min(1, inside / DISC_EDGE);
        const v = own.field[j * cols + i] * t * t * (3 - 2 * t);
        if (v > hf.field[j * cols + i]) hf.field[j * cols + i] = v;
        if (v > max) max = v;
      }
    }
  }
  hf.max = max;
  return hf;
}

/**
 * Where a label box of the given size sits among the islands: the position
 * inside the region that keeps the box farthest from every island's disc.
 * `clearance` is that distance in px — negative when the box must overlap an
 * island wherever it goes.
 * @param {Rect} region
 * @param {{ x: number, y: number, reach: number }[]} islands
 * @param {number} w box width @param {number} h box height
 * @returns {{ x: number, y: number, clearance: number }} the box's centre
 */
export function labelSeat(region, islands, w, h) {
  const x0 = region.x + Math.min(w, region.w) / 2;
  const x1 = region.x + region.w - Math.min(w, region.w) / 2;
  const y0 = region.y + Math.min(h, region.h) / 2;
  const y1 = region.y + region.h - Math.min(h, region.h) / 2;
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, clearance: -Infinity };
  for (let y = y0; y <= y1; y += 6) {
    for (let x = x0; x <= x1; x += 6) {
      let clearance = Infinity;
      for (const isl of islands) {
        const dx = Math.max(Math.abs(isl.x - x) - w / 2, 0);
        const dy = Math.max(Math.abs(isl.y - y) - h / 2, 0);
        clearance = Math.min(clearance, Math.hypot(dx, dy) - isl.reach);
      }
      if (clearance > best.clearance) best = { x, y, clearance };
    }
  }
  return best;
}
