/**
 * Ranges — the family layout math (session 10, "how does a range draw?").
 *
 * The session's synthesis ruling: a range is ONE summed relief surface. Members
 * are placed adjacent — closeness drives how adjacent — and low, wide saddle
 * bumps are injected between connected members so the shared contours pinch
 * across the col instead of a ridge being drawn on top. The ridge is emergent:
 * where the saddle holds high (bonded) the pair reads as one massif; where it
 * drops to a low common floor (suite) peers stand as equals on shared ground;
 * kindred hills never join.
 *
 * Two stages, both pure and seed-deterministic:
 *
 *   layoutUnit    one range → center-relative member offsets along a seeded
 *                 spine (summit at origin, peers alternating outward, sub-peaks
 *                 nested against their anchor, child ranges offset as groups)
 *                 plus the connector list the saddles bind along
 *   layoutRanges  scatter range clusters + rangeless singles across the field
 *                 by extent-aware best-candidate sampling (the ho-05 scatter,
 *                 taught that a cluster needs more room than a lone peak)
 *
 * No DOM, no Indexer, no Gate. The Cartographer assembles RangeUnits from the
 * Indexer's family API and passes pure data in (CLAUDE.md boundary).
 */

import { mulberry32, hashSeed } from './field.js';

/**
 * @typedef {Object} RangeMember
 * @property {string} id
 * @property {number} importance
 * @property {'peak' | 'sub-peak'} role
 * @property {string | null} anchorId For sub-peaks: the sibling (peak_of) or
 *   family summit to nest against; null falls back to the layout summit.
 */

/**
 * @typedef {Object} RangeUnit
 * @property {string} id family id
 * @property {'bonded' | 'shared-code' | 'suite' | 'kindred'} closeness
 * @property {string | null} summitId the family's peak_id (null = peer family)
 * @property {RangeMember[]} members direct members (child members live on children)
 * @property {RangeUnit[]} children nested ranges, one level deep
 */

/**
 * @typedef {Object} RangeConnector A member pair a saddle binds.
 * @property {string} a
 * @property {string} b
 * @property {'sub' | 'bonded' | 'shared-code' | 'suite' | 'kindred'} grade
 *   'sub' = subordination (the col stays high regardless of closeness);
 *   otherwise the family's closeness — the saddle-height ladder.
 */

/**
 * @typedef {Object} RangeLayoutOpts
 * @property {number} [width] Field width (the scatter's bounds).
 * @property {number} [height] Field height.
 * @property {number} [margin] Keep-out border for cluster centers.
 * @property {number} [candidates] Best-candidate darts per item.
 * @property {number} [radiusBase] Massif radius at importance 0 (ho-05 convention).
 * @property {number} [radiusScale] Added radius per importance point.
 * @property {number} [rangePeerGap] Peer spacing factor × (rA + rB), scaled by closeness.
 * @property {number} [rangeSubNest] Sub-peak distance as a fraction of its anchor's radius.
 * @property {number} [rangeChildGap] Child-range separation factor × (coreExtent + childExtent).
 * @property {{ x: number, y: number, w: number, h: number }[]} [reserves] Furniture keep-outs.
 * @property {{ x: number, y: number, w: number, h: number }[]} [keepOut] Ground that will be
 *   sea (ho-08.3: the archipelago's region). Stricter than `reserves`, which
 *   only turns away a cluster's CENTER: here every member's summit, and the
 *   middle of every saddle, stays `keepOutPad` clear — a summit inside would
 *   be drowned when the land is rolled down. Absent, the scatter is exactly
 *   what it was.
 * @property {number} [keepOutPad] Clearance around each keep-out, in px.
 * @property {number} [pairGap] ho-08.4: a rangeless twin's distance from its partner, summit to summit, as a
 *   fraction of the two radii added together. 0 (the default) = the twin stays where the scatter put it.
 */

/** Layout defaults — the session-10 tuner openings, dialed by feel on the tester. */
const RANGE_DEFAULTS = {
  width: 1000,
  height: 620,
  margin: 70,
  // More darts than the ho-05 scatter's 12: a cluster's footprint is far larger
  // than a lone peak's, so finding clearance needs a wider search.
  candidates: 26,
  radiusBase: 12,
  radiusScale: 8,
  rangePeerGap: 0.42,
  rangeSubNest: 0.75,
  rangeChildGap: 0.55,
};

/**
 * How closeness scales the peer gap — the massif / shared-ridge / named-range /
 * scattered-hills ladder as spacing. Multiplies `rangePeerGap`.
 * @type {Record<'bonded' | 'shared-code' | 'suite' | 'kindred', number>}
 */
export const CLOSENESS_SPREAD = Object.freeze({
  bonded: 0.7,
  'shared-code': 0.85,
  suite: 1.0,
  kindred: 1.35,
});

/** With a keep-out in force, how many times the usual darts an item may throw before it gives up. */
const KEEP_OUT_PATIENCE = 60;

/** @param {RangeLayoutOpts} [opts] @returns {typeof RANGE_DEFAULTS & RangeLayoutOpts} */
function withDefaults(opts) {
  return { ...RANGE_DEFAULTS, ...opts };
}

/** The ho-05 radius convention — a member's massif footprint. @param {number} importance @param {ReturnType<typeof withDefaults>} o */
const radiusOf = (importance, o) => o.radiusBase + importance * o.radiusScale;

/**
 * @typedef {Object} UnitLayout
 * @property {Map<string, { x: number, y: number }>} offsets center-relative member positions
 * @property {RangeConnector[]} connectors
 * @property {number} extent max |offset| + member radius — the cluster's footprint radius
 */

/**
 * Lay out one range's members relative to its own center. Deterministic from
 * (unit.id, seed). The summit sits at the origin; peers alternate outward along
 * a seeded spine so the range reads as a spine of summits, not a rosette;
 * sub-peaks nest close against their anchor's flank; child ranges are laid out
 * recursively and offset as whole groups around the parent's core.
 * @param {RangeUnit} unit
 * @param {number} seed
 * @param {RangeLayoutOpts} [opts]
 * @returns {UnitLayout}
 */
export function layoutUnit(unit, seed, opts) {
  const o = withDefaults(opts);
  const rng = mulberry32(hashSeed(`range:${unit.id}`, seed));
  /** @type {Map<string, { x: number, y: number }>} */
  const offsets = new Map();
  /** @type {RangeConnector[]} */
  const connectors = [];
  /** @type {Map<string, RangeMember>} */
  const byId = new Map(unit.members.map((m) => [m.id, m]));

  // The layout summit: the family's peak_id when it is a direct member, else
  // the tallest member (peer families like Kekkai and Edelmore have no
  // peak_id — the tallest anchors the spine without owning the range).
  const tallest = [...unit.members].sort(
    (m, n) => n.importance - m.importance || (m.id < n.id ? -1 : 1),
  )[0];
  const summit = (unit.summitId != null && byId.get(unit.summitId)) || tallest;

  const spread = CLOSENESS_SPREAD[unit.closeness] * o.rangePeerGap;
  const spine = rng() * Math.PI; // undirected spine direction
  if (summit) offsets.set(summit.id, { x: 0, y: 0 });

  // Peers alternate along the spine: slots +1, −1, +2, −2 … so a suite reads
  // as a chain of summits. Each connects to its inward neighbor on the same
  // side — the chain the shared contours pinch along.
  const peers = unit.members.filter((m) => m.role === 'peak' && m !== summit);
  /** @type {{ pos: string | null, neg: string | null }} */
  const inward = { pos: summit ? summit.id : null, neg: summit ? summit.id : null };
  peers.forEach((p, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const slot = Math.floor(i / 2) + 1;
    const rSum = summit ? radiusOf(summit.importance, o) : radiusOf(p.importance, o);
    const d = slot * spread * (rSum + radiusOf(p.importance, o)) * (0.9 + rng() * 0.2);
    const ang = spine + (side > 0 ? 0 : Math.PI) + (rng() - 0.5) * 0.7;
    offsets.set(p.id, { x: Math.cos(ang) * d, y: Math.sin(ang) * d });
    const prev = side > 0 ? inward.pos : inward.neg;
    if (prev != null) connectors.push({ a: prev, b: p.id, grade: unit.closeness });
    if (side > 0) inward.pos = p.id;
    else inward.neg = p.id;
  });

  // Sub-peaks nest against their anchor (peak_of sibling, else the summit),
  // spread evenly around it with a seeded start. The col to the anchor stays
  // high — grade 'sub' — which is what makes a shoulder a shoulder.
  const subs = unit.members.filter((m) => m.role === 'sub-peak' && m !== summit);
  /** @type {Map<string, RangeMember[]>} */
  const subsByAnchor = new Map();
  for (const s of subs) {
    const anchor = (s.anchorId != null && byId.get(s.anchorId)) || summit;
    if (!anchor || anchor === s) continue;
    subsByAnchor.set(anchor.id, [...(subsByAnchor.get(anchor.id) ?? []), s]);
  }
  for (const [anchorId, group] of subsByAnchor) {
    const anchor = /** @type {RangeMember} */ (byId.get(anchorId));
    const at = offsets.get(anchorId) ?? { x: 0, y: 0 };
    const start = rng() * 2 * Math.PI;
    group.forEach((s, i) => {
      const ang = start + (i * 2 * Math.PI) / group.length + (rng() - 0.5) * 0.5;
      const d = o.rangeSubNest * radiusOf(anchor.importance, o) * (0.9 + rng() * 0.2);
      offsets.set(s.id, { x: at.x + Math.cos(ang) * d, y: at.y + Math.sin(ang) * d });
      connectors.push({ a: anchorId, b: s.id, grade: 'sub' });
    });
  }

  const extentOf = (/** @type {Map<string, {x:number,y:number}>} */ pos, /** @type {Map<string, RangeMember>} */ mem) => {
    let e = 0;
    for (const [id, p] of pos) {
      const m = mem.get(id);
      const r = m ? radiusOf(m.importance, o) : 0;
      e = Math.max(e, Math.hypot(p.x, p.y) + r);
    }
    return e;
  };
  const coreExtent = extentOf(offsets, byId);

  // Child ranges lay out recursively, then offset as whole groups around the
  // parent core. No connector crosses the parent boundary: the parent binds by
  // name rank and proximity alone (session 10 — never enclosure, never a drawn
  // tie), so Kṣetra-Ops reads as territory containing two named groups.
  let extent = coreExtent;
  const kids = unit.children.filter((c) => c.members.length > 0 || c.children.length > 0);
  const childStart = rng() * 2 * Math.PI;
  kids.forEach((child, i) => {
    const kid = layoutUnit(child, seed, opts);
    const ang = childStart + (i * 2 * Math.PI) / kids.length + (rng() - 0.5) * 0.4;
    const d = o.rangeChildGap * (coreExtent + kid.extent) + (coreExtent === 0 ? kid.extent * 0.4 : 0);
    const cx = Math.cos(ang) * d;
    const cy = Math.sin(ang) * d;
    for (const [id, p] of kid.offsets) offsets.set(id, { x: cx + p.x, y: cy + p.y });
    connectors.push(...kid.connectors);
    extent = Math.max(extent, Math.hypot(cx, cy) + kid.extent);
  });

  return { offsets, connectors, extent };
}

/**
 * @typedef {Object} RangesLayout
 * @property {Map<string, { x: number, y: number }>} pos every member and single, by work id
 * @property {RangeConnector[]} connectors all saddle pairs across all ranges
 * @property {boolean} clear whether every item found a seat clear of the keep-outs (always true without one)
 */

/**
 * Scatter range clusters and rangeless singles across the field. The ho-05
 * best-candidate scatter, extent-aware: a dart's score is its clearance —
 * distance to each placed item minus both footprints — so a big suite earns
 * the room its spine needs and a lone hill packs into the gaps. Larger items
 * place first. Deterministic from the seed; positions do not depend on filter
 * state (the ho-05 invariants hold).
 * @param {RangeUnit[]} units top-level ranges (children nested inside)
 * @param {{ id: string, importance: number }[]} singles rangeless peaks
 * @param {number} seed
 * @param {RangeLayoutOpts} [opts]
 * @returns {RangesLayout}
 */
export function layoutRanges(units, singles, seed, opts) {
  const o = withDefaults(opts);
  const rnd = mulberry32(hashSeed('ranges-scatter', seed));

  /** @type {{ key: string, extent: number, layout: UnitLayout | null, single: { id: string, importance: number } | null }[]} */
  const items = [
    ...units.map((u) => {
      const layout = layoutUnit(u, seed, opts);
      return { key: `range:${u.id}`, extent: layout.extent, layout, single: null };
    }),
    ...singles.map((s) => ({
      key: `single:${s.id}`,
      extent: radiusOf(s.importance, o),
      layout: null,
      single: s,
    })),
  ].sort((a, b) => b.extent - a.extent || (a.key < b.key ? -1 : 1));

  const rsvs = o.reserves ?? [];
  const inReserve = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ standoff) =>
    rsvs.some(
      (r) =>
        px >= r.x - standoff &&
        px <= r.x + r.w + standoff &&
        py >= r.y - standoff &&
        py <= r.y + r.h + standoff,
    );

  const kos = o.keepOut ?? [];
  const koPad = o.keepOutPad ?? 0;
  /** Is every one of the item's points, with the item centered here, clear of the keep-outs? */
  const clearOfKeepOut = (/** @type {{ x: number, y: number }[]} */ pts, /** @type {number} */ cx, /** @type {number} */ cy) =>
    kos.every((r) =>
      pts.every(
        (q) =>
          cx + q.x < r.x - koPad || cx + q.x > r.x + r.w + koPad || cy + q.y < r.y - koPad || cy + q.y > r.y + r.h + koPad,
      ),
    );

  /** @type {{ x: number, y: number, extent: number }[]} */
  const placed = [];
  /** @type {Map<string, { x: number, y: number }>} */
  const pos = new Map();
  /** @type {RangeConnector[]} */
  const connectors = [];
  let clear = true;

  for (const item of items) {
    // What must stay out of a keep-out: each summit and each saddle's middle.
    /** @type {{ x: number, y: number }[]} */
    const pts = [{ x: 0, y: 0 }];
    if (kos.length > 0 && item.layout) {
      pts.push(...item.layout.offsets.values());
      for (const c of item.layout.connectors) {
        const a = item.layout.offsets.get(c.a);
        const b = item.layout.offsets.get(c.b);
        if (a && b) pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
    // The edge keep-out grows with the item's footprint, clamped so a giant
    // cluster still has somewhere legal to stand.
    const emX = Math.min(o.margin + item.extent * 0.55, (o.width - 60) / 2);
    const emY = Math.min(o.margin + item.extent * 0.55, (o.height - 60) / 2);
    const spanX = o.width - 2 * emX;
    const spanY = o.height - 2 * emY;
    let bx = emX;
    let by = emY;
    let best = -Infinity;
    // With a keep-out in force an item is never left without a legal seat for
    // want of darts: the throw goes on, well past the usual count, until one
    // lands clear. (Without one this is the usual count exactly.)
    const tries = Math.max(1, o.candidates);
    const limit = kos.length > 0 ? tries * KEEP_OUT_PATIENCE : tries;
    for (let c = 0; c < limit && (c < tries || best === -Infinity); c++) {
      const px = emX + rnd() * spanX;
      const py = emY + rnd() * spanY;
      if (inReserve(px, py, 30 + item.extent * 0.3)) continue;
      if (!clearOfKeepOut(pts, px, py)) continue;
      let clearance = Infinity;
      for (const q of placed) {
        const d = Math.hypot(px - q.x, py - q.y) - (item.extent + q.extent);
        if (d < clearance) clearance = d;
      }
      if (clearance > best) {
        best = clearance;
        bx = px;
        by = py;
      }
    }
    if (best === -Infinity && kos.length > 0) clear = false;
    placed.push({ x: bx, y: by, extent: item.extent });
    if (item.layout) {
      for (const [id, off] of item.layout.offsets) pos.set(id, { x: bx + off.x, y: by + off.y });
      connectors.push(...item.layout.connectors);
    } else if (item.single) {
      pos.set(item.single.id, { x: bx, y: by });
    }
  }

  return { pos, connectors, clear };
}

/**
 * @typedef {Object} SaddleOpts
 * @property {number} [saddleSub] Col height for subordination — a shoulder's col stays high.
 * @property {number} [saddleBonded] The massif grade — the pair barely dips.
 * @property {number} [saddleShared] The shared-ridge grade.
 * @property {number} [saddleSuite] The named-range grade — peers on a low common floor.
 * @property {number} [saddleWidth] Saddle bump radius as a fraction of the gap it spans.
 */

/** Saddle-height defaults — the closeness ladder, tellable apart without the key. */
export const SADDLE_DEFAULTS = Object.freeze({
  saddleSub: 0.75,
  saddleBonded: 0.62,
  saddleShared: 0.48,
  saddleSuite: 0.32,
  saddleWidth: 0.62,
});

/**
 * The saddle fraction for a connector grade — how high the col holds between
 * the two members, as a fraction of the LOWER summit's amplitude. Kindred
 * hills never join.
 * @param {RangeConnector['grade']} grade
 * @param {SaddleOpts} [opts]
 * @returns {number}
 */
export function saddleFraction(grade, opts) {
  const o = { ...SADDLE_DEFAULTS, ...opts };
  switch (grade) {
    case 'sub':
      return o.saddleSub;
    case 'bonded':
      return o.saddleBonded;
    case 'shared-code':
      return o.saddleShared;
    case 'suite':
      return o.saddleSuite;
    default:
      return 0; // kindred — scattered hills, no col
  }
}

/**
 * Saddle pseudo-peaks for the heightfield. For each connector whose endpoints
 * are both standing (amplitude > 0), a low, wide bump at the midpoint whose
 * height is saddleFraction × the lower endpoint — so the shared contours close
 * around the pair and pinch at the col, and the ridge appears without being
 * drawn. Skipped entirely while either endpoint has not risen (the emergence
 * animation grows the saddle with the later member, for free). These enter
 * buildHeightfield ONLY — never the returned peaks, so no beacon, no label,
 * no town seats against one.
 * @param {RangeConnector[]} connectors
 * @param {Map<string, { x: number, y: number, amplitude: number }>} standing
 *   placed, amplitude-weighted members (post filter + emergence scaling)
 * @param {SaddleOpts} [opts]
 * @returns {import('./field.js').PositionedPeak[]}
 */
export function saddlePeaks(connectors, standing, opts) {
  const o = { ...SADDLE_DEFAULTS, ...opts };
  /** @type {import('./field.js').PositionedPeak[]} */
  const out = [];
  for (const c of connectors) {
    const a = standing.get(c.a);
    const b = standing.get(c.b);
    if (!a || !b || a.amplitude <= 0 || b.amplitude <= 0) continue;
    const frac = saddleFraction(c.grade, o);
    if (frac <= 0) continue;
    const gap = Math.hypot(a.x - b.x, a.y - b.y);
    out.push({
      id: `saddle:${c.a}|${c.b}`,
      importance: 0,
      amplitude: frac * Math.min(a.amplitude, b.amplitude),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      radius: Math.max(10, gap * o.saddleWidth),
    });
  }
  return out;
}

/** How many bearings around the senior summit are tried for the seat beside it. */
const BESIDE_BEARINGS = 72;

/**
 * A seat beside a summit (ho-08.4): where a rangeless twin stands so that it
 * and its partner are neighbours and the ground between them holds a col of
 * its own. The seat is on the circle `pairGap × (rSenior + rMover)` around
 * the senior summit, at the bearing that leaves the most room to every other
 * summit — room measured as the scatter measures it, distance less both
 * footprints. It keeps inside the scatter's margin, out of the furniture and
 * out of any keep-out. Nothing else is moved, and nothing is consulted but
 * positions: the seat is a property of the seed.
 *
 * Null when the dial is zero or no bearing is legal — the mover then stays
 * where the scatter put it.
 * @param {{ x: number, y: number, importance: number }} senior
 * @param {{ importance: number }} mover
 * @param {{ x: number, y: number, importance: number }[]} others every other summit on the main land
 * @param {RangeLayoutOpts} [opts]
 * @returns {{ x: number, y: number } | null}
 */
export function seatBeside(senior, mover, others, opts) {
  const o = withDefaults(opts);
  const gap = o.pairGap ?? 0;
  if (!(gap > 0)) return null;
  const rMover = radiusOf(mover.importance, o);
  const dist = gap * (radiusOf(senior.importance, o) + rMover);
  const standoff = 30 + rMover * 0.3; // the scatter's own furniture standoff
  const pad = o.keepOutPad ?? 0;
  /** @param {{ x: number, y: number, w: number, h: number }} r @param {number} by @param {number} x @param {number} y */
  const inside = (r, by, x, y) => x >= r.x - by && x <= r.x + r.w + by && y >= r.y - by && y <= r.y + r.h + by;
  /** @type {{ x: number, y: number } | null} */
  let best = null;
  let bestRoom = -Infinity;
  for (let k = 0; k < BESIDE_BEARINGS; k++) {
    const a = (k / BESIDE_BEARINGS) * 2 * Math.PI;
    const x = senior.x + Math.cos(a) * dist;
    const y = senior.y + Math.sin(a) * dist;
    if (x < o.margin || y < o.margin || x > o.width - o.margin || y > o.height - o.margin) continue;
    if ((o.reserves ?? []).some((r) => inside(r, standoff, x, y))) continue;
    if ((o.keepOut ?? []).some((r) => inside(r, pad, x, y))) continue;
    let room = Infinity;
    for (const q of others) {
      const d = Math.hypot(x - q.x, y - q.y) - (rMover + radiusOf(q.importance, o));
      if (d < room) room = d;
    }
    if (room > bestRoom) {
      bestRoom = room;
      best = { x, y };
    }
  }
  return best;
}
