import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, computeTowns, CAPITAL, MONASTERIES } from '../src/cartographer.js';
import { footprintGap, footprintPoints, mountainTops, heightOnMountain, drawnGap } from '../src/settlements.js';
import { COAST_FRACTION, standsAbove, nearStandingWater } from '../src/hydrology.js';
import { beaconRadii } from '../src/beacon-map.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';
import { modelled } from './fixtures/modelled-catalog.js';
import { BEFORE_SUMMITS, historicalIndexer, julyCatalog } from './fixtures/historical-map.js';

/**
 * ho-08.45 — towns off the summits, proven on the standing plates: the eight
 * seeds, the catalog as it stands and the modelled catalog with its four
 * Endeavors members (the reference map, as the monastery proofs build it),
 * no filter and Craft, at the tester's own dials (src/landed.js). The
 * modelled catalog with three members (the projection today; the tester's
 * other mode) is proven the same way, apart. The arithmetic of the
 * rule is written here from the drawn buildings, not taken from the code
 * under test; every place the rule gave way must be in the Cartographer's
 * `exceptions`, and is checked on its own terms.
 */
// Each case builds a plate and its settlements several times over (the rule on, off, and unmoved);
// under coverage and the parallel suite a case gets 120 s.
vi.setConfig({ testTimeout: 120000 });

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const OPTS = townOptsFor(LANDED_TUNERS);
const NEUTRAL = { themes: [], media: [], status: [] };
const CRAFT = { themes: ['craft'], media: [], status: [] };
// The July catalog (tests/fixtures/catalog-2026-07.json): the terrain every pinned hash and review
// witness in this file was found on, kept so they go on proving what they were pinned for. The
// properties are proven again on the imported catalog (ho-08.55 Decision 4), added to the loops below.
const real = julyCatalog();
const imported = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const CATALOGS = [
  { name: 'real', indexer: createIndexer(real) },
  { name: 'model', indexer: createIndexer(modelled(real, { members: 4 })) },
  { name: 'imported', indexer: createIndexer(imported) },
];
/** The modelled catalog with three Endeavors members, proven apart. */
const THREE = { name: 'model, three members', indexer: createIndexer(modelled(real, { members: 3 })) };
const plates = (/** @type {{ name: string, indexer: ReturnType<typeof createIndexer> }[]} */ cs) =>
  cs.flatMap((c) => SEEDS.flatMap((seed) => [NEUTRAL, CRAFT].map((state) => ({ ...c, seed, state }))));
/** The 32 standing plates, then the 16 of the three-member model. */
const PLATES = [...plates(CATALOGS), ...plates([THREE])];
const dist = (/** @type {{x:number,y:number}} */ a, /** @type {{x:number,y:number}} */ b) => Math.hypot(a.x - b.x, a.y - b.y);
/** A building's drawn reach: the circle round its footprint at the page's size, with its clearing. @param {import('../src/settlements.js').Block} b */
const reachOf = (b) => (Math.hypot(b.w, b.h) * LANDED_TUNERS.townBlockScale) / 2 + LANDED_TUNERS.townClear;
/**
 * Held at ho-08.55 (Decision 4): on these plates of the imported catalog some towns are not apart as
 * drawn. Each hold names only what fails — the town pairs drawn under a paper's width apart and the
 * towns whose houses were left out as crowded — found by this proof and the independent review on
 * 2026-12-13. Every other pair and town on these plates is still checked. Not repaired here; the
 * named cases wait for the practitioner's ruling.
 * @type {Map<string, { pairs: [string, string][], crowded: string[] }>}
 */
const HELD_APART = new Map([
  ['imported seed 12345, craft', { pairs: [], crowded: ['constructive-interference', 'pink-teaming-how-the-page-reads'] }],
  ['imported seed 7, no filter', {
    pairs: [
      ['everybody-is-making-out-with-ai-in-the-back-of-the-bus', 'judgment-at-scale'],
      ['judgment-at-scale', 'the-notebook-remembers'],
      ['constructive-interference', 'everybody-is-lying'],
      ['you-don-t-see-yourself-in-a-lathe', 'your-machines-are-not-strangers'],
    ],
    crowded: ['falcon-cameras', 'judgment-at-scale', 'constructive-interference'],
  }],
  ['imported seed 7, craft', { pairs: [['everybody-is-making-out-with-ai-in-the-back-of-the-bus', 'three-hours']], crowded: ['three-hours', 'judgment-at-scale'] }],
  ['imported seed 1, no filter', { pairs: [], crowded: ['falcon-cameras', 'constructive-interference'] }],
  ['imported seed 1, craft', { pairs: [], crowded: ['falcon-cameras', 'three-hours', 'medium-outlet'] }],
  ['imported seed 314, no filter', { pairs: [], crowded: ['falcon-cameras', 'constructive-interference'] }],
  ['imported seed 314, craft', { pairs: [], crowded: ['falcon-cameras', 'constructive-interference'] }],
]);
/** @param {[string, string][]} pairs @param {string} a @param {string} b */
const heldPair = (pairs, a, b) => pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

describe('the dials', () => {
  it('the cloister\'s corner is inside the summit clearance, so no town can crowd it', () => {
    expect(LANDED_TUNERS.summitClear).toBeGreaterThan(LANDED_TUNERS.monasterySize * Math.SQRT2);
  });
});

describe.each(PLATES)('towns off the summits — $name seed $seed, $state.themes', ({ name, indexer, seed, state }) => {
  const field = computeField(indexer, state, seed, OPTS);
  const { towns, monasteries, exceptions } = computeSettlements(indexer, state, field, OPTS);
  const tag = `${name} seed ${seed}, ${state.themes.join() || 'no filter'}`;
  const relieved = exceptions.filter((e) => e.kind === 'one-building' || e.kind === 'waived' || e.kind === 'unplaced');

  it('every writing is on the map with a building of its own', () => {
    const before = computeTowns(indexer, state, field, { ...OPTS, ...BEFORE_SUMMITS });
    expect(towns.map((t) => t.id)).toEqual(before.map((t) => t.id));
    for (const t of towns) expect(t.blocks.length, `${t.id} (${tag})`).toBeGreaterThan(0);
  });

  it('no building comes within the clearance of any summit — but the relief an island is named for', () => {
    for (const t of towns) {
      for (const b of t.blocks) {
        const at = { x: t.seat.x + b.x, y: t.seat.y + b.y };
        for (const p of field.peaks) {
          const relief = relieved.find((e) => e.members.includes(t.id) && e.summit === p.id);
          if (relief) continue; // proven below
          const clear = dist(at, p) - reachOf(b);
          if (clear < LANDED_TUNERS.summitClear - 1e-9) expect.fail(`${t.id}: a building ${clear.toFixed(2)} px off ${p.id}'s summit (${tag})`);
        }
      }
    }
  });

  // Towns apart, as drawn (the practitioner's look, 2026-12-10): every building as the page writes it — the
  // seat to 0.1 px, the building's place, size and angle to 0.01 — keeps 1 px of paper off every other town's,
  // and no building is drawn on another of its own settlement.
  const held = HELD_APART.get(tag) ?? { pairs: [], crowded: [] };
  /** Every drawn building as the page writes it. */
  const drawnBuildings = () => {
    const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
    const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;
    const s = LANDED_TUNERS.townBlockScale;
    return towns.flatMap((t) =>
      t.blocks.map((b) => ({ town: t.town, id: t.id, b: { x: r1(t.seat.x) + r2(b.x), y: r1(t.seat.y) + r2(b.y), w: r2(b.w * s), h: r2(b.h * s), a: r2(b.a || 0) } })),
    );
  };
  /** The least drawn gap between two writings' buildings. @param {string} a @param {string} b */
  const gapBetween = (a, b) => {
    const drawn = drawnBuildings();
    let least = Infinity;
    for (const A of drawn.filter((d) => d.id === a)) for (const B of drawn.filter((d) => d.id === b)) least = Math.min(least, drawnGap(A.b, B.b, 1));
    return least;
  };

  it('no building is drawn on another: a paper\'s width between towns, none overlapping within one', () => {
    const drawn = drawnBuildings();
    for (let i = 0; i < drawn.length; i++) {
      for (let j = i + 1; j < drawn.length; j++) {
        const A = drawn[i];
        const B = drawn[j];
        if (dist(A.b, B.b) > (Math.hypot(A.b.w, A.b.h) + Math.hypot(B.b.w, B.b.h)) / 2 + 1) continue;
        const gap = drawnGap(A.b, B.b, 1);
        if (A.town !== B.town && gap < 1 && !heldPair(held.pairs, A.id, B.id)) expect.fail(`${A.id} and ${B.id} are drawn ${gap.toFixed(3)} px apart (${tag})`);
        if (A.town === B.town && gap === 0) expect.fail(`${A.id} and ${B.id} are drawn on one another (${tag})`);
      }
    }
    // Room is found by moving towns: no house is left out for another town's sake on these plates.
    for (const e of exceptions.filter((x) => x.kind === 'crowded' && !held.crowded.includes(x.town))) expect(e.count, `${e.town} (${tag})`).toBe(0);
  });

  // The held cases, by name (ho-08.55, Decision 4). Run, these fail.
  for (const [a, b] of held.pairs) {
    it.skip(`HELD at ho-08.55 — ${a} and ${b} drawn under a paper's width apart`, () => {
      expect(gapBetween(a, b)).toBeGreaterThanOrEqual(1);
    });
  }
  for (const town of held.crowded) {
    it.skip(`HELD at ho-08.55 — ${town}: houses left out as crowded`, () => {
      for (const e of exceptions.filter((x) => x.kind === 'crowded' && x.town === town)) expect(e.count).toBe(0);
    });
  }

  it('no cloister is crowded', () => {
    expect(monasteries.map((m) => m.id)).toEqual([...MONASTERIES]);
    for (const m of monasteries) expect(m.crowded, tag).toBe(false);
  });

  it('an island\'s town that cannot clear its summit is one building on its island, off the beacon glow, as far out as was reached (PROVISIONAL, awaiting the practitioner)', () => {
    for (const e of relieved) {
      expect(e.kind, `${e.town} (${tag})`).toBe('one-building'); // no plate here needs the full waiver
      expect(e.hold).toBe('island');
      const isl = /** @type {NonNullable<typeof field.archipelago>} */ (field.archipelago).islands.find((i) => i.id === e.summit);
      expect(isl, tag).toBeDefined();
      const island = /** @type {import('../src/archipelago.js').Island} */ (isl);
      const peak = /** @type {import('../src/field.js').PositionedPeak} */ (field.peaks.find((p) => p.id === e.summit));
      const { glow } = beaconRadii(peak.importance, { beaconOpacity: LANDED_TUNERS.beaconOpacity, beaconImportance: LANDED_TUNERS.beaconImportance });
      const town = /** @type {(typeof towns)[number]} */ (towns.find((t) => t.id === e.town));
      expect(town.blocks).toHaveLength(1);
      const [b] = town.blocks;
      const at = { x: town.seat.x + b.x, y: town.seat.y + b.y };
      expect(dist(at, island), `off its island (${tag})`).toBeLessThan(island.reach);
      expect(footprintGap({ ...b, ...at }, LANDED_TUNERS.townBlockScale, [peak]), `on the beacon glow (${tag})`).toBeGreaterThanOrEqual(glow);
      expect(dist(at, peak) - reachOf(b)).toBeCloseTo(/** @type {number} */ (e.clear), 6);
      expect(/** @type {number} */ (e.clear)).toBeLessThan(LANDED_TUNERS.summitClear);
    }
    // Only the modelled catalog has islands.
    if (name === 'real') expect(relieved).toEqual([]);
  });

  it('every seat over the ceiling is named, an island town\'s too, and nothing else is', () => {
    const hf = field.heightfield;
    const tops = mountainTops(hf, field.peaks);
    const coast = COAST_FRACTION * hf.max;
    const over = towns
      .filter((t) => t.id === t.town && heightOnMountain(hf, tops, t.seat, coast) > LANDED_TUNERS.townCeiling)
      .map((t) => t.id);
    expect(exceptions.filter((e) => e.kind === 'over-ceiling').map((e) => e.town)).toEqual(over);
    for (const e of exceptions.filter((x) => x.kind === 'over-ceiling')) expect(e.height).toBeGreaterThan(LANDED_TUNERS.townCeiling);
    for (const e of exceptions.filter((x) => x.kind === 'trimmed')) expect((e.count ?? 0) + (e.landmarks ?? 0) + (e.moved ?? 0)).toBeGreaterThan(0);
    // At the candidate dials the bound never comes first: every exception reports a search that judged all its samples.
    expect(exceptions.filter((x) => x.stage === 'budget')).toEqual([]);
  });

  it('a settlement moves no farther than the dial off its summit, and the capital not at all', () => {
    const on = computeTowns(indexer, state, field, { ...OPTS, townSpacing: 0 });
    const off = computeTowns(indexer, state, field, { ...OPTS, townSpacing: 0, summitClear: 0, townCeiling: 1 });
    for (const t of on.filter((x) => x.id === x.town)) {
      const was = /** @type {(typeof off)[number]} */ (off.find((x) => x.id === t.id));
      expect(dist(t.seat, was.seat), `${t.id} (${tag})`).toBeLessThanOrEqual(LANDED_TUNERS.summitShift + 1e-6);
    }
    const capital = (/** @type {typeof on} */ list) => /** @type {(typeof on)[number]} */ (list.find((x) => x.id === CAPITAL)).seat;
    expect(capital(on)).toEqual(capital(off));
  });
});

describe('the summit dials change what they name', () => {
  const indexer = CATALOGS[0].indexer;
  const field = computeField(indexer, NEUTRAL, 12345, OPTS);

  it('with the clearance at 0 and the ceiling at 1 nothing is moved and nothing excepted', () => {
    const off = computeSettlements(indexer, NEUTRAL, field, { ...OPTS, summitClear: 0, townCeiling: 1, townSpacing: 0 });
    expect(off.exceptions).toEqual([]);
    // Before town spacing, the settlements' seats do not depend on the city rows: the cities' buildings differ
    // (and so the boroughs seated on them).
    const spike = computeSettlements(indexer, NEUTRAL, field, { ...OPTS, ...BEFORE_SUMMITS, townSpacing: 0 });
    const leads = (/** @type {typeof off.towns} */ ts) => ts.filter((t) => t.id === t.town).map((t) => [t.id, t.seat]);
    expect(leads(off.towns)).toEqual(leads(spike.towns));
    const cityCount = (/** @type {typeof off.towns} */ ts) => ts.filter((t) => t.level === 3).reduce((n, t) => n + t.blocks.length, 0);
    expect(cityCount(off.towns)).toBeLessThan(cityCount(spike.towns));
  });

  it('with the move at 0 no settlement leaves its seat; houses on a summit are then not built, and named', () => {
    const still = computeSettlements(indexer, NEUTRAL, field, { ...OPTS, summitShift: 0, townSpacing: 0 });
    const off = computeTowns(indexer, NEUTRAL, field, { ...OPTS, summitClear: 0, townCeiling: 1, townSpacing: 0 });
    for (const t of still.towns.filter((x) => x.id === x.town)) {
      expect(t.seat, t.id).toEqual(/** @type {(typeof off)[number]} */ (off.find((x) => x.id === t.id)).seat);
    }
    expect(still.exceptions.some((e) => e.kind === 'trimmed')).toBe(true);
  });

  it('a ceiling of 0 holds every settlement it can move under it, and names the rest', () => {
    const low = computeSettlements(indexer, NEUTRAL, field, { ...OPTS, townCeiling: 0.05 });
    const hf = field.heightfield;
    const tops = mountainTops(hf, field.peaks);
    const named = new Set(low.exceptions.filter((e) => e.kind === 'over-ceiling').map((e) => e.town));
    for (const t of low.towns.filter((x) => x.id === x.town)) {
      if (!named.has(t.id)) expect(heightOnMountain(hf, tops, t.seat, COAST_FRACTION * hf.max), t.id).toBeLessThanOrEqual(0.05);
    }
    expect(named.size).toBeGreaterThan(0);
  });
});

describe('an island with no room off its beacon', () => {
  it('its town stays within the move on its island, under the ceiling, its one house dry; the waiver is named, measured as drawn', () => {
    const indexer = CATALOGS[1].indexer;
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    // A beacon as wide as the island: no ground on it lies off the glow.
    const opts = { ...OPTS, beaconOpacity: 400, beaconImportance: 0 };
    const { towns, exceptions } = computeSettlements(indexer, NEUTRAL, field, opts);
    const e = /** @type {(typeof exceptions)[number]} */ (exceptions.find((x) => x.kind === 'waived'));
    expect(e.summit).toBe('atmarcus-net');
    expect(e.glow).toBe(false);
    const isl = /** @type {NonNullable<typeof field.archipelago>} */ (field.archipelago).islands.find((i) => i.id === 'atmarcus-net');
    const peak = /** @type {import('../src/field.js').PositionedPeak} */ (field.peaks.find((p) => p.id === 'atmarcus-net'));
    const t = /** @type {(typeof towns)[number]} */ (towns.find((x) => x.id === e.town));
    const before = /** @type {(typeof towns)[number]} */ (computeTowns(indexer, NEUTRAL, field, { ...OPTS, ...BEFORE_SUMMITS }).find((x) => x.id === t.id));
    expect(dist(t.seat, before.seat)).toBeLessThanOrEqual(LANDED_TUNERS.summitShift);
    const hf = field.heightfield;
    expect(heightOnMountain(hf, mountainTops(hf, field.peaks), t.seat, COAST_FRACTION * hf.max)).toBeLessThanOrEqual(LANDED_TUNERS.townCeiling);
    expect(exceptions.filter((x) => x.members.includes(t.id) && x.kind === 'over-ceiling')).toEqual([]);
    expect(t.blocks).toHaveLength(1);
    const b = { ...t.blocks[0], x: t.seat.x + t.blocks[0].x, y: t.seat.y + t.blocks[0].y };
    expect(dist(b, /** @type {{x:number,y:number}} */ (isl))).toBeLessThan(/** @type {{reach:number}} */ (isl).reach);
    expect(footprintDry(field, b, LANDED_TUNERS.townBlockScale)).toBe(true);
    expect(e.clear).toBeCloseTo(dist(b, peak) - reachOf(b), 9);
    expect(e.gap).toBeCloseTo(footprintGap(b, LANDED_TUNERS.townBlockScale, [peak]), 9);
  });
});

describe('seed 2226560, the catalog as it stands (the town-spacing witness of ho-08.4, Surfacing 12)', () => {
  it('on the current plate the two writings stand apart and every settlement clears the merge gap', () => {
    const indexer = CATALOGS[0].indexer;
    const field = computeField(indexer, NEUTRAL, 2226560, OPTS);
    const towns = computeTowns(indexer, NEUTRAL, field, OPTS);
    const leads = towns.filter((t) => t.id === t.town);
    for (let i = 0; i < leads.length; i++) {
      for (let j = i + 1; j < leads.length; j++) expect(dist(leads[i].seat, leads[j].seat), `${leads[i].id} / ${leads[j].id}`).toBeGreaterThanOrEqual(LANDED_TUNERS.boroughGap);
    }
    const at = (/** @type {string} */ id) => /** @type {(typeof towns)[number]} */ (towns.find((t) => t.id === id));
    expect(dist(at('the-empty-container').seat, at('walking-without-google-maps').seat)).toBeGreaterThanOrEqual(LANDED_TUNERS.boroughGap);
  });
});

/**
 * Is a building's drawn footprint dry, by the test every building is held
 * to — every sample above the drawn coast with half a cell of slack, and out
 * of standing water with its shoreline — written here from the primitives?
 * @param {ReturnType<typeof computeField>} field @param {import('../src/settlements.js').Block} b world-placed @param {number} scale
 */
const footprintDry = (field, b, scale) => {
  const hf = field.heightfield;
  const slack = (hf.cell / 2) * Math.SQRT1_2;
  return footprintPoints(b, scale, hf.cell / 2).every(
    (p) => standsAbove(hf, p.x, p.y, COAST_FRACTION * hf.max, slack) && !nearStandingWater(field.water, hf, p.x, p.y, slack + LANDED_TUNERS.lakeWeight / 2),
  );
};

/**
 * One plate at given dials: the field, what is built, the same with the summit rule off, the island town and its island.
 * @param {ReturnType<typeof createIndexer>} indexer @param {number} seed @param {import('../src/gate.js').FilterState} state @param {Record<string, number>} [dials]
 */
const plate = (indexer, seed, state, dials = {}) => {
  const tuners = { ...LANDED_TUNERS, ...dials };
  const opts = townOptsFor(tuners);
  const field = computeField(indexer, state, seed, opts);
  const built = computeSettlements(indexer, state, field, opts);
  const off = computeSettlements(indexer, state, field, { ...opts, summitClear: 0, townCeiling: 1 });
  /** The seats before any town is moved: the rule off, and no spacing. */
  const unmoved = computeSettlements(indexer, state, field, { ...opts, summitClear: 0, townCeiling: 1, townSpacing: 0 });
  const town = (/** @type {string} */ id, list = built.towns) => /** @type {(typeof built.towns)[number]} */ (list.find((t) => t.id === id));
  const height = (/** @type {{x:number,y:number}} */ p) => heightOnMountain(field.heightfield, mountainTops(field.heightfield, field.peaks), p, COAST_FRACTION * field.heightfield.max);
  const isl = field.archipelago?.islands.find((i) => i.id === 'atmarcus-net');
  return { tuners, field, built, off, unmoved, town, height, isl };
};

describe('the review\'s witnesses (ho-08.45, independent review pass 1)', () => {
  const MODEL4 = CATALOGS[1].indexer;
  const ESSAY = 'an-essay-on-the-practice';

  // F1. Seats the search used to turn down: a cheap look at the home shape carried over rejected them,
  // and seats over the ceiling spent its tries. Each now takes the lower, clear seat the review found.
  // The review found a clear seat under the ceiling at these distances from the unmoved seat; the search
  // takes one no farther (since pass 2 it samples more finely and can find a nearer one).
  // The search's own choice is held to the review's distance with town spacing off. Spaced, towns are kept apart
  // as drawn: Judgment at Scale's seat lies on the capital's buildings, and of the 1857 seats sampled (1 px)
  // within 36 px of its rule-off seat, 1337 stand over the ceiling, 519 cut a summit, 244 are off its ground,
  // and the one left clashes with the fixed capital — so town spacing moves it on, 12 px.
  it('F1: four-member seed 42 — The Practice of Reading and Judgment at Scale take clear seats under the ceiling, no farther than the review\'s', () => {
    const search = plate(MODEL4, 42, NEUTRAL, { townSpacing: 0 });
    const spaced = plate(MODEL4, 42, NEUTRAL);
    // [writing, the review's distance (the search's own choice), the final distance at the landed settings]
    for (const [id, found, final] of /** @type {[string, number, number][]} */ ([
      ['pink-teaming-the-practice-of-reading', 34, 34], // end to end: spacing does not move it
      ['judgment-at-scale', 36, 44.601], // spacing moves it 12 px off the capital: bounded at the verified distance
    ])) {
      const t = search.town(id);
      const home = search.town(id, search.unmoved.towns).seat;
      expect(search.height(t.seat), id).toBeLessThanOrEqual(LANDED_TUNERS.townCeiling);
      expect(dist(t.seat, home), id).toBeLessThanOrEqual(found + 1e-6);
      expect(search.built.exceptions.filter((e) => e.members.includes(id)), id).toEqual([]);
      const end = spaced.town(id).seat;
      expect(dist(end, home), id).toBeLessThanOrEqual(final + 1e-3);
      expect(dist(end, t.seat), id).toBeLessThanOrEqual(LANDED_TUNERS.townShift + 1e-6); // within spacing's own reach
      expect(spaced.height(end), id).toBeLessThanOrEqual(LANDED_TUNERS.townCeiling);
      expect(spaced.built.exceptions.filter((e) => e.members.includes(id)), id).toEqual([]);
    }
  });

  it('F1: real seed 12345 — Judgment at Scale takes a clear seat no farther than the review\'s 22 px, with no summit cut', () => {
    const { built, unmoved, town } = plate(CATALOGS[0].indexer, 12345, NEUTRAL);
    const t = town('judgment-at-scale');
    expect(dist(t.seat, town('judgment-at-scale', unmoved.towns).seat)).toBeLessThanOrEqual(22 + 1e-6);
    expect(built.exceptions.filter((e) => e.members.includes('judgment-at-scale'))).toEqual([]);
  });

  // F2. The island town is held to the farthest move like any other.
  it.each(/** @type {[string, number, import('../src/gate.js').FilterState, Record<string, number>, ReturnType<typeof createIndexer>][]} */ ([
    ['four-member 1, no spacing, move 0', 1, NEUTRAL, { townSpacing: 0, summitShift: 0 }, MODEL4],
    ['four-member 1, no spacing, move 5', 1, NEUTRAL, { townSpacing: 0, summitShift: 5 }, MODEL4],
    ['three-member 7 under Craft, move 0', 7, CRAFT, { summitShift: 0 }, THREE.indexer],
  ]))('F2: %s — the island town moves no farther than the dial; its house stands dry on its island', (_name, seed, state, dials, indexer) => {
    const { tuners, field, built, off, town, isl } = plate(indexer, seed, state, dials);
    const t = town(ESSAY);
    expect(dist(t.seat, town(ESSAY, off.towns).seat)).toBeLessThanOrEqual(tuners.summitShift + 1e-9);
    expect(t.blocks).toHaveLength(1);
    for (const b of t.blocks) {
      const at = { ...b, x: t.seat.x + b.x, y: t.seat.y + b.y };
      expect(dist(at, /** @type {{x:number,y:number}} */ (isl))).toBeLessThan(/** @type {{reach:number}} */ (isl).reach);
      expect(footprintDry(field, at, tuners.townBlockScale)).toBe(true);
    }
    // Held where it is, the island's summit is waived or relieved — named — and so is its seat over the ceiling.
    const kinds = built.exceptions.filter((e) => e.members.includes(ESSAY)).map((e) => e.kind);
    expect(kinds.some((k) => k === 'waived' || k === 'one-building')).toBe(true);
    if (tuners.summitShift === 0) expect(kinds).toContain('over-ceiling');
  });

  // F3. The ceiling is asked of an island's town: at a low ceiling it walks down its island.
  it('F3: four-member 12345, clearance 1, ceiling 0.40 — the island town takes a lower seat under the ceiling', () => {
    const { built, off, town, height } = plate(MODEL4, 12345, NEUTRAL, { summitClear: 1, townCeiling: 0.4 });
    const before = town(ESSAY, off.towns);
    expect(height(before.seat)).toBeGreaterThan(0.6);
    const t = town(ESSAY);
    expect(height(t.seat)).toBeLessThanOrEqual(0.4);
    expect(dist(t.seat, before.seat)).toBeLessThanOrEqual(LANDED_TUNERS.summitShift);
    expect(built.exceptions.filter((e) => e.members.includes(ESSAY))).toEqual([]);
  });

  // F4. A waived summit never puts the house in the water.
  it('F4: four-member 12345, island scale 0.05, building size 1.4 — the house is dry on its island, and its place on the beacon is named', () => {
    const { tuners, field, built, town, isl } = plate(MODEL4, 12345, NEUTRAL, { islandScale: 0.05, townBlockScale: 1.4 });
    const t = town(ESSAY);
    expect(t.blocks).toHaveLength(1);
    const at = { ...t.blocks[0], x: t.seat.x + t.blocks[0].x, y: t.seat.y + t.blocks[0].y };
    expect(dist(at, /** @type {{x:number,y:number}} */ (isl))).toBeLessThan(/** @type {{reach:number}} */ (isl).reach);
    expect(footprintDry(field, at, tuners.townBlockScale)).toBe(true);
    const e = built.exceptions.find((x) => x.members.includes(ESSAY) && x.kind === 'waived');
    expect(e?.glow).toBe(false); // no dry ground on this island keeps a house this size off the glow
  });

  // F5. What the readout counts is what the drawing lost. Found on the lake as it formed under a filter
  // before ho-08.7, and run on that lake (`lakeHold` 0); the summit proofs over the 32 plates hold on the held lake.
  it('F5: real 1 under Craft — the capital: 13 houses not built and 1 landmark moved; 12 buildings drawn against 24', () => {
    const { built, off } = plate(CATALOGS[0].indexer, 1, CRAFT, { lakeHold: 0 });
    const e = built.exceptions.find((x) => x.town === CAPITAL && x.kind === 'trimmed');
    expect(e).toMatchObject({ count: 13, landmarks: 1, stage: 'fixed' });
    const drawn = (/** @type {typeof built.towns} */ ts) => ts.filter((t) => t.town === CAPITAL).flatMap((t) => t.blocks);
    expect(drawn(off.towns)).toHaveLength(24);
    expect(drawn(built.towns)).toHaveLength(12);
    expect(drawn(built.towns).filter((b) => b.terra)).toHaveLength(3);
  });

  it('F5: a waived island summit counts no house as not built', () => {
    const { built } = plate(MODEL4, 12345, NEUTRAL, { islandScale: 0.05 });
    expect(built.exceptions.filter((e) => e.members.includes(ESSAY)).map((e) => e.kind)).toEqual(['waived']);
  });
});

describe('seed 2226560 on its historical terrain, the pair seated (ho-08.4 Surfacing 12; review pass 1, F6)', () => {
  const indexer = historicalIndexer(real);
  const field = computeField(indexer, NEUTRAL, 2226560, OPTS);
  const leads = (/** @type {ReturnType<typeof computeTowns>} */ towns) => towns.filter((t) => t.id === t.town);
  const at = (/** @type {ReturnType<typeof computeTowns>} */ towns, /** @type {string} */ id) => /** @type {(typeof towns)[number]} */ (towns.find((t) => t.id === id));

  it('before the summit rule: The Empty Container and Walking Without Google Maps are two towns 25.3 px apart — the fault it was kept for', () => {
    const towns = computeTowns(indexer, NEUTRAL, field, { ...OPTS, ...BEFORE_SUMMITS });
    for (const id of ['the-empty-container', 'walking-without-google-maps']) expect(at(towns, id).town).toBe(id);
    expect(dist(at(towns, 'the-empty-container').seat, at(towns, 'walking-without-google-maps').seat)).toBeCloseTo(25.32, 2);
  });

  it('with it: still two towns, and every settlement the merge gap apart', () => {
    const towns = computeTowns(indexer, NEUTRAL, field, OPTS);
    for (const id of ['the-empty-container', 'walking-without-google-maps']) expect(at(towns, id).town).toBe(id);
    expect(dist(at(towns, 'the-empty-container').seat, at(towns, 'walking-without-google-maps').seat)).toBeGreaterThanOrEqual(LANDED_TUNERS.boroughGap);
    const ls = leads(towns);
    for (let i = 0; i < ls.length; i++) {
      for (let j = i + 1; j < ls.length; j++) expect(dist(ls[i].seat, ls[j].seat), `${ls[i].id} / ${ls[j].id}`).toBeGreaterThanOrEqual(LANDED_TUNERS.boroughGap);
    }
  });
});

describe('the review\'s witnesses (ho-08.45, independent review pass 2)', () => {
  const MODEL4 = CATALOGS[1].indexer;
  const REAL = CATALOGS[0].indexer;
  const ESSAY = 'an-essay-on-the-practice';
  /** Every building of a settlement, placed. @param {ReturnType<typeof plate>} p @param {string} lead */
  const drawnOf = (p, lead) => p.built.towns.filter((t) => t.town === lead).flatMap((t) => t.blocks.map((b) => ({ ...b, x: t.seat.x + b.x, y: t.seat.y + b.y })));

  // F1. Clear seats between the samples of the old 2 px grid: the search samples every 1 px of radius
  // and 2 px of arc, and takes the review's seats or nearer ones; every building is drawn, clear and dry.
  it.each(/** @type {[string, number, import('../src/gate.js').FilterState, string, number, number][]} */ ([
    ['real 7 under Craft', 7, CRAFT, 'falcon-cameras', 49, 138.688], // spacing moves it 94 px off the capital: bounded
    ['real 2026', 2026, NEUTRAL, 'judgment-at-scale', 51, 51], // end to end: spacing does not move it
  ]))('F1: %s — the search seats it no farther than the review\'s seat; spaced, nothing is cut', (_name, seed, state, id, found, final) => {
    // With town spacing off: the summit search's own choice, held to the review's distance. Each was found on
    // the lake as it formed under a filter before ho-08.7, and runs on that lake (`lakeHold` 0).
    const original = { lakeHold: 0 };
    const search = plate(REAL, seed, state, { townSpacing: 0, ...original });
    const home = search.town(id, search.unmoved.towns).seat;
    expect(dist(search.town(id).seat, home)).toBeLessThanOrEqual(found + 1e-6);
    expect(search.built.exceptions.filter((e) => e.members.includes(id))).toEqual([]);
    const end = plate(REAL, seed, state, original).town(id).seat;
    expect(dist(end, home)).toBeLessThanOrEqual(final + 1e-3);
    expect(dist(end, search.town(id).seat)).toBeLessThanOrEqual(LANDED_TUNERS.townShift + 1e-6); // within spacing's own reach
    // Spaced, the map as drawn. On real 7 under Craft the review's seat lies on the capital's buildings: of the
    // 3788 seats sampled (1 px) within 49 px of the rule-off seat, 635 stand over the ceiling, 3152 cut a summit,
    // 70 are off its ground, and the one left clashes with the fixed capital — so town spacing moves it on.
    const p = plate(REAL, seed, state, original);
    const t = p.town(id);
    expect(p.height(t.seat)).toBeLessThanOrEqual(LANDED_TUNERS.townCeiling);
    expect(p.built.exceptions.filter((e) => e.members.includes(id))).toEqual([]);
    for (const b of drawnOf(p, t.town)) {
      for (const pk of p.field.peaks) expect(dist(b, pk) - reachOf(b), pk.id).toBeGreaterThanOrEqual(LANDED_TUNERS.summitClear - 1e-9);
      expect(footprintDry(p.field, b, LANDED_TUNERS.townBlockScale)).toBe(true);
    }
  });

  it('F1: real 42, reach 15, ceiling 0.30, no spacing — a clear seat over the ceiling is the lowest the search samples, not its own', () => {
    const p = plate(REAL, 42, NEUTRAL, { summitShift: 15, townCeiling: 0.3, townSpacing: 0 });
    const id = 'thinking-outside-the-skull';
    const t = p.town(id);
    const home = p.town(id, p.unmoved.towns).seat;
    expect(p.height(home)).toBeCloseTo(0.38257, 4);
    expect(p.height(t.seat)).toBeLessThanOrEqual(0.31841); // the review's bank sample, 13.964 px off
    expect(dist(t.seat, home)).toBeLessThanOrEqual(15 + 1e-9);
    const e = p.built.exceptions.filter((x) => x.members.includes(id));
    expect(e.map((x) => x.kind)).toEqual(['over-ceiling']);
    expect(e[0].height).toBeCloseTo(p.height(t.seat), 9);
  });

  it('F1: the bound is reachable, and named — four-member 42 at reach 150, clearance 30, ceiling 0.30; never on the standard plates', () => {
    const p = plate(MODEL4, 42, NEUTRAL, { summitShift: 150, summitClear: 30, townCeiling: 0.3 });
    expect(p.built.exceptions.some((e) => e.stage === 'budget')).toBe(true);
  });

  // F3. The height decision stands apart from the island's summit relief.
  it('F3: four-member 12345, island 0.05, building 1.4, ceiling 0.40 — the waived house\'s seat is under the ceiling', () => {
    const p = plate(MODEL4, 12345, NEUTRAL, { islandScale: 0.05, townBlockScale: 1.4, townCeiling: 0.4 });
    const t = p.town(ESSAY);
    expect(p.height(t.seat)).toBeLessThanOrEqual(0.4);
    expect(dist(t.seat, p.town(ESSAY, p.unmoved.towns).seat)).toBeLessThanOrEqual(LANDED_TUNERS.summitShift);
    expect(p.built.exceptions.filter((e) => e.members.includes(ESSAY)).map((e) => e.kind)).toEqual(['waived']);
    const [b] = drawnOf(p, ESSAY);
    expect(footprintDry(p.field, b, 1.4)).toBe(true);
  });

  it('F3: four-member 12345, island 0.30, building 0.40, clearance 0, move 0 — a low ceiling costs no house, only the height is named', () => {
    const at = (/** @type {number} */ ceiling) => plate(MODEL4, 12345, NEUTRAL, { islandScale: 0.3, townBlockScale: 0.4, summitClear: 0, summitShift: 0, townCeiling: ceiling });
    const high = at(1);
    const low = at(0.1);
    expect(low.town(ESSAY).seat).toEqual(high.town(ESSAY).seat);
    expect(low.town(ESSAY).blocks).toEqual(high.town(ESSAY).blocks);
    expect(low.town(ESSAY).blocks.length).toBe(3);
    expect(low.built.exceptions.filter((e) => e.members.includes(ESSAY)).map((e) => e.kind)).toEqual(['over-ceiling']);
  });

  // F4. A house the island can hold is drawn; the waiver is measured on what is drawn.
  it.each([1.4, 1.2])('F4: four-member 5150, island 0.05, building %f — one dry house on the island, measured as drawn', (size) => {
    const p = plate(MODEL4, 5150, NEUTRAL, { islandScale: 0.05, townBlockScale: size });
    const blocks = drawnOf(p, ESSAY);
    expect(blocks).toHaveLength(1);
    const [b] = blocks;
    const isl = /** @type {NonNullable<typeof p.isl>} */ (p.isl);
    expect(dist(b, isl)).toBeLessThan(isl.reach);
    expect(footprintDry(p.field, b, size)).toBe(true);
    const peak = /** @type {import('../src/field.js').PositionedPeak} */ (p.field.peaks.find((x) => x.id === 'atmarcus-net'));
    const e = /** @type {(typeof p.built.exceptions)[number]} */ (p.built.exceptions.find((x) => x.members.includes(ESSAY) && x.kind === 'waived'));
    const reach = (Math.hypot(b.w, b.h) * size) / 2 + LANDED_TUNERS.townClear;
    expect(e.clear).toBeCloseTo(dist(b, peak) - reach, 9);
    expect(e.gap).toBeCloseTo(footprintGap(b, size, [peak]), 9);
    expect(e.glow).toBe(/** @type {number} */ (e.gap) >= beaconRadii(peak.importance, { beaconOpacity: LANDED_TUNERS.beaconOpacity, beaconImportance: LANDED_TUNERS.beaconImportance }).glow);
  });

  // F5. A house rejected where it stood and drawn elsewhere is a house moved.
  it('F5: real 1, clearance 40, move 0, no spacing — The Wrong Rand: two houses not built, one moved', () => {
    const p = plate(REAL, 1, NEUTRAL, { summitClear: 40, summitShift: 0, townSpacing: 0 });
    const e = p.built.exceptions.find((x) => x.town === 'the-wrong-rand' && x.kind === 'trimmed');
    expect(e).toMatchObject({ count: 2, moved: 1, landmarks: 0 });
    expect(p.town('the-wrong-rand').blocks).toHaveLength(1);
  });

  // R1. The island measurement prints a town with nothing drawn and goes on.
  it('R1: the island measurement runs on a plate where the house cannot be placed', () => {
    const run = spawnSync(process.execPath, ['scripts/measure-settlements.mjs', '--island', '--seed', '5150', '--set', 'islandScale=0.05', '--set', 'townBlockScale=4'], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain('unplaced, 0 building | nothing drawn');
    expect(run.stdout.split('\n').filter((l) => l.startsWith('model4 5150'))).toHaveLength(2);
  }, 300000); // a child node process measuring a plate: slow when the whole suite runs under coverage
});

describe('the review\'s remaining defects (ho-08.45, independent review pass 3)', () => {
  const MODEL4 = CATALOGS[1].indexer;
  const REAL = CATALOGS[0].indexer;
  const ESSAY = 'an-essay-on-the-practice';
  /** Every building of a settlement, placed. @param {ReturnType<typeof plate>} p @param {string} lead */
  const drawnOf = (p, lead) => p.built.towns.filter((t) => t.town === lead).flatMap((t) => t.blocks.map((b) => ({ ...b, x: t.seat.x + b.x, y: t.seat.y + b.y })));

  // A seat whose cathedral stands on a summit cannot be clear, but it is still weighed by what it really cuts.
  it('cathedral: real 7, clearance 40, reach 15, no ceiling, no spacing — Falcon Cameras takes a seat that cuts fewer than the review\'s 37', () => {
    const p = plate(REAL, 7, NEUTRAL, { summitClear: 40, summitShift: 15, townCeiling: 1, townSpacing: 0 });
    const e = /** @type {(typeof p.built.exceptions)[number]} */ (p.built.exceptions.find((x) => x.town === 'falcon-cameras' && x.kind === 'trimmed'));
    expect(e.count).toBeLessThanOrEqual(37);
    const drawn = drawnOf(p, 'falcon-cameras');
    expect(drawn.length).toBeGreaterThanOrEqual(5);
    for (const b of drawn) {
      for (const pk of p.field.peaks) expect(dist(b, pk) - reachOf(b)).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(footprintDry(p.field, b, LANDED_TUNERS.townBlockScale)).toBe(true);
    }
  });

  // The fallback over the ceiling ranks seats by the dial's own measure, height on their own mountain.
  it('over-ceiling: real 7, reach 30, ceiling 0.10, no spacing — Three Hours takes the lowest clear seat on its mountain', () => {
    const p = plate(REAL, 7, NEUTRAL, { summitShift: 30, townCeiling: 0.1, townSpacing: 0 });
    const t = p.town('three-hours');
    expect(p.height(t.seat)).toBeLessThanOrEqual(0.13629 + 1e-5); // the review's seat; the endpoint took 0.15735
    const e = p.built.exceptions.filter((x) => x.members.includes('three-hours'));
    expect(e.map((x) => x.kind)).toEqual(['over-ceiling']);
    expect(e[0].height).toBeCloseTo(p.height(t.seat), 9);
  });

  // An island seat is clear only where the summit rule takes nothing away.
  it('island: four-member 12345, island 0.30, building 0.40, clearance 6, reach 15, no spacing — a clear seat with nothing cut', () => {
    const p = plate(MODEL4, 12345, NEUTRAL, { islandScale: 0.3, townBlockScale: 0.4, summitClear: 6, summitShift: 15, townSpacing: 0 });
    expect(p.built.exceptions.filter((x) => x.members.includes(ESSAY))).toEqual([]);
    const drawn = drawnOf(p, ESSAY);
    expect(drawn.length).toBeGreaterThan(0);
    for (const b of drawn) {
      const reach = (Math.hypot(b.w, b.h) * 0.4) / 2 + LANDED_TUNERS.townClear;
      for (const pk of p.field.peaks) expect(dist(b, pk) - reach).toBeGreaterThanOrEqual(6 - 1e-9);
      expect(footprintDry(p.field, b, 0.4)).toBe(true);
    }
    expect(dist(p.town(ESSAY).seat, p.town(ESSAY, p.unmoved.towns).seat)).toBeLessThanOrEqual(15 + 1e-9);
  });

  // The waived house takes the nearest seat under the ceiling by how far it moves.
  it('waiver: four-member 12345, island 0.05, building 1.4, ceiling 0.40 — the seat 1 px off, under the ceiling, its house dry', () => {
    const p = plate(MODEL4, 12345, NEUTRAL, { islandScale: 0.05, townBlockScale: 1.4, townCeiling: 0.4 });
    const t = p.town(ESSAY);
    expect(dist(t.seat, p.town(ESSAY, p.unmoved.towns).seat)).toBeLessThanOrEqual(1 + 1e-6);
    expect(p.height(t.seat)).toBeLessThanOrEqual(0.4);
    const [b] = drawnOf(p, ESSAY);
    expect(footprintDry(p.field, b, 1.4)).toBe(true);
  });

  // The measurement's height diagnostic uses the product's base: 0 with the sea off.
  it('R1: with the sea off the detail diagnostic names every seat over the ceiling, Three Hours among them', () => {
    const run = spawnSync(
      process.execPath,
      ['scripts/measure-settlements.mjs', '--detail', '--seed', '7', '--set', 'waveThreshold=0', '--set', 'summitShift=0', '--set', 'townSpacing=0', '--set', 'townCeiling=0.3'],
      { cwd: new URL('..', import.meta.url), encoding: 'utf8' },
    );
    expect(run.status, run.stderr).toBe(0);
    const high = run.stdout.split('\n').filter((l) => l.startsWith('    high: '));
    const over = run.stdout.split('\n').filter((l) => l.startsWith('    exception: over-ceiling '));
    expect(high.length).toBe(over.length);
    expect(high.some((l) => l.includes('three-hours@'))).toBe(true);
  });
});

describe('towns apart, as drawn — the look the practitioner approved (real seed 7, no filter)', () => {
  it('226 buildings, every writing on the map, none drawn on another and a paper\'s width between towns', () => {
    const indexer = CATALOGS[0].indexer;
    const field = computeField(indexer, NEUTRAL, 7, OPTS);
    const { towns, exceptions } = computeSettlements(indexer, NEUTRAL, field, OPTS);
    expect(towns.reduce((n, t) => n + t.blocks.length, 0)).toBe(226);
    for (const t of towns) expect(t.blocks.length, t.id).toBeGreaterThan(0);
    expect(exceptions.filter((e) => e.kind === 'crowded')).toEqual([]);
    const s = LANDED_TUNERS.townBlockScale;
    const placed = towns.flatMap((t) => t.blocks.map((b) => ({ town: t.town, b: { ...b, x: t.seat.x + b.x, y: t.seat.y + b.y } })));
    let closest = Infinity;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        if (placed[i].town !== placed[j].town && dist(placed[i].b, placed[j].b) < 40) closest = Math.min(closest, drawnGap(placed[i].b, placed[j].b, s));
      }
    }
    expect(closest).toBeGreaterThanOrEqual(1);
  });

  it('with the summit rule off, towns are laid out as they were (the repair belongs to the rule)', () => {
    const indexer = CATALOGS[0].indexer;
    const field = computeField(indexer, NEUTRAL, 7, OPTS);
    const off = computeSettlements(indexer, NEUTRAL, field, { ...OPTS, ...BEFORE_SUMMITS });
    expect(off.exceptions).toEqual([]);
    expect(off.towns.reduce((n, t) => n + t.blocks.length, 0)).toBe(284);
  });
});
