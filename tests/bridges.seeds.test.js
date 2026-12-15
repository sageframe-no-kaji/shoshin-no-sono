import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { julyCatalog } from './fixtures/historical-map.js';
import { createIndexer } from '../src/indexer.js';
import {
  computeField,
  computeSettlements,
  computeRoadEdges,
  computeTrailEdges,
} from '../src/cartographer.js';
import { computeRoadRoutes, computeTrailRoutes, roadDrawnPts } from '../src/feature-map.js';
import { findBridges, drawnRivers, drawnWet, casingFor, BRIDGE_DEFAULTS } from '../src/bridges.js';
import { LANDED_TUNERS, townOptsFor, furnitureReserves } from '../src/landed.js';

/**
 * The bridges on real plates (ho-08.8), found as the tester finds them —
 * src/cartography-page.js featuresSvg, step for step: the roads as drawn, the
 * trails as routed, the rivers as drawn (their delta branches included), the
 * standing water and the painted sea — at the landed dials. The joint
 * review's pass-1 witnesses (F2–F4) are asserted where the reviewer found
 * them, and the three gallery examples Andrew judged the slender mark on are
 * held to the very decks and piers he saw.
 */
vi.setConfig({ testTimeout: 850_000 }); // ho-08.635: the file took 208 s on a quiet machine, under coverage; a limit at least four times that

// The July catalog (tests/fixtures/catalog-2026-07.json): every witness here was found on its terrain
// and is held there (ho-08.55).
const real = createIndexer(julyCatalog());
/** The imported catalog (ho-08.55): the bridges are proven where its crossings now are. */
const imported = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));

/**
 * The tester's bridges for one real plate.
 * @param {number} seed @param {string | null} theme @param {Record<string, number>} [dials]
 * @param {ReturnType<typeof createIndexer>} [catalog] the July catalog unless named
 */
function plate(seed, theme, dials = {}, catalog = real) {
  const t = { ...LANDED_TUNERS, ...dials };
  const state = { themes: theme ? [theme] : [], media: [], status: [] };
  const field = computeField(catalog, state, seed, townOptsFor(t));
  const { towns } = computeSettlements(catalog, state, field, townOptsFor(t));
  const hf = field.heightfield;
  const floor = t.waveThreshold > 0 ? 0.02 * hf.max : undefined;
  const keepOuts = furnitureReserves(t);
  const roads = computeRoadRoutes(computeRoadEdges(catalog, towns), hf, {
    follow: t.roadFollow,
    floor,
    keepOuts,
  });
  const trails = computeTrailRoutes(computeTrailEdges(catalog, towns, field.peaks), hf, {
    follow: t.trailFollow,
    switchback: t.trailSwitchback,
    switchbackTight: t.trailSwitchTight,
    avoid: roads.map((r) => r.pts),
    floor,
    keepOuts,
  });
  const wet = drawnWet(field.water, hf, { lakes: t.rivers > 0, sea: t.waveThreshold > 0 });
  const routes = [
    ...roads.map((r) => ({
      id: r.id,
      kind: /** @type {const} */ ('road'),
      pts: roadDrawnPts(r),
    })),
    ...trails.map((r) => ({ id: r.id, kind: /** @type {const} */ ('trail'), pts: r.pts })),
  ];
  const rivers = drawnRivers(field.water.rivers, {
    ink: t.rivers,
    spring: t.riverSpring,
    mouth: t.riverMouth,
    delta: t.riverDelta,
    sheet: { width: hf.width, height: hf.height },
  });
  /** Every crossing the finder refused, and why (its own record). @type {{ routeId: string, reason: string, s: number }[]} */
  const rejects = [];
  const bridges = findBridges(
    routes,
    { rivers, wet },
    {
      pierSpacing: t.pierSpacing,
      minSpan: t.minSpan,
      bank: t.bank,
      riverDeck: t.riverDeck,
      casing: casingFor({
        roadClear: t.roadClear,
        trailClear: t.trailClear,
        trailWeight: t.trailWeight,
      }),
      rejects,
    },
  );
  return { bridges, wet, field, routes, rivers, rejects };
}

/**
 * Every crossing on a plate, derived from its routes and its water alone — never from the finder's
 * bridges (ho-08.55 review F6, pass 2): each wet run along a route (painted sea or standing water)
 * at least a minimum span long, and each place a route crosses a drawn river's centreline on dry
 * ground. Each carries its stretch of the route (`s0`..`s1`, px along it) and a point on it.
 * @param {ReturnType<typeof plate>} p
 * @returns {{ routeId: string, s0: number, s1: number, x: number, y: number, what: string }[]}
 */
function crossingsOf(p) {
  const out = [];
  for (const route of p.routes) {
    // The route, sampled every 0.5 px of its length.
    /** @type {{ x: number, y: number, s: number }[]} */
    const samples = [];
    let s = 0;
    for (let i = 1; i < route.pts.length; i++) {
      const a = route.pts[i - 1];
      const b = route.pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = 0; d < len; d += 0.5) samples.push({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len, s: s + d });
      s += len;
    }
    // A point at distance `at` along the route.
    const cumulative = [0];
    for (let i = 1; i < route.pts.length; i++) {
      cumulative.push(cumulative[i - 1] + Math.hypot(route.pts[i].x - route.pts[i - 1].x, route.pts[i].y - route.pts[i - 1].y));
    }
    const pointAlong = (/** @type {number} */ at) => {
      let i = 1;
      while (i < cumulative.length - 1 && cumulative[i] < at) i++;
      const seg = cumulative[i] - cumulative[i - 1];
      const f = seg > 0 ? (at - cumulative[i - 1]) / seg : 0;
      const a = route.pts[i - 1];
      const b = route.pts[i];
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    };
    const wetAt = (/** @type {number} */ at) => {
      const q = pointAlong(at);
      return p.wet(q.x, q.y) !== null;
    };
    /** The water's edge between a dry and a wet distance, by bisection. @param {number} dry @param {number} wet */
    const edge = (dry, wet) => {
      for (let r = 0; r < 24; r++) {
        const m = (dry + wet) / 2;
        if (wetAt(m)) wet = m;
        else dry = m;
      }
      return wet;
    };
    // Wet runs, their edges found between samples; a dry sliver under 3 px inside one crossing is mask
    // noise, not an island (ho-08.8), so such runs join.
    /** @type {{ s0: number, s1: number, mid: { x: number, y: number } }[]} */
    const runs = [];
    let start = -1;
    for (let k = 0; k <= samples.length; k++) {
      const inWater = k < samples.length && p.wet(samples[k].x, samples[k].y) !== null;
      if (inWater && start < 0) start = k;
      if (!inWater && start >= 0) {
        const s0 = start > 0 ? edge(samples[start - 1].s, samples[start].s) : samples[start].s;
        const s1 = k < samples.length ? edge(samples[k].s, samples[k - 1].s) : samples[k - 1].s;
        const mid = samples[Math.floor((start + k - 1) / 2)];
        const last = runs[runs.length - 1];
        if (last && s0 - last.s1 < 3) last.s1 = s1;
        else runs.push({ s0, s1, mid });
        start = -1;
      }
    }
    for (const r of runs) {
      if (r.s1 - r.s0 >= BRIDGE_DEFAULTS.minSpan) {
        out.push({ routeId: route.id, s0: r.s0, s1: r.s1, x: r.mid.x, y: r.mid.y, what: `${p.wet(r.mid.x, r.mid.y) ?? 'water'} run` });
      }
    }
    // River crossings, by plain segment intersection.
    let along = 0;
    for (let i = 1; i < route.pts.length; i++) {
      const P = route.pts[i - 1];
      const P2 = route.pts[i];
      const rx = P2.x - P.x;
      const ry = P2.y - P.y;
      for (const river of p.rivers) {
        for (let j = 1; j < river.pts.length; j++) {
          const Q = river.pts[j - 1];
          const qx = river.pts[j].x - Q.x;
          const qy = river.pts[j].y - Q.y;
          const den = rx * qy - ry * qx;
          if (Math.abs(den) < 1e-12) continue;
          const t = ((Q.x - P.x) * qy - (Q.y - P.y) * qx) / den;
          const u = ((Q.x - P.x) * ry - (Q.y - P.y) * rx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const x = P.x + rx * t;
          const y = P.y + ry * t;
          if (p.wet(x, y) !== null) continue; // under standing water or the sea: the water's run, above
          const at = along + t * Math.hypot(rx, ry);
          out.push({ routeId: route.id, s0: at, s1: at, x, y, what: `river ${river.id}` });
        }
      }
      along += Math.hypot(rx, ry);
    }
  }
  return out;
}

/** How the finder refuses a run of water, and a river crossing (src/bridges.js findSpans, findRiverCrossings). */
const SPAN_REFUSALS = ['open-end', 'short', 'tangent', 'parallel'];
const RIVER_REFUSALS = ['under-water', 'parallel', 'open-end', 'tangent', 'in-span'];

/** Distance from a point to a deck's centreline, px. @param {import('../src/bridges.js').Bridge} b @param {number} x @param {number} y */
const onDeck = (b, x, y) => {
  let least = Infinity;
  for (let i = 1; i < b.pts.length; i++) {
    const a = b.pts[i - 1];
    const c = b.pts[i];
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
    least = Math.min(least, Math.hypot(a.x + dx * t - x, a.y + dy * t - y));
  }
  return least;
};

/**
 * The accounting (ho-08.55 review F6, pass 2): every crossing derived from the routes and the water
 * has a deck over it, or the finder recorded why it refused that very stretch — a graze or a run
 * along a channel (`tangent`, `parallel`), a bank off the route's end (`open-end`), a run too short
 * (`short`), or a river crossing inside a span (`in-span`). A bridge the finder found and the plate
 * then lost leaves a crossing with neither, and fails.
 * @param {ReturnType<typeof plate>} p @param {string} where
 * @returns {{ decked: Set<string>, refused: Record<string, number> }} the bridges some crossing stands under; the refusals by reason
 */
function account(p, where) {
  const refused = /** @type {Record<string, number>} */ ({});
  const decked = new Set();
  for (const c of crossingsOf(p)) {
    const over = p.bridges.filter((b) => b.routeId === c.routeId && onDeck(b, c.x, c.y) < 0.5);
    for (const b of over) decked.add(b.id);
    if (over.length > 0) continue;
    // The refusal must be of this crossing: recorded where it starts, and a refusal of its kind (a run
    // is refused as a span is, a river crossing as a river crossing is).
    const kinds = c.what.startsWith('river') ? RIVER_REFUSALS : SPAN_REFUSALS;
    const why = p.rejects.find((r) => r.routeId === c.routeId && kinds.includes(r.reason) && Math.abs(r.s - c.s0) <= 0.5);
    expect(why, `${where}: ${c.routeId}, ${c.what} at (${c.x.toFixed(2)}, ${c.y.toFixed(2)}) has no deck and no refusal`).toBeDefined();
    if (why) refused[why.reason] = (refused[why.reason] ?? 0) + 1;
  }
  return { decked, refused };
}

/** How near a deck's centreline comes to a point, px. @param {import('../src/bridges.js').Bridge} b @param {number} x @param {number} y */
const deckNear = (b, x, y) => Math.min(...b.pts.map((p) => Math.hypot(p.x - x, p.y - y)));
/** The bridges of one route. @param {import('../src/bridges.js').Bridge[]} bs @param {string} routeId */
const on = (bs, routeId) => bs.filter((b) => b.routeId === routeId);

describe("the joint review's witnesses, pass 1 (ho-08.8)", () => {
  it('F2: real 2026 under Agency — no sea span over the low pocket the painted sea never reaches', () => {
    const { bridges, wet } = plate(2026, 'agency');
    // The reviewer's 34.17 px "sea" deck with its pier on the Pink Teaming trail is gone; the trail
    // keeps the short bridge over the river that runs, drawn, through that dry pocket.
    const pink = on(bridges, 'pink-teaming-how-the-page-reads→pink-teaming');
    expect(pink.map((b) => [b.kind, b.water, b.piers.length, b.deckLength])).toEqual([
      ['river', 'river', 0, BRIDGE_DEFAULTS.riverDeck],
    ]);
    expect(bridges.filter((b) => b.water === 'sea')).toEqual([]);
    // Every pier on the plate stands in painted water.
    for (const b of bridges)
      for (const p of b.piers)
        expect(wet(p.x, p.y), `${b.id} pier at ${p.x},${p.y}`).not.toBeNull();
  });

  it('F2: real 19, unfiltered — the road between The Empty Container and The Same Lever has no sea deck', () => {
    const { bridges } = plate(19, null);
    expect(on(bridges, 'the-empty-container|the-same-lever')).toEqual([]);
  });

  it("F3: real 5150, unfiltered — The Fourth Boundary's shallow crossing at (732.00, 496.07) has its deck", () => {
    const { bridges } = plate(5150, null);
    const [b] = on(bridges, 'the-fourth-boundary→destructive-interference');
    expect(b.kind).toBe('river');
    expect(deckNear(b, 732.0, 496.07)).toBeLessThan(2);
  });

  it("F3: real 99, unfiltered — the Ho System–Hōzō trail's crossing at (532.00, 279.34) has its deck", () => {
    const { bridges } = plate(99, null);
    const near = on(bridges, 'ho-system|hozo').filter((b) => deckNear(b, 532.0, 279.34) < 2);
    expect(near.map((b) => b.kind)).toEqual(['river']);
  });

  it('F4: real 1 under Craft at a 30 px delta — the Judgment at Scale–Glassroom trail bridges the branch at (591.40, 124.57)', () => {
    const fan = plate(1, 'craft', { riverDelta: 30 });
    const near = on(fan.bridges, 'judgment-at-scale→glassroom').filter(
      (b) => deckNear(b, 591.4, 124.57) < 2.5,
    );
    expect(near.map((b) => b.kind)).toEqual(['river']);
    // With the delta off there is no branch, and no deck there: the main channel alone, as before.
    const off = plate(1, 'craft', { riverDelta: 0 });
    expect(Math.min(...off.bridges.map((b) => deckNear(b, 591.4, 124.57)))).toBeGreaterThan(100);
  });

  it('F4: real 7 under Continuity at a 30 px delta — the Judgment at Scale–Satori trail bridges the branch at (474.75, 97.79)', () => {
    const { bridges } = plate(7, 'continuity', { riverDelta: 30 });
    const near = on(bridges, 'judgment-at-scale→satori').filter(
      (b) => deckNear(b, 474.75, 97.79) < 2.5,
    );
    expect(near.map((b) => b.kind)).toEqual(['river']);
  });
});

describe("the gallery's three examples, unmoved (Andrew's slender-mark ruling, 2026-12-10)", () => {
  /** @param {import('../src/bridges.js').Bridge} b */
  const seen = (b) => ({
    kind: b.kind,
    water: b.water,
    length: Number(b.length.toFixed(2)),
    deckLength: Number(b.deckLength.toFixed(2)),
    a: [Number(b.a.x.toFixed(2)), Number(b.a.y.toFixed(2))],
    piers: b.piers.map((p) => [Number(p.x.toFixed(2)), Number(p.y.toFixed(2))]),
  });

  it('real 19, unfiltered: the trail over the river — 12 px deck, no pier', () => {
    const b = plate(19, null).bridges.find(
      (x) => x.id === 'the-fourth-boundary→destructive-interference#0',
    );
    expect(b && seen(b)).toEqual({
      kind: 'river',
      water: 'river',
      length: 1.07,
      deckLength: 12,
      a: [353.03, 524.56],
      piers: [],
    });
  });

  it('real 21, unfiltered: the road over Lake Coherence — three piers 28 px apart', () => {
    const b = plate(21, null).bridges.find((x) => x.id === 'the-empty-container|the-same-lever#0');
    expect(b && seen(b)).toEqual({
      kind: 'span',
      water: 'lake',
      length: 97.55,
      deckLength: 103.55,
      a: [283.67, 240.27],
      piers: [
        [299.31, 222.39],
        [321.63, 205.6],
        [346.52, 192.79],
      ],
    });
  });

  it('real 2026, unfiltered: the trail over Lake Coherence — three piers 28 px apart', () => {
    const b = plate(2026, null).bridges.find(
      (x) => x.id === 'the-fourth-boundary→destructive-interference#0',
    );
    expect(b && seen(b)).toEqual({
      kind: 'span',
      water: 'lake',
      length: 98.55,
      deckLength: 104.55,
      a: [267.58, 245.82],
      piers: [
        [288.22, 233.16],
        [315.63, 231.11],
        [339.95, 244.59],
      ],
    });
  });
});

// ── the imported catalog (ho-08.55, review F6) ───────────────────────────────
// The July witnesses above stay on the terrain they were found on. On the imported catalog the bridges
// are proven on every standing seed, unfiltered and under Craft, and four crossings are witnessed where
// they now stand: a river under a short deck, a trail over a lake on three piers, a road over a lake, and
// a span over the sea (the imported map has sea spans; the July map had none at rest).
describe('the imported catalog\'s bridges, across seeds (ho-08.55)', () => {
  const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
  const d = (/** @type {{x:number,y:number}} */ p, /** @type {{x:number,y:number}} */ q) => Math.hypot(p.x - q.x, p.y - q.y);

  describe.each(SEEDS)('seed %i', (seed) => {
    it.each([null, 'craft'])('under %s: every crossing is bridged or refused for a stated reason, every pier stands in the water its span crosses, a pier interval apart', (theme) => {
      const p = plate(seed, theme, {}, imported);
      const { bridges, wet } = p;
      expect(bridges.length, `no bridge at all (seed ${seed})`).toBeGreaterThan(0);
      const { decked, refused } = account(p, `imported seed ${seed}, ${theme ?? 'no filter'}`);
      // And the other way: every deck stands over a derived crossing, so none is unaccounted for.
      expect(bridges.map((b) => b.id).filter((id) => !decked.has(id)), `seed ${seed}`).toEqual([]);
      expect(Object.keys(refused).every((reason) => [...SPAN_REFUSALS, ...RIVER_REFUSALS].includes(reason))).toBe(true);
      for (const b of bridges) {
        for (const p of b.piers) expect(wet(p.x, p.y), `${b.id}: a pier at ${p.x},${p.y} (seed ${seed})`).toBe(b.water);
        for (let i = 1; i < b.piers.length; i++) expect(d(b.piers[i], b.piers[i - 1]), `${b.id} (seed ${seed})`).toBeLessThanOrEqual(LANDED_TUNERS.pierSpacing + 0.5);
        if (b.kind === 'river') expect(b.piers, `${b.id}: a river deck needs no pier (seed ${seed})`).toEqual([]);
        expect(b.deckLength, b.id).toBeGreaterThanOrEqual(b.length);
      }
    });
  });

  /** @param {import('../src/bridges.js').Bridge | undefined} b */
  const seen = (b) => b && ({
    kind: b.kind,
    water: b.water,
    length: Number(b.length.toFixed(2)),
    deckLength: Number(b.deckLength.toFixed(2)),
    a: [Number(b.a.x.toFixed(2)), Number(b.a.y.toFixed(2))],
    piers: b.piers.map((p) => [Number(p.x.toFixed(2)), Number(p.y.toFixed(2))]),
  });
  /** The same, with the deck's far end. @param {import('../src/bridges.js').Bridge | undefined} b */
  const seenEnds = (b) => b && ({ ...seen(b), end: [Number(b.b.x.toFixed(2)), Number(b.b.y.toFixed(2))] });
  const find = (/** @type {number} */ seed, /** @type {string} */ id) => plate(seed, null, {}, imported).bridges.find((x) => x.id === id);

  // One witness of each kind, found again on the catalog of ho-08.66, whose ground lies differently.
  it('seed 42, unfiltered: the Judgment at Scale–Glassroom trail over a river — 12 px deck, no pier', () => {
    expect(seen(find(42, 'judgment-at-scale→glassroom#0'))).toEqual({ kind: 'river', water: 'river', length: 2.2, deckLength: 12, a: [348.63, 383.86], piers: [] });
  });

  it('seed 5150, unfiltered: the Falcon Cameras–Ho System trail over a lake — three piers a pier interval apart', () => {
    expect(seen(find(5150, 'falcon-cameras→ho-system#0'))).toEqual({
      kind: 'span', water: 'lake', length: 107.17, deckLength: 113.17, a: [514.93, 243.26],
      piers: [[525.42, 269.85], [537.27, 295.21], [550.27, 320.01]],
    });
  });

  it('seed 42, unfiltered: the road between The Empty Container and The Same Lever over a lake', () => {
    expect(seen(find(42, 'the-empty-container|the-same-lever#0'))).toEqual({ kind: 'span', water: 'lake', length: 8.25, deckLength: 11.29, a: [315.6, 390.95], piers: [] });
  });

  it('seed 42, unfiltered: a lost crossing is caught — without the Three Hours–Ho System sea deck the accounting fails (review F6, pass 2)', () => {
    const p = plate(42, null, {}, imported);
    expect(() => account(p, 'seed 42')).not.toThrow();
    const lost = p.bridges.filter((b) => b.routeId === 'three-hours→ho-system' && b.water === 'sea');
    expect(lost.length).toBeGreaterThan(0);
    for (const b of lost) {
      expect(() => account({ ...p, bridges: p.bridges.filter((x) => x !== b) }, `seed 42 without ${b.id}`)).toThrow(/has no deck and no refusal/);
    }
  });

  it('seed 314, unfiltered, 30 px fan: the delta\'s side channel lengthens the Falcon Cameras–Ho System river deck from 12.00 to 21.61 px, routes and water held', () => {
    /** @type {Record<string, number>} the landed dials with the fan at 30 px, as `plate` reads them */
    const t = { ...LANDED_TUNERS, riverDelta: 30 };
    const p = plate(314, null, { riverDelta: 30 }, imported);
    const opts = {
      pierSpacing: t.pierSpacing,
      minSpan: t.minSpan,
      bank: t.bank,
      riverDeck: t.riverDeck,
      casing: casingFor({ roadClear: t.roadClear, trailClear: t.trailClear, trailWeight: t.trailWeight }),
    };
    const deck = (/** @type {typeof p.rivers} */ rivers) =>
      seenEnds(findBridges(p.routes, { rivers, wet: p.wet }, opts).find((b) => b.routeId === 'falcon-cameras→ho-system'));
    const fan = deck(p.rivers);
    const main = deck(p.rivers.filter((r) => !r.id.includes(':delta-')));
    expect(main).toMatchObject({ kind: 'river', deckLength: 12, a: [335.06, 98.56] });
    expect(fan).toMatchObject({ kind: 'river', deckLength: 21.61, a: [335.06, 98.56] });
    const end = (/** @type {any} */ b) => [Number(b.end[0]), Number(b.end[1])];
    expect(end(main)).toEqual([324.1, 103.32]);
    expect(end(fan)).toEqual([315.92, 108.36]);
  });

  it('seed 1, unfiltered: the Ho System–Hōzō trail over the sea — one pier, in the painted sea', () => {
    expect(seen(find(1, 'ho-system|hozo#0'))).toEqual({ kind: 'span', water: 'sea', length: 30.35, deckLength: 36.35, a: [380.94, 97.12], piers: [[363.52, 94.2]] });
  });
});
