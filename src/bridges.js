/**
 * Bridges (ho-08.8) — where a drawn road or trail crosses water from bank to
 * bank, a bridge: a deck of two fine parallel edges along the route, paper
 * between them, short wing ticks splayed at the four corners (the abutments),
 * and on the longer crossings transverse piers that stand out beyond both
 * edges (after the 1928 Latvian plate Andrew supplied, with the supports far
 * sparser than the plate's).
 *
 * Pure: drawn geometry in, bridges and an SVG string out. No DOM, no Indexer,
 * no Gate, no URL. The caller hands over the routes and rivers exactly as they
 * are drawn (chaikin-smoothed roads, routed trails, smoothRiver lines) and a
 * `wet(x, y)` test for standing water and sea, so a bridge sits on the ink the
 * reader sees, never on a route the map does not draw.
 *
 * Two kinds of crossing:
 *  - a river bridge, where the route polyline crosses a river's centreline
 *    with a change of side. A near-parallel touch (the route running along the
 *    river) is refused, and so is a touch that never changes side (a tangent).
 *  - a span, where a run of `wet` samples along the route has dry land at both
 *    ends and water on both flanks of the route — land to land over a lake or
 *    the sea. A shore graze (water on one flank only) and a lengthwise run down
 *    a narrow channel (water on neither flank) are refused.
 *
 * The interval dial is `pierSpacing`: piers are placed by map distance along
 * the deck, so their spacing does not depend on how finely the route was
 * sampled.
 */

import { REGISTER } from './register.js';
import { tagEnds } from './label-map.js';
import { isWet, isAbove, COAST_FRACTION } from './hydrology.js';
import { smoothRiver, deltaPath } from './river-map.js';
import { seaMask } from './water-map.js';

/** @typedef {{ x: number, y: number }} Pt */
/** @typedef {{ id: string, kind: 'road' | 'trail', pts: Pt[] }} BridgeRoute */
/**
 * @typedef {Object} BridgeRiver A river as drawn.
 * @property {string} id
 * @property {Pt[]} pts the drawn centreline (smoothRiver)
 * @property {number} spring ink width at the spring
 * @property {number} mouth ink width at the mouth (taper w = spring + (mouth − spring)·t^0.85 by arc-length fraction t)
 */
/** @typedef {'lake' | 'sea'} StandingWater */
/**
 * @typedef {Object} BridgeWater
 * @property {BridgeRiver[]} [rivers]
 * @property {(x: number, y: number) => StandingWater | null} [wet] standing water and sea at a point
 */
/** @typedef {Pt & { nx: number, ny: number }} Pier a pier's centre and the unit normal it lies along */
/**
 * @typedef {Object} Bridge
 * @property {string} id `${routeId}#${n}`, n counting the route's bridges from its start
 * @property {'river' | 'span'} kind
 * @property {string} routeId
 * @property {'road' | 'trail'} routeKind
 * @property {'river' | 'lake' | 'sea'} water the widest water crossed (sea > lake > river)
 * @property {Pt[]} pts the deck's centreline — the route itself between the deck's ends
 * @property {Pt} a deck start
 * @property {Pt} b deck end
 * @property {number} length the wet distance along the route, first bank to last bank
 * @property {number} deckLength the deck's length along the route (wet plus `bank` at each end)
 * @property {Pier[]} piers spans only; none over a dry island inside a merged deck
 */
/**
 * @typedef {Object} BridgeOpts
 * @property {number} [pierSpacing] map px between piers (the interval dial)
 * @property {number} [minSpan] a wet run shorter than this is not a span
 * @property {number} [bank] deck px beyond the wet edge at each end
 * @property {number} [riverDeck] the shortest river bridge deck, px — centred on the crossing, never past the route's ends
 * @property {number} [step] sampling px along a route (capped at 1)
 * @property {{ road?: number, trail?: number }} [casing] the routes' drawn half-widths (default ROUTE_CASING)
 * @property {{ routeId: string, reason: string, s: number }[]} [rejects] when given,
 *   every refused crossing is recorded here: `open-end`, `short`, `tangent`, `parallel`, `in-span`, `under-water`
 */
/**
 * @typedef {Object} BridgeMarkOpts
 * @property {number} [weight] deck edge line weight (the weight dial)
 * @property {number} [offset] deck half-width from the route's centreline, for roads (the offset dial)
 * @property {number} [trailOffset] the same for trails (default offset × TRAIL_OFFSET)
 * @property {number} [pierReach] how far a pier stands out beyond each deck edge
 * @property {number} [pierWidth] pier thickness along the route
 * @property {number} [pierWeight] pier outline weight (lighter than the deck)
 * @property {number} [ink] master ink 0–1 (0 hides)
 * @property {boolean} [works] name on each bridge the two works its route joins (ho-09)
 */

/**
 * Tuners, not commitments (they land in LANDED_TUNERS). `pierSpacing` is about
 * three deck widths — Andrew asked for substantially more room between the
 * supports than the plate's (about 1.3 deck widths).
 *
 * The widths are a slender map mark (Andrew, 2026-12-10: the first bridges
 * were "WAY too wide" — 19.9 px of ink across a road span, 22.3 px with their
 * paper halo). `bridgeOffset` 3.4 stands a road deck's edges about 1 px outside its
 * rails (the outer rail reaches 2.25 px at strength 3), inside the road's
 * casing — and over the deck the casing gives way to the deck (casingMask), so
 * the road's paper never stands wider than the bridge. Trails take
 * TRAIL_OFFSET of it, outside the trail halo. A pier is a solid ink block
 * `pierWidth` thick along the route, standing `pierReach` out from each deck
 * edge: a road span is 9.8 px of ink across and 11.0 px with its paper, a
 * trail span 7.4 and 8.6 — half what they were (the measured
 * test in tests/bridges.test.js). `riverDeck` is the shortest deck a river
 * bridge has — a river's ink is
 * a px or two wide, and a deck that short reads as a hachure stroke, not a
 * bridge (the real tester, seed 2026).
 */
export const BRIDGE_DEFAULTS = Object.freeze({
  bridgeWeight: 0.3,
  bridgeOffset: 3.4,
  pierSpacing: 28,
  pierReach: 1.4,
  pierWidth: 1.2,
  minSpan: 4,
  bank: 3,
  riverDeck: 12,
});

/** Trails are finer than roads: their deck is this fraction of the road deck's width. */
export const TRAIL_OFFSET = 0.65;
/**
 * The routes' drawn half-widths on the landed dials, px: a road's casing,
 * (4.5 + 2 × roadClear 3) × 0.917 / 2 at strength 2, and a trail's halo,
 * (trailWeight 0.7 + 2 × trailClear 1.6) / 2 — casingFor of the landed dials. A river under a route's casing is not seen.
 */
export const ROUTE_CASING = Object.freeze({ road: 4.8, trail: 1.95 });
/** A river staying under a route's casing for more than this many casing widths beside a crossing runs along the route. */
export const CASING_RUN = 3;
/** Walk step for the casing run test, px. */
const CASING_STEP = 0.25;
/** A dry gap along the route shorter than this (px) is a sliver inside one crossing, not an island. */
export const ISLET_MERGE = 3;
/** Wing tick length as a fraction of the deck half-width (never under 1.6 px). */
const WING_FRACTION = 0.55;
/**
 * The paper halo round each mark drawn over the routes (edges, wings, piers),
 * px beyond its stroke per side, so hachures and rails stop short of the
 * symbol instead of running into it.
 */
export const MARK_HALO = 0.6;
/** Ink opacity of the deck lines and piers — the routes' own. */
const LINE_OPACITY = 0.8;
/** Bisection rounds when refining a wet edge (step / 2^12 — well under a hundredth of a px). */
const REFINE_ROUNDS = 12;

const WATER_RANK = { river: 0, lake: 1, sea: 2 };

/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Cumulative arc length at each vertex.
 * @param {Pt[]} pts @returns {number[]}
 */
export function arcLengths(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  return cum;
}

/**
 * The point at arc length `s` along a polyline, with the unit tangent of the
 * segment it lies on and that segment's index.
 * @param {Pt[]} pts @param {number[]} cum @param {number} s
 * @returns {{ x: number, y: number, tx: number, ty: number, i: number }}
 */
export function pointAt(pts, cum, s) {
  const L = cum[cum.length - 1];
  const t = clamp(s, 0, L);
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= t) lo = mid;
    else hi = mid;
  }
  // Step past zero-length segments so the tangent is defined.
  let i = lo;
  while (i < cum.length - 2 && cum[i + 1] - cum[i] < 1e-9) i++;
  const seg = cum[i + 1] - cum[i];
  const a = pts[i];
  const b = pts[i + 1];
  const f = seg > 0 ? clamp((t - cum[i]) / seg, 0, 1) : 0;
  const tx = seg > 0 ? (b.x - a.x) / seg : 1;
  const ty = seg > 0 ? (b.y - a.y) / seg : 0;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx, ty, i };
}

/**
 * The stretch of a polyline between two arc lengths, as a polyline.
 * @param {Pt[]} pts @param {number[]} cum @param {number} s0 @param {number} s1
 * @returns {Pt[]}
 */
export function slicePolyline(pts, cum, s0, s1) {
  const a = pointAt(pts, cum, s0);
  const b = pointAt(pts, cum, s1);
  /** @type {Pt[]} */
  const out = [{ x: a.x, y: a.y }];
  for (let i = 1; i < pts.length - 1; i++) {
    if (cum[i] > s0 && cum[i] < s1) out.push({ x: pts[i].x, y: pts[i].y });
  }
  out.push({ x: b.x, y: b.y });
  return out;
}

/**
 * Distance from a point to a segment.
 * @param {number} px @param {number} py @param {Pt} a @param {Pt} b
 */
function segDist(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - a.x) * dx + (py - a.y) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}

/**
 * Distance from a point to a polyline.
 * @param {number} x @param {number} y @param {Pt[]} line
 */
function lineDist(x, y, line) {
  let best = Infinity;
  for (let j = 1; j < line.length; j++) best = Math.min(best, segDist(x, y, line[j - 1], line[j]));
  return best;
}

/**
 * Where segment p→p2 meets segment q→q2: the fractions along each, or null.
 * Both ranges are half-open, [0, 1), so a hit at a shared vertex of two
 * consecutive segments counts once.
 * @param {Pt} p @param {Pt} p2 @param {Pt} q @param {Pt} q2
 * @returns {{ t: number, u: number } | null}
 */
export function segmentHit(p, p2, q, q2) {
  const rx = p2.x - p.x;
  const ry = p2.y - p.y;
  const sx = q2.x - q.x;
  const sy = q2.y - q.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null; // parallel or collinear: no single crossing
  const qpx = q.x - p.x;
  const qpy = q.y - p.y;
  const t = (qpx * sy - qpy * sx) / den;
  const u = (qpx * ry - qpy * rx) / den;
  if (t < 0 || t >= 1 || u < 0 || u >= 1) return null;
  return { t, u };
}

/**
 * @typedef {Object} Crossing An interval of the route over water.
 * @property {'river' | 'span'} kind
 * @property {'river' | 'lake' | 'sea'} water
 * @property {number} s0 first wet edge, arc length along the route
 * @property {number} s1 last wet edge
 * @property {{ s0: number, s1: number }[]} wet the wet stretches (islands between them are dry)
 */

/**
 * The spans of one route: runs of standing water or sea with dry land at
 * both ends and water on both flanks.
 * @param {BridgeRoute} route @param {number[]} cum
 * @param {(x: number, y: number) => StandingWater | null} wet
 * @param {Required<Pick<BridgeOpts, 'minSpan' | 'step'>>} o
 * @param {(reason: string, s: number) => void} reject
 * @returns {Crossing[]}
 */
function findSpans(route, cum, wet, o, reject) {
  const { pts } = route;
  const L = cum[cum.length - 1];
  const n = Math.max(1, Math.ceil(L / o.step));
  const ds = L / n;
  /** @param {number} s */
  const at = (s) => {
    const p = pointAt(pts, cum, s);
    return wet(p.x, p.y);
  };
  /** Refine the edge between a dry sample and a wet one. @param {number} dry @param {number} wetS */
  const edge = (dry, wetS) => {
    let d = dry;
    let w = wetS;
    for (let r = 0; r < REFINE_ROUNDS; r++) {
      const m = (d + w) / 2;
      if (at(m)) w = m;
      else d = m;
    }
    return w;
  };
  /** @type {{ s0: number, s1: number, sea: boolean }[]} */
  const runs = [];
  let start = -1;
  let sea = false;
  for (let k = 0; k <= n + 1; k++) {
    const w = k <= n ? at(k * ds) : null;
    if (w && start < 0) {
      start = k;
      sea = false;
    }
    if (w === 'sea') sea = true;
    if (!w && start >= 0) {
      const end = k - 1;
      if (start === 0 || end === n) reject('open-end', start * ds);
      else
        runs.push({
          s0: edge((start - 1) * ds, start * ds),
          s1: edge(k * ds, end * ds),
          sea,
        });
      start = -1;
    }
  }
  // A sliver of dry ground inside one crossing (mask noise) is not an island.
  /** @type {{ s0: number, s1: number, sea: boolean, wet: { s0: number, s1: number }[] }[]} */
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && r.s0 - last.s1 < ISLET_MERGE) {
      last.s1 = r.s1;
      last.sea = last.sea || r.sea;
      last.wet[last.wet.length - 1].s1 = r.s1;
    } else merged.push({ ...r, wet: [{ s0: r.s0, s1: r.s1 }] });
  }
  /** @type {Crossing[]} */
  const spans = [];
  for (const r of merged) {
    const len = r.s1 - r.s0;
    if (len < o.minSpan) {
      reject('short', r.s0);
      continue;
    }
    // Flanks: across the route at a quarter, half and three quarters of the
    // run. A crossing has water on both sides somewhere; a graze has it on
    // one side only, a lengthwise run down a narrow channel on neither.
    const probe = clamp(len * 0.25, 1.5, 6);
    let both = false;
    let one = false;
    for (const f of [0.25, 0.5, 0.75]) {
      const p = pointAt(pts, cum, r.s0 + len * f);
      if (!wet(p.x, p.y)) continue;
      const left = wet(p.x - p.ty * probe, p.y + p.tx * probe) !== null;
      const right = wet(p.x + p.ty * probe, p.y - p.tx * probe) !== null;
      if (left && right) both = true;
      else if (left || right) one = true;
    }
    if (!both) {
      reject(one ? 'tangent' : 'parallel', r.s0);
      continue;
    }
    spans.push({
      kind: 'span',
      water: r.sea ? 'sea' : 'lake',
      s0: r.s0,
      s1: r.s1,
      wet: r.wet,
    });
  }
  return spans;
}

/**
 * The river crossings of one route: the route polyline crossing a river's
 * centreline from one dry bank to the other, at any angle, where the river
 * is drawn. Refused: a touch that turns back (`tangent`), a route that stays
 * in the river's ink or under its own casing along the river (`parallel`),
 * and a bank off the route's end (`open-end`). The plate paints the sea and the lakes over the rivers, so a river
 * line running on under standing water or the sea is not a river there: a
 * crossing where `wet` finds water is refused (`under-water`) — a span, if
 * any, is the standing water's.
 * @param {BridgeRoute} route @param {number[]} cum @param {BridgeRiver[]} rivers
 * @param {((x: number, y: number) => StandingWater | null) | undefined} wet
 * @param {number} casing the route's drawn half-width (its casing), px
 * @param {(reason: string, s: number) => void} reject
 * @returns {Crossing[]}
 */
function findRiverCrossings(route, cum, rivers, wet, casing, reject) {
  const { pts } = route;
  const L = cum[cum.length - 1];
  /** @type {Crossing[]} */
  const out = [];
  const rb = bbox(pts);
  for (const river of rivers) {
    if (river.pts.length < 2) continue;
    const vb = bbox(river.pts);
    const pad = Math.max(river.spring, river.mouth);
    if (vb.x0 - pad > rb.x1 || vb.x1 + pad < rb.x0 || vb.y0 - pad > rb.y1 || vb.y1 + pad < rb.y0)
      continue;
    const rcum = arcLengths(river.pts);
    const rL = rcum[rcum.length - 1];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const p2 = pts[i];
      for (let j = 1; j < river.pts.length; j++) {
        const q = river.pts[j - 1];
        const q2 = river.pts[j];
        const hit = segmentHit(p, p2, q, q2);
        if (!hit) continue;
        const s = cum[i - 1] + hit.t * (cum[i] - cum[i - 1]);
        const sr = rcum[j - 1] + hit.u * (rcum[j] - rcum[j - 1]);
        const frac = rL > 0 ? sr / rL : 0;
        const width = river.spring + (river.mouth - river.spring) * Math.pow(frac, 0.85);
        const hw = Math.max(width / 2, 0.05);
        const rt = pointAt(pts, cum, s);
        if (wet && wet(rt.x, rt.y)) {
          reject('under-water', s);
          continue;
        }
        // The banks: walk out from the crossing, both ways, until the route
        // leaves the river's ink. How shallow the crossing is does not decide
        // it (joint review, F3): a route that leaves the ink at all is judged
        // by its banks, and one that never leaves it within the walk is
        // running along the river.
        const st = Math.min(0.1, hw / 2);
        const walk = Math.max(CASING_RUN * 2 * Math.max(casing, hw), 8 * hw);
        const bank = (/** @type {number} */ dir) => {
          for (let d = st; d <= walk; d += st) {
            const at = s + dir * d;
            if (at < 0 || at > L) return { d, open: true };
            const v = pointAt(pts, cum, at);
            // The bank: the last step still in the ink (the wet run's own end).
            if (lineDist(v.x, v.y, river.pts) > hw) return { d: d - st, open: false };
          }
          return { d: walk, open: false, along: true };
        };
        const b0 = bank(-1);
        const b1 = bank(1);
        if (b0.along || b1.along) {
          reject('parallel', s);
          continue;
        }
        if (b0.open || b1.open) {
          reject('open-end', s);
          continue;
        }
        // The side change: the route's two banks on opposite sides of the
        // river, each judged against the stretch of river nearest it. A route
        // that touches the ink and turns back is a tangent.
        const side = (/** @type {number} */ at) => {
          const v = pointAt(pts, cum, at);
          let best = Infinity;
          let sign = 0;
          for (let m = 1; m < river.pts.length; m++) {
            const a = river.pts[m - 1];
            const z = river.pts[m];
            const dd = segDist(v.x, v.y, a, z);
            if (dd < best) {
              best = dd;
              sign = Math.sign((z.x - a.x) * (v.y - a.y) - (z.y - a.y) * (v.x - a.x));
            }
          }
          return sign;
        };
        if (side(s - b0.d) * side(s + b1.d) >= 0) {
          reject('tangent', s);
          continue;
        }
        const e0 = b0.d;
        const e1 = b1.d;
        // A route running along a river under its own casing and crossing it
        // there: the river stays within the casing for more than CASING_RUN
        // casing widths on one side of the crossing. Drawn, the river vanishes
        // under the route and the bridge would span nothing (probe, ho-08.8).
        const under = casing + hw;
        const run = CASING_RUN * 2 * casing;
        const stays = (/** @type {number} */ dir) => {
          for (let d = 0; d <= run; d += CASING_STEP) {
            // The route ending under the casing proves nothing: only a run that goes on counts.
            if (s + dir * d < 0 || s + dir * d > L) return false;
            const v = pointAt(pts, cum, s + dir * d);
            if (lineDist(v.x, v.y, river.pts) > under) return false;
          }
          return true;
        };
        if (casing > 0 && (stays(-1) || stays(1))) {
          reject('parallel', s);
          continue;
        }
        const s0 = s - Math.max(e0, hw);
        const s1 = s + Math.max(e1, hw);
        out.push({ kind: 'river', water: 'river', s0, s1, wet: [{ s0, s1 }] });
      }
    }
  }
  return out;
}

/** @param {Pt[]} pts */
function bbox(pts) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1 };
}

/**
 * Find every bridge on the drawn routes. Deterministic: route order, then
 * along each route from its start.
 *
 * Decks of one route that overlap (two crossings close together, a river
 * running into a lake the route also crosses, a small island between two
 * channels) become one deck; its piers stand only over the water. A river
 * crossing inside a span's deck is the span's, not drawn twice.
 * @param {BridgeRoute[]} routes the routes as drawn
 * @param {BridgeWater} water
 * @param {BridgeOpts} [opts]
 * @returns {Bridge[]}
 */
export function findBridges(routes, water, opts = {}) {
  const pierSpacing = Math.max(1, opts.pierSpacing ?? BRIDGE_DEFAULTS.pierSpacing);
  const minSpan = opts.minSpan ?? BRIDGE_DEFAULTS.minSpan;
  const bank = opts.bank ?? BRIDGE_DEFAULTS.bank;
  const riverDeck = opts.riverDeck ?? BRIDGE_DEFAULTS.riverDeck;
  const step = clamp(opts.step ?? 0.5, 0.05, 1);
  const rivers = water.rivers ?? [];
  const roadCasing = opts.casing?.road ?? ROUTE_CASING.road;
  const trailCasing = opts.casing?.trail ?? ROUTE_CASING.trail;
  const wet = water.wet;
  /** @type {Bridge[]} */
  const bridges = [];
  for (const route of routes) {
    if (route.pts.length < 2) continue;
    const cum = arcLengths(route.pts);
    const L = cum[cum.length - 1];
    if (L <= 0) continue;
    /** @param {string} reason @param {number} s */
    const reject = (reason, s) => opts.rejects?.push({ routeId: route.id, reason, s });
    const spans = wet ? findSpans(route, cum, wet, { minSpan, step }, reject) : [];
    const crossings = findRiverCrossings(
      route,
      cum,
      rivers,
      wet,
      route.kind === 'trail' ? trailCasing : roadCasing,
      reject,
    ).filter((c) => {
      const mid = (c.s0 + c.s1) / 2;
      const inside = spans.some((sp) => mid >= sp.s0 - bank && mid <= sp.s1 + bank);
      if (inside) reject('in-span', mid);
      return !inside;
    });
    const all = [...spans, ...crossings].sort((a, b) => a.s0 - b.s0);
    /** @type {(Crossing & { d0: number, d1: number })[]} */
    const decks = [];
    for (const c of all) {
      let a = c.s0 - bank;
      let z = c.s1 + bank;
      // A river's ink is narrow: its deck is never shorter than riverDeck,
      // centred on the crossing, along the route.
      if (c.kind === 'river' && z - a < riverDeck) {
        const mid = (c.s0 + c.s1) / 2;
        a = mid - riverDeck / 2;
        z = mid + riverDeck / 2;
      }
      const d0 = Math.max(0, a);
      const d1 = Math.min(L, z);
      const last = decks[decks.length - 1];
      if (last && d0 <= last.d1) {
        last.d1 = Math.max(last.d1, d1);
        last.s1 = Math.max(last.s1, c.s1);
        if (c.kind === 'span') last.kind = 'span';
        if (WATER_RANK[c.water] > WATER_RANK[last.water]) last.water = c.water;
        last.wet = mergeIntervals([...last.wet, ...c.wet]);
      } else decks.push({ ...c, wet: [...c.wet], d0, d1 });
    }
    decks.forEach((d, n) => {
      const pts = slicePolyline(route.pts, cum, d.d0, d.d1);
      /** @type {Pier[]} */
      const piers = [];
      if (d.kind === 'span') {
        for (const w of d.wet) {
          const wl = w.s1 - w.s0;
          const count = Math.floor(wl / pierSpacing);
          const first = w.s0 + (wl - (count - 1) * pierSpacing) / 2;
          for (let k = 0; k < count; k++) {
            const p = pointAt(route.pts, cum, first + k * pierSpacing);
            piers.push({ x: p.x, y: p.y, nx: -p.ty, ny: p.tx });
          }
        }
      }
      bridges.push({
        id: `${route.id}#${n}`,
        kind: d.kind,
        routeId: route.id,
        routeKind: route.kind,
        water: d.water,
        pts,
        a: pts[0],
        b: pts[pts.length - 1],
        length: d.s1 - d.s0,
        deckLength: d.d1 - d.d0,
        piers,
      });
    });
  }
  return bridges;
}

/**
 * Union of intervals, sorted.
 * @param {{ s0: number, s1: number }[]} list
 * @returns {{ s0: number, s1: number }[]}
 */
function mergeIntervals(list) {
  const sorted = [...list].sort((a, b) => a.s0 - b.s0);
  /** @type {{ s0: number, s1: number }[]} */
  const out = [];
  for (const w of sorted) {
    const last = out[out.length - 1];
    if (last && w.s0 <= last.s1) last.s1 = Math.max(last.s1, w.s1);
    else out.push({ ...w });
  }
  return out;
}

/**
 * A polyline moved sideways by `d` (positive = to the left of travel, in
 * screen coordinates with y down: the normal (−ty, tx)). Each vertex moves
 * along the mean of its two segments' normals, mitred and limited.
 * @param {Pt[]} pts @param {number} d
 * @returns {Pt[]}
 */
export function offsetPolyline(pts, d) {
  /** @type {Pt[]} */
  const clean = [];
  for (const p of pts) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) clean.push(p);
  }
  if (clean.length < 2) return clean.map((p) => ({ x: p.x, y: p.y }));
  /** @type {{ nx: number, ny: number }[]} */
  const normals = [];
  for (let i = 1; i < clean.length; i++) {
    const dx = clean[i].x - clean[i - 1].x;
    const dy = clean[i].y - clean[i - 1].y;
    const l = Math.hypot(dx, dy);
    normals.push({ nx: -dy / l, ny: dx / l });
  }
  return clean.map((p, i) => {
    const a = normals[Math.max(0, i - 1)];
    const b = normals[Math.min(normals.length - 1, i)];
    let mx = a.nx + b.nx;
    let my = a.ny + b.ny;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-9) {
      mx = b.nx;
      my = b.ny;
    } else {
      mx /= ml;
      my /= ml;
    }
    const miter = d / Math.max(0.5, mx * b.nx + my * b.ny);
    return { x: p.x + mx * miter, y: p.y + my * miter };
  });
}

/** @param {Pt[]} pts */
function pathD(pts) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join('');
}

/**
 * The unit tangent at either end of a polyline.
 * @param {Pt[]} pts @param {'start' | 'end'} which
 */
function endTangent(pts, which) {
  const cum = arcLengths(pts);
  const L = cum[cum.length - 1];
  const p = pointAt(pts, cum, which === 'start' ? 0 : L);
  return { tx: p.tx, ty: p.ty };
}

/**
 * The bridges in two layers. `under` draws over the water and rivers and under
 * the roads and trails: the paper deck between the edges, so the route draws
 * across it. `over` draws after the roads and trails, so neither a road's
 * casing nor a trail's halo paints over it (the probe on the landed dials,
 * ho-08.8): a paper halo MARK_HALO px round every mark, then the piers, the
 * two edge lines and the four wing ticks. A
 * pier is a pair of solid ink blocks standing `pierReach` out from each deck
 * edge — read as one support passing behind the deck, the plate's way, and
 * never drawn across the road itself. Both layers are '' when there is
 * nothing to draw.
 * @param {Bridge[]} bridges
 * @param {BridgeMarkOpts} [opts]
 * @returns {{ under: string, over: string }}
 */
export function bridgesLayers(bridges, opts = {}) {
  const ink = clamp(opts.ink ?? 1, 0, 1);
  if (ink <= 0 || bridges.length === 0) return { under: '', over: '' };
  const weight = opts.weight ?? BRIDGE_DEFAULTS.bridgeWeight;
  const offset = opts.offset ?? BRIDGE_DEFAULTS.bridgeOffset;
  const trailOffset = opts.trailOffset ?? offset * TRAIL_OFFSET;
  const reach = opts.pierReach ?? BRIDGE_DEFAULTS.pierReach;
  const thick = opts.pierWidth ?? BRIDGE_DEFAULTS.pierWidth;
  const pierWeight = opts.pierWeight ?? weight * 0.75;
  const stroke = `stroke="${REGISTER.ink}" stroke-opacity="${LINE_OPACITY}"`;
  let under = '';
  let over = '';
  // Every halo first, then every mark, so one bridge's halo never cuts another's ink.
  let halo = '';
  const haloStroke = `stroke="${REGISTER.paper}" stroke-linecap="round" stroke-linejoin="round"`;
  for (const b of bridges) {
    if (b.pts.length < 2) continue;
    const before = { under: under.length, halo: halo.length, over: over.length };
    const off = b.routeKind === 'trail' ? trailOffset : offset;
    // A pier: two solid blocks, one beyond each deck edge, so it reads as a
    // support passing behind the deck without crossing the road drawn on it.
    let piers = '';
    for (const p of b.piers) {
      const tx = p.ny;
      const ty = -p.nx;
      const t = thick / 2;
      for (const side of [1, -1]) {
        const nx = p.nx * side;
        const ny = p.ny * side;
        const c = [
          { x: p.x + nx * off - tx * t, y: p.y + ny * off - ty * t },
          {
            x: p.x + nx * (off + reach) - tx * t,
            y: p.y + ny * (off + reach) - ty * t,
          },
          {
            x: p.x + nx * (off + reach) + tx * t,
            y: p.y + ny * (off + reach) + ty * t,
          },
          { x: p.x + nx * off + tx * t, y: p.y + ny * off + ty * t },
        ];
        piers += `${pathD(c)}Z`;
      }
    }
    if (piers) {
      halo +=
        `<path class="bridge-halo" d="${piers}" fill="${REGISTER.paper}" ${haloStroke} ` +
        `stroke-width="${(pierWeight + 2 * MARK_HALO).toFixed(2)}"/>`;
      over +=
        `<path class="bridge-piers" d="${piers}" fill="${REGISTER.ink}" fill-opacity="${LINE_OPACITY}" ` +
        `${stroke} stroke-width="${pierWeight.toFixed(2)}" stroke-linejoin="round"/>`;
    }
    under +=
      `<path class="bridge-deck" d="${pathD(b.pts)}" fill="none" stroke="${REGISTER.paper}" ` +
      `stroke-width="${(2 * off).toFixed(2)}" stroke-linecap="butt" stroke-linejoin="round"/>`;
    const left = offsetPolyline(b.pts, off);
    const right = offsetPolyline(b.pts, -off);
    const wing = Math.max(1.6, off * WING_FRACTION);
    const k = Math.SQRT1_2 * wing;
    const t0 = endTangent(b.pts, 'start');
    const t1 = endTangent(b.pts, 'end');
    let wings = '';
    // Each corner's tick runs back along the route and out to its own side: the abutment's splay.
    for (const [edge, side] of /** @type {[Pt[], number][]} */ ([
      [left, 1],
      [right, -1],
    ])) {
      const s = edge[0];
      const e = edge[edge.length - 1];
      wings +=
        `M${s.x.toFixed(2)},${s.y.toFixed(2)}l${((-t0.tx - t0.ty * side) * k).toFixed(2)},${((-t0.ty + t0.tx * side) * k).toFixed(2)}` +
        `M${e.x.toFixed(2)},${e.y.toFixed(2)}l${((t1.tx - t1.ty * side) * k).toFixed(2)},${((t1.ty + t1.tx * side) * k).toFixed(2)}`;
    }
    halo +=
      `<path class="bridge-halo" d="${pathD(left)}${pathD(right)}${wings}" fill="none" ${haloStroke} ` +
      `stroke-width="${(weight + 2 * MARK_HALO).toFixed(2)}"/>`;
    over +=
      `<path class="bridge-edges" d="${pathD(left)}${pathD(right)}${wings}" fill="none" ${stroke} ` +
      `stroke-width="${weight.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (opts.works) {
      const tagged = (/** @type {string} */ svg, /** @type {number} */ from) => svg.slice(0, from) + tagEnds(svg.slice(from), b.routeId);
      under = tagged(under, before.under);
      halo = tagged(halo, before.halo);
      over = tagged(over, before.over);
    }
  }
  if (!over) return { under: '', over: '' };
  const g = (/** @type {string} */ layer, /** @type {string} */ body) =>
    `<g class="bridges bridges-${layer}" opacity="${ink.toFixed(2)}">${body}</g>`;
  return { under: g('under', under), over: g('over', halo + over) };
}

/**
 * Both bridge layers in one string, under then over — for a plate that draws
 * no routes between them. The map draws the two layers of bridgesLayers
 * either side of its roads and trails.
 * @param {Bridge[]} bridges
 * @param {BridgeMarkOpts} [opts]
 * @returns {string}
 */
export function bridgesSvg(bridges, opts = {}) {
  const { under, over } = bridgesLayers(bridges, opts);
  return under + over;
}

// ── The page's side (ho-08.8 integration) ─────────────────────────────────
// Pure helpers the tester calls, so what it draws and what it reports are
// the same bridges, and the arithmetic is tested here rather than in the page.

/**
 * The routes' drawn half-widths for a set of route dials — the road casing at
 * strength 2 (roadPathSvg: (4.5 + 2·clear) × (0.75 + 0.25·2/3) / 2) and the
 * trail's halo (railAndRungsSvg: (weight + 2·clear) / 2; the bare rail when
 * the halo is off).
 * @param {{ roadClear: number, trailClear: number, trailWeight: number }} t
 * @returns {{ road: number, trail: number }}
 */
export function casingFor(t) {
  const s = 0.75 + 0.25 * (2 / 3);
  return {
    road: ((4.5 + 2 * t.roadClear) * s) / 2,
    trail: (t.trailWeight + 2 * t.trailClear) / 2,
  };
}

/**
 * The rivers as the plate draws them: none when the water's ink is off;
 * otherwise every river of two points or more on its smoothed line, with the
 * plate's stroke widths at the spring and the mouth — and, with the delta
 * dial on, a sea mouth's two painted side channels (`id:delta-0`, `-1`).
 * @param {{ id: string, pts: import('./hydrology.js').RoutePoint[], mouth?: string }[]} rivers
 * @param {{ ink: number, spring: number, mouth: number, delta?: number, sheet?: { width: number, height: number } }} o
 * @returns {BridgeRiver[]}
 */
export function drawnRivers(rivers, o) {
  if (o.ink <= 0) return [];
  /** @type {BridgeRiver[]} */
  const out = [];
  for (const r of rivers) {
    if (r.pts.length < 2) continue;
    const pts = smoothRiver(r.pts);
    out.push({ id: r.id, pts, spring: o.spring, mouth: o.mouth });
    // The delta's two side channels, exactly as riversSvg paints them: at a
    // sea mouth that is not on the sheet's edge, with the fan dial on, the
    // quadratic branches of deltaPath at 0.6 of the mouth's weight (joint
    // review, F4).
    const delta = o.delta ?? 0;
    if (delta <= 0 || r.mouth !== 'sea') continue;
    const end = pts[pts.length - 1];
    const sheet = o.sheet;
    const offSheet =
      sheet != null &&
      (end.x <= 1 || end.y <= 1 || end.x >= sheet.width - 1 || end.y >= sheet.height - 1);
    if (offSheet) continue;
    deltaBranches(deltaPath(pts, delta)).forEach((branch, k) =>
      out.push({
        id: `${r.id}:delta-${k}`,
        pts: branch,
        spring: o.mouth * 0.6,
        mouth: o.mouth * 0.6,
      }),
    );
  }
  return out;
}

/** Points per delta branch when its quadratic is sampled into a polyline. */
const DELTA_SAMPLES = 24;

/**
 * The delta's branches as polylines, read from the path river-map draws
 * (`M x y Q cx cy ex ey`, once per branch) and sampled along each quadratic.
 * @param {string} d deltaPath's output ('' = no fan)
 * @returns {Pt[][]}
 */
export function deltaBranches(d) {
  /** @type {Pt[][]} */
  const out = [];
  const num = '(-?[\\d.]+)';
  const re = new RegExp(`M${num} ${num}Q${num} ${num} ${num} ${num}`, 'g');
  for (const m of d.matchAll(re)) {
    const [x0, y0, cx, cy, x1, y1] = m.slice(1, 7).map(Number);
    /** @type {Pt[]} */
    const pts = [];
    for (let i = 0; i <= DELTA_SAMPLES; i++) {
      const t = i / DELTA_SAMPLES;
      const u = 1 - t;
      pts.push({
        x: u * u * x0 + 2 * u * t * cx + t * t * x1,
        y: u * u * y0 + 2 * u * t * cy + t * t * y1,
      });
    }
    out.push(pts);
  }
  return out;
}

/**
 * Standing water and sea at a point, as the plate draws them: a lake, mountain
 * lake or pond (isWet) when the water's ink is on; the sea when there is one —
 * below the drawn coast (isAbove at COAST_FRACTION of the field's height) and
 * inside the painted sea, the coast-level flood from the sheet's edge
 * (water-map seaMask), so an enclosed low pocket is dry.
 * @param {import('./hydrology.js').Water} water
 * @param {import('./field.js').Heightfield} hf
 * @param {{ lakes: boolean, sea: boolean }} o
 * @returns {(x: number, y: number) => StandingWater | null}
 */
export function drawnWet(water, hf, o) {
  const coast = COAST_FRACTION * hf.max;
  const { cols, rows, cell } = hf;
  // The sea as the plate paints it: ground at or below the coast connected to
  // the sheet's edge (water-map's flood). Low ground the flood never reaches —
  // a pocket a filter sank inland — is dry land on the map (joint review, F2).
  const painted = o.sea ? seaMask(hf, coast) : null;
  /** Does the sea's flood reach a corner of the grid square the point lies in? @param {number} x @param {number} y */
  const flooded = (x, y) => {
    const i0 = Math.max(0, Math.min(cols - 1, Math.floor(x / cell)));
    const j0 = Math.max(0, Math.min(rows - 1, Math.floor(y / cell)));
    const i1 = Math.min(cols - 1, i0 + 1);
    const j1 = Math.min(rows - 1, j0 + 1);
    const m = /** @type {Uint8Array} */ (painted);
    return (
      m[j0 * cols + i0] === 1 ||
      m[j0 * cols + i1] === 1 ||
      m[j1 * cols + i0] === 1 ||
      m[j1 * cols + i1] === 1
    );
  };
  return (x, y) => {
    if (painted && !isAbove(hf, x, y, coast) && flooded(x, y)) return 'sea';
    if (o.lakes && isWet(water, hf, x, y)) return 'lake';
    return null;
  };
}

/**
 * Where a trail's own rungs give way to a bridge: a point within a deck's
 * half-width (and `pad`) of its centreline, along the deck's length — never
 * past its ends, so the rungs resume where the deck lands.
 * @param {Bridge[]} bridges
 * @param {{ offset?: number, trailOffset?: number, pad?: number }} [o]
 * @returns {(x: number, y: number) => boolean}
 */
export function deckBare(bridges, o = {}) {
  const offset = o.offset ?? BRIDGE_DEFAULTS.bridgeOffset;
  const trailOffset = o.trailOffset ?? offset * TRAIL_OFFSET;
  const pad = o.pad ?? 0.5;
  const decks = bridges
    .filter((b) => b.pts.length >= 2)
    .map((b) => ({
      pts: b.pts,
      reach: (b.routeKind === 'trail' ? trailOffset : offset) + pad,
      box: bbox(b.pts),
    }));
  return (x, y) => {
    for (const d of decks) {
      if (
        x < d.box.x0 - d.reach ||
        x > d.box.x1 + d.reach ||
        y < d.box.y0 - d.reach ||
        y > d.box.y1 + d.reach
      )
        continue;
      for (let i = 1; i < d.pts.length; i++) {
        const a = d.pts[i - 1];
        const b = d.pts[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        if (l2 <= 0) continue;
        const t = ((x - a.x) * dx + (y - a.y) * dy) / l2;
        if (t < -1e-9 || t > 1 + 1e-9) continue;
        if (Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) <= d.reach) return true;
      }
    }
    return false;
  };
}

/**
 * The tester's count of what it drew.
 * @param {Bridge[]} bridges
 * @returns {{ bridges: number, river: number, spans: number, piers: number }}
 */
export function bridgeCounts(bridges) {
  return {
    bridges: bridges.length,
    river: bridges.filter((b) => b.kind === 'river').length,
    spans: bridges.filter((b) => b.kind === 'span').length,
    piers: bridges.reduce((n, b) => n + b.piers.length, 0),
  };
}

/**
 * The readout line: 'bridges: N (r river, s spans, p piers)'.
 * @param {Bridge[]} bridges
 * @returns {string}
 */
export function bridgesReadout(bridges) {
  const c = bridgeCounts(bridges);
  return `bridges: ${c.bridges} (${c.river} river, ${c.spans} spans, ${c.piers} piers)`;
}

/**
 * The mask that lets a deck, not the route's casing, set a bridge's width
 * (Andrew's ruling, 2026-12-10). A road's casing is paper 4.8 px each side of
 * its line on the landed dials; drawn over the water it would stand wider
 * than a slender deck. Inside this mask the routes drawn over a deck keep
 * everything within the deck's half-width — rails, infill, the paper between
 * the edges — and lose what lies beyond it, out to their casing and a px more;
 * off the decks nothing changes. Wrap the roads (and trails) in
 * `<g mask="url(#id)">` with this in a `<defs>`. '' when there is no deck.
 * @param {Bridge[]} bridges
 * @param {{ id: string, offset?: number, trailOffset?: number, casing?: { road?: number, trail?: number } }} o
 * @returns {string}
 */
export function casingMask(bridges, o) {
  const offset = o.offset ?? BRIDGE_DEFAULTS.bridgeOffset;
  const trailOffset = o.trailOffset ?? offset * TRAIL_OFFSET;
  const road = o.casing?.road ?? ROUTE_CASING.road;
  const trail = o.casing?.trail ?? ROUTE_CASING.trail;
  let cut = '';
  let keep = '';
  for (const b of bridges) {
    if (b.pts.length < 2) continue;
    const trailing = b.routeKind === 'trail';
    const off = trailing ? trailOffset : offset;
    const band = Math.max(off, trailing ? trail : road) + 1;
    const d = pathD(b.pts);
    cut += `<path d="${d}" fill="none" stroke="#000" stroke-width="${(2 * band).toFixed(2)}" stroke-linecap="butt" stroke-linejoin="round"/>`;
    keep += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${(2 * off).toFixed(2)}" stroke-linecap="butt" stroke-linejoin="round"/>`;
  }
  if (!cut) return '';
  const box = 'x="-10000" y="-10000" width="20000" height="20000"';
  return `<mask id="${o.id}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/>${cut}${keep}</mask>`;
}
