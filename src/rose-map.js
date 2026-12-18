/**
 * Wind rose (session 13c, B2b "deep cut") — the sheet's third piece of
 * furniture: a sixteen-point engraved compass rose that asserts no bearing.
 * The design chain's thesis (session 13 variant B, held through 13b/13c):
 * EIGHT EQUAL GATES — no privileged north, no fleur, no letters, the
 * terracotta spread evenly around the ring, and the Sageframe chop where the
 * fleur-de-lis would go. The cartouche's motto made instrument: the garden
 * has gates on every side. The original theme-weighted arms died in design —
 * the rose is furniture, not a chart.
 *
 * B2b's hand (the anti-CAD cures, all four): points have CONCAVE CARVED
 * FLANKS (a bezier bowed toward the spine, not a straight side); every edge
 * carries a faint HAND TREMBLE; the hachure VARIES its spacing rather than
 * combing evenly, with a second cross-lay driving the shadow facets
 * near-solid against the bare lit ones; and NO TWO POINTS are exactly the
 * same length (seeded jitter). Dense hachure stands in for the antique
 * solid-black facets — no fills, ink and terracotta only.
 *
 * The rose sits on open water on a cream DISC reserve (the register's
 * clearing-as-paint-over: the waves part around it, they do not run
 * beneath), with the furniture hairline available on the disc edge. All
 * jitter is seeded — the shared field seed keeps this hand and the sheet's
 * coastline/hachure hand the same (13c's parked wish, honored here).
 *
 * Pure: opts in, an SVG `<g>` content string out. No DOM, no Indexer, no
 * Gate, no URL.
 */

import { REGISTER } from './register.js';
import { mulberry32, hashSeed } from './field.js';

/** The reference disc radius: the 13c study's geometry (major tip 126 +
 * length jitter + drawn air). Geometry scales from this; INK DOES NOT — the
 * rose draws at final size with screen-constant stroke weights and hachure
 * spacing, the way a smaller engraved rose gets the same burin, not a finer
 * one (the 13c scale-floor cure: at 0.4× a scaled plate washed to hairlines).
 */
export const ROSE_RESERVE_R = 142;

/* ── B2b, frozen from the 13c study (geometry at gs=1, seed 1360) ────────── */
const BOW = 0.42; // concavity of the carved flanks (toward the spine)
const TREMBLE = 0.35; // hand tremble on every drawn edge, px
const LEN_JIT = 4; // per-point tip-length jitter, px (minors take 0.7×)
const VALLEY_R = 34; // radius where neighboring points meet
const MAJOR_R = 126; // major (cardinal-seat) tip radius
const MAJOR_HALF = 12.5; // half-angle of a major point, degrees
const MINOR_R = 74; // minor tip radius
const MINOR_HALF = 8.5;
const MAJOR_STEP = 1.15; // hachure spacing on the shadow facets, px
const MINOR_STEP = 1.7;
const CROSS_STEP_F = 1.15; // the cross-lay runs a touch wider…
const CROSS_ANG = 34; // …and rotated, driving the facet near-solid
const HACH_W = 0.5;
const HACH_OP = 0.92;
const EDGE_W = 1.0;
/** The hub's radius at the rose's full size: the seal in it can be pressed (ho-09.1, src/seal.js). */
export const HUB_R = 34;
const CHOP_R = HUB_R - 9; // the chop's half-size inside the hub ring
const CARVE_SAMPLES = 10; // bezier flank sampling

/** @typedef {{ x: number, y: number }} Pt */

/** @param {number} n */
const f1 = (n) => (Math.round(n * 10) / 10).toString();

/** Point at a compass angle (degrees, 0 = up) and radius from a center.
 * @param {number} cx @param {number} cy @param {number} ang @param {number} rad @returns {Pt} */
const V = (cx, cy, ang, rad) => {
  const a = (ang * Math.PI) / 180;
  return { x: cx + rad * Math.sin(a), y: cy - rad * Math.cos(a) };
};
/** @param {Pt} a @param {Pt} b @returns {Pt} */
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
/** @param {Pt} p @param {Pt} q @param {number} t @returns {Pt} */
const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
/** Quadratic bezier sample. @param {Pt} a @param {Pt} b @param {Pt} c @param {number} t @returns {Pt} */
const quad = (a, b, c, t) => {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, y: u * u * a.y + 2 * u * t * b.y + t * t * c.y };
};

/**
 * A wavering polyline through points — the hand tremble: each vertex slips a
 * seeded offset along the segment normal.
 * @param {Pt[]} pts @param {() => number} rng @param {number} amp
 */
const jitPath = (pts, rng, amp) => {
  let d = `M${f1(pts[0].x)} ${f1(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const px = -(b.y - a.y) / len;
    const py = (b.x - a.x) / len;
    const off = amp > 0 ? (rng() - 0.5) * 2 * amp : 0;
    d += `L${f1(b.x + px * off)} ${f1(b.y + py * off)}`;
  }
  return d;
};

/**
 * A slightly out-of-round ring — the drawn circle of a hand, not a compass
 * (the tool): n radius samples, each wobbled.
 * @param {number} cx @param {number} cy @param {number} r @param {() => number} rng @param {number} amp
 */
const wobbleRing = (cx, cy, r, rng, amp) => {
  const n = 44;
  /** @type {Pt[]} */
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(V(cx, cy, (i / n) * 360, r + (rng() - 0.5) * 2 * amp));
  pts.push(pts[0]);
  return jitPath(pts, rng, 0) + 'Z';
};

/**
 * Even-odd scanline hachure of a simple polygon, strokes running at dirAng;
 * the spacing wavers (0.7–1.4×) so the comb reads laid by hand.
 * @param {Pt[]} poly @param {number} step @param {number} dirAng @param {() => number} rng
 */
const hachure = (poly, step, dirAng, rng) => {
  const a = (dirAng * Math.PI) / 180;
  const dir = { x: Math.sin(a), y: -Math.cos(a) };
  const nrm = { x: -dir.y, y: dir.x };
  let mn = 1e9;
  let mx = -1e9;
  for (const p of poly) {
    const s = p.x * nrm.x + p.y * nrm.y;
    if (s < mn) mn = s;
    if (s > mx) mx = s;
  }
  let d = '';
  let s = mn + step * 0.55;
  while (s < mx) {
    const P0 = { x: nrm.x * s, y: nrm.y * s };
    /** @type {number[]} */
    const ts = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i];
      const B = poly[(i + 1) % poly.length];
      const ex = B.x - A.x;
      const ey = B.y - A.y;
      const det = dir.x * -ey - -ex * dir.y;
      if (Math.abs(det) < 1e-9) continue; // edge parallel to the stroke run
      const rx = A.x - P0.x;
      const ry = A.y - P0.y;
      const t = (rx * -ey - -ex * ry) / det;
      const u = (dir.x * ry - dir.y * rx) / det;
      if (u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < ts.length; k += 2) {
      if (ts[k + 1] - ts[k] < 0.4) continue;
      d +=
        `M${f1(P0.x + dir.x * ts[k])} ${f1(P0.y + dir.y * ts[k])}` +
        `L${f1(P0.x + dir.x * ts[k + 1])} ${f1(P0.y + dir.y * ts[k + 1])}`;
    }
    s += step * (0.7 + rng() * 0.7);
  }
  return d;
};

/**
 * A carved spike: concave bezier flanks bowed toward the spine, sampled into
 * polylines. `shadow` is the left facet (tip → left base → valley midpoint) —
 * the half the light never reaches.
 * @param {number} cx @param {number} cy @param {number} ang @param {number} tipR @param {number} half @param {number} valleyR
 */
const carve = (cx, cy, ang, tipR, half, valleyR) => {
  const tip = V(cx, cy, ang, tipR);
  const bL = V(cx, cy, ang - half, valleyR);
  const bR = V(cx, cy, ang + half, valleyR);
  const M = mid(bL, bR);
  const spineMid = V(cx, cy, ang, (tipR + valleyR) / 2);
  const cL = lerp(mid(tip, bL), spineMid, BOW);
  const cR = lerp(mid(tip, bR), spineMid, BOW);
  /** @type {Pt[]} */
  const L = [];
  /** @type {Pt[]} */
  const R = [];
  for (let i = 0; i <= CARVE_SAMPLES; i++) {
    L.push(quad(tip, cL, bL, i / CARVE_SAMPLES));
    R.push(quad(tip, cR, bR, i / CARVE_SAMPLES));
  }
  return { ang, L, R, shadow: L.concat([M]) };
};

/**
 * @typedef {Object} RoseOpts
 * @property {number} [cx] Disc center x, in the caller's coordinates.
 * @property {number} [cy] Disc center y.
 * @property {number} [radius] Disc radius in final px — geometry scales to it;
 *   ink weight, hachure spacing, and tremble stay screen-constant.
 * @property {number} [seed] Seed for every jitter — share the field seed so
 *   the rose's hand matches the sheet's.
 * @property {number} [border] Hairline weight on the cream disc's edge — the
 *   furniture voice the cartouche and key landed. 0 omits it.
 * @property {string} [chopHref] Image href for the hub chop
 *   (default './sf-chop-terra.png'). '' omits it.
 */

/**
 * Draw the wind rose at final size.
 * @param {RoseOpts} [opts]
 * @returns {string} SVG content, centered on (cx, cy)
 */
export function roseSvg(opts = {}) {
  const { points, hub } = roseParts(opts);
  return points + hub;
}

/**
 * The rose in its two parts, for a compass that turns (ho-08.67,
 * src/compass.js): the disc with its sixteen points, and the hub with the
 * chop, which lies over their middle. One after the other they are the rose.
 * @param {RoseOpts} [opts]
 * @returns {{ points: string, hub: string }}
 */
export function roseParts(opts = {}) {
  const radius = opts.radius ?? ROSE_RESERVE_R;
  const cx = opts.cx ?? radius;
  const cy = opts.cy ?? radius;
  const seed = opts.seed ?? 1;
  const border = opts.border ?? 0;
  const chopHref = opts.chopHref ?? './sf-chop-terra.png';
  const gs = radius / ROSE_RESERVE_R; // geometry scale — the ink never scales
  const rng = mulberry32(hashSeed('B2b', seed));

  // The cream disc reserve — the waves part around the rose, never beneath.
  let points = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(radius)}" fill="${REGISTER.paper}"/>`;
  if (border > 0)
    points += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(radius)}" fill="none" stroke="${REGISTER.ink}" stroke-width="${border}" opacity="0.75"/>`;

  // Points: 8 minors first (terracotta facets — the distributed accent),
  // then 8 majors (ink), every tip length seeded off its neighbors'.
  /** @param {number} n @param {number} rot @param {number} tipR @param {number} half @param {number} jit */
  const build = (n, rot, tipR, half, jit) => {
    /** @type {ReturnType<typeof carve>[]} */
    const out = [];
    for (let k = 0; k < n; k++)
      out.push(carve(cx, cy, rot + (k * 360) / n, (tipR + (rng() - 0.5) * 2 * jit) * gs, half, VALLEY_R * gs));
    return out;
  };
  const minors = build(8, 22.5, MINOR_R, MINOR_HALF, LEN_JIT * 0.7);
  const majors = build(8, 0, MAJOR_R, MAJOR_HALF, LEN_JIT);

  let hMin = '';
  let hMaj = '';
  let hCross = '';
  let edge = '';
  for (const m of minors) {
    hMin += hachure(m.shadow, MINOR_STEP, m.ang, rng);
    edge += jitPath(m.L, rng, TREMBLE) + jitPath(m.R, rng, TREMBLE);
  }
  for (const p of majors) {
    hMaj += hachure(p.shadow, MAJOR_STEP, p.ang, rng);
    hCross += hachure(p.shadow, MAJOR_STEP * CROSS_STEP_F, p.ang + CROSS_ANG, rng);
    edge += jitPath(p.L, rng, TREMBLE) + jitPath(p.R, rng, TREMBLE);
  }

  points += `<path d="${hMin}" fill="none" stroke="${REGISTER.terra}" stroke-width="${HACH_W}" stroke-linecap="round" opacity="0.8"/>`;
  points += `<path d="${hCross}" fill="none" stroke="${REGISTER.ink}" stroke-width="${HACH_W}" stroke-linecap="round" opacity="${f1(HACH_OP * 0.8)}"/>`;
  points += `<path d="${hMaj}" fill="none" stroke="${REGISTER.ink}" stroke-width="${HACH_W}" stroke-linecap="round" opacity="${HACH_OP}"/>`;
  points += `<path d="${edge}" fill="none" stroke="${REGISTER.ink}" stroke-width="${EDGE_W}" stroke-linecap="round" stroke-linejoin="round" opacity="1"/>`;

  // The hub: cream disc, a hand-drawn ring, and the chop where the fleur
  // would go — the one seat of honor, given to the maker's mark.
  const hubR = HUB_R * gs;
  const chopR = CHOP_R * gs;
  let hub = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(hubR)}" fill="${REGISTER.paper}"/>`;
  hub += `<path d="${wobbleRing(cx, cy, hubR, rng, TREMBLE * 1.3)}" fill="none" stroke="${REGISTER.ink}" stroke-width="0.9" opacity="1"/>`;
  if (chopHref)
    hub += `<image href="${chopHref}" x="${f1(cx - chopR)}" y="${f1(cy - chopR)}" width="${f1(chopR * 2)}" height="${f1(chopR * 2)}" opacity="0.92" preserveAspectRatio="xMidYMid meet"/>`;
  return { points, hub };
}
