import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, computeTowns, CAPITAL, MONASTERIES } from '../src/cartographer.js';
import { footprintGap, mountainTops, heightOnMountain } from '../src/settlements.js';
import { COAST_FRACTION } from '../src/hydrology.js';
import { beaconRadii } from '../src/beacon-map.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';
import { modelled } from './fixtures/modelled-catalog.js';
import { BEFORE_SUMMITS } from './fixtures/historical-map.js';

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
  const relieved = exceptions.filter((e) => e.kind === 'one-building' || e.kind === 'waived');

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

  it('every seat over the ceiling is named, and nothing else is', () => {
    const hf = field.heightfield;
    const tops = mountainTops(hf, field.peaks);
    const coast = COAST_FRACTION * hf.max;
    const islandTowns = new Set(relieved.flatMap((e) => e.members));
    const over = towns
      .filter((t) => t.id === t.town && !islandTowns.has(t.id) && heightOnMountain(hf, tops, t.seat, coast) > LANDED_TUNERS.townCeiling)
      .map((t) => t.id);
    expect(exceptions.filter((e) => e.kind === 'over-ceiling').map((e) => e.town)).toEqual(over);
    for (const e of exceptions.filter((x) => x.kind === 'over-ceiling')) expect(e.height).toBeGreaterThan(LANDED_TUNERS.townCeiling);
    for (const e of exceptions.filter((x) => x.kind === 'trimmed')) expect(e.count).toBeGreaterThan(0);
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
