import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, computeTowns, MONASTERIES } from '../src/cartographer.js';
import { matchesFilter } from '../src/filter.js';
import { seatBeside } from '../src/ranges.js';
import { sampleField, bodyRadius } from '../src/settlements.js';
import { isWet } from '../src/hydrology.js';
import { sinkReach } from '../src/archipelago.js';
import { monasteryInkColor, townInkColor, mixColor, MONASTERY_PINK } from '../src/settlement-map.js';
import { LANDED_TUNERS, townOptsFor, furnitureReserves } from '../src/landed.js';
import { modelled } from './fixtures/modelled-catalog.js';

/**
 * The pair and the monastery, proven across seeds (ho-08.4) at the landed
 * dials (src/landed.js — the tester's own settings), on the real catalog and
 * on the modelled one, and under a filter.
 *
 * The pair: Satori and Glassroom are `paired_with` and stand in no range, so
 * the lesser, Glassroom, is set beside the greater. No other peak moves.
 * The monastery: a small town high on Pink Teaming's own slope, which moves
 * no town.
 */

// Every case here builds whole maps with their water.
vi.setConfig({ testTimeout: 30000 });

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const OPTS = townOptsFor(LANDED_TUNERS);
const NEUTRAL = { themes: [], media: [], status: [] };
/** Sinks most of the map, Pink Teaming included (its themes are relationship and attention). */
const CRAFT = { themes: ['craft'], media: [], status: [] };

const real = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const CATALOGS = [
  { name: 'the catalog as it stands', indexer: createIndexer(real) },
  { name: 'the modelled catalog', indexer: createIndexer(modelled(real, { members: 4 })) },
];
const realIndexer = CATALOGS[0].indexer;

/** The field's radius convention. @param {number} importance */
const radiusOf = (importance) => LANDED_TUNERS.radiusBase + importance * LANDED_TUNERS.radiusScale;
/** @param {{ x: number, y: number }} a @param {{ x: number, y: number }} b */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** @param {import('../src/cartographer.js').CartographyField} field @param {string} id */
const peakOf = (field, id) => /** @type {import('../src/field.js').PositionedPeak} */ (field.peaks.find((p) => p.id === id));
/** The peaks whose seats differ between two fields. @param {import('../src/cartographer.js').CartographyField} a @param {import('../src/cartographer.js').CartographyField} b */
const moved = (a, b) => a.peaks.filter((p) => dist(p, peakOf(b, p.id)) > 1e-9).map((p) => p.id);

describe('the Indexer answers the twin pairs', () => {
  it('each `paired_with` edge once, sorted, in id order', () => {
    expect(realIndexer.twins()).toEqual([
      ['forteller', 'palana'],
      ['glassroom', 'satori'],
      ['shodo', 'sutra'],
    ]);
  });

  it('a pair declared on both endpoints is one pair', () => {
    const data = structuredClone(real);
    data.works.find((/** @type {{ id: string }} */ w) => w.id === 'glassroom').relationships.push({ type: 'paired_with', target: 'satori' });
    expect(createIndexer(data).twins()).toHaveLength(3);
  });
});

describe('a seat beside a summit', () => {
  const senior = { x: 500, y: 310, importance: 7 };
  const mover = { importance: 6 };

  it('stands the gap × the two radii from the senior, on the side with the most room', () => {
    const crowd = [{ x: 500 + 120, y: 310, importance: 5 }];
    const seat = /** @type {{ x: number, y: number }} */ (seatBeside(senior, mover, crowd, { pairGap: 0.8 }));
    expect(dist(seat, senior)).toBeCloseTo(0.8 * (radiusOf(7) + radiusOf(6)), 9);
    expect(seat.x).toBeLessThan(senior.x); // away from the neighbour to the east
  });

  it('is nowhere with the dial at zero', () => {
    expect(seatBeside(senior, mover, [], { pairGap: 0 })).toBeNull();
    expect(seatBeside(senior, mover, [])).toBeNull();
  });

  it('keeps inside the margin, out of the furniture and out of a keep-out; null when nothing is left', () => {
    const east = /** @type {{ x: number, y: number }} */ (
      seatBeside(senior, mover, [], { pairGap: 0.8, reserves: [{ x: 0, y: 0, w: 500, h: 620 }] })
    );
    expect(east.x).toBeGreaterThan(500);
    const south = /** @type {{ x: number, y: number }} */ (
      seatBeside(senior, mover, [], { pairGap: 0.8, keepOut: [{ x: 0, y: 0, w: 1000, h: 300 }], keepOutPad: 20 })
    );
    expect(south.y).toBeGreaterThan(320);
    expect(seatBeside(senior, mover, [], { pairGap: 0.8, keepOut: [{ x: 0, y: 0, w: 1000, h: 620 }] })).toBeNull();
    expect(seatBeside(senior, mover, [], { pairGap: 0.8, width: 100, height: 100 })).toBeNull(); // no plate to stand on
  });
});

describe.each(CATALOGS)('the pair, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: Glassroom stands beside Satori, on the main land, and no other peak has moved', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);
    const before = computeField(indexer, NEUTRAL, seed, { ...OPTS, pairGap: 0 });
    const satori = peakOf(field, 'satori');
    const glassroom = peakOf(field, 'glassroom');

    expect(dist(satori, glassroom)).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(7) + radiusOf(6)), 9);
    expect(moved(field, before)).toEqual(['glassroom']);
    expect(field.pairs.find((p) => p.junior === 'glassroom')).toEqual({ senior: 'satori', junior: 'glassroom', how: 'seated' });
    expect(field.pairs.filter((p) => p.junior !== 'glassroom').map((p) => p.how)).toEqual(['range', 'range']);
    expect(before.pairs.find((p) => p.junior === 'glassroom')?.how).toBe('off');

    // Dry land, both of them, and joined to each other without crossing the sea.
    const hf = field.heightfield;
    for (const p of [satori, glassroom]) expect(sampleField(hf, p.x, p.y), `${p.id} stands in the sea (seed ${seed})`).toBeGreaterThan(0);
    for (let t = 0; t <= 1; t += 0.05) {
      const x = satori.x + (glassroom.x - satori.x) * t;
      const y = satori.y + (glassroom.y - satori.y) * t;
      expect(sampleField(hf, x, y), `sea between the pair (seed ${seed})`).toBeGreaterThan(0);
    }
    // Clear of the furniture, and of the archipelago's strip where there is one.
    for (const r of furnitureReserves(LANDED_TUNERS)) {
      expect(glassroom.x < r.x || glassroom.x > r.x + r.w || glassroom.y < r.y || glassroom.y > r.y + r.h).toBe(true);
    }
    const strip = field.archipelago?.region;
    if (strip) {
      const pad = sinkReach();
      expect(
        glassroom.x < strip.x - pad || glassroom.x > strip.x + strip.w + pad || glassroom.y < strip.y - pad || glassroom.y > strip.y + strip.h + pad,
        `Glassroom stands in the islands' water (seed ${seed})`,
      ).toBe(true);
    }
  });

  it.each([12345, 99])('seed %i: the gap dial moves Glassroom and no other peak, and a filter moves nobody', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);
    const nearer = computeField(indexer, NEUTRAL, seed, { ...OPTS, pairGap: 0.6 });
    expect(moved(nearer, field)).toEqual(['glassroom']);
    expect(dist(peakOf(nearer, 'satori'), peakOf(nearer, 'glassroom'))).toBeCloseTo(0.6 * (radiusOf(7) + radiusOf(6)), 9);
    const sunk = computeField(indexer, CRAFT, seed, OPTS);
    expect(moved(sunk, field)).toEqual([]);
  });
});

describe('the pair rule is read from the catalog, not from two ids', () => {
  /** The real catalog with one more `paired_with` edge. @param {string} from @param {string} to */
  const withPair = (from, to) => {
    const data = structuredClone(real);
    data.works.find((/** @type {{ id: string }} */ w) => w.id === from).relationships.push({ type: 'paired_with', target: to });
    return createIndexer(data);
  };

  it('another rangeless pair is seated the same way, the lesser beside the greater', () => {
    const indexer = withPair('audiobook-qc', 'm4bookmaker'); // importance 3 and 6
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    const plain = computeField(realIndexer, NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.junior === 'audiobook-qc')).toEqual({ senior: 'm4bookmaker', junior: 'audiobook-qc', how: 'seated' });
    expect(dist(peakOf(field, 'm4bookmaker'), peakOf(field, 'audiobook-qc'))).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(6) + radiusOf(3)), 9);
    expect(moved(field, plain)).toEqual(['audiobook-qc']);
  });

  it('a pair with one end in a range is left as the scatter put it, and named', () => {
    const indexer = withPair('pink-reader', 'kanyo');
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.senior === 'kanyo')?.how).toBe('mixed');
    expect(moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS))).toEqual([]);
  });

  it('a peak takes part in one seating: a third twin of a seated peak stays where it is', () => {
    const indexer = withPair('pink-reader', 'satori');
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    expect(field.pairs.map((p) => `${p.senior}+${p.junior}:${p.how}`)).toContain('satori+pink-reader:no-room');
    expect(moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS))).toEqual([]);
  });

  it('with no room beside the senior the junior stays, and the pair says so', () => {
    const field = computeField(realIndexer, NEUTRAL, 12345, { ...OPTS, pairGap: 40 }); // a circle wider than the plate
    expect(field.pairs.find((p) => p.junior === 'glassroom')?.how).toBe('no-room');
    expect(moved(field, computeField(realIndexer, NEUTRAL, 12345, { ...OPTS, pairGap: 0 }))).toEqual([]);
  });

  it('a catalog with no ranges seats its pair too', () => {
    const data = structuredClone(real);
    data.families = [];
    for (const w of data.works) {
      delete w.family;
      delete w.peak;
      delete w.peak_of;
    }
    const indexer = createIndexer(data);
    const field = computeField(indexer, NEUTRAL, 7, OPTS);
    expect(field.pairs.map((p) => p.how)).toEqual(['seated', 'seated', 'seated']);
    expect(moved(field, computeField(indexer, NEUTRAL, 7, { ...OPTS, pairGap: 0 })).sort()).toEqual(
      field.pairs.map((p) => p.junior).sort(),
    );
  });
});

describe.each(CATALOGS)('the monastery, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: a small town high on Pink Teaming, dry, clear of every town, moving none — and the same under a filter', (seed) => {
    for (const state of [NEUTRAL, CRAFT]) {
      const field = computeField(indexer, state, seed, OPTS);
      const { towns, monasteries } = computeSettlements(indexer, state, field, OPTS);
      const hf = field.heightfield;
      const pt = peakOf(field, 'pink-teaming');
      const tag = `seed ${seed}, ${state.themes.join() || 'no filter'}`;

      expect(monasteries.map((m) => m.id), tag).toEqual([...MONASTERIES]);
      const m = monasteries[0];
      expect(m.crowded, `crowded (${tag})`).toBe(false);
      expect(m.blocks.length, tag).toBeGreaterThan(0);
      // It follows its mountain under a filter.
      expect(m.match, tag).toBe(matchesFilter(/** @type {any} — the work exists: it is in MONASTERIES and on the map */ (indexer.getWork('pink-teaming')), state));
      expect(m.match).toBe(state === NEUTRAL);

      // On its own mountain: inside the mountain's radius, and nearer its summit than any other.
      const r = dist(m.seat, pt);
      expect(r, tag).toBeLessThanOrEqual(radiusOf(pt.importance));
      for (const q of field.peaks) expect(dist(m.seat, q), `nearer ${q.id} (${tag})`).toBeGreaterThanOrEqual(r);
      // High: no lower than a fifth of the summit's height under the dial, and never above the dial's tenth over.
      const top = sampleField(hf, pt.x, pt.y);
      const h = sampleField(hf, m.seat.x, m.seat.y) / top;
      expect(h, tag).toBeGreaterThanOrEqual(LANDED_TUNERS.monasteryHeight - 0.2 - 0.03);
      expect(h, tag).toBeLessThanOrEqual(LANDED_TUNERS.monasteryHeight + 0.1 + 1e-9);

      // Dry: the seat and every building, out of the sea and out of standing water.
      for (const b of [{ x: 0, y: 0 }, ...m.blocks]) {
        const x = m.seat.x + b.x;
        const y = m.seat.y + b.y;
        expect(sampleField(hf, x, y), `a building in the sea (${tag})`).toBeGreaterThan(0);
        expect(isWet(field.water, hf, x, y), `a building in standing water (${tag})`).toBe(false);
      }
      // The settlement gap from every town's seat, and no town's body touching its own.
      const body = bodyRadius(m.blocks);
      for (const t of towns) {
        expect(dist(m.seat, t.seat), `${t.id} within the gap (${tag})`).toBeGreaterThanOrEqual(LANDED_TUNERS.boroughGap);
      }
      expect(body).toBeGreaterThan(0);
      // It moves no town: the towns are what they are without it.
      expect(computeSettlements(indexer, state, field, { ...OPTS, monasterySize: 0 })).toEqual({ towns, monasteries: [] });
      expect(computeTowns(indexer, state, field, OPTS)).toEqual(towns);
    }
  });
});

describe('the monastery\'s dials change the monastery and nothing else', () => {
  const field = computeField(realIndexer, NEUTRAL, 12345, OPTS);
  const landed = computeSettlements(realIndexer, NEUTRAL, field, OPTS);
  const pt = peakOf(field, 'pink-teaming');
  const top = sampleField(field.heightfield, pt.x, pt.y);
  /** @param {object} dials */
  const withDials = (dials) => computeSettlements(realIndexer, NEUTRAL, field, { ...OPTS, ...dials });
  /** @param {{ seat: { x: number, y: number } }} m its ground's height as a fraction of the summit's */
  const heightOf = (m) => sampleField(field.heightfield, m.seat.x, m.seat.y) / top;

  it('height: lower on the mountain at a lower setting, the towns untouched', () => {
    const low = withDials({ monasteryHeight: 0.5 });
    expect(low.towns).toEqual(landed.towns);
    expect(heightOf(low.monasteries[0])).toBeLessThan(heightOf(landed.monasteries[0]));
    expect(dist(low.monasteries[0].seat, pt)).toBeGreaterThan(dist(landed.monasteries[0].seat, pt));
  });

  it('size: more buildings at a larger setting, none at zero, the towns untouched', () => {
    const large = withDials({ monasterySize: 1.6 });
    expect(large.towns).toEqual(landed.towns);
    expect(large.monasteries[0].blocks.length).toBeGreaterThan(landed.monasteries[0].blocks.length);
    expect(withDials({ monasterySize: 0 }).monasteries).toEqual([]);
  });

  it('with no seat clear of the towns anywhere it takes the clearest at its height, and says it is crowded', () => {
    const packed = withDials({ boroughGap: 2000 }); // no point of the plate is that far from every town
    expect(packed.monasteries).toHaveLength(1);
    expect(packed.monasteries[0].crowded).toBe(true);
  });

  it('stands only once the whole world has risen', () => {
    const rising = { ...OPTS, emergenceScale: (/** @type {string} */ id) => (id === 'kanyo' ? 0.5 : 1) };
    const early = computeField(realIndexer, NEUTRAL, 12345, rising);
    expect(computeSettlements(realIndexer, NEUTRAL, early, rising).monasteries).toEqual([]);
  });

  it('pink: the towns\' own ink at zero, the pink at one, a mix between', () => {
    expect(monasteryInkColor(0.62, 0)).toBe(townInkColor(0.62));
    expect(monasteryInkColor(0.62, 1)).toBe(mixColor(MONASTERY_PINK, MONASTERY_PINK, 1));
    expect(monasteryInkColor(0.62, 0.5)).toBe(mixColor(townInkColor(0.62), MONASTERY_PINK, 0.5));
    expect(monasteryInkColor(0.62, 0.5)).not.toBe(townInkColor(0.62));
  });
});
