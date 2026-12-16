import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createIndexer } from '../src/indexer.js';
import { historicalIndexer, BEFORE_SUMMITS, julyCatalog } from './fixtures/historical-map.js';
import { computeField, computeTowns, archipelagoReport, chooseStrip, ARCHIPELAGO, ARCHIPELAGO_NAME } from '../src/cartographer.js';
import { sinkReach, STRIP } from '../src/archipelago.js';
import { buildEmergenceTimeline, scaleFn } from '../src/emergence.js';
import { LANDED_TUNERS, townOptsFor, furnitureReserves } from '../src/landed.js';
import { modelled, modelInterference, modelEndeavors, ENDEAVORS, ENDEAVORS_ESSAY } from './fixtures/modelled-catalog.js';

/**
 * The Endeavor Archipelago, proven across seeds (ho-08.3) at the landed dials
 * (src/landed.js — the tester's own settings), on the modelled catalog: the
 * works arrive in works.json at the keisaku cutover. With three members, as
 * keisaku's projection lists them today, and with four.
 */

// Every case here builds whole maps with their water; under a busy machine a
// case can pass the default 5 s without anything being wrong.
vi.setConfig({ testTimeout: 1_100_000 }); // ho-08.635: the file took 274 s on a quiet machine, under coverage; a limit at least four times that

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const OPTS = townOptsFor(LANDED_TUNERS);
const NEUTRAL = { themes: [], media: [], status: [] };
/** A filter that sinks most of the map and every Endeavors work (the modelled works carry their donor's themes: craft, agency). */
const FILTERED = { themes: ['sovereignty'], media: [], status: [] };
const AGENCY = { themes: ['agency'], media: [], status: [] };

// The July catalog (tests/fixtures/catalog-2026-07.json): the terrain every pinned hash and review
// witness in this file was found on, kept so they go on proving what they were pinned for. The
// properties are proven again on the imported catalog (ho-08.55 Decision 4), added to the loops below.
const real = julyCatalog();
const imported = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));
const realIndexer = createIndexer(real);
const MODELS = [3, 4].map((members) => ({ members, indexer: createIndexer(modelled(real, { members })) }));

/** @typedef {import('../src/cartographer.js').CartographyField} Field */

/**
 * Label every connected piece of land (eight-connected, above zero).
 * @param {import('../src/field.js').Heightfield} hf
 * @returns {{ lab: Int32Array, size: number[] }}
 */
function landPieces(hf) {
  const { cols, rows, field } = hf;
  const lab = new Int32Array(cols * rows).fill(-1);
  /** @type {number[]} */
  const size = [];
  for (let k = 0; k < field.length; k++) {
    if (field[k] <= 0 || lab[k] >= 0) continue;
    const n = size.length;
    const stack = [k];
    lab[k] = n;
    let count = 0;
    while (stack.length > 0) {
      const q = /** @type {number} */ (stack.pop());
      count++;
      const i = q % cols;
      const j = (q - i) / cols;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
          const m = b * cols + a;
          if (field[m] > 0 && lab[m] < 0) {
            lab[m] = n;
            stack.push(m);
          }
        }
      }
    }
    size.push(count);
  }
  return { lab, size };
}

/** The land piece under a point (-1 = sea). @param {import('../src/field.js').Heightfield} hf @param {Int32Array} lab @param {{x:number,y:number}} p */
const pieceAt = (hf, lab, p) => lab[Math.round(p.y / hf.cell) * hf.cols + Math.round(p.x / hf.cell)];

/**
 * Every Endeavors work on an island of its own: its summit dry, its land
 * touching neither the main land nor another island; every main-land summit
 * dry and on the main land; no island or region under the furniture.
 * @param {Field} field @param {number} members @param {number} seed
 * @param {string[]} [ids] the islands expected, in any order (the imported catalog's own); by default the modelled members, in order
 */
function proveArchipelago(field, members, seed, ids) {
  const a = /** @type {NonNullable<Field['archipelago']>} */ (field.archipelago);
  expect(a, `no archipelago (seed ${seed})`).not.toBeNull();
  expect(a.name).toBe(ARCHIPELAGO_NAME);
  if (ids) expect(a.islands.map((i) => i.id).sort()).toEqual([...ids].sort());
  else expect(a.islands.map((i) => i.id)).toEqual(ENDEAVORS.slice(0, members).map((e) => e.id));
  const hf = field.heightfield;
  const { lab, size } = landPieces(hf);
  const main = size.indexOf(Math.max(...size));
  const islandIds = new Set(a.islands.map((i) => i.id));

  const pieces = a.islands.map((i) => pieceAt(hf, lab, i));
  for (const [n, piece] of pieces.entries()) {
    expect(piece, `${a.islands[n].id}: its summit is under water (seed ${seed})`).toBeGreaterThanOrEqual(0);
    expect(piece, `${a.islands[n].id}: joined to the main land (seed ${seed})`).not.toBe(main);
  }
  expect(new Set(pieces).size, `two islands share one piece of land (seed ${seed})`).toBe(pieces.length);

  // The islands are returned among the peaks, at their seats, with their rank.
  for (const i of a.islands) {
    const p = field.peaks.find((q) => q.id === i.id);
    expect(p, `${i.id} is not among the peaks (seed ${seed})`).toBeDefined();
    expect([p?.x, p?.y, p?.importance]).toEqual([i.x, i.y, i.importance]);
  }

  // The main land's summits: dry, on the main land, beyond the sinking's reach.
  const reach = sinkReach();
  const r = a.region;
  for (const p of field.peaks) {
    if (islandIds.has(p.id)) continue;
    // (The main land may itself be more than one piece on a seed; an island's piece is never one of them.)
    expect(pieceAt(hf, lab, p), `${p.id}: a main-land summit under water (seed ${seed})`).toBeGreaterThanOrEqual(0);
    expect(pieces.includes(pieceAt(hf, lab, p)), `${p.id}: a main-land summit on an island (seed ${seed})`).toBe(false);
    const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
    const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
    expect(Math.hypot(dx, dy), `${p.id}: inside the sinking's reach (seed ${seed})`).toBeGreaterThanOrEqual(reach);
  }

  // Nothing of the archipelago under the furniture; every disc inside the region, on the plate.
  expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1000 && r.y + r.h <= 620).toBe(true);
  for (const f of furnitureReserves(LANDED_TUNERS)) {
    expect(r.x < f.x + f.w && f.x < r.x + r.w && r.y < f.y + f.h && f.y < r.y + r.h, `the region is under the furniture (seed ${seed})`).toBe(false);
  }
  for (const i of a.islands) {
    expect(i.x - i.reach >= r.x && i.x + i.reach <= r.x + r.w && i.y - i.reach >= r.y && i.y + i.reach <= r.y + r.h, `${i.id}: its disc leaves the region (seed ${seed})`).toBe(true);
  }
  // The strip is the fixed strip, in the upper left or the lower middle.
  expect([r.w, r.h]).toEqual([STRIP.length, STRIP.depth]);
  expect(r.y === 0 ? r.x + r.w <= 520 : Math.abs(r.x + r.w / 2 - 500) <= 200, `the strip is neither upper left nor lower middle (seed ${seed})`).toBe(true);
  // Always offshore: no land but an island's own comes within 8 px of its disc.
  const { cols, cell } = hf;
  for (let k = 0; k < hf.field.length; k++) {
    if (hf.field[k] <= 0) continue;
    const x = (k % cols) * cell;
    const y = Math.floor(k / cols) * cell;
    if (a.islands.some((i) => Math.hypot(x - i.x, y - i.y) < i.reach)) continue;
    for (const i of a.islands) {
      if (Math.hypot(x - i.x, y - i.y) < i.reach + 8) expect.fail(`land at (${x}, ${y}) within 8 px of ${i.id}'s disc (seed ${seed})`);
    }
  }
  // The islands stand in a line: ordered by size along the strip.
  const chain = [...a.islands].sort((p, q) => p.x - q.x).map((i) => i.reach);
  expect(chain.every((v, n) => n === 0 || v <= chain[n - 1]) || chain.every((v, n) => n === 0 || v >= chain[n - 1]), `the chain is not ordered by size (seed ${seed})`).toBe(true);
}

describe.each(MODELS)('the Endeavor Archipelago across seeds — $members members', ({ members, indexer }) => {
  describe.each(SEEDS)('seed %i', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);

    it('every Endeavors work stands on an island of its own, apart from the main island and from the others', () => {
      proveArchipelago(field, members, seed);
    });

    it('the same holds under a filter, with every island at its seat and every summit dry', () => {
      const filtered = computeField(indexer, FILTERED, seed, OPTS);
      proveArchipelago(filtered, members, seed);
      expect(filtered.archipelago).toEqual(field.archipelago);
    });

    it('the essay on atmarcus.net is a town on atmarcus.net\'s island', () => {
      const towns = computeTowns(indexer, NEUTRAL, field, OPTS);
      const essay = towns.find((t) => t.id === ENDEAVORS_ESSAY);
      expect(essay).toBeDefined();
      const { lab } = landPieces(field.heightfield);
      const island = /** @type {NonNullable<Field['archipelago']>} */ (field.archipelago).islands[0];
      expect(island.id).toBe('atmarcus-net');
      const seat = /** @type {{ x: number, y: number }} */ (essay?.seat);
      expect(pieceAt(field.heightfield, lab, seat), `the essay's town is off its island (seed ${seed})`).toBe(pieceAt(field.heightfield, lab, island));
      // And no other town has crossed the water onto an island.
      const islandPieces = new Set(/** @type {NonNullable<Field['archipelago']>} */ (field.archipelago).islands.map((i) => pieceAt(field.heightfield, lab, i)));
      for (const t of towns) {
        if (t.id === ENDEAVORS_ESSAY) continue;
        expect(islandPieces.has(pieceAt(field.heightfield, lab, t.seat)), `${t.id} is seated on an island (seed ${seed})`).toBe(false);
        // Nor is any left adrift in the water the islands were given.
        expect(pieceAt(field.heightfield, lab, t.seat), `${t.id} is seated in the sea (seed ${seed})`).toBeGreaterThanOrEqual(0);
      }
    });
  });
});

// The Endeavors are in the catalog since the import (ho-08.55): the islands are proven on it too.
describe.each(SEEDS)('the imported catalog\'s Endeavor Archipelago — seed %i', (seed) => {
  const ids = imported.familyMembers(ARCHIPELAGO).map((w) => w.id);

  it('the opening frame, before anything has risen, is finite ground (review F10)', () => {
    const timeline = buildEmergenceTimeline(imported);
    // The tester's floor step: the archived floor present, nothing risen.
    const floor = scaleFn({ index: -1, kind: 'hold', date: null, ids: [], peakScale: new Set(timeline.floorIds), towns: new Set() });
    const field = computeField(imported, NEUTRAL, seed, { ...OPTS, emergenceScale: floor });
    expect(field.heightfield.field.every(Number.isFinite)).toBe(true);
    expect(Number.isFinite(field.heightfield.max)).toBe(true);
  });

  it('every Endeavors work stands on an island of its own, unfiltered and under a filter', () => {
    expect(ids).toHaveLength(4);
    const field = computeField(imported, NEUTRAL, seed, OPTS);
    proveArchipelago(field, ids.length, seed, ids);
    const filtered = computeField(imported, FILTERED, seed, OPTS);
    proveArchipelago(filtered, ids.length, seed, ids);
    expect(filtered.archipelago).toEqual(field.archipelago);
  });
});

describe('a work joining or leaving the archipelago moves nothing on the main island', () => {
  it.each(SEEDS)('seed %i: with one, three and four members the region and every main-land peak are the same', (seed) => {
    const one = createIndexer(modelled(real, { members: 1 }));
    const fields = [one, MODELS[0].indexer, MODELS[1].indexer].map((ix) => computeField(ix, NEUTRAL, seed, OPTS));
    const ids = new Set(ENDEAVORS.map((e) => e.id));
    const main = (/** @type {Field} */ f) => f.peaks.filter((p) => !ids.has(p.id));
    expect(fields[1].archipelago?.region).toEqual(fields[0].archipelago?.region);
    expect(fields[2].archipelago?.region).toEqual(fields[0].archipelago?.region);
    expect(main(fields[1])).toEqual(main(fields[0]));
    expect(main(fields[2])).toEqual(main(fields[0]));
    expect(main(fields[0]).length).toBeGreaterThan(30);
  });

  it('seed 12345: nor does the essay, and the main land\'s ground away from the strip is the same sample for sample', () => {
    const bare = createIndexer(modelled(real, { members: 3, essay: false }));
    const three = computeField(MODELS[0].indexer, NEUTRAL, 12345, { ...OPTS, rivers: 0 });
    const four = computeField(MODELS[1].indexer, NEUTRAL, 12345, { ...OPTS, rivers: 0 });
    expect(computeField(bare, NEUTRAL, 12345, { ...OPTS, rivers: 0 }).heightfield.field).toEqual(three.heightfield.field);
    const r = /** @type {NonNullable<Field['archipelago']>} */ (three.archipelago).region;
    const { cols, cell } = three.heightfield;
    for (let k = 0; k < three.heightfield.field.length; k++) {
      const x = (k % cols) * cell;
      const y = Math.floor(k / cols) * cell;
      const pad = sinkReach() + 16;
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) continue;
      if (three.heightfield.field[k] !== four.heightfield.field[k]) expect.fail(`the main land differs at (${x}, ${y})`);
    }
  });
});

describe('the islands\' dials change the islands and nothing else', () => {
  it.each([12345, 99])('seed %i: scale, height, channel and crater leave the strip and every main-land peak where they were', (seed) => {
    const ix = MODELS[1].indexer;
    const ids = new Set(ENDEAVORS.map((e) => e.id));
    const base = computeField(ix, NEUTRAL, seed, { ...OPTS, rivers: 0 });
    const turned = computeField(ix, NEUTRAL, seed, { ...OPTS, rivers: 0, islandScale: 0.4, islandHeight: 1, islandChannel: 40, islandCrater: 0 });
    expect(turned.archipelago?.region).toEqual(base.archipelago?.region);
    expect(turned.peaks.filter((p) => !ids.has(p.id))).toEqual(base.peaks.filter((p) => !ids.has(p.id)));
    expect(turned.archipelago?.shrink).toBeLessThan(1); // too large for the strip: shrunk, never grown past it
    proveArchipelago(turned, 4, seed);
  });

  it.each([3, 17, 1234567, 987654321, 2000000011])('an arbitrary seed (%i), four members: every island offshore', (seed) => {
    proveArchipelago(computeField(MODELS[1].indexer, NEUTRAL, seed, OPTS), 4, seed);
  });
});

describe('the chain stands where the main land leaves room', () => {
  it('on most seeds the main land is exactly what it is without the archipelago', () => {
    const base = createIndexer(modelInterference(real));
    let untouched = 0;
    /** Seeds where only a seated peak differs. @type {number[]} */
    const stepped = [];
    for (const seed of SEEDS) {
      const withIslands = computeField(MODELS[1].indexer, NEUTRAL, seed, { ...OPTS, rivers: 0 });
      const without = computeField(base, NEUTRAL, seed, { ...OPTS, rivers: 0 });
      // A peak seated beside another (ho-08.4) whose seat would stand in the islands' water
      // steps aside for them; it alone may differ, and it is counted below.
      const junior = new Set(withIslands.pairs.filter((p) => p.how === 'seated').map((p) => p.junior));
      const differ = without.peaks.filter((p) => {
        const q = withIslands.peaks.find((x) => x.id === p.id);
        return !(q != null && q.x === p.x && q.y === p.y);
      });
      if (differ.every((p) => junior.has(p.id))) untouched++;
      if (differ.length > 0 && differ.every((p) => junior.has(p.id))) stepped.push(seed);
    }
    expect(untouched).toBeGreaterThanOrEqual(6);
    expect(stepped.length).toBeLessThanOrEqual(3);
  });
});

describe('the real catalog on its historical terrain, before ho-08.3', () => {
  const pinned = historicalIndexer(real);
  // Hashes taken from the code at 8282b50 (the commit before this ho's build),
  // at the landed dials: the heightfield, the peaks, the rivers' cells and the
  // town seats. All eight standing seeds, and two under a filter (review F1: three
  // seeds were pinned at first, and missed that the river-bed stretch, then
  // applied to every cut, had changed seed 99).
  // Taken again on 16 December 2026 from the same code at 8282b50, on samu
  // (Linux, x64), where the work now lives. They hash every bit of the field,
  // and the Mac (arm64) differs in the last places, so they hold on x64 only.
  it.each([
    [12345, NEUTRAL, '17574cf697b0c46a'],
    [7, NEUTRAL, '640c49710a4e70a8'],
    [2026, NEUTRAL, '3ceb059a0f5d805f'],
    [1, NEUTRAL, '73a7a883ce69915e'],
    [42, NEUTRAL, '1dbd25d1768cb1be'],
    [99, NEUTRAL, 'a3a40b7f7d27205a'],
    [314, NEUTRAL, '3abd5e801080865c'],
    [5150, NEUTRAL, '599e455e726dab69'],
    [2026, AGENCY, '37a4fc0d10704e7d'],
    [99, FILTERED, '85c93df3c476fac8'],
  ])('seed %i, case %#', (seed, state, hash) => {
    // The archipelago's dials are new; the old code was called without them.
    // And with the pair left unseated (ho-08.4): `pair gap` at 0 is the map as
    // it was, which makes these hashes the proof of that dial's zero as well.
    // And with the towns as they stood before ho-08.45 (BEFORE_SUMMITS): the town seats
    // hashed here are the old ones, so the hashes prove the summit dials' zero too.
    const dials = Object.fromEntries(Object.entries(LANDED_TUNERS).filter(([k]) => !k.startsWith('island')));
    // And with the lake formed on the filtered ground, as before ho-08.7 (`lakeHold` 0).
    const opts = { ...townOptsFor(dials), pairGap: 0, ...BEFORE_SUMMITS, lakeHold: 0 };
    const field = computeField(pinned, state, seed, opts);
    expect(field.archipelago).toBeNull();
    const towns = computeTowns(pinned, state, field, opts);
    const h = createHash('sha256');
    h.update(Buffer.from(field.heightfield.field.buffer));
    h.update(JSON.stringify(field.peaks));
    h.update(JSON.stringify(field.water.rivers.map((r) => r.cells)));
    h.update(JSON.stringify(towns.map((t) => [t.id, t.seat])));
    expect(h.digest('hex').slice(0, 16)).toBe(hash);
    // The same archipelago dials still have no effect on the current real
    // catalog, whose terrain now excludes Reading Instrument.
    const current = computeField(realIndexer, state, seed, opts);
    expect(current.archipelago).toBeNull();
    expect(current.peaks.some((p) => p.id === 'reading-instrument')).toBe(false);
    expect(computeField(realIndexer, state, seed, { ...OPTS, pairGap: 0, lakeHold: 0 }).heightfield.field).toEqual(current.heightfield.field);
  });
});

describe('the archipelago\'s edges', () => {
  const indexer = MODELS[1].indexer;

  it('with no sea there is no archipelago: Endeavors stands in the main scatter like any range', () => {
    const field = computeField(indexer, NEUTRAL, 12345, { ...OPTS, seaFraction: 0 });
    expect(field.archipelago).toBeNull();
    expect(field.peaks.filter((p) => ENDEAVORS.some((e) => e.id === p.id))).toHaveLength(4);
    expect(field.ranges.some((r) => r.id === ARCHIPELAGO)).toBe(true);
  });

  it('with furniture that leaves no stretch of edge there is no archipelago either', () => {
    const field = computeField(indexer, NEUTRAL, 12345, { ...OPTS, reserves: [{ x: 0, y: 0, w: 1000, h: 620 }] });
    expect(field.archipelago).toBeNull();
  });

  it('during the emergence the islands\' water is sea from the first frame, an island is absent until its work rises, and seats never move', () => {
    const full = computeField(indexer, NEUTRAL, 7, OPTS);
    const a = /** @type {NonNullable<Field['archipelago']>} */ (full.archipelago);
    const none = computeField(indexer, NEUTRAL, 7, { ...OPTS, emergenceScale: (id) => (ENDEAVORS.some((e) => e.id === id) ? 0 : 1) });
    expect(none.archipelago).toEqual(a);
    expect(none.peaks.some((p) => ENDEAVORS.some((e) => e.id === p.id))).toBe(false);
    // Every island's seat is sea before its work rises.
    for (const i of a.islands) {
      expect(none.heightfield.field[Math.round(i.y / none.heightfield.cell) * none.heightfield.cols + Math.round(i.x / none.heightfield.cell)]).toBe(0);
    }
    const half = computeField(indexer, NEUTRAL, 7, { ...OPTS, emergenceScale: () => 0.5 });
    expect(half.archipelago).toEqual(a);
    const risen = half.peaks.find((p) => p.id === 'atmarcus-net');
    const whole = full.peaks.find((p) => p.id === 'atmarcus-net');
    expect(risen?.amplitude).toBeCloseTo(/** @type {number} */ (whole?.amplitude) / 2, 9);
  });

  it('an island\'s height is its importance × the island-height dial, and a filtered island keeps three sea levels', () => {
    const field = computeField(indexer, NEUTRAL, 1, OPTS);
    const at = (/** @type {Field} */ f, /** @type {string} */ id) => /** @type {number} */ (f.peaks.find((p) => p.id === id)?.amplitude);
    expect(at(field, 'atmarcus-net')).toBeCloseTo(6 * LANDED_TUNERS.islandHeight, 9);
    expect(at(field, 'blueprint-for-creativity')).toBeCloseTo(5 * LANDED_TUNERS.islandHeight, 9);
    const sunk = computeField(indexer, FILTERED, 1, OPTS);
    const sea = LANDED_TUNERS.waveThreshold * 10; // the tallest main-land work is a 10
    // 6 × 0.83 × 0.45 is under the floor too, at the landed height.
    expect(at(sunk, 'atmarcus-net')).toBeCloseTo(Math.max(6 * LANDED_TUNERS.islandHeight * LANDED_TUNERS.relevanceFloor, 3 * sea), 9);
    expect(at(sunk, 'maitri-massage')).toBeCloseTo(3 * sea, 9); // 3 × 0.83 × 0.45 is under the floor
  });

  it('a catalog of nothing but Endeavors still stands them as islands (the plain scatter\'s branch)', () => {
    const only = modelEndeavors({ ...real, families: [], works: real.works.filter((/** @type {any} */ w) => w.id === 'sageframe').map((/** @type {any} */ w) => ({ ...w, family: null, peak: null, peak_of: null, relationships: [] })) }, { members: 3, essay: false });
    const field = computeField(createIndexer(only), NEUTRAL, 12345, OPTS);
    expect(field.archipelago?.islands).toHaveLength(3);
    const a = /** @type {NonNullable<Field['archipelago']>} */ (field.archipelago);
    const sage = /** @type {{ x: number, y: number }} */ (field.peaks.find((p) => p.id === 'sageframe'));
    const dx = Math.max(a.region.x - sage.x, 0, sage.x - (a.region.x + a.region.w));
    const dy = Math.max(a.region.y - sage.y, 0, sage.y - (a.region.y + a.region.h));
    expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(sinkReach());
    // With no main land at all the sea is taken from the islands themselves.
    const alone = modelEndeavors({ ...real, families: [], works: [real.works.find((/** @type {any} */ w) => w.id === 'sageframe')].map((/** @type {any} */ w) => ({ ...w, family: null, peak: null, peak_of: null, relationships: [] })) }, { members: 2, essay: false });
    alone.works = alone.works.filter((/** @type {any} */ w) => w.id !== 'sageframe');
    const lone = computeField(createIndexer(alone), NEUTRAL, 12345, OPTS);
    expect(lone.archipelago?.islands).toHaveLength(2);
    expect(lone.peaks).toHaveLength(2);
  });

  it('an essay that documents two Endeavors works seats on the island of the one it documents most strongly', () => {
    const data = modelled(real, { members: 4 });
    const essay = data.works.find((/** @type {any} */ w) => w.id === ENDEAVORS_ESSAY);
    essay.relationships = [
      { target: 'atmarcus-net', type: 'documents', strength: 1, articulated_in: null, note: null },
      { target: 'blueprint-for-creativity', type: 'documents', strength: 3, articulated_in: null, note: null },
    ];
    const ix = createIndexer(data);
    for (const seed of [12345, 99]) {
      const field = computeField(ix, NEUTRAL, seed, OPTS);
      const town = computeTowns(ix, NEUTRAL, field, OPTS).find((t) => t.id === ENDEAVORS_ESSAY);
      const { lab } = landPieces(field.heightfield);
      const blueprint = /** @type {NonNullable<Field['archipelago']>} */ (field.archipelago).islands.find((i) => i.id === 'blueprint-for-creativity');
      expect(pieceAt(field.heightfield, lab, /** @type {any} */ (town).seat)).toBe(pieceAt(field.heightfield, lab, /** @type {any} */ (blueprint)));
    }
  });

  it('the Interference-only model has no archipelago', () => {
    expect(computeField(createIndexer(modelInterference(real)), NEUTRAL, 12345, OPTS).archipelago).toBeNull();
  });
});

describe('archipelagoReport — the tester\'s readout', () => {
  const field = () => computeField(MODELS[1].indexer, NEUTRAL, 12345, { ...OPTS, rivers: 0 });

  it('says every island is offshore when it is, and nothing where there is no archipelago', () => {
    expect(archipelagoReport(field())).toMatch(/^the archipelago: 4 islands, every one offshore/);
    expect(archipelagoReport(computeField(realIndexer, NEUTRAL, 12345, OPTS))).toBeNull();
    const shrunk = computeField(MODELS[1].indexer, NEUTRAL, 12345, { ...OPTS, rivers: 0, islandScale: 0.4 });
    expect(archipelagoReport(shrunk)).toMatch(/shrunk to \d+% to fit$/);
  });

  it('names an island joined to another, joined to the main land, or under water; and skips one not yet risen', () => {
    const f = field();
    const a = /** @type {NonNullable<Field['archipelago']>} */ (f.archipelago);
    const hf = f.heightfield;
    /** Raise a causeway of land between two points. @param {{x:number,y:number}} p @param {{x:number,y:number}} q */
    const causeway = (p, q) => {
      for (let t = 0; t <= 1; t += 0.002) {
        const k = Math.round((p.y + (q.y - p.y) * t) / hf.cell) * hf.cols + Math.round((p.x + (q.x - p.x) * t) / hf.cell);
        hf.field[k] = Math.max(hf.field[k], 1);
      }
    };
    causeway(a.islands[0], a.islands[1]);
    expect(archipelagoReport(f)).toMatch(/^THE ARCHIPELAGO IS BROKEN: .* is joined to (atmarcus-net|alone-together)/);
    const main = f.peaks.find((p) => p.id === 'sageframe');
    causeway(a.islands[0], /** @type {{x:number,y:number}} */ (main));
    expect(archipelagoReport(f)).toMatch(/is joined to the main land/);
    const g = field();
    const isl = /** @type {NonNullable<Field['archipelago']>} */ (g.archipelago).islands[2];
    g.heightfield.field[Math.round(isl.y / g.heightfield.cell) * g.heightfield.cols + Math.round(isl.x / g.heightfield.cell)] = 0;
    expect(archipelagoReport(g)).toMatch(/maitri-massage is under water/);
    const rising = computeField(MODELS[1].indexer, NEUTRAL, 12345, { ...OPTS, emergenceScale: (id) => (id === 'maitri-massage' ? 0 : 1) });
    expect(archipelagoReport(rising)).toMatch(/every one offshore/);
  });
});

describe('chooseStrip — where the chain stands (review F5)', () => {
  const upper = { x: 100, y: 0, w: 300, h: 112 };
  const lower = { x: 400, y: 508, w: 300, h: 112 };
  /** @param {[number, number][]} pts @param {boolean} [clear] */
  const layout = (pts, clear = true) => ({ pos: new Map(pts.map(([x, y], n) => [`p${n}`, { x, y }])), clear });

  it('takes the emptiest strip the natural layout already clears, and keeps that layout', () => {
    const natural = layout([[250, 400], [600, 300]]);
    const chosen = chooseStrip([lower, upper], natural, 40, () => expect.fail('no room should be made'));
    expect(chosen).toEqual({ region: upper, layout: natural, how: 'room' });
  });

  it('makes room when no strip is clear: the first candidate, in order, the scatter can keep out of', () => {
    const natural = layout([[250, 60], [550, 560]]);
    const kept = layout([[250, 300]]);
    /** @type {object[]} */
    const tried = [];
    const chosen = chooseStrip([lower, upper], natural, 40, (r) => {
      tried.push(r);
      return r === upper ? kept : layout([[0, 0]], false);
    });
    expect(tried).toEqual([lower, upper]);
    expect(chosen).toEqual({ region: upper, layout: kept, how: 'made' });
  });

  it('when no candidate can be cleared, stands the chain in the emptiest strip and leaves the main land as it lay', () => {
    const natural = layout([[250, 100], [550, 560]]);
    const chosen = chooseStrip([lower, upper], natural, 40, () => layout([[0, 0]], false));
    expect(chosen.how).toBe('last');
    expect(chosen.layout).toBe(natural);
    expect(chosen.region).toBe(lower); // the summit at (550, 560) is inside the lower strip; (250, 100) is inside the upper: a tie at 0, the first stands
  });
});

describe('archipelagoReport — islands the strip cannot hold (review F2)', () => {
  it('says so, instead of "every one offshore", when the islands are more than the strip holds', () => {
    const f = computeField(MODELS[1].indexer, NEUTRAL, 12345, { ...OPTS, rivers: 0 });
    const a = /** @type {NonNullable<Field['archipelago']>} */ (f.archipelago);
    expect(a.overflow).toBe(false);
    expect(archipelagoReport({ ...f, archipelago: { ...a, overflow: true } })).toMatch(/^THE ARCHIPELAGO IS BROKEN: 4 islands are more than the strip holds/);
    const moved = { ...a, islands: a.islands.map((i, n) => (n === 0 ? { ...i, x: a.region.x - 50 } : i)) };
    expect(archipelagoReport({ ...f, archipelago: moved })).toMatch(/more than the strip holds/);
  });
});
