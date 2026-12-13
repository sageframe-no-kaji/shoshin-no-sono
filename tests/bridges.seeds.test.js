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
vi.setConfig({ testTimeout: 120000 });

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
  const bridges = findBridges(
    [
      ...roads.map((r) => ({
        id: r.id,
        kind: /** @type {const} */ ('road'),
        pts: roadDrawnPts(r),
      })),
      ...trails.map((r) => ({ id: r.id, kind: /** @type {const} */ ('trail'), pts: r.pts })),
    ],
    {
      rivers: drawnRivers(field.water.rivers, {
        ink: t.rivers,
        spring: t.riverSpring,
        mouth: t.riverMouth,
        delta: t.riverDelta,
        sheet: { width: hf.width, height: hf.height },
      }),
      wet,
    },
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
    },
  );
  return { bridges, wet, field };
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
    it.each([null, 'craft'])('under %s: the crossings are bridged, every pier stands in the water its span crosses, a pier interval apart', (theme) => {
      const { bridges, wet } = plate(seed, theme, {}, imported);
      expect(bridges.length, `no bridge at all (seed ${seed})`).toBeGreaterThan(0);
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
  const find = (/** @type {number} */ seed, /** @type {string} */ id) => plate(seed, null, {}, imported).bridges.find((x) => x.id === id);

  it('seed 12345, unfiltered: the Judgment at Scale–Glassroom trail over a river — 12 px deck, no pier', () => {
    expect(seen(find(12345, 'judgment-at-scale→glassroom#0'))).toEqual({ kind: 'river', water: 'river', length: 1.6, deckLength: 12, a: [462.29, 412.17], piers: [] });
  });

  it('seed 314, unfiltered: the Three Hours–Ho System trail over a lake — three piers a pier interval apart', () => {
    expect(seen(find(314, 'three-hours→ho-system#1'))).toEqual({
      kind: 'span', water: 'lake', length: 99.61, deckLength: 105.61, a: [606.08, 388.18],
      piers: [[588.53, 370.68], [564.95, 355.69], [538.81, 345.74]],
    });
  });

  it('seed 5150, unfiltered: the road between The Empty Container and The Same Lever over a lake', () => {
    expect(seen(find(5150, 'the-empty-container|the-same-lever#0'))).toEqual({ kind: 'span', water: 'lake', length: 23, deckLength: 29, a: [119.53, 439.02], piers: [] });
  });

  it('seed 314, unfiltered: the Ho System–Hōzō trail over the sea — one pier, in the painted sea', () => {
    expect(seen(find(314, 'ho-system|hozo#0'))).toEqual({ kind: 'span', water: 'sea', length: 32.03, deckLength: 38.03, a: [764.26, 491.44], piers: [[749.6, 479.35]] });
  });
});
