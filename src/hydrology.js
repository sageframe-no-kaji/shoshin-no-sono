/**
 * Hydrology — the inland water's pure math core (ho-08.1). A datumed
 * heightfield in; a deformed heightfield plus the water that stands and runs
 * on it out. No DOM, no Indexer, no Gate, no URL. Deterministic from its
 * inputs.
 *
 * Three stages, each a bounded deformation behind a dial that enters at zero:
 *
 *   the basin   a negative Gaussian at the lake site opens the closed low the
 *               lake needs; the lake fills it to a fraction of its spill
 *               depth, and its outline is the carved field's own contour
 *   the notch   each river follows the drainage pointers of a flood run
 *               outward from the water (sea and lake), lowest ground first;
 *               a hollow on the way down no deeper than the budget is cut
 *               through, so the ground falls monotonically along the river
 *   the tarn    a hollow deeper than the budget is where the river ends — it
 *               pools as a mountain lake
 *
 * So a river ends in the lake, a mountain lake, or the sea, and nothing is
 * forced across a divide. With the master dial at zero, or with the basin,
 * notch and tarn dials at zero, the heightfield is returned sample-for-sample
 * unchanged. Recorded in ho-process/hos/ho-08.1-the-water.md.
 */

import { hashSeed } from './field.js';
import { extractContour } from './contours.js';

/** @typedef {import('./field.js').Heightfield} Heightfield */
/** @typedef {{ x: number, y: number }} Point */
/**
 * @typedef {Point & { hold?: boolean }} RoutePoint A point of a river's routed
 * path. `hold` marks a point the drawn line must pass through exactly: the
 * ground beside the route is higher there than a cut corner could cross
 * without climbing (see riverLine and holdLine).
 */

/**
 * The water dials. Depths are fractions of `refMax` (the tallest single
 * summit), so they hold still as the ranges cluster. Every deformation
 * defaults to zero (ho-08.1's standing constraint); the practitioner lands
 * them by feel once the seed proofs pass.
 */
export const WATER_DEFAULTS = {
  rivers: 0, // master: 0 = no inland water at all; >0 enables (and scales the ink)
  basinDepth: 0, // lake basin depth × refMax — 0 = no lake
  basinRadius: 26, // basin Gaussian sigma, px
  lakeRingMin: 50, // lake site ring around the anchor summit, px
  lakeRingMax: 150,
  lakeFill: 0.6, // highest the lake may stand, as a fraction of the basin's spill depth (used when lakeArea is 0)
  lakeArea: 0, // the lake's target area, px² — 0 = no target, fill to lakeFill
  lakeOutlet: 0, // 1 = the lake drains to the sea through a cut in its rim; 0 = an inland sea
  notchBudget: 0, // deepest cut a river may make × refMax — 0 = no notch
  notchWidth: 6, // notch half-width, px
  tarnFill: 0, // highest a mountain lake may stand, as a fraction of its hollow's spill depth
  tarnArea: 0, // a mountain lake's target area, px² — 0 = no target, fill to tarnFill
  springOffset: 0.3, // spring distance off the summit × the massif radius
  ponds: 0, // how many natural hollows fill as ponds, deepest first — 0 = none
  pondDepth: 0.01, // the shallowest hollow that may hold a pond × refMax
  pondArea: 500, // a pond's target area, px² — 0 = no target, fill to pondFill
  pondFill: 0.9, // highest a pond may stand, as a fraction of its hollow's spill depth
};

/**
 * @typedef {Object} WaterOpts
 * @property {number} [rivers]
 * @property {number} [basinDepth]
 * @property {number} [basinRadius]
 * @property {number} [lakeRingMin]
 * @property {number} [lakeRingMax]
 * @property {number} [lakeFill]
 * @property {number} [lakeArea]
 * @property {number} [lakeOutlet]
 * @property {number} [notchBudget]
 * @property {number} [notchWidth]
 * @property {number} [tarnFill]
 * @property {number} [tarnArea]
 * @property {number} [springOffset]
 * @property {number} [ponds]
 * @property {number} [pondDepth]
 * @property {number} [pondArea]
 * @property {number} [pondFill]
 */

/**
 * @typedef {Object} Spring One river's source: the essay that argues, the
 * peak it argues for, and that peak's summit and massif radius.
 * @property {string} id the arguing writing's id (the river's id)
 * @property {string} peakId
 * @property {number} x
 * @property {number} y
 * @property {number} radius
 */

/**
 * @typedef {Object} WaterInput
 * @property {Point | null} anchor the summit the lake is sited under (null = no lake)
 * @property {Point[]} peaks every standing summit — none may be wetted
 * @property {Spring[]} springs
 * @property {number} seed
 * @property {number} refMax the tallest single summit — the depth dials' unit
 * @property {Point | null} [site] a fixed lake site (from the reference field); absent = choose one
 * @property {FixedLake | null} [lake] the reference field's lake, held exactly under a filter (ho-08.7);
 *   absent or null = the lake is formed here (at `site` when that is given)
 */

/**
 * @typedef {Object} WaterBody The lake, a mountain lake (where a river pools), or a pond (a natural hollow no river reaches).
 * @property {'lake' | 'tarn' | 'pond'} kind
 * @property {number} x the body's lowest point, field px
 * @property {number} y
 * @property {number} level water-surface elevation
 * @property {Uint8Array} mask cols×rows, 1 = water
 * @property {number} cells mask population
 * @property {import('./contours.js').Segment[]} outline the land's own contour at the water level
 */

/**
 * @typedef {Object} River
 * @property {'river' | 'outlet'} kind an `argues_for` river, or the lake's outlet to the sea
 * @property {string} id the arguing writing (`lake-outlet` for the outlet)
 * @property {string} peakId the argued-for peak the river rises on ('' for the outlet)
 * @property {number[]} cells the routed grid path, spring → mouth (the proof runs on these). A step
 *   is to one of the eight neighbours; where a diagonal step could not be made to fall, the route
 *   goes round by the corner between (bedRivers)
 * @property {RoutePoint[]} pts the same path as field points; the ones marked `hold` pin the
 *   drawn line to the route where a cut corner would climb (riverLine draws it)
 * @property {'lake' | 'tarn' | 'sea' | 'outlet'} mouth where it ends — `outlet` = it joins the lake's outlet river on its way to the sea
 */

/**
 * @typedef {Object} Water
 * @property {WaterBody[]} bodies the lake first (when there is one), then mountain lakes
 * @property {River[]} rivers
 * @property {number} outletCut how deep the lake's rim was cut for its outlet (0 = no outlet)
 * @property {{ id: string, a: number, b: number }[]} [climbs] route steps (river id, the two cells)
 *   a river's drawn line still climbs along, because mending them would break a cut budget
 *   (bedRivers). Empty or absent = every drawn line falls along its whole length.
 * @property {number} [spillCut] how far above the lake's level its hollow would spill of its own accord —
 *   the most its rim may be cut for an outlet (practitioner, 2026-12-04)
 * @property {number} [outletBlock] why a standing lake has no outlet though the dial is on: the
 *   least notch budget (elevation) at which the outlet search would find it a way to the sea —
 *   more than the budget it has; Infinity where no budget would do. 0 or absent = the lake
 *   drains, or there is no lake, or the dial is off.
 * @property {number} [basinRadius] the radius (Gaussian sigma, px) the lake's basin was carved at —
 *   the dialed one, or the wider one tried for a lake with a size target. 0 or absent = no basin was carved.
 * @property {number} [basinDepth] the absolute depth the lake's basin was carved to (0 or absent = none).
 * @property {Point | null} site the lake site — chosen under the anchor, or the fixed one passed in.
 *   Null when there is none. A fixed site is reported even where no lake could
 *   form on it (a filter can sink the ground it stands on to the waterline).
 */

/**
 * @typedef {Object} FixedLake The lake of the reference field (the same seed and dials, nothing
 *   filtered), carried onto a filtered field so its shoreline is the reference shoreline exactly
 *   (ho-08.7, Lake Coherence under every filter).
 * @property {WaterBody} body the reference lake: its mask, level and outline are used as they stand
 * @property {Float64Array} ground the reference field's finished ground, cols × rows
 * @property {Point} site the reference lake site
 * @property {number} depth the absolute depth the reference basin was carved to
 * @property {number} basinRadius the radius the reference basin was carved at
 */

/**
 * How far round a held lake the reference ground is laid exactly, and how far
 * beyond that it blends into the filtered ground, in px (ho-08.7). The exact
 * collar is wider than the capital's standoff and the shore seat's search, so
 * the shore, and the capital's seat on it, read the same under every filter;
 * the blend keeps the filtered terrain from stepping at the collar's edge.
 */
export const LAKE_COLLAR = Object.freeze({ exact: 20, blend: 28 });

/**
 * Lay a held lake's reference ground round it, in place (ho-08.7): exact
 * within `LAKE_COLLAR.exact` of the water, then blended linearly into the
 * ground that was there over `LAKE_COLLAR.blend`. Returns the exact collar as
 * a mask (the water included), so the caller can keep it out of the sea.
 * @param {Heightfield} hf mutated
 * @param {FixedLake} lake
 * @returns {Uint8Array}
 */
export function layLakeGround(hf, lake) {
  const { field: F, cols, rows, cell } = hf;
  const { mask } = lake.body;
  const exactR = LAKE_COLLAR.exact;
  const reach = exactR + LAKE_COLLAR.blend;
  const span = Math.ceil(reach / cell);
  // Distance to the nearest water cell, in px, within reach (a bounded brute-force sweep over
  // the water's edge cells: the lake is a few hundred cells, its edge a few dozen).
  /** @type {number[]} */
  const edge = [];
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue;
    const i = k % cols;
    const j = (k - i) / cols;
    if (i === 0 || j === 0 || i === cols - 1 || j === rows - 1 || !mask[k - 1] || !mask[k + 1] || !mask[k - cols] || !mask[k + cols]) {
      edge.push(k);
    }
  }
  const dist = new Float64Array(cols * rows).fill(Infinity);
  for (const k of edge) {
    const i = k % cols;
    const j = (k - i) / cols;
    for (let jj = Math.max(0, j - span); jj <= Math.min(rows - 1, j + span); jj++) {
      for (let ii = Math.max(0, i - span); ii <= Math.min(cols - 1, i + span); ii++) {
        const m = jj * cols + ii;
        const d = Math.hypot(ii - i, jj - j) * cell;
        if (d < dist[m]) dist[m] = d;
      }
    }
  }
  const collar = new Uint8Array(cols * rows);
  for (let k = 0; k < F.length; k++) {
    const d = mask[k] ? 0 : dist[k];
    if (d > reach) continue;
    const w = d <= exactR ? 1 : 1 - (d - exactR) / LAKE_COLLAR.blend;
    F[k] = w * lake.ground[k] + (1 - w) * F[k];
    if (d <= exactR) collar[k] = 1;
  }
  return collar;
}

/**
 * The ground a held lake stands in, before any water is built on it (ho-08.7):
 * the reference ground laid round the water (layLakeGround), which already
 * holds the reference basin's shape where the water and its shore are. The
 * basin is not carved again into the filtered ground beyond: where a filter
 * sank that ground, the carve's wide reach dug a closed moat round the laid
 * collar that the outlet could not climb out of inside its budget (modelled
 * seed 314 under Agency). Mutates `hf`; returns the exact collar. computeWater
 * does this first on a filtered field; the seed proofs do it to a dry field to
 * get the ground the water's cuts are measured from.
 * @param {Heightfield} hf
 * @param {FixedLake} lake
 * @returns {Uint8Array}
 */
export function layHeldLake(hf, lake) {
  return layLakeGround(hf, lake);
}

/** The empty water — master off, or nothing to draw. @returns {Water} */
export function noWater() {
  return { bodies: [], rivers: [], site: null, outletCut: 0 };
}

/** The drawn coastline's level as a fraction of the field max (src/water-map.js coastPathD). */
export const COAST_FRACTION = 0.02;

/**
 * The lowest a lake basin may be cut, as a fraction of the field max: clear of
 * the drawn coast level, so a lake always stands above the sea and can drain
 * to it.
 */
const BASIN_FLOOR = 1.5 * COAST_FRACTION;

/** Sink kinds in the flood. */
const SEA = 1;
const LAKE = 2;
const OUTLET = 3;

/**
 * The sea: cells at or below `level` connected to the map boundary
 * (4-neighbor flood). Enclosed low pockets are land. The same rule as
 * src/water-map.js seaMask, kept here so the math core imports no render
 * module. computeWater passes the DRAWN coast's level (COAST_FRACTION of the
 * field max), not zero: on a gentle shore the ground between the drawn
 * coastline and true zero is a wide shelf the map shows as sea, and a river
 * must stop at the coastline the reader sees.
 * @param {Float64Array} F @param {number} cols @param {number} rows
 * @param {number} [level]
 * @returns {Uint8Array}
 */
export function seaCells(F, cols, rows, level = 1e-9) {
  const mask = new Uint8Array(cols * rows);
  /** @type {number[]} */
  const queue = [];
  const push = (/** @type {number} */ k) => {
    if (!mask[k] && F[k] <= level) {
      mask[k] = SEA;
      queue.push(k);
    }
  };
  for (let i = 0; i < cols; i++) {
    push(i);
    push((rows - 1) * cols + i);
  }
  for (let j = 0; j < rows; j++) {
    push(j * cols);
    push(j * cols + cols - 1);
  }
  while (queue.length > 0) {
    const k = /** @type {number} */ (queue.pop());
    const i = k % cols;
    const j = (k - i) / cols;
    if (i > 0) push(k - 1);
    if (i < cols - 1) push(k + 1);
    if (j > 0) push(k - cols);
    if (j < rows - 1) push(k + cols);
  }
  return mask;
}

/**
 * The flood: starting from every sink cell, visit the grid lowest-first
 * (a priority flood). Each cell learns `down` — the neighbor it drains to —
 * and `filled` — the level water would have to reach there to escape, so
 * `filled − F` is the depth of the hollow the cell sits in (0 on open slopes).
 * Following `down` from any cell reaches a sink, never climbing in `filled`.
 * @param {Float64Array} F elevations
 * @param {number} cols @param {number} rows
 * @param {Uint8Array} sink non-zero = a sink cell (sea or lake)
 * @returns {{ filled: Float64Array, down: Int32Array }}
 */
export function flood(F, cols, rows, sink) {
  const n = cols * rows;
  const filled = new Float64Array(n).fill(Infinity);
  const down = new Int32Array(n).fill(-1);
  // A binary min-heap over (key, cell), in two parallel arrays.
  const hk = new Float64Array(n);
  const hv = new Int32Array(n);
  let size = 0;
  const push = (/** @type {number} */ key, /** @type {number} */ v) => {
    let i = size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hk[p] <= key) break;
      hk[i] = hk[p];
      hv[i] = hv[p];
      i = p;
    }
    hk[i] = key;
    hv[i] = v;
  };
  const pop = () => {
    const top = hv[0];
    size--;
    const key = hk[size];
    const v = hv[size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= size) break;
      if (c + 1 < size && hk[c + 1] < hk[c]) c++;
      if (hk[c] >= key) break;
      hk[i] = hk[c];
      hv[i] = hv[c];
      i = c;
    }
    hk[i] = key;
    hv[i] = v;
    return top;
  };
  for (let k = 0; k < n; k++) {
    if (sink[k]) {
      filled[k] = F[k];
      push(F[k], k);
    }
  }
  while (size > 0) {
    const k = pop();
    const i = k % cols;
    const j = (k - i) / cols;
    for (let dj = -1; dj <= 1; dj++) {
      const jj = j + dj;
      if (jj < 0 || jj >= rows) continue;
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= cols) continue;
        const m = jj * cols + ii;
        if (filled[m] !== Infinity) continue;
        filled[m] = Math.max(F[m], filled[k]);
        down[m] = k;
        push(filled[m], m);
      }
    }
  }
  return { filled, down };
}

/**
 * The drainage a river follows: the flood's pointers, except that on open
 * slopes each cell drains to its STEEPEST lower neighbor. The flood reaches a
 * slope cell from whichever neighbor it happened to visit first, which draws
 * rivers as ruled diagonals; the fall line is where water goes. A steepest
 * step is taken only where it strictly lowers `filled`, so it can enter a
 * lower hollow but never step back into the one it has just climbed out of —
 * every path still ends at a sink.
 * @param {Float64Array} F @param {number} cols @param {number} rows @param {Uint8Array} sink
 * @returns {{ filled: Float64Array, down: Int32Array }}
 */
export function drainage(F, cols, rows, sink) {
  const { filled, down } = flood(F, cols, rows, sink);
  for (let k = 0; k < F.length; k++) {
    if (sink[k] || filled[k] > F[k]) continue; // sinks end; hollows keep the flood's way out
    const i = k % cols;
    const j = (k - i) / cols;
    let best = -1;
    let bestSlope = 0;
    for (let dj = -1; dj <= 1; dj++) {
      const jj = j + dj;
      if (jj < 0 || jj >= rows) continue;
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= cols) continue;
        const m = jj * cols + ii;
        if (filled[m] >= filled[k]) continue;
        const slope = (F[k] - F[m]) / Math.hypot(di, dj);
        if (slope > bestSlope) {
          bestSlope = slope;
          best = m;
        }
      }
    }
    if (best >= 0) down[k] = best;
  }
  return { filled, down };
}

/**
 * Walk strictly downhill (steepest of the eight neighbors) from a cell until
 * no neighbor is lower or a sink is reached. Returns the cells visited after
 * the start.
 * @param {Float64Array} F @param {number} cols @param {number} rows
 * @param {number} start @param {Uint8Array} sink
 * @returns {number[]}
 */
export function descend(F, cols, rows, start, sink) {
  /** @type {number[]} */
  const path = [];
  let k = start;
  while (!sink[k]) {
    const i = k % cols;
    const j = (k - i) / cols;
    let best = k;
    for (let dj = -1; dj <= 1; dj++) {
      const jj = j + dj;
      if (jj < 0 || jj >= rows) continue;
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= cols) continue;
        const m = jj * cols + ii;
        if (F[m] < F[best]) best = m;
      }
    }
    if (best === k) break;
    k = best;
    path.push(k);
  }
  return path;
}

/**
 * The water standing in a hollow: the connected cells around `bottom` at or
 * below `level`, sinks excluded. Eight-neighbor, like the flood and the
 * rivers — a river stepping diagonally past a pool would otherwise find
 * ground beside it lower than the water it then has to cross.
 * @param {Float64Array} F @param {number} cols @param {number} rows
 * @param {number} bottom @param {number} level @param {Uint8Array} sink
 * @returns {{ mask: Uint8Array, cells: number }}
 */
function pool(F, cols, rows, bottom, level, sink) {
  const mask = new Uint8Array(cols * rows);
  const queue = [bottom];
  mask[bottom] = 1;
  let cells = 1;
  while (queue.length > 0) {
    const k = /** @type {number} */ (queue.pop());
    const i = k % cols;
    const j = (k - i) / cols;
    for (let dj = -1; dj <= 1; dj++) {
      const jj = j + dj;
      if (jj < 0 || jj >= rows) continue;
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= cols) continue;
        const m = jj * cols + ii;
        if (mask[m] || sink[m] || F[m] > level) continue;
        mask[m] = 1;
        cells++;
        queue.push(m);
      }
    }
  }
  return { mask, cells };
}

/**
 * Fill a hollow to a fraction of its spill depth — or, given a target area,
 * to the level at which the water covers that area (never above the
 * fraction). Hollows differ enormously in shape, so a fixed fraction gives
 * lakes of wildly different sizes from seed to seed; the area target is what
 * keeps the lake the same lake on every island. Then back the level off until
 * no summit stands in or beside the water (the dry rule), and flatten the
 * field to the level so nothing renders in it — the sea datum's physics. The
 * outline is taken from the field BEFORE flattening: the land's own contour.
 * @param {Heightfield} hf mutated
 * @param {'lake' | 'tarn' | 'pond'} kind
 * @param {number} bottom the hollow's low cell
 * @param {number} spill the level at which the hollow would overflow
 * @param {number} fill 0–1
 * @param {Uint8Array} sink
 * @param {number[]} summits summit cells that must stay dry
 * @param {number} [area] target water area in px² (0 or absent = none)
 * @returns {WaterBody}
 */
function fillHollow(hf, kind, bottom, spill, fill, sink, summits, area = 0) {
  const { field: F, cols, rows, cell } = hf;
  const floor = F[bottom];
  const keepOut = 2; // cells of dry margin around every summit
  // Never to the brim: at the spill level the pool would run out through its
  // own outlet and down to the sea.
  let frac = Math.max(0, Math.min(0.95, fill));
  // A size target governs: with one set, the body may fill right up to the
  // brim to reach it, and the level cap applies only when there is no target.
  // (Honouring both made the size dial go dead as soon as the cap was hit.)
  if (area > 0 && frac > 0) frac = 0.95;
  if (area > 0 && frac > 0) {
    // The highest level, at or below the fill fraction, whose pool stays
    // within the target area (bisection — the pool only grows with the level).
    const target = area / (cell * cell);
    if (pool(F, cols, rows, bottom, floor + frac * (spill - floor), sink).cells > target) {
      let lo = 0;
      let hi = frac;
      for (let it = 0; it < 12; it++) {
        const mid = (lo + hi) / 2;
        if (pool(F, cols, rows, bottom, floor + mid * (spill - floor), sink).cells > target) hi = mid;
        else lo = mid;
      }
      frac = lo;
    }
  }
  let level = floor;
  let pooled = pool(F, cols, rows, bottom, level, sink);
  for (let tries = 0; tries < 8; tries++) {
    level = floor + frac * (spill - floor);
    pooled = pool(F, cols, rows, bottom, level, sink);
    const wet = summits.some((s) => {
      const si = s % cols;
      const sj = (s - si) / cols;
      for (let dj = -keepOut; dj <= keepOut; dj++) {
        for (let di = -keepOut; di <= keepOut; di++) {
          const ii = si + di;
          const jj = sj + dj;
          if (ii >= 0 && ii < cols && jj >= 0 && jj < rows && pooled.mask[jj * cols + ii]) return true;
        }
      }
      return false;
    });
    if (!wet) break;
    frac = tries < 6 ? frac / 2 : 0; // the last try is the bare low point
  }
  /** @type {import('./contours.js').Segment[]} */
  let outline = [];
  if (pooled.cells > 1) {
    const { mask } = pooled;
    outline = extractContour(hf, level + 1e-9).filter((s) => {
      const i0 = Math.max(0, Math.min(cols - 1, Math.round((s[0].x + s[1].x) / 2 / cell)));
      const j0 = Math.max(0, Math.min(rows - 1, Math.round((s[0].y + s[1].y) / 2 / cell)));
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = Math.max(0, Math.min(cols - 1, i0 + di));
          const jj = Math.max(0, Math.min(rows - 1, j0 + dj));
          if (mask[jj * cols + ii]) return true;
        }
      }
      return false;
    });
    for (let k = 0; k < mask.length; k++) if (mask[k]) F[k] = level;
  }
  const bi = bottom % cols;
  return {
    kind,
    x: bi * cell,
    y: ((bottom - bi) / cols) * cell,
    level,
    mask: pooled.mask,
    cells: pooled.cells,
    outline,
  };
}

/**
 * Carve the lake basin: a negative Gaussian at the site, land only, never
 * cutting to sea level (a small positive floor), so it cannot open new sea.
 * @param {Heightfield} hf mutated
 * @param {Point} site @param {number} depth @param {number} sigma
 * @param {Uint8Array} sea @param {number} floor
 */
function carveBasin(hf, site, depth, sigma, sea, floor) {
  const { field: F, cols, rows, cell } = hf;
  const reach = Math.ceil((3 * sigma) / cell);
  const ci = Math.round(site.x / cell);
  const cj = Math.round(site.y / cell);
  for (let j = Math.max(0, cj - reach); j <= Math.min(rows - 1, cj + reach); j++) {
    for (let i = Math.max(0, ci - reach); i <= Math.min(cols - 1, ci + reach); i++) {
      const k = j * cols + i;
      if (sea[k] || F[k] <= floor) continue;
      const d2 = (i * cell - site.x) ** 2 + (j * cell - site.y) ** 2;
      F[k] = Math.max(floor, F[k] - depth * Math.exp(-d2 / (2 * sigma * sigma)));
    }
  }
}

/**
 * @typedef {Object} Trace One river's route before the notch is applied.
 * @property {number[]} cells
 * @property {'sea' | 'lake' | 'outlet' | 'hollow'} end
 * @property {{ k: number, target: number }[]} cuts cells to lower, and to what
 * @property {number} [need] for a trace that ended in a hollow: the climb out of it that the
 *   river could not make. It is deeper than the budget — or it is not, and the hollow's floor lies
 *   below the water its way out reaches (ground under the drawn sea level that the sea does not
 *   reach), where no cut of any depth lets a river fall
 */

/**
 * Trace a river from its spring along the flood's drainage pointers. The
 * river carries `run`, the lowest ground it has reached. Where the way down
 * climbs out of a hollow, look ahead to where it drops below `run` again: if
 * the climb is within the budget the cells are marked to be cut down to
 * `run`, otherwise the river ends at the low point — a mountain lake.
 * @param {Float64Array} F @param {Int32Array} down @param {Uint8Array} sink
 * @param {number} start @param {number} budget absolute elevation
 * @returns {Trace}
 */
export function traceRiver(F, down, sink, start, budget) {
  const cells = [start];
  /** @type {{ k: number, target: number }[]} */
  const cuts = [];
  let k = start;
  let run = F[k];
  for (;;) {
    if (sink[k]) return { cells, cuts, end: sink[k] === LAKE ? 'lake' : sink[k] === OUTLET ? 'outlet' : 'sea' };
    const next = down[k];
    if (F[next] <= run) {
      k = next;
      run = F[k];
      cells.push(k);
      continue;
    }
    // The way down climbs. Gather the climb until it falls to `run` again.
    /** @type {number[]} */
    const ahead = [];
    let need = 0;
    let j = next;
    while (F[j] > run && !sink[j]) {
      need = Math.max(need, F[j] - run);
      ahead.push(j);
      j = down[j];
    }
    if (F[j] > run || need > budget) return { cells, cuts, end: 'hollow', need };
    for (const a of ahead) {
      cuts.push({ k: a, target: run });
      cells.push(a);
    }
    k = ahead[ahead.length - 1];
  }
}

/**
 * Apply the rivers' cuts to the field: each cut cell drops to its target, and
 * the ground beside it is lowered in a narrow V that never goes deeper than
 * the cut itself, so the contours V upstream. River cells are set only by
 * their own targets (the lowest across rivers sharing a cell), which keeps
 * every river falling after its neighbors' cuts land.
 * @param {Heightfield} hf mutated
 * @param {Trace[]} traces @param {Uint8Array} sink @param {number} width px
 */
function applyNotches(hf, traces, sink, width) {
  const { field: F, cols, rows, cell } = hf;
  /** @type {Map<number, number>} */
  const target = new Map();
  const onRiver = new Uint8Array(cols * rows);
  for (const t of traces) {
    for (const c of t.cells) onRiver[c] = 1;
    for (const c of t.cuts) target.set(c.k, Math.min(target.get(c.k) ?? Infinity, c.target));
  }
  if (target.size === 0) return;
  const before = Float64Array.from(F);
  const reach = Math.max(0, Math.floor(width / cell));
  for (const [k, tgt] of target) {
    const depth = before[k] - tgt;
    const i = k % cols;
    const j = (k - i) / cols;
    for (let dj = -reach; dj <= reach; dj++) {
      const jj = j + dj;
      if (jj < 0 || jj >= rows) continue;
      for (let di = -reach; di <= reach; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= cols) continue;
        const m = jj * cols + ii;
        if (onRiver[m] || sink[m]) continue;
        const d = Math.hypot(di, dj) * cell;
        if (d >= width) continue;
        const lowered = Math.max(before[m] - depth * (1 - d / width), tgt);
        if (lowered < F[m]) F[m] = lowered;
      }
    }
  }
  for (const [k, tgt] of target) F[k] = tgt;
}

/**
 * Candidate lake sites: land cells in the ring around the anchor, clear of
 * every summit and of the coast, and standing at least `minHeight` — ground
 * too near sea level cannot hold a basin (the cut would bottom out on the
 * floor and drain away). Lowest first, thinned so no two stand within two
 * basin radii of each other. At most `limit` are returned.
 * @param {Heightfield} hf @param {Uint8Array} sea
 * @param {Point} anchor @param {Point[]} peaks
 * @param {{ ringMin: number, ringMax: number, sigma: number, limit: number, minHeight: number }} p
 * @returns {Point[]}
 */
export function lakeCandidates(hf, sea, anchor, peaks, p) {
  const { field: F, cols, rows, cell } = hf;
  const peakClear = 1.5 * p.sigma;
  const coastClear = Math.ceil((1.5 * p.sigma) / cell);
  /** @type {{ x: number, y: number, h: number }[]} */
  const pool0 = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (sea[k] || F[k] < p.minHeight) continue;
      const x = i * cell;
      const y = j * cell;
      const d = Math.hypot(x - anchor.x, y - anchor.y);
      if (d < p.ringMin || d > p.ringMax) continue;
      if (peaks.some((q) => Math.hypot(q.x - x, q.y - y) < peakClear)) continue;
      // Inland: no sea, and no map edge, within the coast clearance.
      let coastal = false;
      for (const [di, dj] of [
        [coastClear, 0],
        [-coastClear, 0],
        [0, coastClear],
        [0, -coastClear],
        [coastClear, coastClear],
        [-coastClear, -coastClear],
        [coastClear, -coastClear],
        [-coastClear, coastClear],
      ]) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || ii >= cols || jj < 0 || jj >= rows || sea[jj * cols + ii]) {
          coastal = true;
          break;
        }
      }
      if (!coastal) pool0.push({ x, y, h: F[k] });
    }
  }
  pool0.sort((a, b) => a.h - b.h || a.y - b.y || a.x - b.x);
  /** @type {Point[]} */
  const picked = [];
  for (const c of pool0) {
    if (picked.length >= p.limit) break;
    if (picked.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 2 * p.sigma)) continue;
    picked.push({ x: c.x, y: c.y });
  }
  return picked;
}

/**
 * A binary heap of (key, cell) pairs, smallest key first.
 * @returns {{ push: (key: number, v: number) => void, pop: () => { key: number, v: number }, size: () => number }}
 */
function minHeap() {
  /** @type {number[]} */
  const keys = [];
  /** @type {number[]} */
  const vals = [];
  return {
    size: () => keys.length,
    push(key, v) {
      let i = keys.length;
      keys.push(key);
      vals.push(v);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p] <= key) break;
        keys[i] = keys[p];
        vals[i] = vals[p];
        i = p;
      }
      keys[i] = key;
      vals[i] = v;
    },
    pop() {
      const top = { key: keys[0], v: vals[0] };
      const key = /** @type {number} */ (keys.pop());
      const v = /** @type {number} */ (vals.pop());
      const size = keys.length;
      if (size > 0) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= size) break;
          if (c + 1 < size && keys[c + 1] < keys[c]) c++;
          if (keys[c] >= key) break;
          keys[i] = keys[c];
          vals[i] = vals[c];
          i = c;
        }
        keys[i] = key;
        vals[i] = v;
      }
      return top;
    },
  };
}

/**
 * Search for a lake's way to the sea (joint review, finding F6, round 2).
 * Following the drainage from the rim tries one way down, and a lake was
 * left undrained when that one way met a climb over the budget though
 * another, a little to one side, did not. This is the whole search, and a
 * lake is without an outlet only when it finds nothing.
 *
 * An outlet is a rim crossing and a tail. The crossing leaves the lake over
 * ground above its level — the rim, cut down to the level, the one cut
 * allowed past the notch budget — to the first ground at or below the level.
 * Crossings are taken lowest first (a flood outward from the lake, by the
 * height of the rim to be cut), and none is taken whose rim stands above
 * `rimCap`: the rim's allowance is for the rim the lake has, not for a gorge
 * through whatever stands beside it.
 *
 * The tail runs from there to the sea as a river does: it carries the lowest
 * ground it has reached, steps freely onto ground no higher, steps onto
 * higher ground only where cutting that ground down to the level it carries
 * costs no more than `budget`, and enters the sea only at or below the level
 * it carries — the water never has to rise. A way that reaches a cell
 * carrying a higher level can do everything a lower one can, so a cell is
 * gone through again only when it is reached carrying more than before; of
 * the ways that reach the sea the shortest is taken, over the lowest
 * crossing that has one. By default every step is along the grid, where the
 * ground between two samples is a straight line, so the outlet falls as drawn
 * wherever its cells do. With `diagonal` the search also steps corner to
 * corner, as the ordinary drainage does — more ways out, but the line then
 * passes between two samples it has not looked at, so the caller must check
 * the finished line (`computeWater` does, and falls back). `sea` includes the
 * sheet's edge, as everywhere in the water.
 * @param {Float64Array} F the ground, the lake flattened to its level
 * @param {number} cols @param {number} rows
 * @param {Uint8Array} sea @param {Uint8Array} lake the lake's mask
 * @param {number} level the lake's level @param {number} budget absolute elevation
 * @param {number} rimCap the highest rim ground that may be cut down to the lake's level (elevation)
 * @param {{ exit: number, rim: number[], beyond: number }} [first] a crossing to try before any
 *   other: the lake cell it leaves by, its rim, and the first ground beyond — the drainage's own
 * @param {boolean} [diagonal] also step corner to corner (eight neighbours, not four)
 * @returns {{ trace: Trace, rimCut: number, rim: number[] } | null}
 */
export function seekOutlet(F, cols, rows, sea, lake, level, budget, rimCap, first, diagonal = false) {
  const n = cols * rows;
  /** The neighbours of a cell: four along the grid, and the four corners when asked. @param {number} k @returns {number[]} */
  const beside = (k) => {
    const i = k % cols;
    const left = i > 0;
    const right = i < cols - 1;
    const up = k >= cols;
    const down = k < n - cols;
    const out = [];
    if (left) out.push(k - 1);
    if (right) out.push(k + 1);
    if (up) out.push(k - cols);
    if (down) out.push(k + cols);
    if (diagonal) {
      if (up && left) out.push(k - cols - 1);
      if (up && right) out.push(k - cols + 1);
      if (down && left) out.push(k + cols - 1);
      if (down && right) out.push(k + cols + 1);
    }
    return out;
  };
  // The highest level any tail has carried to a cell, over every crossing
  // tried so far: a later arrival carrying no more has nothing new to find.
  const carried = new Float64Array(n).fill(-Infinity);
  /**
   * The shortest tail from `start`, the first ground beyond a rim. Breadth
   * first, so the first way to reach the sea is the shortest there is; a cell
   * is gone through again whenever it is reached carrying a higher level than
   * before, so a longer way round is found where the short one is closed.
   * @param {number} start @returns {number[] | null}
   */
  const tail = (start) => {
    if (sea[start]) return [start];
    if (carried[start] >= F[start]) return null;
    carried[start] = F[start];
    // Arrivals, in the order they were made: the cell, the level carried to it, the arrival before.
    const cellOf = [start];
    const runOf = [F[start]];
    const prior = [-1];
    for (let at = 0; at < cellOf.length; at++) {
      const k = cellOf[at];
      const run = runOf[at];
      for (const m of beside(k)) {
        if (lake[m]) continue;
        if (sea[m]) {
          if (F[m] > run) continue;
          const path = [m];
          for (let c = at; c >= 0; c = prior[c]) path.push(cellOf[c]);
          return path.reverse();
        }
        const next = F[m] <= run ? F[m] : F[m] - run <= budget ? run : -Infinity;
        if (next > carried[m]) {
          carried[m] = next;
          cellOf.push(m);
          runOf.push(next);
          prior.push(at);
        }
      }
    }
    return null;
  };
  /**
   * The outlet over one crossing, if its tail reaches the sea.
   * @param {number} exit @param {number[]} rim @param {number} beyond
   * @returns {{ trace: Trace, rimCut: number, rim: number[] } | null}
   */
  const over = (exit, rim, beyond) => {
    let path = tail(beyond);
    if (!path) return null;
    // A tail may come back through its own rim, cutting it deeper. Then the
    // outlet leaves by the rim as far as that cell and goes on from there —
    // carrying the lake's level, which is higher than the tail carried, so
    // every step after is as open to it as it was to the tail.
    let back = -1;
    path.forEach((c, q) => {
      if (rim.includes(c)) back = q;
    });
    if (back >= 0) {
      rim = rim.slice(0, rim.indexOf(path[back]) + 1);
      path = path.slice(back + 1);
    }
    /** @type {{ k: number, target: number }[]} */
    const cuts = rim.map((c) => ({ k: c, target: level }));
    let run = level;
    for (const c of path) {
      if (F[c] > run) cuts.push({ k: c, target: run });
      else run = F[c];
    }
    const rimCut = rim.reduce((m, c) => Math.max(m, F[c] - level), 0);
    return { trace: { cells: [exit, ...rim, ...path], cuts, end: /** @type {'sea'} */ ('sea') }, rimCut, rim };
  };
  if (first && F[first.beyond] <= level) {
    const found = over(first.exit, first.rim, first.beyond);
    if (found) return found;
  }
  // The rim crossings, lowest first.
  const pass = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const heap = minHeap();
  for (let k = 0; k < n; k++) {
    if (!lake[k]) continue;
    pass[k] = level;
    heap.push(level, k);
  }
  while (heap.size() > 0) {
    const { v: k } = heap.pop();
    if (pass[k] > rimCap) return null; // every crossing left has a higher rim than may be cut
    if (!lake[k] && F[k] <= level) {
      // The first ground beyond the rim.
      /** @type {number[]} */
      const rim = [];
      let exit = from[k];
      for (; !lake[exit]; exit = from[exit]) rim.unshift(exit);
      const found = over(exit, rim, k);
      if (found) return found;
      continue;
    }
    if (sea[k]) continue; // the sheet's edge, standing above the lake: no way out
    for (const m of beside(k)) {
      if (pass[m] !== Infinity) continue;
      pass[m] = Math.max(pass[k], F[m]);
      from[m] = k;
      heap.push(pass[m], m);
    }
  }
  return null;
}

/**
 * Carve a basin at `site`, fill the hollow it opens, and trace every river
 * against the result. Mutates `hf`. Returns null when the site opens no
 * closed hollow near itself (a basin on a slope that drains away is no lake).
 * `site` null means "no lake": rivers trace against the sea alone.
 * @param {Heightfield} hf
 * @param {Point | null} site
 * @param {WaterInput} input
 * @param {typeof WATER_DEFAULTS} o
 * @param {Uint8Array} sea
 * @param {number[]} summits
 * @param {number[]} springCells
 * @param {boolean} [withOutlet] also trace the lake's outlet (the last trace returned)
 * @returns {{ lake: WaterBody | null, sink: Uint8Array, traces: Trace[], outlet: boolean, outletCut: number, outletBlock: number, rim: number[], corner: boolean, spillCut: number } | null}
 */
function stage(hf, site, input, o, sea, summits, springCells, withOutlet = false, cornerOutlet = true) {
  const { field: F, cols, rows, cell } = hf;
  const unit = input.refMax;
  const sink = Uint8Array.from(sea);
  /** @type {WaterBody | null} */
  let lake = null;
  let spill = 0; // the level at which the lake's hollow would overflow
  const held = input.lake && o.basinDepth > 0 ? input.lake : null;
  if (site && held) {
    // The reference lake, as it stands (ho-08.7): its ground is already laid
    // (buildWater), so it is flattened to its level and becomes the sink.
    const body = held.body;
    lake = { ...body, mask: Uint8Array.from(body.mask) };
    for (let k = 0; k < lake.mask.length; k++) {
      if (!lake.mask[k]) continue;
      F[k] = lake.level;
      sink[k] = LAKE;
    }
    const bottom = Math.round(lake.y / cell) * cols + Math.round(lake.x / cell);
    spill = Math.max(lake.level, flood(F, cols, rows, sea).filled[bottom]);
  } else if (site) {
    carveBasin(hf, site, o.basinDepth * unit, o.basinRadius, sea, BASIN_FLOOR * hf.max);
    const start = Math.round(site.y / cell) * cols + Math.round(site.x / cell);
    const fall = descend(F, cols, rows, start, sea);
    const bottom = fall.length > 0 ? fall[fall.length - 1] : start;
    const bi = bottom % cols;
    const strayed = Math.hypot(bi * cell - site.x, ((bottom - bi) / cols) * cell - site.y) > 1.5 * o.basinRadius;
    if (sea[bottom] || strayed) return null;
    spill = flood(F, cols, rows, sea).filled[bottom];
    if (spill - F[bottom] <= 1e-9) return null;
    const formed = fillHollow(hf, 'lake', bottom, spill, o.lakeFill, sea, summits, o.lakeArea);
    lake = formed;
    for (let k = 0; k < sink.length; k++) if (formed.mask[k]) sink[k] = LAKE;
  }
  // The outlet: the lake drains to the sea the way the basin would overflow —
  // along the sea-only drainage, out over the lowest point of the rim. The
  // water stands below that rim, so the rim is cut down to the lake level:
  // the one cut allowed to exceed the notch budget, bounded by how far the
  // lake stands below its spill. The rim is the ground between the lake's
  // edge and the first ground at or below the lake's level, and the
  // allowance stops there (joint review, finding F5): beyond it the outlet is
  // a river like any other and may cut no deeper than the notch budget. It
  // is cut FIRST and its channel becomes a sink, so a river that meets it
  // joins it rather than crossing it. A lake that cannot reach the sea within
  // those limits — on every way the search can find, a climb deeper than the
  // budget lies between it and the sea — keeps no outlet, and the budget a
  // way would have taken is recorded (`outletBlock`).
  /** @type {Trace | null} */
  let outlet = null;
  let outletCut = 0;
  let outletBlock = 0;
  let corner = false; // the outlet was found only by stepping corner to corner
  /** @type {number[]} */
  let rim = [];
  if (lake && withOutlet) {
    const level = lake.level;
    const budget = o.notchBudget * unit;
    const bottom = Math.round(lake.y / cell) * cols + Math.round(lake.x / cell);
    /**
     * The outlet along one drainage: out of the lake where that drainage
     * leaves it, the rim cut to the lake's level, then a river under the
     * notch budget.
     * @param {Int32Array} down @returns {{ trace: Trace, rimCut: number, rim: number[], exit: number, beyond: number }}
     */
    const route = (down) => {
      let k = bottom;
      let exit = k;
      while (!sea[k]) {
        if (/** @type {WaterBody} */ (lake).mask[k]) exit = k;
        k = down[k];
      }
      /** @type {number[]} */
      const rim = [];
      let rimCut = 0;
      let beyond = down[exit];
      while (!sea[beyond] && F[beyond] > level) {
        rim.push(beyond);
        rimCut = Math.max(rimCut, F[beyond] - level);
        beyond = down[beyond];
      }
      const tail = traceRiver(F, down, sea, beyond, budget);
      const cuts = [...rim.map((c) => ({ k: c, target: level })), ...tail.cuts];
      return { trace: { ...tail, cells: [exit, ...rim, ...tail.cells], cuts }, rimCut, rim, exit, beyond };
    };
    const lowest = route(drainage(F, cols, rows, sea).down);
    /** @type {{ trace: Trace, rimCut: number, rim: number[] }} */
    let way = lowest;
    const coast = COAST_FRACTION * hf.max;
    // A held lake (ho-08.7) stands where the unfiltered map put it, not where
    // this ground would: its outlet's drainage can run down into ground the
    // filter sank below the drawn sea level without the sea reaching it, and
    // climb out again only by a notch cut to that sunken level. A notch below
    // the coast is no river bed — on the finished ground the sea floods in
    // along it, and the outlet's line climbs out of its own channel over the
    // shelf to the sea (real seed 314 under continuity). That way is closed
    // as if it had not reached the sea, and the outlet is sought again below
    // — on ground where it cannot be taken again.
    const sunk = held != null && way.trace.cuts.some((c) => c.target < coast);
    let closed = way.trace.end !== 'sea' || sunk;
    /**
     * The ground with the land below the drawn sea level that the sea does
     * not reach walled off (finding F6), made when first needed.
     * @type {Float64Array | null}
     */
    let dryLand = null;
    const walled = () => {
      if (dryLand) return dryLand;
      const wall = 2 * hf.max + 1; // finite: the flood marks unvisited cells with Infinity
      const ground = Float64Array.from(F);
      for (let k = 0; k < ground.length; k++) if (!sea[k] && F[k] <= coast) ground[k] = wall;
      dryLand = ground;
      return ground;
    };
    if (closed) {
      // The lowest way out is closed. Under a filter the ground between the
      // lake and the coast can sink below the drawn sea level without the sea
      // reaching it, and a river that runs down into such ground cannot leave
      // it: the sea it must reach stands higher. So the way is sought again
      // with that ground closed to it — the outlet goes round, over land that
      // stands above the sea (joint review, finding F6). The cut limits are
      // the same on either way.
      const round = route(drainage(walled(), cols, rows, sea).down);
      if (round.trace.end === 'sea') {
        way = round;
        closed = false;
      }
    }
    if (closed) {
      // Both of those follow one line of drainage and stop at the first climb
      // over the budget. Before the lake is left undrained the way is
      // searched for in earnest — every route from the rim, and from the
      // rim's other crossings (seekOutlet; finding F6, round 2).
      const mask = lake.mask;
      // A crossing other than the lowest costs more rim. RULED by the
      // practitioner, 2026-12-04 (joint review, F6, pass 3): where the lowest
      // rim has no way out inside the budget, the outlet may take the lowest
      // crossing that has one — up to the height the lake would spill at of
      // its own accord, and never above it. The search goes along the grid
      // first (the outlets it found before this ruling are unchanged), then,
      // where `cornerOutlet` allows, corner to corner as well, which finds a
      // way at the spill where the grid alone found one only above it
      // (modelled seed 42 under Software).
      // A held lake's search runs on the walled ground as well, so it cannot
      // take a sunken way again: where no other way is left, the lake keeps
      // no outlet and the budget a way would take is recorded.
      const ground = held ? walled() : F;
      const seek = (/** @type {number} */ b, diagonal = cornerOutlet) =>
        seekOutlet(ground, cols, rows, sea, mask, level, b, spill, lowest, diagonal);
      let found = seek(budget, false);
      if (!found && cornerOutlet) {
        found = seek(budget, true);
        corner = found != null;
      }
      if (found) {
        way = found;
        closed = false;
      } else {
        // No way inside the budget. What is recorded is how much budget a
        // way would take: the least that lets the search through, to a
        // millionth of the tallest summit — or Infinity where none would.
        let over = budget;
        let enough = Math.max(2 * budget, unit);
        while (enough < 64 * unit && !seek(enough)) {
          over = enough;
          enough *= 2;
        }
        if (enough >= 64 * unit) outletBlock = Infinity;
        else {
          while (enough - over > 1e-6 * unit) {
            const mid = (over + enough) / 2;
            if (seek(mid)) enough = mid;
            else over = mid;
          }
          outletBlock = enough;
        }
      }
    }
    if (!closed && way.trace.end === 'sea') {
      outlet = way.trace;
      outletCut = way.rimCut;
      rim = way.rim;
      applyNotches(hf, [outlet], sink, o.notchWidth);
      for (const c of outlet.cells) if (!sink[c]) sink[c] = OUTLET;
    }
  }
  const { down } = drainage(F, cols, rows, sink);
  const traces = springCells.map((s) => traceRiver(F, down, sink, s, o.notchBudget * unit));
  if (outlet) traces.push({ ...outlet, cuts: [] }); // already cut
  return { lake, sink, traces, outlet: outlet != null, outletCut, outletBlock, rim, corner, spillCut: lake ? Math.max(0, spill - lake.level) : 0 };
}

/** Every Nth routed cell is kept before smoothing (plus both ends, plus every held point). */
const STRIDE = 4;

/**
 * The fall tolerance, as a fraction of the tallest summit: neither the routed
 * cells nor the drawn line may rise by more than this from one point to the
 * next (Decision 4's proof).
 */
export const FALL_TOLERANCE = 1 / 1000;

/** The plate's own precision — src/river-map.js writes a river's vertices to one decimal. @param {number} v */
const drawn = (v) => Number(v.toFixed(1));

/**
 * riverLine, with each vertex's place along the route (`u`, a fractional
 * index into `pts`) kept beside it.
 * @param {RoutePoint[]} pts @param {number} passes
 * @returns {{ x: number, y: number, u: number, hold: boolean }[]}
 */
function lineOf(pts, passes) {
  const last = pts.length - 1;
  /** @type {{ x: number, y: number, u: number, hold: boolean }[]} */
  let out = [];
  pts.forEach((p, i) => {
    if (i % STRIDE === 0 || i === last || p.hold) out.push({ x: p.x, y: p.y, u: i, hold: p.hold === true });
  });
  const mix = (/** @type {(typeof out)[number]} */ a, /** @type {(typeof out)[number]} */ b, /** @type {number} */ t) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    u: a.u + (b.u - a.u) * t,
    hold: false,
  });
  for (let p = 0; p < passes && out.length > 2; p++) {
    /** @type {typeof out} */
    const next = [out[0]];
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i];
      const b = out[i + 1];
      if (i > 0 && a.hold) next.push(a); // a held point is a corner the line keeps
      if (!a.hold) next.push(mix(a, b, 0.25));
      if (!b.hold) next.push(mix(a, b, 0.75));
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out.map((v) => ({ ...v, x: drawn(v.x), y: drawn(v.y) }));
}

/**
 * The centreline a river is drawn on. The route steps in the grid's eight
 * directions, so on a smooth slope it is a run of ruled segments with kinks
 * between them; keeping every fourth cell and then cutting corners (Chaikin,
 * endpoints held) draws the bearing those steps approximate. A cut corner
 * leaves the routed cells, though, and the ground beside a river can stand
 * higher than the river — so a route point marked `hold` is always kept and
 * its corner is never cut: the line passes through it. Between two held
 * neighbours the line is the route itself. Vertices come back at the
 * precision the plate writes them (one decimal), so what is returned is what
 * is drawn.
 *
 * It lives here, not in the render module, because the water's math must be
 * able to walk the drawn line over the ground (holdLine); src/river-map.js
 * draws exactly this through `smoothRiver`.
 * @param {RoutePoint[]} pts @param {number} [passes]
 * @returns {Point[]}
 */
export function riverLine(pts, passes = 3) {
  return lineOf(pts, passes).map((v) => ({ x: v.x, y: v.y }));
}

/**
 * The ground along one straight piece of a drawn line, in order: `see` is
 * called with the height at every point where the piece's height can turn —
 * each crossing of a grid line, any high or low point between two crossings,
 * and the far end (not the near end; the caller has seen it). Inside one grid
 * square the field is bilinear, so along a straight line it is a quadratic:
 * its ends and its one stationary point are all the extremes it has. A line
 * whose two ends stand at the same height can still rise between them — the
 * diagonal of a square with two high corners does (joint review, finding F4,
 * round 2).
 * @param {Heightfield} hf @param {Point} a @param {Point} b
 * @param {(h: number, inside: boolean) => void} see `inside` = not the far end
 */
function walkGround(hf, a, b, see) {
  const { cell } = hf;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const ts = [0, 1];
  for (const [from, d] of [[a.x, dx], [a.y, dy]]) {
    if (d === 0) continue;
    const lo = Math.min(from, from + d);
    const hi = Math.max(from, from + d);
    for (let g = Math.ceil(lo / cell); g * cell <= hi; g++) {
      const t = (g * cell - from) / d;
      if (t > 0 && t < 1) ts.push(t);
    }
  }
  ts.sort((p, q) => p - q);
  const at = (/** @type {number} */ t) => sample(hf, a.x + dx * t, a.y + dy * t);
  let h0 = at(0);
  for (let k = 1; k < ts.length; k++) {
    const t0 = ts[k - 1];
    const t1 = ts[k];
    if (t1 - t0 < 1e-12) continue;
    const hm = at((t0 + t1) / 2);
    const h1 = at(t1);
    // The quadratic through the two ends and the middle: h0 + p·s + q·s², s in 0–1.
    const q = 2 * (h0 + h1 - 2 * hm);
    const p = h1 - h0 - q;
    if (Math.abs(q) > 1e-15) {
      const s = -p / (2 * q);
      if (s > 0 && s < 1) see(h0 + p * s + q * s * s, true);
    }
    see(h1, k < ts.length - 1);
    h0 = h1;
  }
}

/**
 * Make the drawn line and the ground agree (joint review, finding F4). The
 * routed cells fall from spring to mouth, but the line drawn through them
 * cuts corners and can cross higher ground beside the route. Wherever the
 * ground under the drawn line — anywhere along it, between its vertices as
 * well as at them (walkGround) — stands more than `tol` above the lowest
 * point before it, the route point nearest the middle of that stretch is
 * held: the line is pulled back onto the route there, and drawn again, until
 * it falls everywhere it can. The ground is not touched.
 *
 * Holding has an end: a reach drawn on the route itself. Where the line
 * still climbs there — between two held neighbours — no hold is left to
 * make, and the step is returned: the index `s` of each route step
 * `pts[s] → pts[s + 1]` the line cannot fall along. A step along the grid
 * falls whenever its two cells do; a diagonal step crosses a grid square and
 * can climb over its other two corners. Those are bedRivers' to mend.
 * @param {Heightfield} hf the finished ground
 * @param {RoutePoint[]} pts mutated: points gain `hold`
 * @param {number} tol absolute elevation
 * @returns {number[]} the route steps the line still climbs along, ascending; empty = it falls
 */
export function holdLine(hf, pts, tol) {
  /** @type {Set<number>} */
  let stuck = new Set();
  for (let round = 0; round <= pts.length; round++) {
    const line = lineOf(pts, 3);
    stuck = new Set();
    let held = false;
    let low = sample(hf, line[0].x, line[0].y);
    let lowU = line[0].u;
    for (let i = 1; i < line.length; i++) {
      let climbed = false;
      walkGround(hf, line[i - 1], line[i], (cur, inside) => {
        if (climbed) return;
        if (cur <= low) {
          low = cur;
          lowU = inside ? line[i - 1].u : line[i].u;
        } else if (cur > low + tol) climbed = true;
      });
      if (!climbed) continue;
      const a = Math.floor(lowU);
      const b = Math.ceil(line[i].u);
      let pick = -1;
      for (let k = a; k <= b; k++) {
        if (!pts[k].hold && (pick < 0 || Math.abs(k - (a + b) / 2) < Math.abs(pick - (a + b) / 2))) pick = k;
      }
      if (pick >= 0) {
        pts[pick].hold = true;
        held = true;
      } else {
        // Every route point of the stretch is held already: the climb is on the route.
        stuck.add(Math.min(Math.floor(line[i - 1].u), pts.length - 2));
      }
      // One hold a climb: measure the rest of the line from here.
      low = sample(hf, line[i].x, line[i].y);
      lowU = line[i].u;
    }
    if (!held) break;
  }
  return [...stuck].sort((p, q) => p - q);
}

/**
 * How far past the notch budget a river bed's corner cut may run, as a
 * factor of the budget (practitioner, 2026-12-05, ruled in ho-08.3). The bed
 * makes a river's drawn line fall across a diagonal step by cutting the two
 * corners beside it; held to the budget exactly, one step on the grown
 * modelled catalog (seed 7) was 0.039 of a unit short and its line was left
 * climbing 0.08. The route's own notch keeps the budget as it was, and the
 * stretch is used only for a step the budget cannot mend (bedRivers' mendStep).
 */
export const BED_STRETCH = 1.25;

/**
 * @typedef {Object} Bed What bedRivers may and may not do to the ground.
 * @property {Uint8Array} fixed non-zero = a sample that is never lowered — water or a summit —
 *   and the same number on every sample of one water
 * @property {Float64Array} water per sample, the level of the water standing there (NaN = none)
 * @property {(k: number) => number} floor the lowest a sample may be cut to — its ground before
 *   any river cut, less the cut the river's budgets allow there
 * @property {(k: number) => number} [stretch] the lowest a sample may be cut to as a last resort,
 *   for a step the budgets cannot mend (BED_STRETCH); absent = no last resort
 * @property {(r: River) => RoutePoint[]} points a river's route as field points, from its cells
 * @property {number} tol the rise the drawn line is held to, absolute elevation
 */

/**
 * Lay every river's drawn line on ground it falls along — the WHOLE line,
 * between its vertices too (joint review, finding F4, round 2). holdLine pulls
 * a climbing line back onto its route; what it cannot mend is a diagonal
 * route step, which crosses a grid square: from cell A down to cell B, over
 * the square's other two corners C and D. Along that diagonal the ground is
 *
 *     A(1−t)² + B·t² + (C + D)·t(1−t)
 *
 * which falls all the way exactly when 2B ≤ C + D ≤ 2A. Where a step fails
 * that, the ground is made to agree with the river (Decision 4), by the
 * least change that does it:
 *
 *   the bed    C and D are cut until C + D = 2A — neither below A, so the
 *              ground beside a river is never cut lower than the river above
 *              it — and the diagonal falls
 *   the bend   or the river goes round by one of the corners, A → C → B,
 *              along two grid edges, where the ground between two samples is
 *              a straight line and falls when they do; the corner is cut
 *              down to A first if it stands above it, and joins the route
 *   the deepening   where both corners lie below B the river has run into
 *              a dip it would have to climb out of, and no cut beside it
 *              helps: B is cut down to the corners' mean, and the channel
 *              below B with it as far as it stood higher — the notch,
 *              carried on
 *
 * Every cut is a river's cut and is held to the river's budgets (`floor`):
 * the notch budget, within the notch's width — the corner is one sample from
 * the route — and the rim's allowance beside the rim. No water and no summit
 * is cut, nothing is cut below the water it stands beside, and nothing is
 * raised. A cell of another river is cut only together with whatever lies
 * downstream of it and would otherwise stand above it, so that river still
 * falls. Since no cut goes below the river beside it, a bed opens no ground
 * to the sea that the river's own channel has not. A step that cannot be
 * mended inside those limits is left as it is and returned.
 *
 * A cut lowers the ground under other lines, so the rivers are laid again
 * until nothing changes.
 * @param {Heightfield} hf mutated
 * @param {River[]} rivers mutated: `cells` may gain a corner, `pts` is set
 * @param {Bed} bed
 * @returns {{ id: string, a: number, b: number }[]} the steps left climbing: river id and the two cells
 */
export function bedRivers(hf, rivers, bed) {
  const { field: F, cols, rows } = hf;
  const onRiver = new Uint8Array(cols * rows);
  for (const r of rivers) for (const c of r.cells) onRiver[c] = 1;
  /** Whether the cut in hand may run to the stretched floor (`mendStep`). */
  let stretched = false;
  /** Is sample `k` free to be cut to `to` — whoever's it is? */
  const free = (/** @type {number} */ k, /** @type {number} */ to) => {
    if (bed.fixed[k] || to < (stretched && bed.stretch ? bed.stretch(k) : bed.floor(k))) return false;
    const i = k % cols;
    const j = (k - i) / cols;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
        if (to < bed.water[jj * cols + ii]) return false; // no shore is cut below its water
      }
    }
    return true;
  };
  /**
   * The cuts that bring sample `k` down to `to`: itself, and — where it is a
   * river's cell — every cell downstream of it, on every river through it,
   * that would otherwise stand above the cell before it, so each of those
   * rivers still falls. All of it or nothing: null where any of it is water,
   * a summit, or past a budget. A sample already at or below `to` needs none.
   * @param {number} k @param {number} to @returns {Map<number, number> | null}
   */
  const lower = (k, to) => {
    /** @type {Map<number, number>} */
    const cuts = new Map();
    if (F[k] <= to) return cuts;
    cuts.set(k, to);
    const queue = [k];
    while (queue.length > 0) {
      const c = /** @type {number} */ (queue.pop());
      const level = /** @type {number} */ (cuts.get(c));
      if (!free(c, level)) return null;
      if (!onRiver[c]) continue;
      for (const r of rivers) {
        const at = r.cells.indexOf(c);
        if (at < 0 || at === r.cells.length - 1) continue;
        const next = r.cells[at + 1];
        if (Math.min(F[next], cuts.get(next) ?? Infinity) > level) {
          cuts.set(next, level);
          queue.push(next);
        }
      }
    }
    return cuts;
  };
  /** Make cuts, where there are any to make. @param {(Map<number, number> | null)[]} plans @returns {boolean} all were possible */
  const cut = (...plans) => {
    if (plans.some((p) => p === null)) return false;
    for (const p of plans) for (const [k, to] of /** @type {Map<number, number>} */ (p)) F[k] = Math.min(F[k], to);
    return true;
  };
  /**
   * Mend one diagonal step. @param {River} r @param {number} s
   * @returns {boolean} the ground or the route changed
   */
  const mend = (r, s) => {
    const A = r.cells[s];
    const B = r.cells[s + 1];
    const di = (B % cols) - (A % cols);
    const dj = Math.floor(B / cols) - Math.floor(A / cols);
    if (Math.abs(di) !== 1 || Math.abs(dj) !== 1) return false; // along the grid: nothing to mend
    const C = A + di;
    const D = A + dj * cols;
    const a = F[A];
    const b = F[B];
    const over = F[C] + F[D] - 2 * a;
    if (over <= 0 && F[C] + F[D] >= 2 * b) return false; // the diagonal falls: the climb is not this step's
    // The bed, where the diagonal goes over the top: cut the corners to a sum of 2A.
    if (over > 0) {
      const both = F[C] > a && F[D] > a;
      if (cut(lower(C, both ? a : Math.max(a, 2 * a - F[D])), lower(D, both ? a : Math.max(a, 2 * a - F[C])))) return true;
    }
    // The bend, by the corner that needs the smaller cut. (Where the corners
    // lie under the cell below, no cut beside the river helps.)
    const last = s + 1 === r.cells.length - 1;
    for (const X of F[C] <= F[D] ? [C, D] : [D, C]) {
      if (bed.fixed[X]) {
        // The corner is the mouth's own water: the river ends there instead.
        if (last && bed.fixed[X] === bed.fixed[B] && F[X] <= a) {
          r.cells[s + 1] = X;
          return true;
        }
        continue;
      }
      if (F[X] < b) continue; // ground the river would have to climb out of
      if (!cut(lower(X, a))) continue;
      r.cells.splice(s + 1, 0, X);
      onRiver[X] = 1;
      return true;
    }
    // The deepening, where both corners lie under the cell below.
    return over < 0 && cut(lower(B, (F[C] + F[D]) / 2));
  };
  /**
   * Mend one step inside the budgets; and only where that cannot be done,
   * with the bed's stretched allowance (BED_STRETCH). The stretch is a last
   * resort: a step the budgets can mend is mended exactly as it always was,
   * so the stretch changes no ground but under a step that would otherwise
   * be left climbing (ho-08.3 review, finding F1: applied to every cut, it
   * deepened beds on the real catalog that had fallen well enough before).
   * @param {River} r @param {number} s @returns {boolean}
   */
  const mendStep = (r, s) => {
    if (mend(r, s)) return true;
    if (!bed.stretch) return false;
    stretched = true;
    const done = mend(r, s);
    stretched = false;
    return done;
  };
  /** @type {{ id: string, a: number, b: number }[]} */
  let left = [];
  for (let round = 0; round < 64; round++) {
    let changed = false;
    left = [];
    for (const r of rivers) {
      if (r.cells.length < 2) {
        r.pts = bed.points(r);
        continue;
      }
      for (;;) {
        r.pts = bed.points(r);
        const stuck = holdLine(hf, r.pts, bed.tol);
        let mended = false;
        // From the mouth up, so a corner joining the route moves no step still to mend.
        for (let n = stuck.length - 1; n >= 0; n--) if (mendStep(r, stuck[n])) mended = true;
        if (!mended) {
          for (const at of stuck) left.push({ id: r.id, a: r.cells[at], b: r.cells[at + 1] });
          break;
        }
        changed = true;
      }
    }
    if (!changed) break;
  }
  return left;
}

/**
 * Compute the inland water for a datumed heightfield and deform the field to
 * agree with it. Mutates and returns `hf`.
 *
 * The lake site: among the candidates in the ring under the anchor, the one
 * the most rivers reach inside the notch budget wins; ties go to the lowest
 * ground (candidates arrive lowest-first). `input.site` fixes the site
 * instead — the Cartographer passes the reference field's site when a filter
 * is active, so a filter never moves the lake.
 * @param {Heightfield} hf
 * @param {WaterInput} input
 * @param {WaterOpts} [opts]
 * @returns {{ heightfield: Heightfield, water: Water }}
 */
export function computeWater(hf, input, opts = {}) {
  // An outlet found only by stepping corner to corner is kept only if its
  // drawn line falls. Where the finished line still climbs somewhere that
  // could not be mended inside the budgets, the ground is put back and the
  // water built again with the outlet held to the grid — which leaves that
  // lake undrained, honestly, with the budget it lacks recorded.
  const before = Float64Array.from(hf.field);
  const first = buildWater(hf, input, opts, true);
  if (!first.corner || !(first.water.climbs ?? []).some((c) => c.id === 'lake-outlet')) {
    return { heightfield: first.heightfield, water: first.water };
  }
  hf.field.set(before);
  const second = buildWater(hf, input, opts, false);
  return { heightfield: second.heightfield, water: second.water };
}

/**
 * computeWater's work, with the corner-to-corner outlet search on or off.
 * @param {Heightfield} hf @param {WaterInput} input @param {WaterOpts} opts
 * @param {boolean} cornerOutlet
 * @returns {{ heightfield: Heightfield, water: Water, corner: boolean }}
 */
function buildWater(hf, input, opts, cornerOutlet) {
  /** @type {typeof WATER_DEFAULTS} */
  const o = { ...WATER_DEFAULTS };
  for (const key of /** @type {(keyof typeof WATER_DEFAULTS)[]} */ (Object.keys(WATER_DEFAULTS))) {
    const v = opts[key];
    if (typeof v === 'number' && Number.isFinite(v)) o[key] = v;
  }
  if (o.rivers <= 0 || hf.max <= 0) return { heightfield: hf, water: noWater(), corner: false };
  // A basin may need to be wider to hold the lake it is asked for: a lake of
  // the target area has a radius of sqrt(area / pi), and the basin's sigma
  // must be about that for the water to fit below the rim. But a wider basin
  // of the same depth is a gentler one, and on a slope it can hold LESS. So
  // both widths are tried — the dialed radius and the widened one — and the
  // one that gives the larger lake is kept.
  const radii = [o.basinRadius];
  const widened = Math.min(90, 0.9 * Math.sqrt(o.lakeArea / Math.PI));
  if (o.lakeArea > 0 && widened > o.basinRadius + 1) radii.push(widened);

  const { cols, rows, cell } = hf;
  const cellOf = (/** @type {Point} */ p) =>
    Math.max(0, Math.min(rows - 1, Math.round(p.y / cell))) * cols +
    Math.max(0, Math.min(cols - 1, Math.round(p.x / cell)));
  // A held lake (ho-08.7): the reference basin is carved where it was, and the
  // reference ground laid round the reference water, before anything else
  // reads the ground — so the sea, the rivers and the towns all meet the
  // shoreline the unfiltered map has.
  const held = input.lake && o.basinDepth > 0 ? input.lake : null;
  /** @type {Uint8Array | null} */
  let collar = null;
  if (held) collar = layHeldLake(hf, held);
  const sea = seaCells(hf.field, cols, rows, COAST_FRACTION * hf.max);
  // The held lake and its exact collar are never sea: where a filter sank the
  // ground beyond the collar to the coast level, the shelf the hydrology counts
  // as sea would otherwise reach in over the collar's own low ground.
  if (collar) for (let k = 0; k < sea.length; k++) if (collar[k]) sea[k] = 0;
  // Where the land runs off the sheet, the sheet's edge is where a river
  // leaves the map: every boundary cell is a mouth. (Without this a river
  // reaching the edge on land would crawl along the frame to find the sea.)
  for (let i = 0; i < cols; i++) sea[i] = sea[(rows - 1) * cols + i] = SEA;
  for (let j = 0; j < rows; j++) sea[j * cols] = sea[j * cols + cols - 1] = SEA;
  const summits = input.peaks.map(cellOf);
  // Each river starts on its own flank of the mountain: an azimuth seeded
  // from the arguing essay's id, a fraction of the massif radius off the
  // summit. A spring that would land in the sea falls back to the summit.
  const springCells = input.springs.map((s) => {
    const a = (hashSeed(s.id, input.seed) / 4294967296) * 2 * Math.PI;
    const r = o.springOffset * s.radius;
    const k = cellOf({ x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r });
    return sea[k] ? cellOf(s) : k;
  });

  // Choose the lake site (or take the fixed one) and the basin width, then
  // run the stage for real.
  const original = Float64Array.from(hf.field);
  /** @type {Point | null} */
  let site = held ? held.site : null;
  if (o.basinDepth > 0 && input.anchor && !held) {
    let bestCells = -1;
    let bestRadius = o.basinRadius;
    for (const radius of radii) {
      o.basinRadius = radius;
      const candidates = input.site
        ? [input.site]
        : lakeCandidates(hf, sea, input.anchor, input.peaks, {
            ringMin: o.lakeRingMin,
            ringMax: o.lakeRingMax,
            sigma: o.basinRadius,
            limit: 8,
            minHeight: BASIN_FLOOR * hf.max + o.basinDepth * input.refMax,
          });
      let bestScore = -1;
      /** @type {Point | null} */
      let pick = null;
      let pickCells = 0;
      for (const c of candidates) {
        const trial = stage(hf, c, input, o, sea, summits, springCells);
        hf.field.set(original);
        if (!trial) continue;
        const score = trial.traces.filter((t) => t.end === 'lake').length;
        if (score > bestScore) {
          bestScore = score;
          pick = c;
          pickCells = /** @type {WaterBody} */ (trial.lake).cells;
        }
      }
      if (pick && pickCells > bestCells) {
        bestCells = pickCells;
        bestRadius = radius;
        site = pick;
      }
    }
    o.basinRadius = bestRadius;
  }
  const staged = /** @type {NonNullable<ReturnType<typeof stage>>} */ (
    stage(hf, site, input, o, sea, summits, springCells, o.lakeOutlet > 0, cornerOutlet)
  );
  const { lake, sink, traces } = staged;
  const outletIdx = staged.outlet ? traces.length - 1 : -1;
  applyNotches(hf, traces, sink, o.notchWidth);

  // Mountain lakes: a river that ended in a hollow runs on downhill to the
  // hollow's low point and pools there.
  const F = hf.field;
  /** @type {WaterBody[]} */
  const tarns = [];
  /** @type {River[]} */
  const rivers = traces.map((t, idx) => {
    const cells = [...t.cells];
    /** @type {'lake' | 'tarn' | 'sea' | 'outlet'} */
    let mouth = t.end === 'hollow' ? 'tarn' : t.end;
    if (t.end === 'hollow') {
      cells.push(...descend(F, cols, rows, cells[cells.length - 1], sink));
      const last = cells[cells.length - 1];
      if (sink[last]) mouth = sink[last] === LAKE ? 'lake' : sink[last] === OUTLET ? 'outlet' : 'sea';
      else if (!tarns.some((b) => b.mask[last])) {
        const spill = flood(F, cols, rows, sink).filled[last];
        tarns.push(fillHollow(hf, 'tarn', last, spill, o.tarnFill, sink, summits, o.tarnArea));
      }
    }
    if (idx === outletIdx) return { kind: /** @type {'outlet'} */ ('outlet'), id: 'lake-outlet', peakId: '', cells, pts: [], mouth };
    const s = input.springs[idx];
    return { kind: /** @type {'river'} */ ('river'), id: s.id, peakId: s.peakId, cells, pts: [], mouth };
  });
  // A river stops where it meets its own mouth's water.
  for (const r of rivers) {
    if (r.mouth === 'tarn') {
      const body = /** @type {WaterBody} */ (tarns.find((b) => b.mask[r.cells[r.cells.length - 1]]));
      const first = r.cells.findIndex((c) => body.mask[c]);
      r.cells = r.cells.slice(0, first + 1);
    }
  }

  const ponds = o.ponds >= 1 ? fillPonds(hf, sink, [...(lake ? [lake] : []), ...tarns], summits, o, input.refMax) : [];
  const bodies = [...(lake ? [lake] : []), ...tarns, ...ponds];

  // The ground is finished but for the rivers' beds. Lay each river's drawn
  // line on it — held to its route where a cut corner would climb, the ground
  // under a diagonal step cut where the route itself would — so the line that
  // ships falls along its whole length (half the proof's tolerance, for a
  // margin). bedRivers has the rule and its limits.
  const coast = COAST_FRACTION * hf.max;
  /** A river's route as field points. @param {River} r @returns {RoutePoint[]} */
  const points = (r) => {
    /** @type {RoutePoint[]} */
    const pts = r.cells.map((c) => ({ x: (c % cols) * cell, y: Math.floor(c / cols) * cell }));
    // A river that reaches the sea is drawn to the coastline, not to the
    // centre of the first sea cell beyond it: slide the last point back to
    // where the ground crosses the coast level.
    const n = r.cells.length;
    if (r.mouth === 'sea' && n >= 2) {
      const ha = F[r.cells[n - 2]];
      const hb = F[r.cells[n - 1]];
      if (ha > coast && hb < coast) {
        const t = (ha - coast) / (ha - hb);
        const a = pts[n - 2];
        const b = pts[n - 1];
        pts[n - 1] = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
    }
    return pts;
  };
  // (As a last resort a bed's corner may run a little past the notch budget — BED_STRETCH.)
  // What a river's bed may cut: measured from the ground as the basin left
  // it, the notch budget beside the route (a corner is one sample from it,
  // inside the notch's width or not at all) and the rim's allowance within a
  // notch's width of the rim. Water and summits are never cut.
  const fixed = Uint8Array.from(sink);
  const standing = new Float64Array(cols * rows).fill(NaN);
  bodies.forEach((b, n) => {
    for (let k = 0; k < fixed.length; k++) {
      if (!b.mask[k]) continue;
      if (!fixed[k]) fixed[k] = Math.min(254, 4 + n);
      standing[k] = b.level;
    }
  });
  for (const k of summits) if (!fixed[k]) fixed[k] = 255;
  const uncut = Float64Array.from(original);
  if (site && !held) carveBasin({ ...hf, field: uncut }, site, o.basinDepth * input.refMax, o.basinRadius, sea, BASIN_FLOOR * hf.max);
  const beside = cell < o.notchWidth ? o.notchBudget * input.refMax : 0;
  const nearRim = new Uint8Array(cols * rows);
  const reach = Math.max(0, Math.floor(o.notchWidth / cell));
  for (const k of staged.rim) {
    const i = k % cols;
    const j = (k - i) / cols;
    for (let dj = -reach; dj <= reach; dj++) {
      for (let di = -reach; di <= reach; di++) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= cols || jj >= rows || Math.hypot(di, dj) * cell >= o.notchWidth) continue;
        nearRim[jj * cols + ii] = 1;
      }
    }
  }
  const climbs = bedRivers(hf, rivers, {
    fixed,
    water: standing,
    floor: (k) => uncut[k] - beside - (nearRim[k] ? staged.outletCut : 0),
    stretch: (k) => uncut[k] - beside * BED_STRETCH - (nearRim[k] ? staged.outletCut : 0),
    points,
    tol: 0.5 * FALL_TOLERANCE * input.refMax,
  });

  return {
    heightfield: hf,
    water: {
      bodies,
      rivers,
      climbs,
      site: site ?? input.site ?? null,
      outletCut: staged.outletCut,
      basinRadius: held ? held.basinRadius : site ? o.basinRadius : 0,
      basinDepth: held ? held.depth : site ? o.basinDepth * input.refMax : 0,
      outletBlock: staged.outletBlock,
      spillCut: staged.spillCut,
    },
    corner: staged.corner,
  };
}

/**
 * Ponds: the natural hollows of the finished ground that no river reaches,
 * filled whether or not anything flows into them. Every island has its own
 * scatter of them, so this is where one seed's water differs from another's.
 * The hollows are found by flooding from all the water already placed; the
 * deepest `ponds` of them that are at least `pondDepth` deep each take a
 * pond, sized like any other body (target area, level cap, dry summits).
 * Mutates `hf`.
 * @param {Heightfield} hf @param {Uint8Array} sink the sea, the lake and the outlet
 * @param {WaterBody[]} placed the lake and mountain lakes already standing
 * @param {number[]} summits @param {typeof WATER_DEFAULTS} o @param {number} unit refMax
 * @returns {WaterBody[]}
 */
function fillPonds(hf, sink, placed, summits, o, unit) {
  const { field: F, cols, rows } = hf;
  const taken = Uint8Array.from(sink);
  for (const b of placed) for (let k = 0; k < taken.length; k++) if (b.mask[k]) taken[k] = LAKE;
  const { filled } = flood(F, cols, rows, taken);
  const seen = new Uint8Array(cols * rows);
  /** @type {{ bottom: number, spill: number, depth: number }[]} */
  const hollows = [];
  for (let start = 0; start < F.length; start++) {
    if (seen[start] || filled[start] - F[start] <= 1e-9) continue;
    let bottom = start;
    const queue = [start];
    seen[start] = 1;
    while (queue.length > 0) {
      const k = /** @type {number} */ (queue.pop());
      if (F[k] < F[bottom]) bottom = k;
      const i = k % cols;
      const j = (k - i) / cols;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = j + dj;
        if (jj < 0 || jj >= rows) continue;
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          if (ii < 0 || ii >= cols) continue;
          const m = jj * cols + ii;
          if (seen[m] || filled[m] - F[m] <= 1e-9) continue;
          seen[m] = 1;
          queue.push(m);
        }
      }
    }
    const depth = filled[bottom] - F[bottom];
    if (depth >= o.pondDepth * unit) hollows.push({ bottom, spill: filled[bottom], depth });
  }
  hollows.sort((a, b) => b.depth - a.depth || a.bottom - b.bottom);
  /** @type {WaterBody[]} */
  const ponds = [];
  for (const h of hollows) {
    if (ponds.length >= Math.floor(o.ponds)) break;
    const pond = fillHollow(hf, 'pond', h.bottom, h.spill, o.pondFill, taken, summits, o.pondArea);
    if (pond.outline.length > 0) ponds.push(pond); // a hollow too small to draw is no pond
  }
  return ponds;
}

/**
 * Is a field point in standing water (a lake or a mountain lake)? A bare low
 * point where a river ends without pooling holds no water and wets nothing.
 * @param {Water} water @param {Heightfield} hf @param {number} x @param {number} y
 * @returns {boolean}
 */
export function isWet(water, hf, x, y) {
  if (water.bodies.length === 0) return false;
  const { cols, rows, cell } = hf;
  const i = Math.max(0, Math.min(cols - 1, Math.round(x / cell)));
  const j = Math.max(0, Math.min(rows - 1, Math.round(y / cell)));
  return water.bodies.some((b) => b.outline.length > 0 && b.mask[j * cols + i] === 1);
}

/**
 * Bilinear sample of the field at a point (clamped to the grid).
 * @param {Heightfield} hf @param {number} x @param {number} y @returns {number}
 */
function sample(hf, x, y) {
  const { field, cols, rows, cell } = hf;
  const gx = Math.max(0, Math.min(cols - 1, x / cell));
  const gy = Math.max(0, Math.min(rows - 1, y / cell));
  const i0 = Math.floor(gx);
  const j0 = Math.floor(gy);
  const i1 = Math.min(cols - 1, i0 + 1);
  const j1 = Math.min(rows - 1, j0 + 1);
  const fx = gx - i0;
  const fy = gy - j0;
  return (
    (field[j0 * cols + i0] * (1 - fx) + field[j0 * cols + i1] * fx) * (1 - fy) +
    (field[j1 * cols + i0] * (1 - fx) + field[j1 * cols + i1] * fx) * fy
  );
}

/**
 * Move a point out of the water — a lake, a mountain lake, or the sea — to
 * the nearest dry land, found on rings of growing radius around it. Dry land
 * stands above `floor` (isAbove) and outside every standing body. A point
 * already on such land is returned unchanged (the same object); so is a point
 * for which no dry land turns up within the search.
 * @param {Point} pt @param {Water} water @param {Heightfield} hf
 * @param {number} [floor] elevation dry land must exceed (the drawn coast)
 * @returns {Point}
 */
export function nudgeDry(pt, water, hf, floor = 0) {
  if (!isWet(water, hf, pt.x, pt.y) && isAbove(hf, pt.x, pt.y, floor)) return pt;
  const { cell } = hf;
  for (let r = cell; r <= 240; r += cell) {
    const steps = Math.max(8, Math.round((2 * Math.PI * r) / cell));
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * 2 * Math.PI;
      const x = pt.x + Math.cos(a) * r;
      const y = pt.y + Math.sin(a) * r;
      if (x < 0 || y < 0 || x > hf.width || y > hf.height) continue;
      if (isAbove(hf, x, y, floor) && !isWet(water, hf, x, y)) return { x, y };
    }
  }
  return pt;
}

/**
 * Is a field point above an elevation — by the smooth ground under it AND by
 * the grid sample nearest it? The plate paints the sea cell by cell and draws
 * the coast along the smooth ground's contour, so ground counts as ashore only
 * where both say so (joint review, finding F1).
 * @param {Heightfield} hf @param {number} x @param {number} y @param {number} floor
 * @returns {boolean}
 */
export function isAbove(hf, x, y, floor) {
  const { field, cols, rows, cell } = hf;
  const i = Math.max(0, Math.min(cols - 1, Math.round(x / cell)));
  const j = Math.max(0, Math.min(rows - 1, Math.round(y / cell)));
  return field[j * cols + i] > floor && sample(hf, x, y) > floor;
}

/**
 * Is a field point within `pad` px of drawn standing water (a lake, a
 * mountain lake, a pond)? Stricter than isWet, which asks only about the one
 * grid sample nearest the point: the plate paints a body's cells as squares
 * and fills the land's contour at the water level, which runs through the
 * grid squares beside those cells, then strokes it. So a point is near water
 * when any grid sample of the squares it lies in — widened by `pad` — is in a
 * drawn body (joint review, finding F2).
 * @param {Water} water @param {Heightfield} hf @param {number} x @param {number} y
 * @param {number} [pad] px — half the shoreline's stroke
 * @returns {boolean}
 */
export function nearStandingWater(water, hf, x, y, pad = 0) {
  if (water.bodies.length === 0) return false;
  const { cols, rows, cell } = hf;
  // Clamped at both ends: a point off the sheet is judged by the sheet's edge.
  const i0 = Math.max(0, Math.min(cols - 1, Math.floor((x - pad) / cell)));
  const i1 = Math.max(0, Math.min(cols - 1, Math.ceil((x + pad) / cell)));
  const j0 = Math.max(0, Math.min(rows - 1, Math.floor((y - pad) / cell)));
  const j1 = Math.max(0, Math.min(rows - 1, Math.ceil((y + pad) / cell)));
  for (const b of water.bodies) {
    if (b.outline.length === 0) continue;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) if (b.mask[j * cols + i] === 1) return true;
    }
  }
  return false;
}

/**
 * Is the ground around a field point above an elevation — every grid sample
 * of the squares the point lies in, widened by `pad`? Stricter than isAbove:
 * no part of the painted sea and no stretch of the coast's contour can come
 * within `pad` of a point that passes (joint review, finding F2).
 * @param {Heightfield} hf @param {number} x @param {number} y @param {number} floor
 * @param {number} [pad] px
 * @returns {boolean}
 */
export function standsAbove(hf, x, y, floor, pad = 0) {
  const { field, cols, rows, cell } = hf;
  // Clamped at both ends: a point off the sheet is judged by the sheet's edge.
  const i0 = Math.max(0, Math.min(cols - 1, Math.floor((x - pad) / cell)));
  const i1 = Math.max(0, Math.min(cols - 1, Math.ceil((x + pad) / cell)));
  const j0 = Math.max(0, Math.min(rows - 1, Math.floor((y - pad) / cell)));
  const j1 = Math.max(0, Math.min(rows - 1, Math.ceil((y + pad) / cell)));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) if (!(field[j * cols + i] > floor)) return false;
  }
  return true;
}
