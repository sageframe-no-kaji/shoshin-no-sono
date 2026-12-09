import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, computeTowns, CAPITAL, MONASTERIES } from '../src/cartographer.js';
import { footprintGap, footprintPoints, mountainTops, heightOnMountain } from '../src/settlements.js';
import { COAST_FRACTION, standsAbove, nearStandingWater } from '../src/hydrology.js';
import { beaconRadii } from '../src/beacon-map.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';
import { modelled } from './fixtures/modelled-catalog.js';
import { BEFORE_SUMMITS, historicalIndexer } from './fixtures/historical-map.js';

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
// as in the other seed proofs, a case gets 30 s under the parallel suite.
vi.setConfig({ testTimeout: 30000 });

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const OPTS = townOptsFor(LANDED_TUNERS);
const NEUTRAL = { themes: [], media: [], status: [] };
const CRAFT = { themes: ['craft'], media: [], status: [] };
const real = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const CATALOGS = [
  { name: 'real', indexer: createIndexer(real) },
  { name: 'model', indexer: createIndexer(modelled(real, { members: 4 })) },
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

describe('the dials', () => {
  it('the cloister\'s corner is inside the summit clearance, so no town can crowd it', () => {
    expect(LANDED_TUNERS.summitClear).toBeGreaterThan(LANDED_TUNERS.monasterySize * Math.SQRT2);
  });
});

describe.each(PLATES)('towns off the summits — $name seed $seed, $state.themes', ({ name, indexer, seed, state }) => {
  const field = computeField(indexer, state, seed, OPTS);
  const { towns, monasteries, exceptions } = computeSettlements(indexer, state, field, OPTS);
  const tag = `${name} seed ${seed}, ${state.themes.join() || 'no filter'}`;
  const relieved = exceptions.filter((e) => e.kind === 'one-building' || e.kind === 'waived' || e.kind === 'no-ground');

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
    for (const e of exceptions.filter((x) => x.kind === 'trimmed')) expect((e.count ?? 0) + (e.landmarks ?? 0)).toBeGreaterThan(0);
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
  it('its town keeps the seat ho-08.3 gave it, on its island, and the waiver is named', () => {
    const indexer = CATALOGS[1].indexer;
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    // A beacon as wide as the island: no ground on it lies off the glow.
    const opts = { ...OPTS, beaconOpacity: 400, beaconImportance: 0 };
    const { towns, exceptions } = computeSettlements(indexer, NEUTRAL, field, opts);
    const e = exceptions.find((x) => x.kind === 'waived');
    expect(e?.summit).toBe('atmarcus-net');
    const isl = /** @type {NonNullable<typeof field.archipelago>} */ (field.archipelago).islands.find((i) => i.id === 'atmarcus-net');
    const t = /** @type {(typeof towns)[number]} */ (towns.find((x) => x.id === e?.town));
    const before = /** @type {(typeof towns)[number]} */ (computeTowns(indexer, NEUTRAL, field, { ...OPTS, ...BEFORE_SUMMITS }).find((x) => x.id === t.id));
    expect(t.seat).toEqual(before.seat);
    for (const b of t.blocks) expect(dist({ x: t.seat.x + b.x, y: t.seat.y + b.y }, /** @type {{x:number,y:number}} */ (isl))).toBeLessThan(/** @type {{reach:number}} */ (isl).reach);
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
  it('F1: four-member seed 42 — The Practice of Reading and Judgment at Scale take the lower clear seats', () => {
    const { built, unmoved, town, height } = plate(MODEL4, 42, NEUTRAL);
    for (const [id, x, y] of /** @type {[string, number, number][]} */ ([['pink-teaming-the-practice-of-reading', 668.46, 391.46], ['judgment-at-scale', 420.85, 190.9]])) {
      const t = town(id);
      expect(t.seat.x).toBeCloseTo(x, 1);
      expect(t.seat.y).toBeCloseTo(y, 1);
      expect(height(t.seat), id).toBeLessThanOrEqual(LANDED_TUNERS.townCeiling);
      expect(dist(t.seat, town(id, unmoved.towns).seat), id).toBeLessThanOrEqual(LANDED_TUNERS.summitShift);
      expect(built.exceptions.filter((e) => e.members.includes(id)), id).toEqual([]);
    }
    const group = built.towns.filter((t) => t.town === 'judgment-at-scale');
    expect(group.reduce((n, t) => n + t.blocks.length, 0)).toBe(30);
  });

  it('F1: real seed 12345 — Judgment at Scale takes the seat 22 px off with no summit cut', () => {
    const { built, unmoved, town } = plate(CATALOGS[0].indexer, 12345, NEUTRAL);
    const t = town('judgment-at-scale');
    expect(t.seat.x).toBeCloseTo(561.79, 1);
    expect(t.seat.y).toBeCloseTo(378.58, 1);
    expect(dist(t.seat, town('judgment-at-scale', unmoved.towns).seat)).toBeCloseTo(22, 3);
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

  // F5. What the readout counts is what the drawing lost.
  it('F5: real 1 under Craft — the capital: 13 houses not built and 1 landmark moved; 12 buildings drawn against 24', () => {
    const { built, off } = plate(CATALOGS[0].indexer, 1, CRAFT);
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
