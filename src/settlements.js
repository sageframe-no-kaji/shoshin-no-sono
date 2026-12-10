/**
 * Settlements — the Cartographer's town stage (ho-07). Pure geometry: grow a
 * settlement in the abstract (the frozen session-2 morphology), seat it from
 * the peaks it documents (blended barycenter), size it from its documents
 * weight, then warp it to the heightfield it lands on (place-then-deform). No
 * DOM, no SVG styling, no Indexer, no URL — the register render lives in
 * settlement-map.js, the orchestration in cartographer.js.
 *
 * The growth is the territory spike's `settle()` recreated faithfully and
 * tested — the register was blessed against that algorithm, so the morphology
 * (loose hamlet → walked village → corridored town → cathedral-close city) is
 * reproduced, not reinvented. The seat, size band, and deform are ho-07's
 * additions: the spike placed towns as a flat translated layer; here they sit
 * on the terrain. Recorded in ho-process/hos/ho-07-town-placement.md.
 */

import { mulberry32 } from './field.js';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const GOLD = 2.399963229; // golden angle — the spike's loose-scatter pitch
const DESCENT_STEPS = 8; // fall-line substeps the seat walks downhill (Decision 2)
const CONTOUR_FOLLOW_CAP = 60; // px clamp on the per-block contour drape (keeps a town coherent)
const RELAX_ITERS = 14; // overlap-relaxation passes after the deform (dense closes need more)

/** @typedef {import('./field.js').Heightfield} Heightfield */
/** @typedef {{ x: number, y: number }} Point */

/**
 * A settlement block (one building) in settlement-local coordinates,
 * origin-centered. `a` is rotation in degrees; `terra` marks the terracotta
 * landmark a city carries. `open` (ho-08.2) draws the block in outline
 * instead of solid — a collected essay's town, or the capital's landmark for
 * a city it publishes.
 * @typedef {{ x: number, y: number, w: number, h: number, a: number, terra?: boolean, open?: boolean }} Block
 */

/**
 * The frozen session-2 grammar (design/visual-register.html §2). These are
 * register dials reproduced from the blessed spike, not ho-07 tuners.
 * `rows` (ho-08.45) is the spike's own count of flanking rows down each long
 * side of a city's cathedral; the town dial `cityRows` thins it.
 */
export const SETTLEMENT_GRAMMAR = { unit: 8.5, pack: 0.24, curve: 24, corridors: 5, ravel: 7, rows: 2 };

/**
 * ho-07 placement/size/deform tuners (Decision 7). Defaults are the by-feel
 * landing recorded in Reflect; every value is dialable on the debug page.
 */
export const TOWN_DEFAULTS = {
  anchorBias: 4, // strength^p in the barycenter — pulls hard toward the strength-3 anchor
  strengthFull: 3, // documents-strength sum at which a town fully seats at its barycenter
  secondaryStrength: 0.5, // synthetic strength of a fallback (argues_for) anchor — a light lean, not a seat
  footOffset: 20, // total px descended down the fall line off the summit toward the foot
  elongK: 4, // along-contour stretch per unit slope
  elongCap: 3.0, // max elongation factor
  contourFollow: 0.6, // 0–1: how strongly each block drapes onto the seat's contour band
  density: 1.4, // base within-band count multiplier (>1 = more buildings — "populated enough")
  extentScale: 0.3, // added density per unit weight (within-band count grows with weight)
  thresholds: [0.7, 1.5, 1.7], // weight → hamlet / village / town / city band edges
  // ho-08.2 — the capital and the towns. LANDED BY FEEL 2026-12-04 (practitioner).
  boroughGap: 30, // px: seats closer than this merge into one town of boroughs (0 = never merge)
  boroughLane: 0.5, // px: the empty lane cleared between two boroughs (0 = none)
  boroughWeight: 1.7, // 0 = boroughs share a town equally; higher = a heavier writing holds more of it
  townSpacing: 1.85, // × the sum of two towns' sizes they are kept apart by (0 = towns may overlap)
  townShift: 110, // px: the farthest a town is moved from its seat to clear a neighbour
  besideDist: 82, // px from the capital to a town seated beside it (Medium, a venue-less hamlet)
  shoreStandoff: 10, // px the capital stands back from the lake's edge
  riverSeat: 0.5, // 0–1 along its river (spring → mouth) where an arguing essay's town sits
  riverBank: 9, // px the river town stands off the channel
  // ho-08.4 — the summit cloister, landed by eye on 2026-12-09.
  monasterySize: 9, // the cloister's half-width in px, on the summit (0 = no monastery)
  // ho-08.45 — towns off the summits. LANDED BY EYE 2026-12-10 (practitioner).
  summitClear: 15, // px every building's drawn reach (with its clearing) keeps from every summit (0 = no rule)
  townCeiling: 0.6, // highest a settlement's seat stands, × its own mountain's summit height above the coast (1 = no ceiling)
  summitShift: 60, // px: the farthest a settlement is moved off a summit or down its mountain
  cityRows: 1, // flanking rows down each long side of a city's cathedral (2 = the spike's close)
};

/* ---------------- growth primitives (ported from the spike) ---------------- */

/** Corner points of an oriented block. @param {Block} b @returns {Point[]} */
function corn(b) {
  const a = (b.a || 0) * D2R;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const hw = b.w / 2;
  const hh = b.h / 2;
  /** @type {[number, number][]} */
  const o = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return o.map(([ox, oy]) => ({ x: b.x + ox * ca - oy * sa, y: b.y + ox * sa + oy * ca }));
}

/** Separating-axis overlap test between two corner sets. @param {Point[]} A @param {Point[]} B */
function sat(A, B) {
  const P = [A, B];
  for (let s = 0; s < 2; s++) {
    const pl = P[s];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const nx = -(pl[j].y - pl[i].y);
      const ny = pl[j].x - pl[i].x;
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (let k = 0; k < 4; k++) {
        const p = A[k].x * nx + A[k].y * ny;
        if (p < a0) a0 = p;
        if (p > a1) a1 = p;
      }
      for (let k = 0; k < 4; k++) {
        const p = B[k].x * nx + B[k].y * ny;
        if (p < b0) b0 = p;
        if (p > b1) b1 = p;
      }
      if (a1 < b0 || b1 < a0) return false;
    }
  }
  return true;
}

/** Shrink a block by `n` on each side (the party-wall inset). @param {Block} b @param {number} n @returns {Block} */
function shr(b, n) {
  return { x: b.x, y: b.y, a: b.a, w: Math.max(0.2, b.w - 2 * n), h: Math.max(0.2, b.h - 2 * n) };
}

/** Does candidate `c` fit among placed blocks `pl` with inset `n`? @param {Block} c @param {Block[]} pl @param {number} n */
function fits(c, pl, n) {
  const cc = corn(shr(c, n));
  for (const b of pl) if (sat(cc, corn(shr(b, n)))) return false;
  return true;
}

/**
 * A curving street walk from a start radius/heading: turns toward the centre by
 * `pull`, jitters by `mt`, advancing `len` total. Returns the corridor polyline.
 * @returns {Point[]}
 */
function walk(/** @type {number} */ unit, /** @type {number} */ r0, /** @type {number} */ h0, /** @type {number} */ len, /** @type {number} */ mt, /** @type {number} */ pull, /** @type {number} */ seed) {
  const rnd = mulberry32(seed);
  let x = Math.cos(h0) * r0;
  let y = Math.sin(h0) * r0;
  let h = h0;
  const n = Math.max(5, Math.round(len / (unit * 0.7)));
  const dl = len / n;
  const k = dl / unit;
  const p = [{ x, y }];
  for (let i = 0; i < n; i++) {
    const tg = Math.atan2(y, x);
    const df = Math.atan2(Math.sin(tg - h), Math.cos(tg - h));
    h += (pull * df + (rnd() - 0.5) * 2 * mt) * k;
    x += Math.cos(h) * dl;
    y += Math.sin(h) * dl;
    p.push({ x, y });
  }
  return p;
}

/** Resample a polyline to even spacing `ds`, carrying the local tangent. */
function resamp(/** @type {Point[]} */ pts, /** @type {number} */ ds) {
  /** @type {Array<{ x: number, y: number, tx: number, ty: number }>} */
  const o = [];
  let car = 0;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1].x;
    const ay = pts[i - 1].y;
    const dx = pts[i].x - ax;
    const dy = pts[i].y - ay;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    const ux = dx / d;
    const uy = dy / d;
    let di = car;
    while (di < d) {
      o.push({ x: ax + ux * di, y: ay + uy * di, tx: ux, ty: uy });
      di += ds;
    }
    car = di - d;
  }
  return o;
}

/**
 * Line buildings down both sides of a corridor — blocks rotated to the local
 * tangent, offset to the street half-width, so the street reads as the void
 * between two walls (no road stroke).
 * @param {Point[]} poly
 * @param {{ unit: number, streetHalf: number, gap: number, inset: number }} P
 * @param {Block[]} pl
 * @param {() => number} rnd
 */
function line(poly, P, pl, rnd) {
  const ds = Math.max(0.5, P.unit * 0.2);
  const S = resamp(poly, ds);
  if (S.length < 2) return;
  const L = (S.length - 1) * ds;
  if (L <= 0) return;
  const np = Math.max(1, Math.round(L / (P.unit * 1.12)));
  const sp = L / np;
  for (let j = 0; j < np; j++) {
    const pl2 = (j + 0.5) * sp;
    const idx = Math.min(S.length - 1, Math.round(pl2 / ds));
    const s = S[idx];
    const ang = Math.atan2(s.ty, s.tx) * R2D;
    const nx = -s.ty;
    const ny = s.tx;
    for (let sd = -1; sd <= 1; sd += 2) {
      const w = (sp - P.gap) * (0.92 + rnd() * 0.14);
      const h = P.unit * (0.8 + rnd() * 0.5);
      const of = P.streetHalf + h / 2;
      const c = { x: s.x + nx * of * sd, y: s.y + ny * of * sd, w, h, a: ang + (rnd() - 0.5) * 5 };
      if (fits(c, pl, P.inset)) pl.push(c);
    }
  }
}

/** Scatter `ct` loose blocks on a golden-angle spiral (hamlet fabric). @param {Block[]} pl */
function loose(/** @type {number} */ ct, /** @type {number} */ unit, pl, /** @type {number} */ seed) {
  const rnd = mulberry32(seed * 131 + 5);
  const rot = rnd() * 6.28;
  const pit = unit * 1.15;
  let g = 0;
  let tr = 0;
  while (g < ct && tr < ct * 10) {
    tr++;
    const rr = pit * Math.sqrt(g + 0.3);
    const th = g * GOLD + rot + (rnd() - 0.5) * 0.6;
    const c = {
      x: Math.cos(th) * rr + (rnd() - 0.5) * pit * 0.3,
      y: Math.sin(th) * rr + (rnd() - 0.5) * pit * 0.3,
      w: unit * (1 + rnd() * 0.5),
      h: unit * (0.85 + rnd() * 0.4),
      a: (rnd() - 0.5) * 30,
    };
    if (fits(c, pl, unit * 0.06)) {
      pl.push(c);
      g++;
    }
  }
}

/**
 * Push overlapping blocks apart along their centre-to-centre axis, a few
 * iterations. Growth places blocks non-overlapping, but the deform (Decision 4)
 * moves them independently and can collapse neighbours together — this relaxes
 * the result back to abutting-not-overlapping. The terracotta landmark stays
 * fixed; the fabric moves around it. @param {Block[]} blocks @param {number} inset @param {number} step @param {number} iters
 */
function relaxBlocks(blocks, inset, step, iters) {
  // Each block's inset rectangle lies inside a circle of this radius about its
  // centre; two whose circles do not meet cannot overlap, and the exact test is
  // skipped for them (ho-08.45: the summit search warps many more settlements).
  const radius = blocks.map((b) => Math.hypot(Math.max(0.2, b.w - 2 * inset), Math.max(0.2, b.h - 2 * inset)) / 2);
  for (let it = 0; it < iters; it++) {
    let moved = false;
    for (let i = 0; i < blocks.length; i++) {
      for (let j = i + 1; j < blocks.length; j++) {
        const bi = blocks[i];
        const bj = blocks[j];
        const near = radius[i] + radius[j];
        if ((bj.x - bi.x) ** 2 + (bj.y - bi.y) ** 2 > near * near * (1 + 1e-9) + 1e-9) continue;
        if (!sat(corn(shr(bi, inset)), corn(shr(bj, inset)))) continue;
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const d = Math.hypot(dx, dy) || 1e-3;
        const ux = dx / d;
        const uy = dy / d;
        const h = step / 2;
        // a fixed landmark absorbs the whole push; otherwise split it
        if (bi.terra) {
          bj.x += ux * step;
          bj.y += uy * step;
        } else if (bj.terra) {
          bi.x -= ux * step;
          bi.y -= uy * step;
        } else {
          bi.x -= ux * h;
          bi.y -= uy * h;
          bj.x += ux * h;
          bj.y += uy * h;
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
  return blocks;
}

/** Fringe `n` blocks beyond radius `Rmax` — the raveling edge. @param {Block[]} pl @param {() => number} rnd */
function ravel(pl, /** @type {number} */ Rmax, /** @type {number} */ n, /** @type {number} */ unit, rnd) {
  let g = 0;
  let tr = 0;
  while (g < n && tr < n * 12) {
    tr++;
    const an = rnd() * 6.28;
    const r = Rmax * (1.02 + rnd() * 0.28);
    const c = {
      x: Math.cos(an) * r,
      y: Math.sin(an) * r,
      w: unit * (0.9 + rnd() * 0.5),
      h: unit * (0.8 + rnd() * 0.4),
      a: (rnd() - 0.5) * 40,
    };
    if (fits(c, pl, unit * 0.06)) {
      pl.push(c);
      g++;
    }
  }
}

/**
 * @typedef {Object} Settlement
 * @property {Block[]} blocks the placed buildings, settlement-local
 * @property {number} extent measured max corner radius (for the label offset)
 */

/**
 * Grow a settlement of the given size band in the abstract (origin-centered,
 * long axis along local +X). Level 0 hamlet → 1 village → 2 town → 3 cathedral
 * close. `density` scales the building count within the band ("populated enough"
 * — Decision 3); `seed` makes it reproducible. Faithful to the spike's settle().
 * @param {number} level 0–3
 * @param {number} seed
 * @param {{ grammar?: Partial<typeof SETTLEMENT_GRAMMAR>, density?: number }} [opts]
 * @returns {Settlement}
 */
export function growSettlement(level, seed, opts = {}) {
  const g = { ...SETTLEMENT_GRAMMAR, ...opts.grammar };
  const density = opts.density ?? 1;
  const rnd = mulberry32(seed * 101 + 7);
  const unit = g.unit;
  const gap = unit * (0.02 + (1 - g.pack) * 0.2);
  const inset = unit * 0.06;
  const mt = g.curve * D2R;
  const P0 = { unit, streetHalf: unit * 0.42, gap, inset };
  /** @type {Block[]} */
  let blocks = [];

  if (level <= 0) {
    loose(Math.max(2, Math.round((2 + (seed % 2)) * density)), unit, blocks, seed);
  } else if (level === 1) {
    const th = rnd() * 6.28;
    line(walk(unit, -unit * 1.4, th, unit * 4, mt, 0.5, (rnd() * 1e6) | 0), P0, blocks, rnd);
    ravel(blocks, unit * 2.4, Math.max(1, Math.round(g.ravel * 0.2 * density)), unit, rnd);
  } else if (level === 2) {
    const Rmax = unit * 3.4;
    const base = rnd() * 6.28;
    const nc = Math.min(3, Math.max(2, g.corridors - 2));
    for (let k = 0; k < nc; k++) {
      const t2 = base + k * (6.283 / nc) + (rnd() - 0.5) * 0.5;
      line(walk(unit, unit * 0.7, t2, Rmax, mt, 0.5, (rnd() * 1e6) | 0), P0, blocks, rnd);
    }
    ravel(blocks, Rmax, Math.max(1, Math.round(g.ravel * 0.35 * density)), unit, rnd);
  } else {
    // CITY = cathedral close: an elongated terracotta landmark with a long axis,
    // an enclosed forecourt (façade) at one short end and a small apse plaza
    // behind (split wall), parallel flanking rows down the long sides, organic
    // fabric beyond, the whole close rotated to a per-seed axis. Spike level 3.
    const A = rnd() * Math.PI * 2;
    const cw = unit * 3.4;
    const ch = unit * 1.4;
    const halfLen = cw / 2;
    const halfWid = ch / 2;
    const streetOff = halfWid + unit * 0.95;
    const Rx = unit * 5.6;
    const fx0 = halfLen + unit * 0.4;
    const fx1 = fx0 + unit * 2.4;
    const apX = -(halfLen + unit * 1.2);
    blocks.push({ x: 0, y: 0, w: cw, h: ch, a: 0, terra: true }); // the cathedral
    const rowLine = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ fa) => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const n = Math.max(1, Math.round(len / (unit * 1.05)));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const c = {
          x: x0 + dx * t,
          y: y0 + dy * t,
          w: unit * (0.9 + rnd() * 0.4),
          h: unit * (0.8 + rnd() * 0.4),
          a: fa + (rnd() - 0.5) * 4,
        };
        if (fits(c, blocks, inset)) blocks.push(c);
      }
    };
    for (let sd = -1; sd <= 1; sd += 2) {
      for (let row = 0; row < g.rows; row++) {
        const yy = sd * (streetOff + row * unit * 1.2);
        rowLine(apX, yy, fx1, yy, 0);
      }
    }
    rowLine(fx1 + unit * 0.6, -(streetOff + unit * 0.4), fx1 + unit * 0.6, streetOff + unit * 0.4, 90);
    rowLine(apX - unit * 0.4, -streetOff, apX - unit * 0.4, -unit * 0.8, 90);
    rowLine(apX - unit * 0.4, unit * 0.8, apX - unit * 0.4, streetOff, 90);
    const nc = 4;
    const base = rnd() * 6.28;
    for (let k2 = 0; k2 < nc; k2++) {
      const t3 = base + k2 * (6.283 / nc) + (rnd() - 0.5) * 0.5;
      line(
        walk(unit, Rx * 0.6, t3, Rx * 0.5, mt, 0.4, (rnd() * 1e6) | 0),
        { unit, streetHalf: unit * 0.44, gap, inset },
        blocks,
        rnd,
      );
    }
    ravel(blocks, Rx, Math.max(1, Math.round(g.ravel * density)), unit, rnd);
    // carve the two plazas: clear strays from the forecourt and the apse plaza
    blocks = blocks.filter((b) => {
      if (b.terra) return true;
      if (b.x >= fx0 && b.x <= fx1 && Math.abs(b.y) <= streetOff - unit * 0.15) return false;
      if (b.x <= -halfLen - unit * 0.2 && b.x >= apX && Math.abs(b.y) <= unit * 0.85) return false;
      return true;
    });
    // rotate the whole close to its per-seed axis
    const ca = Math.cos(A);
    const sa = Math.sin(A);
    const dg = A * R2D;
    blocks = blocks.map((b) => ({
      ...b,
      x: b.x * ca - b.y * sa,
      y: b.x * sa + b.y * ca,
      a: (b.a || 0) + dg,
    }));
  }

  return { blocks, extent: blocksExtent(blocks) };
}

/** Measured extent: the max corner radius over all blocks. @param {Block[]} blocks @returns {number} */
export function blocksExtent(blocks) {
  let maxR = 0;
  for (const b of blocks) for (const c of corn(b)) maxR = Math.max(maxR, Math.hypot(c.x, c.y));
  return maxR;
}

/**
 * A settlement under construction (ho-07.6 Decision 1): the houses built so far
 * at a reveal fraction 0→1, the terracotta cathedral landmark gated to the very
 * last increment so it is raised after every house. Houses come first in a
 * stable build order, landmarks last; the visible count is `round(fraction × n)`,
 * so the cathedral enters only when the count reaches the full set. At fraction 1
 * this is the whole settlement (cathedral on top) — the resting render routes
 * through here too, so the finished town and the last build frame are identical.
 * Pure; a town's final size band is fixed, so a city simply *passes through*
 * smaller silhouettes as its houses accumulate.
 * @param {Block[]} blocks
 * @param {number} fraction 0 (empty lot) → 1 (complete)
 * @returns {Block[]} the visible prefix, houses-then-landmark
 */
export function revealedBlocks(blocks, fraction) {
  const ordered = [...blocks.filter((b) => !b.terra), ...blocks.filter((b) => b.terra)];
  const f = Math.max(0, Math.min(1, fraction));
  return ordered.slice(0, Math.round(f * ordered.length));
}

/* ---------------- seat, size, deform (ho-07) ---------------- */

/**
 * @typedef {{ pos: Point, strength: number }} Anchor A peak this town documents,
 * with the edge strength (or a synthetic strength for a fallback anchor).
 */

/**
 * The town's seat: the strength-biased barycenter of the peaks it documents,
 * blended toward the field centroid by how anchored the town is (Decision 2).
 * Weakly-anchored towns drift central; well-anchored towns sit at their peak.
 * A town with no anchors sits at the centroid. `anchorBias` (p) raises strength
 * to a power so strength-3 targets dominate the direction; `strengthFull` is the
 * documents sum at which a town fully seats at its barycenter.
 * @param {Anchor[]} anchors
 * @param {Point} centroid the field centroid (mean peak position)
 * @param {{ anchorBias?: number, strengthFull?: number }} [opts]
 * @returns {Point}
 */
export function townSeat(anchors, centroid, opts = {}) {
  const p = opts.anchorBias ?? TOWN_DEFAULTS.anchorBias;
  const strengthFull = opts.strengthFull ?? TOWN_DEFAULTS.strengthFull;
  if (anchors.length === 0) return { x: centroid.x, y: centroid.y };
  let wsum = 0;
  let bx = 0;
  let by = 0;
  let ssum = 0;
  for (const a of anchors) {
    const s = Math.max(0, a.strength);
    const w = Math.pow(s, p);
    wsum += w;
    bx += a.pos.x * w;
    by += a.pos.y * w;
    ssum += s;
  }
  const bary = wsum > 0 ? { x: bx / wsum, y: by / wsum } : { x: centroid.x, y: centroid.y };
  const anchorWeight = Math.max(0, Math.min(1, ssum / strengthFull));
  return {
    x: centroid.x + (bary.x - centroid.x) * anchorWeight,
    y: centroid.y + (bary.y - centroid.y) * anchorWeight,
  };
}

/**
 * Bilinear sample of the heightfield at a world point (clamped to the grid).
 * @param {Heightfield} hf @param {number} x @param {number} y @returns {number}
 */
export function sampleField(hf, x, y) {
  const { field, cols, rows, cell } = hf;
  const gx = Math.max(0, Math.min(cols - 1, x / cell));
  const gy = Math.max(0, Math.min(rows - 1, y / cell));
  const i0 = Math.floor(gx);
  const j0 = Math.floor(gy);
  const i1 = Math.min(cols - 1, i0 + 1);
  const j1 = Math.min(rows - 1, j0 + 1);
  const fx = gx - i0;
  const fy = gy - j0;
  const a = field[j0 * cols + i0];
  const b = field[j0 * cols + i1];
  const c = field[j1 * cols + i0];
  const d = field[j1 * cols + i1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/**
 * Heightfield gradient at a world point (central differences over one cell).
 * Points uphill; its magnitude is the local slope.
 * @param {Heightfield} hf @param {number} x @param {number} y @returns {Point}
 */
export function gradient(hf, x, y) {
  const e = hf.cell;
  const dx = (sampleField(hf, x + e, y) - sampleField(hf, x - e, y)) / (2 * e);
  const dy = (sampleField(hf, x, y + e) - sampleField(hf, x, y - e)) / (2 * e);
  return { x: dx, y: dy };
}

/**
 * Walk a seat downhill off the summit toward the foot (Decision 2). A single
 * step can't clear a broad peak, so the seat descends the fall line in
 * `DESCENT_STEPS` substeps, re-sampling the gradient each step — it curves down
 * the terrain into low ground rather than stepping blindly. `footOffset` is the
 * total descent budget; raise it to push a town further into the valley. A flat
 * field leaves the seat put. Clamped to the field bounds. `floor` (ho-08's sea
 * level) stops the descent at the waterline — negative ground prohibits towns.
 * @param {Point} seat @param {Heightfield} hf @param {number} footOffset
 * @param {number} [floor] elevation the seat never descends below
 * @returns {Point}
 */
export function seatDownhill(seat, hf, footOffset, floor = -Infinity) {
  let x = seat.x;
  let y = seat.y;
  const step = footOffset / DESCENT_STEPS;
  for (let i = 0; i < DESCENT_STEPS; i++) {
    const g = gradient(hf, x, y);
    const m = Math.hypot(g.x, g.y);
    if (m < 1e-6) break; // reached a basin — nothing left to descend
    const nx = Math.max(0, Math.min(hf.width, x - (g.x / m) * step));
    const ny = Math.max(0, Math.min(hf.height, y - (g.y / m) * step));
    if (sampleField(hf, nx, ny) < floor) break; // the coast — settle here, not in the sea
    x = nx;
    y = ny;
  }
  return { x, y };
}

/**
 * The summit of the mountain each grid cell stands on (ho-08.45): from every
 * cell the steepest way up, neighbour to neighbour, to the top it ends on —
 * and since the field's noise can raise a small bump on a flank, that top is
 * read as the summit nearest it, whichever of the two stands higher. Returns
 * that summit's height for every cell, in the heightfield's units. Pure; one
 * pass over the grid.
 * @param {Heightfield} hf
 * @param {Point[]} summits the peaks' positions
 * @returns {Float64Array}
 */
export function mountainTops(hf, summits) {
  const { field, cols, rows, cell } = hf;
  const n = cols * rows;
  /** The neighbour each cell climbs to, or itself at a top. */
  const up = new Int32Array(n);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      let best = k;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          const jj = j + dj;
          if ((di === 0 && dj === 0) || ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
          const m = jj * cols + ii;
          if (field[m] > field[best]) best = m;
        }
      }
      up[k] = best;
    }
  }
  const top = new Float64Array(n).fill(NaN);
  /** @type {number[]} */
  const path = [];
  for (let k = 0; k < n; k++) {
    let c = k;
    while (Number.isNaN(top[c]) && up[c] !== c) {
      path.push(c);
      c = up[c];
    }
    if (Number.isNaN(top[c])) {
      // A top: the summit nearest it, or the top itself where it stands higher.
      const x = (c % cols) * cell;
      const y = Math.floor(c / cols) * cell;
      let h = field[c];
      let near = Infinity;
      let at = h;
      for (const s of summits) {
        const d = Math.hypot(s.x - x, s.y - y);
        if (d < near) {
          near = d;
          at = sampleField(hf, s.x, s.y);
        }
      }
      top[c] = Math.max(h, at);
    }
    for (const p of path) top[p] = top[c];
    path.length = 0;
  }
  return top;
}

/**
 * How high up its own mountain a point stands (ho-08.45): its height above
 * `base` (the drawn coast) as a fraction of its mountain's summit height
 * above the same line — 0 at the shore, 1 at the top.
 * @param {Heightfield} hf @param {Float64Array} tops from `mountainTops`
 * @param {Point} p @param {number} base
 * @returns {number}
 */
export function heightOnMountain(hf, tops, p, base) {
  const i = Math.max(0, Math.min(hf.cols - 1, Math.round(p.x / hf.cell)));
  const j = Math.max(0, Math.min(hf.rows - 1, Math.round(p.y / hf.cell)));
  const span = tops[j * hf.cols + i] - base;
  return span > 0 ? (sampleField(hf, p.x, p.y) - base) / span : 0;
}

/**
 * Size band from the settlement weight (Decision 3): the number of thresholds
 * the weight clears. 0 hamlet → 1 village → 2 town → 3 city.
 * @param {number} weight @param {number[]} [thresholds] @returns {number}
 */
export function sizeBand(weight, thresholds = TOWN_DEFAULTS.thresholds) {
  let level = 0;
  for (const t of thresholds) if (weight >= t) level++;
  return level;
}

/**
 * Place-then-deform (Decision 4): warp an abstract settlement to the slope it
 * lands on. Affine base — orient the growth axis along the local contour
 * (perpendicular to the gradient) and elongate along it by the slope — plus a
 * per-block drape onto the seat's contour band: each block slides downhill (or
 * up) toward the seat's elevation, so the footprint hugs the rings instead of
 * straddling them. `contourFollow` is 0–1 (0 = pure affine, 1 = each block
 * snapped to the seat's contour level), clamped so the town stays coherent.
 * Returns blocks still settlement-local (the render translates by the seat). A
 * flat field leaves the town unchanged.
 * @param {Block[]} blocks
 * @param {Heightfield} hf
 * @param {Point} seat
 * @param {{ elongK?: number, elongCap?: number, contourFollow?: number }} [opts]
 * @returns {Block[]}
 */
export function deform(blocks, hf, seat, opts = {}) {
  const elongK = opts.elongK ?? TOWN_DEFAULTS.elongK;
  const elongCap = opts.elongCap ?? TOWN_DEFAULTS.elongCap;
  const contourFollow = opts.contourFollow ?? TOWN_DEFAULTS.contourFollow;
  const g = gradient(hf, seat.x, seat.y);
  const gm = Math.hypot(g.x, g.y);
  // contour direction = perpendicular to the gradient (-g.y, g.x)
  const baseAngle = gm > 1e-6 ? Math.atan2(g.x, -g.y) : 0;
  const elong = Math.min(elongCap, 1 + elongK * gm);
  const ca = Math.cos(baseAngle);
  const sa = Math.sin(baseAngle);
  const seatElev = sampleField(hf, seat.x, seat.y);
  const warped = blocks.map((b) => {
    const sx = b.x * elong; // elongate along the local growth axis
    const sy = b.y;
    let rx = sx * ca - sy * sa; // then rotate that axis onto the contour
    let ry = sx * sa + sy * ca;
    if (contourFollow > 0) {
      const wg = gradient(hf, seat.x + rx, seat.y + ry);
      const wm = Math.hypot(wg.x, wg.y);
      if (wm > 1e-6) {
        // (block elevation − seat elevation) / slope ≈ px downhill to the seat's
        // contour; scale by strength and clamp so a steep block can't fly off.
        const elev = sampleField(hf, seat.x + rx, seat.y + ry);
        let d = ((elev - seatElev) / wm) * contourFollow;
        d = Math.max(-CONTOUR_FOLLOW_CAP, Math.min(CONTOUR_FOLLOW_CAP, d));
        rx -= (wg.x / wm) * d;
        ry -= (wg.y / wm) * d;
      }
    }
    return { ...b, x: rx, y: ry, a: (b.a || 0) + baseAngle * R2D };
  });
  // The drape moves blocks independently and can overlap them — relax apart.
  let minDim = Infinity;
  for (const b of warped) minDim = Math.min(minDim, b.w, b.h);
  if (!Number.isFinite(minDim)) minDim = 0;
  return relaxBlocks(warped, minDim * 0.12, minDim * 0.55, RELAX_ITERS);
}

/* ---------------- merging and boroughs (ho-08.2) ---------------- */

/**
 * Group seats that land on one another (ho-08.1 Decision 3): two seats closer
 * than `gap` belong to one town, and the grouping chains (A near B, B near C
 * → one town of three). Returns a group number per seat, numbered in order of
 * first appearance, so the result is deterministic. A gap of 0 merges nothing.
 * `links` are pairs of seat indices that belong together whatever their
 * distance — the caller's way to join towns that only turned out to crowd one
 * another once their buildings were placed.
 * @param {Point[]} seats @param {number} gap @param {[number, number][]} [links]
 * @returns {number[]}
 */
export function clusterSeats(seats, gap, links = []) {
  const parent = seats.map((_, i) => i);
  /** @param {number} i @returns {number} */
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  /** @param {number} i @param {number} j */
  const join = (i, j) => {
    const a = find(i);
    const b = find(j);
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  };
  for (let i = 0; i < seats.length; i++) {
    for (let j = i + 1; j < seats.length; j++) {
      if (Math.hypot(seats[i].x - seats[j].x, seats[i].y - seats[j].y) < gap) join(i, j);
    }
  }
  for (const [i, j] of links) join(i, j);
  /** @type {Map<number, number>} */
  const number = new Map();
  return seats.map((_, i) => {
    const root = find(i);
    if (!number.has(root)) number.set(root, number.size);
    return /** @type {number} */ (number.get(root));
  });
}

/**
 * Divide one town's buildings among its member writings (ho-08.2): each
 * building goes to the nearest member point — a Voronoi partition of the
 * fabric. Landmarks always belong to member 0 (the town's lead). Every
 * member is guaranteed at least one building: a member left with none takes
 * the building nearest its point from a member that can spare one. Buildings
 * that stand on a boundary are removed to leave a lane `lane` px wide between
 * boroughs, never taking a member's last building or the landmark.
 * `sizes` weights the partition: a member's distance is divided by its size,
 * so a member of size 2 reaches twice as far as one of size 1 and holds more
 * of the town. Absent, every member counts the same.
 * @param {Block[]} blocks the town's buildings, town-local
 * @param {Point[]} points one per member, town-local; index 0 is the lead
 * @param {number} [lane] width of the cleared lane between boroughs
 * @param {number[]} [sizes] one per member, relative reach (all 1 by default)
 * @returns {Block[][]} the buildings of each member, town-local, in member order
 */
export function partitionBoroughs(blocks, points, lane = 0, sizes = []) {
  const n = points.length;
  /** @type {Block[][]} */
  const out = points.map(() => []);
  if (n === 0) return out;
  /** @param {Block} b @param {number} k @returns {number} */
  const dist = (b, k) => Math.hypot(b.x - points[k].x, b.y - points[k].y) / (sizes[k] > 0 ? sizes[k] : 1);
  /** @param {Block} b @returns {number} */
  const nearest = (b) => {
    let best = 0;
    for (let k = 1; k < n; k++) if (dist(b, k) < dist(b, best)) best = k;
    return best;
  };
  const owner = blocks.map((b) => (b.terra ? 0 : nearest(b)));
  const count = points.map((_, k) => owner.filter((o) => o === k).length);

  // No member goes without: take the nearest building from one that can spare it.
  for (let k = 0; k < n; k++) {
    if (count[k] > 0) continue;
    let pick = -1;
    for (let i = 0; i < blocks.length; i++) {
      if (blocks[i].terra || count[owner[i]] < 2) continue;
      if (pick < 0 || dist(blocks[i], k) < dist(blocks[pick], k)) pick = i;
    }
    if (pick < 0) continue; // fewer buildings than members — the caller grows more
    count[owner[pick]]--;
    owner[pick] = k;
    count[k]++;
  }

  // The lane: a building whose two nearest member points are almost equally
  // far stands on a boundary. Clear it, unless it is its borough's last.
  const keep = blocks.map((b, i) => {
    if (lane <= 0 || n < 2 || b.terra) return true;
    let second = Infinity;
    for (let k = 0; k < n; k++) if (k !== owner[i]) second = Math.min(second, dist(b, k));
    if (second - dist(b, owner[i]) >= lane || count[owner[i]] < 2) return true;
    count[owner[i]]--;
    return false;
  });

  blocks.forEach((b, i) => {
    if (keep[i]) out[owner[i]].push(b);
  });
  return out;
}

/**
 * Give a borough its own seat (ho-08.2): the centre of one of its buildings —
 * so the seat is certainly on built, dry ground — with its buildings re-based
 * to it. The building nearest the borough's centroid is taken, among those at
 * least `gap` from every point in `avoid` (other towns' seats, field px);
 * where none is that clear, the building farthest from them. An empty borough
 * keeps `origin`.
 * @param {Block[]} blocks town-local @param {Point} origin the town's seat, field px
 * @param {Point[]} [avoid] seats to keep clear of, field px @param {number} [gap]
 * @returns {{ seat: Point, blocks: Block[] }} the seat in field px, blocks seat-local
 */
export function boroughSeat(blocks, origin, avoid = [], gap = 0) {
  return /** @type {{ seat: Point, blocks: Block[] }} */ (boroughSeatWhere(blocks, origin, avoid, gap));
}

/**
 * boroughSeat, with a say in where the seat may be: only a building standing
 * where `ok` allows can take it. Null when the borough has buildings and none
 * of them does (review F9: a borough's seat, like any town's, stays within
 * reach of where it would sit were no town moved for a neighbour).
 * @param {Block[]} blocks settlement-local
 * @param {Point} origin the settlement's seat, field px
 * @param {Point[]} [avoid] @param {number} [gap]
 * @param {(p: Point) => boolean} [ok] may a seat stand at this field point? (absent = anywhere)
 * @returns {{ seat: Point, blocks: Block[] } | null}
 */
export function boroughSeatWhere(blocks, origin, avoid = [], gap = 0, ok = () => true) {
  if (blocks.length === 0) return { seat: { x: origin.x, y: origin.y }, blocks: [] };
  const allowed = blocks.filter((b) => ok({ x: origin.x + b.x, y: origin.y + b.y }));
  if (allowed.length === 0) return null;
  let cx = 0;
  let cy = 0;
  for (const b of blocks) {
    cx += b.x;
    cy += b.y;
  }
  cx /= blocks.length;
  cy /= blocks.length;
  /** @param {Block} b how far the building stands from the nearest seat to avoid */
  const clear = (b) => {
    let d = Infinity;
    for (const p of avoid) d = Math.min(d, Math.hypot(origin.x + b.x - p.x, origin.y + b.y - p.y));
    return d;
  };
  /** @param {Block} b */
  const central = (b) => Math.hypot(b.x - cx, b.y - cy);
  const free = allowed.filter((b) => clear(b) >= gap);
  let at = allowed[0];
  if (free.length > 0) {
    at = free[0];
    for (const b of free) if (central(b) < central(at)) at = b;
  } else {
    for (const b of allowed) if (clear(b) > clear(at)) at = b;
  }
  return {
    seat: { x: origin.x + at.x, y: origin.y + at.y },
    blocks: blocks.map((b) => ({ ...b, x: b.x - at.x, y: b.y - at.y })),
  };
}

/**
 * Raise the capital's open landmarks (session 11 ruling): one outlined
 * terracotta landmark for each city the capital publishes. Each takes the
 * place of a house standing about three units out from the town's centre —
 * near the capital's own landmark, clear of it — spaced apart from one
 * another; houses crowding a new landmark are cleared. Fewer are raised when
 * the town has too few houses to convert.
 * @param {Block[]} blocks town-local @param {number} count how many to raise
 * @param {number} [unit] the settlement grammar's building unit
 * @returns {Block[]}
 */
export function addOpenLandmarks(blocks, count, unit = SETTLEMENT_GRAMMAR.unit) {
  if (count <= 0) return blocks;
  const houses = blocks
    .map((b, i) => ({ b, i, off: Math.abs(Math.hypot(b.x, b.y) - unit * 3) }))
    .filter((h) => !h.b.terra)
    .sort((p, q) => p.off - q.off || p.i - q.i);
  /** @type {Block[]} */
  const raised = [];
  for (const h of houses) {
    if (raised.length >= count) break;
    if (raised.some((r) => Math.hypot(r.x - h.b.x, r.y - h.b.y) < unit * 3)) continue;
    raised.push({ ...h.b, w: unit * 2, h: unit * 1.1, terra: true, open: true });
  }
  const crowded = (/** @type {Block} */ b) => raised.some((r) => Math.hypot(r.x - b.x, r.y - b.y) < unit * 1.4);
  return [...blocks.filter((b) => b.terra || !crowded(b)), ...raised];
}

/**
 * Sample points over a building's DRAWN footprint (joint review, finding F2):
 * the rectangle scaled about its own centre by the page's building-size dial
 * and turned by the block's angle — the shape settlement-map.js draws. Always
 * the four corners, the four edge midpoints and the centre; more, on an even
 * grid, where a side is longer than twice `step`. In the block's own
 * coordinate space.
 * @param {Block} b @param {number} [scale] the building-size dial
 * @param {number} [step] the widest spacing between samples, px
 * @returns {Point[]}
 */
export function footprintPoints(b, scale = 1, step = Infinity) {
  const a = (b.a || 0) * D2R;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const w = b.w * scale;
  const h = b.h * scale;
  const nu = Math.max(2, Math.ceil(w / step));
  const nv = Math.max(2, Math.ceil(h / step));
  /** @type {Point[]} */
  const out = [];
  for (let v = 0; v <= nv; v++) {
    for (let u = 0; u <= nu; u++) {
      const ox = (u / nu - 0.5) * w;
      const oy = (v / nv - 0.5) * h;
      out.push({ x: b.x + ox * ca - oy * sa, y: b.y + ox * sa + oy * ca });
    }
  }
  return out;
}

/**
 * The distance from a building's drawn footprint (see footprintPoints) to a
 * polyline — 0 where the line touches or crosses the rectangle. Exact: each
 * segment is turned into the rectangle's own frame and measured against the
 * box. A single-point line measures the distance to that point.
 * @param {Block} b @param {number} scale the building-size dial
 * @param {Point[]} line in the block's coordinate space
 * @returns {number}
 */
export function footprintGap(b, scale, line) {
  const a = (b.a || 0) * D2R;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const hw = (b.w * scale) / 2;
  const hh = (b.h * scale) / 2;
  /** Into the box's frame. @param {Point} p @returns {Point} */
  const local = (p) => ({ x: (p.x - b.x) * ca + (p.y - b.y) * sa, y: -(p.x - b.x) * sa + (p.y - b.y) * ca });
  /** A point to the box. @param {Point} p */
  const toBox = (p) => Math.hypot(Math.max(0, Math.abs(p.x) - hw), Math.max(0, Math.abs(p.y) - hh));
  /** A point to a segment. @param {Point} p @param {Point} s @param {Point} e */
  const toSeg = (p, s, e) => {
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const len = dx * dx + dy * dy;
    const t = len > 0 ? Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / len)) : 0;
    return Math.hypot(p.x - s.x - dx * t, p.y - s.y - dy * t);
  };
  const corners = [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }];
  if (line.length === 0) return Infinity;
  const pts = line.map(local);
  let best = toBox(pts[0]);
  for (let i = 1; i < pts.length && best > 0; i++) {
    const s = pts[i - 1];
    const e = pts[i];
    // Does the segment pass through the box? Clip it to the two slabs.
    let t0 = 0;
    let t1 = 1;
    let through = true;
    for (const [from, d, half] of [[s.x, e.x - s.x, hw], [s.y, e.y - s.y, hh]]) {
      if (Math.abs(d) < 1e-12) {
        if (Math.abs(from) > half) through = false;
        continue;
      }
      const ta = (-half - from) / d;
      const tb = (half - from) / d;
      t0 = Math.max(t0, Math.min(ta, tb));
      t1 = Math.min(t1, Math.max(ta, tb));
    }
    if (through && t0 <= t1) return 0;
    // Apart: the nearest pair is an end of the segment or a corner of the box.
    best = Math.min(best, toBox(e), ...corners.map((c) => toSeg(c, s, e)));
  }
  return best;
}

/**
 * The corners of a building's drawn footprint (see footprintPoints): the
 * rectangle scaled about its centre by the building-size dial, turned by its
 * angle, in order round it.
 * @param {Block} b @param {number} scale @returns {Point[]}
 */
export function drawnCorners(b, scale) {
  const a = (b.a || 0) * D2R;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const hw = (b.w * scale) / 2;
  const hh = (b.h * scale) / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => ({ x: b.x + u * ca - v * sa, y: b.y + u * sa + v * ca }));
}

/**
 * The paper between two buildings as they are drawn (ho-08.45): 0 where
 * their footprints touch or overlap — one inside the other included — else
 * the nearest distance between them. Exact for the two turned rectangles.
 * @param {Block} a @param {Block} b in one coordinate space @param {number} scale the building-size dial
 * @returns {number}
 */
export function drawnGap(a, b, scale) {
  const A = drawnCorners(a, scale);
  const B = drawnCorners(b, scale);
  return Math.min(footprintGap(a, scale, [...B, B[0]]), footprintGap(b, scale, [...A, A[0]]));
}

/**
 * Do two buildings' full (unscaled) footprints overlap?
 * @param {Block} a @param {Block} b @returns {boolean}
 */
export function blocksOverlap(a, b) {
  return sat(corn(a), corn(b));
}

/**
 * How much ground a settlement takes, as one radius (ho-08.2): the root-mean-
 * square distance of its buildings from its centre. The measured `extent` is
 * the farthest corner, which one stray house sets; this is the body of the
 * town, and is what neighbouring towns are kept apart by.
 * @param {Block[]} blocks @returns {number}
 */
export function bodyRadius(blocks) {
  if (blocks.length === 0) return 0;
  let sum = 0;
  for (const b of blocks) sum += b.x * b.x + b.y * b.y;
  return Math.sqrt(sum / blocks.length) + Math.max(...blocks.map((b) => Math.max(b.w, b.h))) / 2;
}

/**
 * Move towns off one another (practitioner, 2026-12-04: two towns running
 * into each other does not work). Any two seats closer than `need(i, j)` are
 * pushed apart along the line between them, the lighter town giving more
 * way and a `fixed` town none; no town ends farther than `maxShift` from
 * where it started, and each move goes through `settle` (dry ground, clear of
 * the furniture). That holds for the place `settle` returns, not only for the
 * place proposed to it (joint review, finding F9: settling used to be free to
 * step outside the reach): where the settled place lies beyond `maxShift`,
 * the town stays where it was that round. A few rounds, so a town pushed
 * into a third is moved on.
 *
 * A town with a `rail` keeps to it (joint review, finding F3 — a river town
 * stays on its bank, and the practitioner's direction is that the river
 * wins). The rail takes the place the push would carry the town to and
 * returns the nearest place the town may actually stand — for a river town,
 * the bank beside it, so the town slides along its river — or null where
 * there is none, and then the town stays where it was that round. A free
 * neighbour gives all the way to a railed town; two railed towns share the
 * push by weight like any others. A railed town that cannot both keep its
 * rail and clear a neighbour keeps its rail and stays crowded.
 * @param {Point[]} seats
 * @param {(i: number, j: number) => number} need the distance two towns must keep
 * @param {number[]} mass heavier towns move less
 * @param {boolean[]} fixed towns that never move
 * @param {number} maxShift
 * @param {(p: Point, i: number) => Point} [settle] given the proposed place and the town's index
 * @param {(((p: Point) => Point | null) | null | undefined)[]} [rails] one per town, or none
 * @param {number} [floor] the distance no two towns are left nearer than, where drawing one back can part them (0 = not asked)
 * @returns {Point[]}
 */
export function spreadSeats(seats, need, mass, fixed, maxShift, settle = (p) => p, rails = [], floor = 0) {
  const pos = seats.map((p) => ({ x: p.x, y: p.y }));
  for (let round = 0; round < 24; round++) {
    let moved = false;
    const before = pos.map((p) => ({ x: p.x, y: p.y }));
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        if (fixed[i] && fixed[j]) continue;
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d = Math.hypot(dx, dy);
        const want = need(i, j);
        if (d >= want - 0.01) continue;
        if (d < 1e-6) {
          // On the very same spot: part them along a bearing set by their order.
          const a = (i * 2.399963229 + j) % (2 * Math.PI);
          dx = Math.cos(a);
          dy = Math.sin(a);
          d = 1;
        }
        const push = want - Math.hypot(pos[j].x - pos[i].x, pos[j].y - pos[i].y);
        const total = mass[i] + mass[j];
        const railed = Boolean(rails[i]) !== Boolean(rails[j]);
        const shareI = fixed[i] ? 0 : fixed[j] ? 1 : railed ? (rails[i] ? 0 : 1) : mass[j] / total;
        pos[i].x -= (dx / d) * push * shareI;
        pos[i].y -= (dy / d) * push * shareI;
        pos[j].x += (dx / d) * push * (1 - shareI);
        pos[j].y += (dy / d) * push * (1 - shareI);
        moved = true;
      }
    }
    if (!moved) break;
    for (let i = 0; i < pos.length; i++) {
      if (fixed[i]) continue;
      const dx = pos[i].x - seats[i].x;
      const dy = pos[i].y - seats[i].y;
      const d = Math.hypot(dx, dy);
      const held = d > maxShift ? { x: seats[i].x + (dx / d) * maxShift, y: seats[i].y + (dy / d) * maxShift } : pos[i];
      const rail = rails[i];
      if (!rail) {
        const on = settle(held, i);
        pos[i] = Math.hypot(on.x - seats[i].x, on.y - seats[i].y) <= maxShift + 1e-6 ? on : before[i];
        continue;
      }
      // On its rail, and still no farther than the cap from where it started.
      const on = rail(held);
      pos[i] = on && Math.hypot(on.x - seats[i].x, on.y - seats[i].y) <= maxShift + 1e-6 ? on : before[i];
    }
  }
  // Crowded is one thing, and accepted once a town has moved as far as it
  // may. On top of one another is another: a town pushed to the end of its
  // reach can be set down on a neighbour it started well clear of. Two towns
  // left nearer than `floor` are parted by drawing one of them — the one
  // that has moved farther, if it can be — back toward where it started,
  // until it stands `floor` clear of every town; where neither can be, they
  // stay.
  const apart = (/** @type {Point} */ a, /** @type {Point} */ b) => Math.hypot(a.x - b.x, a.y - b.y);
  /** @param {number} k @returns {boolean} the town was drawn back clear */
  const drawBack = (k) => {
    for (let part = 9; part >= 0; part--) {
      const at = { x: seats[k].x + ((pos[k].x - seats[k].x) * part) / 10, y: seats[k].y + ((pos[k].y - seats[k].y) * part) / 10 };
      const rail = rails[k];
      const on = rail ? rail(at) : settle(at, k);
      if (!on || apart(on, seats[k]) > maxShift + 1e-6) continue;
      if (pos.every((p, m) => m === k || apart(on, p) >= floor)) {
        pos[k] = on;
        return true;
      }
    }
    return false;
  };
  for (let pass = 0; pass < 4 && floor > 0; pass++) {
    let parted = false;
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        if (apart(pos[i], pos[j]) >= floor) continue;
        const movers = [i, j].filter((k) => !fixed[k]).sort((a, b) => apart(pos[b], seats[b]) - apart(pos[a], seats[a]));
        if (movers.some(drawBack)) parted = true;
      }
    }
    if (!parted) break;
  }
  return pos;
}
