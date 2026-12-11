import { describe, it, expect } from 'vitest';
import {
  findBridges,
  MARK_HALO,
  bridgesSvg,
  bridgesLayers,
  BRIDGE_DEFAULTS,
  TRAIL_OFFSET,
  ROUTE_CASING,
  CASING_RUN,
  casingFor,
  casingMask,
  deltaBranches,
  drawnRivers,
  drawnWet,
  deckBare,
  bridgeCounts,
  bridgesReadout,
  ISLET_MERGE,
  arcLengths,
  pointAt,
  slicePolyline,
  segmentHit,
  offsetPolyline,
} from '../src/bridges.js';
import { REGISTER } from '../src/register.js';
import { smoothRiver, deltaPath } from '../src/river-map.js';
import { LANDED_TUNERS } from '../src/landed.js';

/** @typedef {import('../src/bridges.js').BridgeRoute} BridgeRoute */
/** @typedef {import('../src/bridges.js').BridgeRiver} BridgeRiver */

/** A typed rejects log. @returns {{ routeId: string, reason: string, s: number }[]} */
const log = () => [];

/**
 * A straight route, sampled every `every` px.
 * @param {string} id @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
 * @param {{ kind?: 'road' | 'trail', every?: number }} [o]
 * @returns {BridgeRoute}
 */
function line(id, x0, y0, x1, y1, o = {}) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.round(len / (o.every ?? 5)));
  const pts = [];
  for (let i = 0; i <= n; i++)
    pts.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n });
  return { id, kind: o.kind ?? 'road', pts };
}

/** A vertical river at x, top to bottom. @returns {BridgeRiver} */
function river(x = 50, spring = 1.6, mouth = 1.6) {
  return {
    id: 'r',
    pts: [
      { x, y: 0 },
      { x, y: 50 },
      { x, y: 100 },
    ],
    spring,
    mouth,
  };
}

/**
 * Standing water: a vertical band between x0 and x1 with optional dry islands.
 * @param {number} x0 @param {number} x1 @param {'lake' | 'sea'} [kind]
 * @param {[number, number][]} [islands]
 */
function band(x0, x1, kind = 'lake', islands = []) {
  return (/** @type {number} */ x) =>
    x > x0 && x < x1 && !islands.some(([a, b]) => x > a && x < b) ? kind : null;
}

describe('findBridges — river crossings', () => {
  it('bridges a narrow river once, centred on it, recognisably long, with no piers', () => {
    const [b, ...rest] = findBridges([line('road', 0, 50, 100, 50)], {
      rivers: [river()],
    });
    expect(rest).toHaveLength(0);
    expect(b.kind).toBe('river');
    expect(b.water).toBe('river');
    expect(b.routeKind).toBe('road');
    expect(b.id).toBe('road#0');
    expect(b.length).toBeCloseTo(1.6, 1);
    // The wet run and a bank each side is 7.6 px; a river deck is never shorter than riverDeck.
    expect(1.6 + 2 * BRIDGE_DEFAULTS.bank).toBeLessThan(BRIDGE_DEFAULTS.riverDeck);
    expect(b.deckLength).toBeCloseTo(BRIDGE_DEFAULTS.riverDeck, 1);
    expect((b.a.x + b.b.x) / 2).toBeCloseTo(50, 1);
    expect(b.a.x).toBeLessThan(50 - 0.8 - 2.9); // the deck lands beyond the ink on both banks
    expect(b.b.x).toBeGreaterThan(50 + 0.8 + 2.9);
    expect(b.piers).toHaveLength(0);
  });

  it('widens the deck where the river is wider (the taper, by arc-length fraction)', () => {
    const r = river(50, 0.5, 4);
    const near = findBridges([line('a', 0, 5, 100, 5)], { rivers: [r] }, { riverDeck: 0 })[0];
    const far = findBridges([line('b', 0, 95, 100, 95)], { rivers: [r] }, { riverDeck: 0 })[0];
    expect(far.deckLength).toBeGreaterThan(near.deckLength + 2);
  });

  it('lengthens the wet run for an oblique crossing', () => {
    const r = { ...river(50, 4, 4) };
    const square = findBridges([line('a', 0, 50, 100, 50)], { rivers: [r] })[0];
    const skew = findBridges([line('b', 0, 20, 100, 80)], { rivers: [r] })[0];
    expect(skew.length).toBeGreaterThan(square.length);
  });

  it('refuses a road that drifts across the river under its own casing (parallel)', () => {
    // 10 px across in 100 px of road: the river stays under the road's casing (4.8 px + its ink)
    // for some 56 px — more than CASING_RUN casing widths — so the drawn road hides it.
    const rejects = log();
    const out = findBridges([line('p', 45, 0, 55, 100)], { rivers: [river()] }, { rejects });
    expect(out).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['parallel']);
  });

  it('bridges a shallow crossing from bank to bank — no angle veto (joint review, F3)', () => {
    // A trail across the river at about 15 degrees: it leaves the ink on both sides, on opposite banks.
    const rejects = log();
    const out = findBridges(
      [line('s', 40, 0, 60, 75, { kind: 'trail' })],
      { rivers: [river()] },
      { rejects },
    );
    expect(rejects).toEqual([]);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('river');
    // The wet run is the ink crossed slantwise: 1.6 px of ink over sin(15 degrees).
    const sin = 75 / Math.hypot(20, 75) === 0 ? 0 : 20 / Math.hypot(20, 75);
    expect(out[0].length).toBeCloseTo(1.6 / sin, 0);
    expect(out[0].deckLength).toBeGreaterThanOrEqual(BRIDGE_DEFAULTS.riverDeck);
    // The same crossing as a road: its wide casing still lets the river show beside it, and it bridges too.
    expect(findBridges([line('s', 40, 0, 60, 75)], { rivers: [river()] })).toHaveLength(1);
  });

  it("refuses a route that runs inside the river's ink for a long way (parallel)", () => {
    const rejects = log();
    const out = findBridges(
      [line('i', 49.7, 0, 50.3, 100, { kind: 'trail' })],
      { rivers: [river()] },
      { rejects, casing: { trail: 0 } },
    );
    expect(out).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['parallel']);
  });

  it('refuses a dip across the centreline that never reaches the far bank (tangent)', () => {
    // Real seed 21's Ho System–Hōzō trail did this: 0.26 px past the centreline of a 0.6 px half-width river, and back.
    const rejects = log();
    const route = {
      id: 'd',
      kind: /** @type {const} */ ('trail'),
      pts: [
        { x: 0, y: 30 },
        { x: 49, y: 48 },
        { x: 50.4, y: 50 },
        { x: 49, y: 52 },
        { x: 0, y: 70 },
      ],
    };
    expect(findBridges([route], { rivers: [river()] }, { rejects })).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['tangent', 'tangent']);
  });

  it('refuses a route that touches the river and turns back (tangent)', () => {
    const rejects = log();
    const route = {
      id: 't',
      kind: /** @type {const} */ ('road'),
      pts: [
        { x: 0, y: 0 },
        { x: 50, y: 50 },
        { x: 0, y: 100 },
      ],
    };
    const out = findBridges([route], { rivers: [river()] }, { rejects });
    expect(out).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toContain('tangent');
  });

  it('draws nothing for a route that only runs beside a river', () => {
    expect(findBridges([line('b', 47, 0, 47, 100)], { rivers: [river()] })).toHaveLength(0);
  });

  it('refuses a crossing at the route’s own end (a seat in the river)', () => {
    const rejects = log();
    expect(
      findBridges([line('e', 50, 50, 100, 50)], { rivers: [river()] }, { rejects }),
    ).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toContain('open-end');
  });

  it('merges repeated crossings of one river close together into one deck', () => {
    // A route that wiggles across the river three times within a few px.
    const route = {
      id: 'w',
      kind: /** @type {const} */ ('road'),
      pts: [
        { x: 0, y: 50 },
        { x: 52, y: 50 },
        { x: 48, y: 52 },
        { x: 52, y: 54 },
        { x: 100, y: 54 },
      ],
    };
    const out = findBridges([route], { rivers: [river()] });
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('river');
  });

  it('refuses a river crossing under the sea or a lake, where the river is not drawn', () => {
    // A coast-hugging road: the sea covers its start and the river's run to it, so neither a span
    // (the road starts in the water) nor a river bridge (the river is painted over) is drawn.
    const rejects = log();
    const out = findBridges(
      [line('c', 0, 50, 100, 50)],
      { rivers: [river()], wet: band(-10, 55, 'sea') },
      { rejects },
    );
    expect(out).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['open-end', 'under-water']);
  });

  it('refuses a road that runs along a river under its casing and crosses it there (parallel)', () => {
    // Along x = 47 for 50 px, 3 px off the river — inside a road's casing — then across at a steep angle.
    expect(3).toBeLessThan(ROUTE_CASING.road);
    expect(3).toBeGreaterThan(ROUTE_CASING.trail + 0.8);
    expect(50).toBeGreaterThan(CASING_RUN * 2 * ROUTE_CASING.road);
    const pts = [
      { x: 0, y: 0 },
      { x: 47, y: 10 },
      { x: 47, y: 60 },
      { x: 53, y: 62 },
      { x: 100, y: 100 },
    ];
    const rejects = log();
    const road = { id: 'r', kind: /** @type {const} */ ('road'), pts };
    expect(findBridges([road], { rivers: [river()] }, { rejects })).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['parallel']);
    // A trail's halo is narrow: the river shows beside it, and the crossing is a bridge.
    const trail = { id: 't', kind: /** @type {const} */ ('trail'), pts };
    expect(findBridges([trail], { rivers: [river()] })).toHaveLength(1);
    // The casing dial: a road drawn as narrow as a trail bridges it too.
    expect(findBridges([road], { rivers: [river()] }, { casing: { road: 1.9 } })).toHaveLength(1);
    // And at 0 the casing test is off.
    expect(findBridges([road], { rivers: [river()] }, { casing: { road: 0 } })).toHaveLength(1);
  });

  it("a river deck is never shorter than riverDeck, and never runs past the route's ends", () => {
    const r = [river()];
    expect(
      findBridges([line('a', 0, 50, 100, 50)], { rivers: r }, { riverDeck: 20 })[0].deckLength,
    ).toBeCloseTo(20, 1);
    // A deck already longer than the minimum keeps its own length.
    expect(
      findBridges([line('a', 0, 50, 100, 50)], { rivers: r }, { riverDeck: 2 })[0].deckLength,
    ).toBeCloseTo(1.6 + 2 * BRIDGE_DEFAULTS.bank, 1);
    // The route ends 4 px past the river — inside a road's casing of it — and the crossing is still
    // a bridge (the casing run test proves a run only where the route goes on): the deck stops at its end.
    const [b] = findBridges([line('e', 0, 50, 54, 50, { every: 1 })], { rivers: r });
    expect(b.b.x).toBeCloseTo(54, 6);
    expect(b.a.x).toBeCloseTo(50 - BRIDGE_DEFAULTS.riverDeck / 2, 1);
  });

  it('two separate rivers give two bridges in order along the route', () => {
    const out = findBridges([line('two', 0, 50, 200, 50)], {
      rivers: [river(140), river(60)],
    });
    expect(out.map((b) => b.id)).toEqual(['two#0', 'two#1']);
    expect(out[0].a.x).toBeLessThan(out[1].a.x);
  });

  it('skips rivers too short to draw and rivers far from the route', () => {
    const stub = { id: 's', pts: [{ x: 50, y: 50 }], spring: 1, mouth: 1 };
    const far = {
      id: 'f',
      pts: [
        { x: 500, y: 0 },
        { x: 500, y: 100 },
      ],
      spring: 1,
      mouth: 1,
    };
    expect(findBridges([line('a', 0, 50, 100, 50)], { rivers: [stub, far] })).toHaveLength(0);
  });
});

describe('findBridges — spans over lake and sea', () => {
  it('a long lake crossing gets a span with piers spaced by map distance', () => {
    const [b, ...rest] = findBridges([line('long', 0, 50, 160, 50)], {
      wet: band(30, 130),
    });
    expect(rest).toHaveLength(0);
    expect(b.kind).toBe('span');
    expect(b.water).toBe('lake');
    expect(b.length).toBeCloseTo(100, 1);
    expect(b.deckLength).toBeCloseTo(100 + 2 * BRIDGE_DEFAULTS.bank, 1);
    const xs = b.piers.map((p) => p.x);
    expect(xs).toHaveLength(Math.floor(100 / BRIDGE_DEFAULTS.pierSpacing));
    for (let i = 1; i < xs.length; i++)
      expect(xs[i] - xs[i - 1]).toBeCloseTo(BRIDGE_DEFAULTS.pierSpacing, 1);
    // Centred, never at an abutment.
    expect((xs[0] + xs[xs.length - 1]) / 2).toBeCloseTo(80, 1);
    expect(xs[0] - 30).toBeGreaterThanOrEqual(BRIDGE_DEFAULTS.pierSpacing / 2 - 0.1);
    expect(130 - xs[xs.length - 1]).toBeGreaterThanOrEqual(BRIDGE_DEFAULTS.pierSpacing / 2 - 0.1);
    // Piers lie across the route.
    expect(Math.abs(b.piers[0].ny)).toBeCloseTo(1, 5);
  });

  it('pier positions survive a change in route sampling', () => {
    const coarse = findBridges([line('a', 0, 50, 160, 50, { every: 20 })], {
      wet: band(30, 130),
    })[0];
    const fine = findBridges([line('a', 0, 50, 160, 50, { every: 1 })], {
      wet: band(30, 130),
    })[0];
    expect(fine.piers.map((p) => p.x.toFixed(1))).toEqual(coarse.piers.map((p) => p.x.toFixed(1)));
  });

  it('the pier interval dial moves the piers', () => {
    const b = findBridges(
      [line('a', 0, 50, 160, 50)],
      { wet: band(30, 130) },
      { pierSpacing: 12 },
    )[0];
    expect(b.piers).toHaveLength(8);
  });

  it('a short span (under one pier interval) is deck and wings only', () => {
    const b = findBridges([line('a', 0, 50, 100, 50)], {
      wet: band(40, 55),
    })[0];
    expect(b.kind).toBe('span');
    expect(b.piers).toHaveLength(0);
  });

  it('a sea crossing is a sea span', () => {
    expect(findBridges([line('s', 0, 50, 160, 50)], { wet: band(30, 130, 'sea') })[0].water).toBe(
      'sea',
    );
  });

  it('draws nothing on dry land, with or without water given', () => {
    expect(findBridges([line('d', 0, 50, 160, 50)], { wet: () => null, rivers: [] })).toEqual([]);
    expect(findBridges([line('d', 0, 50, 160, 50)], {})).toEqual([]);
  });

  it('refuses a wet run shorter than minSpan', () => {
    const rejects = log();
    expect(
      findBridges([line('a', 0, 50, 100, 50)], { wet: band(50, 52) }, { rejects }),
    ).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['short']);
  });

  it('refuses a route that starts or ends in the water', () => {
    const rejects = log();
    expect(
      findBridges([line('a', 0, 50, 100, 50)], { wet: band(-10, 40) }, { rejects }),
    ).toHaveLength(0);
    expect(
      findBridges([line('b', 0, 50, 100, 50)], { wet: band(60, 120) }, { rejects }),
    ).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['open-end', 'open-end']);
  });

  it('refuses a shore graze — water on one flank only (tangent)', () => {
    // A round lake whose top the route clips: a chord of ~13 px.
    const wet = (/** @type {number} */ x, /** @type {number} */ y) =>
      Math.hypot(x - 50, y - 60) < 12 ? 'lake' : null;
    const rejects = log();
    expect(findBridges([line('g', 0, 50, 100, 50)], { wet }, { rejects })).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['tangent']);
  });

  it('refuses a route running lengthwise down a narrow channel (parallel)', () => {
    const wet = (/** @type {number} */ x, /** @type {number} */ y) =>
      x > 20 && x < 80 && Math.abs(y - 50) < 4 ? 'sea' : null;
    const rejects = log();
    expect(findBridges([line('c', 0, 50, 100, 50)], { wet }, { rejects })).toHaveLength(0);
    expect(rejects.map((r) => r.reason)).toEqual(['parallel']);
  });

  it('a dry sliver inside one crossing is merged, not an island', () => {
    const out = findBridges([line('a', 0, 50, 160, 50)], {
      wet: band(30, 130, 'lake', [[79.5, 80.5]]),
    });
    expect(out).toHaveLength(1);
    expect(out[0].length).toBeCloseTo(100, 1);
    expect(ISLET_MERGE).toBeGreaterThan(1);
  });

  it('consecutive crossings separated by a real island are two bridges', () => {
    const out = findBridges([line('i', 0, 50, 160, 50)], {
      wet: band(30, 130, 'lake', [[70, 90]]),
    });
    expect(out.map((b) => b.id)).toEqual(['i#0', 'i#1']);
    expect(out[0].length).toBeCloseTo(40, 1);
    expect(out[1].length).toBeCloseTo(40, 1);
    expect(out[0].b.x).toBeLessThan(out[1].a.x);
    expect(out[0].piers).toHaveLength(1);
    expect(out[0].piers[0].x).toBeCloseTo(50, 1);
  });

  it('an island narrower than two banks gives one deck with no pier on the island', () => {
    const out = findBridges([line('i', 0, 50, 160, 50)], {
      wet: band(30, 130, 'lake', [[78, 82]]),
    });
    expect(out).toHaveLength(1);
    expect(out[0].length).toBeCloseTo(100, 1);
    for (const p of out[0].piers) expect(p.x < 78 || p.x > 82).toBe(true);
    expect(out[0].piers).toHaveLength(2); // 48 px either side → one pier each
  });

  it('a river line running on under a lake the route spans is the span’s, not drawn twice', () => {
    const rejects = log();
    const out = findBridges(
      [line('a', 0, 50, 160, 50)],
      { wet: band(30, 130), rivers: [river(80)] },
      { rejects },
    );
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('span');
    expect(rejects.map((r) => r.reason)).toEqual(['under-water']);
  });

  it('a river crossing on the bank under a span’s deck is the span’s, not drawn twice', () => {
    const rejects = log();
    const out = findBridges(
      [line('a', 0, 50, 160, 50)],
      { wet: band(30, 130), rivers: [river(28.5)] },
      { rejects },
    );
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('span');
    expect(rejects.map((r) => r.reason)).toEqual(['in-span']);
  });

  it('a river meeting a lake beside the crossing joins the span’s deck', () => {
    const out = findBridges([line('a', 0, 50, 160, 50)], {
      wet: band(30, 130),
      rivers: [river(27)],
    });
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('span');
    expect(out[0].water).toBe('lake');
    expect(out[0].a.x).toBeLessThan(27 - 0.8);
  });

  it('a sea span outranks a river in the same deck', () => {
    const out = findBridges([line('a', 0, 50, 160, 50)], {
      wet: band(31, 130, 'sea'),
      rivers: [river(25)],
    });
    expect(out).toHaveLength(1);
    expect(out[0].water).toBe('sea');
  });

  it('orders bridges by route, then along the route; carries trail kind', () => {
    const out = findBridges(
      [line('r1', 0, 50, 160, 50), line('t1', 0, 20, 160, 20, { kind: 'trail' })],
      { wet: band(30, 130) },
    );
    expect(out.map((b) => [b.id, b.routeKind])).toEqual([
      ['r1#0', 'road'],
      ['t1#0', 'trail'],
    ]);
  });

  it('skips degenerate routes', () => {
    const one = {
      id: 'x',
      kind: /** @type {const} */ ('road'),
      pts: [{ x: 0, y: 0 }],
    };
    const zero = {
      id: 'z',
      kind: /** @type {const} */ ('road'),
      pts: [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ],
    };
    expect(findBridges([one, zero], { wet: () => 'lake' })).toEqual([]);
  });
});

describe('geometry helpers', () => {
  it('arcLengths and pointAt walk the polyline, past zero-length segments', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    const cum = arcLengths(pts);
    expect(cum).toEqual([0, 0, 10, 20]);
    expect(pointAt(pts, cum, 0)).toMatchObject({ x: 0, y: 0, tx: 1, ty: 0 });
    expect(pointAt(pts, cum, 15)).toMatchObject({ x: 10, y: 5, tx: 0, ty: 1 });
    expect(pointAt(pts, cum, 99)).toMatchObject({ x: 10, y: 10 });
    const flat = [
      { x: 2, y: 2 },
      { x: 2, y: 2 },
    ];
    expect(pointAt(flat, arcLengths(flat), 0)).toMatchObject({
      x: 2,
      y: 2,
      tx: 1,
      ty: 0,
    });
  });

  it('slicePolyline keeps the interior vertices', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(slicePolyline(pts, arcLengths(pts), 5, 15)).toEqual([
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
    ]);
  });

  it('segmentHit finds crossings and ignores parallels and misses', () => {
    const o = { x: 0, y: 0 };
    expect(segmentHit(o, { x: 10, y: 0 }, { x: 5, y: -5 }, { x: 5, y: 5 })).toEqual({
      t: 0.5,
      u: 0.5,
    });
    expect(segmentHit(o, { x: 10, y: 0 }, { x: 0, y: 1 }, { x: 10, y: 1 })).toBeNull();
    expect(segmentHit(o, { x: 10, y: 0 }, { x: 20, y: -5 }, { x: 20, y: 5 })).toBeNull();
  });

  it('offsetPolyline moves a line to its left and mitres corners', () => {
    expect(
      offsetPolyline(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        2,
      ),
    ).toEqual([
      { x: 0, y: 2 },
      { x: 10, y: 2 },
    ]);
    const corner = offsetPolyline(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ],
      1,
    );
    expect(corner[1].x).toBeCloseTo(9, 6);
    expect(corner[1].y).toBeCloseTo(1, 6);
    expect(
      offsetPolyline(
        [
          { x: 3, y: 3 },
          { x: 3, y: 3 },
        ],
        1,
      ),
    ).toEqual([{ x: 3, y: 3 }]);
    // A full reversal has no mean normal: it falls back to the outgoing segment's.
    const back = offsetPolyline(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 0, y: 0 },
      ],
      1,
    );
    expect(back[1].y).toBeCloseTo(-1, 6);
  });
});

describe('bridgesSvg', () => {
  const span = findBridges([line('a', 0, 50, 160, 50)], { wet: band(30, 130) });
  const small = findBridges([line('b', 0, 50, 100, 50)], { rivers: [river()] });

  it('draws nothing with no bridges or the ink off', () => {
    expect(bridgesSvg([])).toBe('');
    expect(bridgesSvg(span, { ink: 0 })).toBe('');
    expect(bridgesSvg([{ ...span[0], pts: [span[0].a] }])).toBe('');
  });

  it('draws a span as piers, paper deck, then paired edges with wings, in the register', () => {
    const svg = bridgesSvg(span);
    expect(svg.startsWith('<g class="bridges bridges-under" opacity="1.00">')).toBe(true);
    expect(svg).toMatch(new RegExp(`class="bridge-piers" d="[^"]+" fill="${REGISTER.ink}"`)); // solid blocks
    const piers = svg.indexOf('bridge-piers');
    const deck = svg.indexOf('bridge-deck');
    const edges = svg.indexOf('bridge-edges');
    expect(piers).toBeGreaterThan(0);
    expect(piers).toBeGreaterThan(deck);
    expect(edges).toBeGreaterThan(piers);
    expect(svg).toContain(`stroke="${REGISTER.paper}"`);
    expect(svg).toContain(`stroke="${REGISTER.ink}"`);
    expect(svg).toContain(`stroke-width="${(2 * BRIDGE_DEFAULTS.bridgeOffset).toFixed(2)}"`);
    expect(svg).toContain(`stroke-width="${BRIDGE_DEFAULTS.bridgeWeight.toFixed(2)}"`);
    expect(svg).not.toMatch(/<image|data:image|href=/);
    // Two edges plus four wing ticks.
    const d = /class="bridge-edges" d="([^"]+)"/.exec(svg)?.[1] ?? '';
    expect((d.match(/M/g) ?? []).length).toBe(6);
    // Each pier is a closed rectangle standing out beyond both edges.
    const pd = /class="bridge-piers" d="([^"]+)"/.exec(svg)?.[1] ?? '';
    expect((pd.match(/Z/g) ?? []).length).toBe(2 * span[0].piers.length); // a block each side
    const ys = [...pd.matchAll(/[ML][\d.]+,([\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.max(...ys) - 50).toBeCloseTo(
      BRIDGE_DEFAULTS.bridgeOffset + BRIDGE_DEFAULTS.pierReach,
      2,
    );
    // ...and never crosses the deck, where the road is drawn.
    for (const y of ys)
      expect(Math.abs(y - 50)).toBeGreaterThanOrEqual(BRIDGE_DEFAULTS.bridgeOffset - 1e-6);
  });

  it('wing ticks splay outward and back onto the land', () => {
    const d = /class="bridge-edges" d="([^"]+)"/.exec(bridgesSvg(small))?.[1] ?? '';
    const ticks = [...d.matchAll(/M([\d.-]+),([\d.-]+)l([\d.-]+),([\d.-]+)/g)].map((m) =>
      m.slice(1).map(Number),
    );
    expect(ticks).toHaveLength(4);
    for (const [x, y, dx, dy] of ticks) {
      expect(Math.sign(dx)).toBe(x < 50 ? -1 : 1); // back along the route, away from the water
      expect(Math.sign(dy)).toBe(y > 50 ? 1 : -1); // out to its own side
    }
  });

  it('splits into an under layer (piers, deck) and an over layer (edges, wings) for the routes between', () => {
    const { under, over } = bridgesLayers(span);
    expect(under).toMatch(/^<g class="bridges bridges-under" opacity="1.00">/);
    expect(under).toContain('bridge-deck');
    expect(under).not.toMatch(/bridge-edges|bridge-piers/);
    expect(over).toMatch(/^<g class="bridges bridges-over" opacity="1.00">/);
    expect(over).toContain('bridge-piers');
    expect(over).toContain('bridge-edges');
    expect(over).not.toContain('bridge-deck');
    expect(bridgesSvg(span)).toBe(under + over);
    expect(bridgesLayers(span, { ink: 0 })).toEqual({ under: '', over: '' });
    expect(bridgesLayers([])).toEqual({ under: '', over: '' });
  });

  it('piers are as thick as the width dial', () => {
    const pd = (/** @type {string} */ svg) =>
      /class="bridge-piers" d="([^"]+)"/.exec(svg)?.[1] ?? '';
    const xs = [
      ...pd(bridgesSvg(span, { pierWidth: 4 }))
        .split('Z')[0]
        .matchAll(/[ML]([\d.]+),/g),
    ].map((m) => Number(m[1]));
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4, 2);
  });

  it('a river bridge has no piers', () => {
    expect(bridgesSvg(small)).not.toContain('bridge-piers');
  });

  it('every mark over the routes stands in a paper halo, drawn before any ink', () => {
    const { over } = bridgesLayers(span, { weight: 0.5, pierWeight: 0.3 });
    const halos = [
      ...over.matchAll(/class="bridge-halo"[^>]*stroke="([^"]+)"[^>]*stroke-width="([\d.]+)"/g),
    ];
    expect(halos.map((h) => h[1])).toEqual([REGISTER.paper, REGISTER.paper]);
    expect(Number(halos[0][2])).toBeCloseTo(0.3 + 2 * MARK_HALO, 6);
    expect(Number(halos[1][2])).toBeCloseTo(0.5 + 2 * MARK_HALO, 6);
    const lastHalo = over.lastIndexOf('bridge-halo');
    expect(lastHalo).toBeLessThan(over.indexOf('bridge-piers'));
    expect(lastHalo).toBeLessThan(over.indexOf('bridge-edges'));
    // Two bridges: both halos come before either bridge's ink.
    const two = bridgesLayers([...span, ...small]).over;
    expect(two.lastIndexOf('bridge-halo')).toBeLessThan(two.indexOf('bridge-piers'));
    // A river bridge has a halo for its edges only.
    expect((bridgesLayers(small).over.match(/bridge-halo/g) ?? []).length).toBe(1);
  });

  it('honours the weight, offset, reach and ink dials, and the finer trail deck', () => {
    const svg = bridgesSvg(span, {
      weight: 0.3,
      offset: 2,
      pierReach: 1,
      pierWeight: 0.2,
      ink: 0.5,
    });
    expect(svg).toContain('opacity="0.50"');
    expect(svg).toContain('stroke-width="4.00"');
    expect(svg).toContain('stroke-width="0.30"');
    expect(svg).toContain('stroke-width="0.20"');
    const trail = findBridges([line('t', 0, 50, 160, 50, { kind: 'trail' })], {
      wet: band(30, 130),
    });
    expect(bridgesSvg(trail)).toContain(
      `stroke-width="${(2 * BRIDGE_DEFAULTS.bridgeOffset * TRAIL_OFFSET).toFixed(2)}"`,
    );
    expect(bridgesSvg(trail, { trailOffset: 1 })).toContain('stroke-width="2.00"');
  });
});

describe("the page's side (ho-08.8 integration)", () => {
  it('casingFor the landed route dials is ROUTE_CASING', () => {
    const t = LANDED_TUNERS;
    const c = casingFor({
      roadClear: t.roadClear,
      trailClear: t.trailClear,
      trailWeight: t.trailWeight,
    });
    expect(c.road).toBeCloseTo(ROUTE_CASING.road, 1);
    expect(c.trail).toBeCloseTo(ROUTE_CASING.trail, 6);
    expect(casingFor({ roadClear: 0, trailClear: 0, trailWeight: 0.6 })).toEqual({
      road: (4.5 * (0.75 + 0.25 * (2 / 3))) / 2,
      trail: 0.3,
    });
  });

  it('drawnRivers: none with the water ink off; otherwise the smoothed lines of two points or more', () => {
    const raw = [
      {
        id: 'a',
        pts: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
          { x: 8, y: 4 },
          { x: 12, y: 4 },
          { x: 16, y: 8 },
        ],
      },
      { id: 'stub', pts: [{ x: 1, y: 1 }] },
    ];
    expect(drawnRivers(raw, { ink: 0, spring: 1, mouth: 2 })).toEqual([]);
    const out = drawnRivers(raw, { ink: 1, spring: 1.2, mouth: 1.05 });
    expect(out).toEqual([{ id: 'a', pts: smoothRiver(raw[0].pts), spring: 1.2, mouth: 1.05 }]);
  });

  it("drawnRivers: a sea mouth's painted delta branches count, as riversSvg draws them (joint review, F4)", () => {
    const pts = Array.from({ length: 30 }, (_, i) => ({ x: 20 + i * 2, y: 50 }));
    const sea = [{ id: 'm', pts, mouth: 'sea' }];
    const o = { ink: 1, spring: 1.2, mouth: 1.05 };
    // Off: the single main channel, as before.
    expect(drawnRivers(sea, { ...o, delta: 0 })).toHaveLength(1);
    expect(drawnRivers(sea, o)).toHaveLength(1);
    // On: the main channel and its two side channels, at the fan's weight.
    const fan = drawnRivers(sea, { ...o, delta: 20, sheet: { width: 200, height: 100 } });
    expect(fan.map((r) => r.id)).toEqual(['m', 'm:delta-0', 'm:delta-1']);
    expect(fan[1].spring).toBeCloseTo(1.05 * 0.6, 9);
    const main = smoothRiver(pts);
    expect(fan[1].pts).toEqual(deltaBranches(deltaPath(main, 20))[0]);
    // Each branch runs from the split back up the channel to the coast beside the mouth.
    const end = main[main.length - 1];
    for (const b of fan.slice(1)) {
      expect(b.pts[0].y).toBeCloseTo(50, 1);
      expect(b.pts[b.pts.length - 1].x).toBeCloseTo(end.x, 0);
      expect(Math.abs(b.pts[b.pts.length - 1].y - 50)).toBeGreaterThan(5);
    }
    // No fan at a lake mouth, nor where the river leaves the sheet at its edge.
    expect(drawnRivers([{ ...sea[0], mouth: 'lake' }], { ...o, delta: 20 })).toHaveLength(1);
    expect(
      drawnRivers(sea, { ...o, delta: 20, sheet: { width: end.x + 0.5, height: 100 } }),
    ).toHaveLength(1);
    // A short route across a branch, clear of the main channel, gets its bridge; with the fan off
    // it crosses nothing.
    const at = fan[1].pts[18];
    expect(Math.abs(at.y - 50)).toBeGreaterThan(4);
    const across = line('x', at.x, at.y - 8, at.x, 50 - Math.sign(50 - at.y) * 2.5, {
      kind: 'trail',
      every: 0.5,
    });
    expect(findBridges([across], { rivers: fan }).map((b) => b.kind)).toEqual(['river']);
    expect(findBridges([across], { rivers: drawnRivers(sea, o) })).toEqual([]);
  });

  it('deltaBranches: reads the two quadratics of a deltaPath, and nothing from no fan', () => {
    expect(deltaBranches('')).toEqual([]);
    const [a, b] = deltaBranches('M0 0Q10 0 10 10M0 0Q10 0 10 -10');
    expect(a).toHaveLength(25);
    expect(a[0]).toEqual({ x: 0, y: 0 });
    expect(a[24]).toEqual({ x: 10, y: 10 });
    expect(b[24]).toEqual({ x: 10, y: -10 });
    expect(a[12].x).toBeCloseTo(7.5, 9);
    expect(a[12].y).toBeCloseTo(2.5, 9);
  });

  it('drawnWet: the sea below the drawn coast, the lakes when their ink is on, else dry', () => {
    const cols = 10;
    const rows = 10;
    const field = new Float64Array(cols * rows).fill(1);
    for (let j = 0; j < rows; j++) for (let i = 0; i < 3; i++) field[j * cols + i] = 0;
    const hf = { field, cols, rows, cell: 10, width: 100, height: 100, max: 1 };
    const mask = new Uint8Array(cols * rows);
    mask[7 * cols + 7] = 1;
    const water = /** @type {import('../src/hydrology.js').Water} */ (
      /** @type {unknown} — a minimal body: isWet reads only the mask and that the outline is drawn */ ({
        bodies: [
          {
            kind: 'lake',
            mask,
            outline: [
              [
                { x: 0, y: 0 },
                { x: 1, y: 1 },
              ],
            ],
          },
        ],
        rivers: [],
        site: null,
        outletCut: 0,
      })
    );
    const both = drawnWet(water, hf, { lakes: true, sea: true });
    expect(both(5, 50)).toBe('sea');
    expect(both(70, 70)).toBe('lake');
    expect(both(50, 50)).toBeNull();
    expect(drawnWet(water, hf, { lakes: false, sea: true })(70, 70)).toBeNull();
    expect(drawnWet(water, hf, { lakes: true, sea: false })(5, 50)).toBeNull();
    // Low ground the painted sea never reaches — an enclosed pocket — is dry (joint review, F2).
    const pocket = Float64Array.from(field);
    pocket[4 * cols + 5] = 0;
    pocket[4 * cols + 6] = 0;
    pocket[5 * cols + 5] = 0;
    pocket[5 * cols + 6] = 0;
    const hfp = { ...hf, field: pocket };
    const wetp = drawnWet(water, hfp, { lakes: false, sea: true });
    expect(wetp(55, 45)).toBeNull();
    expect(wetp(5, 50)).toBe('sea');
    // So a route across the pocket gets no span, while one across the edge-connected sea does.
    const rejects = log();
    expect(findBridges([line('p', 30, 45, 90, 45)], { wet: wetp }, { rejects })).toEqual([]);
    expect(rejects).toEqual([]);
  });

  it("deckBare: inside a deck's half-width along its length, never past its ends; a trail deck is narrower", () => {
    const [road] = findBridges([line('r', 0, 50, 160, 50)], {
      wet: band(30, 130),
    });
    const [trail] = findBridges([line('t', 0, 20, 160, 20, { kind: 'trail' })], {
      wet: band(30, 130),
    });
    const bare = deckBare([road, trail], { offset: 5 });
    expect(bare(80, 55.4)).toBe(true);
    expect(bare(80, 55.6)).toBe(false);
    expect(bare(road.a.x - 1, 50)).toBe(false);
    expect(bare(road.b.x + 1, 50)).toBe(false);
    expect(bare(80, 20 + 5 * TRAIL_OFFSET + 0.4)).toBe(true);
    expect(bare(80, 20 + 5 * TRAIL_OFFSET + 0.6)).toBe(false);
    expect(bare(80, 300)).toBe(false);
    expect(deckBare([])(0, 0)).toBe(false);
    // Defaults, a trail offset dial, and a deck with a repeated vertex.
    expect(deckBare([road])(80, 50 + BRIDGE_DEFAULTS.bridgeOffset + 0.4)).toBe(true);
    expect(deckBare([trail], { trailOffset: 1 })(80, 21.6)).toBe(false);
    const doubled = {
      ...road,
      pts: [road.pts[0], road.pts[0], ...road.pts.slice(1)],
    };
    expect(deckBare([doubled])(80, 50)).toBe(true);
    expect(deckBare([{ ...road, pts: [road.a] }])(80, 50)).toBe(false);
  });

  it('counts and reads out what was drawn', () => {
    const out = findBridges([line('a', 0, 50, 160, 50)], {
      wet: band(30, 130),
      rivers: [river(150)],
    });
    expect(bridgeCounts(out)).toEqual({
      bridges: 2,
      river: 1,
      spans: 1,
      piers: 3,
    });
    expect(bridgesReadout(out)).toBe('bridges: 2 (1 river, 1 spans, 3 piers)');
    expect(bridgesReadout([])).toBe('bridges: 0 (0 river, 0 spans, 0 piers)');
  });
});

/**
 * The mark's measured width across its route (Andrew's ruling, 2026-12-10:
 * "bridges are WAY too wide"). Read off the SVG the page draws, for a straight
 * crossing along y = 50: how far the ink reaches either side of the route —
 * every coordinate of the edges, wings and piers, plus half its stroke — and
 * how far the paper does, the halo stroke round the same marks.
 * @param {import('../src/bridges.js').Bridge[]} bridges @param {import('../src/bridges.js').BridgeMarkOpts} [opts]
 */
function across(bridges, opts) {
  const { over } = bridgesLayers(bridges, opts);
  let ink = 0;
  let paper = 0;
  for (const m of over.matchAll(
    /<path class="(bridge-[a-z]+)" d="([^"]+)"[^>]*stroke-width="([\d.]+)"/g,
  )) {
    const half = Number(m[3]) / 2;
    // Absolute points, and the relative wing ticks added to the point before them.
    let y = 0;
    for (const p of m[2].matchAll(/([MLl])(-?[\d.]+),(-?[\d.]+)/g)) {
      y = p[1] === 'l' ? y + Number(p[3]) : Number(p[3]);
      const reach = Math.abs(y - 50) + half;
      if (m[1] === 'bridge-halo') paper = Math.max(paper, reach);
      else ink = Math.max(ink, reach);
    }
  }
  return { ink: 2 * ink, paper: 2 * paper };
}

describe('a slender mark (Andrew, 2026-12-10)', () => {
  const road = findBridges([line('r', 0, 50, 160, 50)], { wet: band(30, 130) });
  const trail = findBridges([line('t', 0, 50, 160, 50, { kind: 'trail' })], { wet: band(30, 130) });
  const river = findBridges([line('v', 0, 50, 100, 50)], {
    rivers: [
      {
        id: 'r',
        pts: [
          { x: 50, y: 0 },
          { x: 50, y: 100 },
        ],
        spring: 1.2,
        mouth: 1.05,
      },
    ],
  });
  // The ruled-too-wide mark, for the record: bridgeOffset 6.5, pierReach 3, pierWidth 1.8,
  // bridgeWeight 0.45, a 1.2 px halo, wings 0.7 of the half-width.
  const OLD = { bridgeWeight: 0.45, bridgeOffset: 6.5, pierReach: 3, pierWidth: 1.8 };
  const old = (/** @type {typeof road} */ b) =>
    across(b, {
      weight: OLD.bridgeWeight,
      offset: OLD.bridgeOffset,
      pierReach: OLD.pierReach,
      pierWidth: OLD.pierWidth,
    });

  it('a road span is about half as wide as the ruled-too-wide mark, ink and paper alike', () => {
    const now = across(road);
    // (By dial only: the old wings and halo were wider still — 19.9 ink, 22.3 with paper, measured.)
    expect(old(road).ink).toBeGreaterThan(19);
    expect(now.ink).toBeLessThanOrEqual(10);
    expect(now.paper).toBeLessThanOrEqual(11.1);
    expect(now.ink).toBeCloseTo(9.82, 1);
    expect(now.paper).toBeCloseTo(11.02, 1);
  });

  it('a trail span likewise, and the river mark keeps its length', () => {
    const now = across(trail);
    expect(old(trail).ink).toBeGreaterThan(14);
    expect(now.ink).toBeLessThanOrEqual(7.5);
    expect(now.paper).toBeLessThanOrEqual(8.7);
    expect(across(river).ink).toBeLessThanOrEqual(10);
    expect(river[0].deckLength).toBeCloseTo(BRIDGE_DEFAULTS.riverDeck, 1);
  });

  it('still legible: a road deck edge stands clear of the road rails, a trail deck outside the trail halo', () => {
    // A road's outer rail reaches (4.5 × 1) / 2 = 2.25 px at strength 3 (roadPathSvg); the edge's ink starts a px beyond.
    expect(
      BRIDGE_DEFAULTS.bridgeOffset - BRIDGE_DEFAULTS.bridgeWeight / 2 - 2.25,
    ).toBeGreaterThanOrEqual(0.95);
    expect(BRIDGE_DEFAULTS.bridgeOffset * TRAIL_OFFSET).toBeGreaterThan(ROUTE_CASING.trail);
    // The spans and the pier interval are untouched: the piers stay 28 px apart, by map distance.
    const xs = road[0].piers.map((p) => p.x);
    expect(xs).toHaveLength(3);
    for (let k = 1; k < xs.length; k++)
      expect(xs[k] - xs[k - 1]).toBeCloseTo(BRIDGE_DEFAULTS.pierSpacing, 6);
  });

  it('casingMask: over a deck the casing gives way to the deck; nothing to mask without a deck', () => {
    expect(casingMask([], { id: 'm' })).toBe('');
    expect(casingMask([{ ...road[0], pts: [road[0].a] }], { id: 'm' })).toBe('');
    const m = casingMask([...road, ...trail], { id: 'bridge-casing' });
    expect(m).toMatch(/^<mask id="bridge-casing" maskUnits="userSpaceOnUse"/);
    expect(m).toContain('<rect x="-10000" y="-10000" width="20000" height="20000" fill="#fff"/>');
    const widths = (/** @type {string} */ colour) =>
      [...m.matchAll(new RegExp(`stroke="${colour}" stroke-width="([\\d.]+)"`, 'g'))].map((x) =>
        Number(x[1]),
      );
    // Cut: the casing and a px more, each side; keep: the deck between its edges.
    expect(widths('#000')).toEqual([
      2 * (ROUTE_CASING.road + 1),
      Number(
        (
          2 *
          (Math.max(BRIDGE_DEFAULTS.bridgeOffset * TRAIL_OFFSET, ROUTE_CASING.trail) + 1)
        ).toFixed(2),
      ),
    ]);
    expect(widths('#fff')).toEqual([
      2 * BRIDGE_DEFAULTS.bridgeOffset,
      Number((2 * BRIDGE_DEFAULTS.bridgeOffset * TRAIL_OFFSET).toFixed(2)),
    ]);
    // Dials: a wider deck than its casing cuts at the deck; casings and offsets pass through.
    const wide = casingMask(road, { id: 'w', offset: 8, casing: { road: 2 } });
    expect(wide).toContain('stroke="#000" stroke-width="18.00"');
    expect(casingMask(trail, { id: 't', trailOffset: 1, casing: { trail: 3 } })).toContain(
      'stroke="#000" stroke-width="8.00"',
    );
  });
});
