import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, computeTowns, cloister, MONASTERIES, CLOISTER_WING } from '../src/cartographer.js';
import { matchesFilter } from '../src/filter.js';
import { seatBeside } from '../src/ranges.js';
import { sampleField } from '../src/settlements.js';
import { isWet } from '../src/hydrology.js';
import { sinkReach } from '../src/archipelago.js';
import { monasteryInkColor, townInkColor, mixColor, MONASTERY_PINK } from '../src/settlement-map.js';
import { LANDED_TUNERS, townOptsFor, furnitureReserves } from '../src/landed.js';
import { modelled } from './fixtures/modelled-catalog.js';
import { julyCatalog } from './fixtures/historical-map.js';

/**
 * The pair and the monastery, proven across seeds (ho-08.4) at the landed
 * dials (src/landed.js — the tester's own settings), on the real catalog and
 * on the modelled one, and under a filter.
 *
 * The pair: Satori and Glassroom are `paired_with` and stand in no range, so
 * the lesser, Glassroom, is set beside the greater. Companion works are
 * seated the same way: Audiobook-QC beside M4Bookmaker. Reading Instrument
 * remains a catalog companion of Pink Teaming and has no map mark.
 * The monastery: a cloister on Pink Teaming's summit, round the beacon, which
 * moves no town.
 */

// Every case here builds whole maps with their water.
// Since ho-08.45 each monastery case lays the towns out three times on two views, and the
// summit search samples finely where a settlement has no clear seat (under coverage, in parallel).
vi.setConfig({ testTimeout: 2_850_000 }); // ho-08.635: the file took 703 s on a quiet machine, under coverage; a limit at least four times that

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const OPTS = townOptsFor(LANDED_TUNERS);
const NEUTRAL = { themes: [], media: [], status: [] };
/** Sinks most of the map, Pink Teaming included (its themes are relationship and attention). */
const CRAFT = { themes: ['craft'], media: [], status: [] };

// The July catalog (tests/fixtures/catalog-2026-07.json): the terrain every pinned hash and review
// witness in this file was found on, kept so they go on proving what they were pinned for. The
// properties are proven again on the imported catalog (ho-08.55 Decision 4), added to the loops below.
const real = julyCatalog();
const imported = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
// Every catalog mode carries the shipped Reading Instrument and honours its plot flag.
/** The two plotted juniors of the July catalog: Satori's twin and M4Bookmaker's companion. */
const JUNIORS = ['audiobook-qc', 'glassroom'];
/**
 * Each catalog with what its pairs come to. The July catalog and its model seat two juniors and leave
 * the rest to their ranges. The imported catalog (ho-08.55) has no Ho, Kekkai or Nen range, so three
 * more pairs stand outside any range and are seated: Dandori beside Ho System, Sutra beside Shodō and
 * Hōzō beside Sage ZFS. Destructive Interference was the fourth, beside Pink Teaming, until ho-08.66
 * put it in the Constructive Interference range, where it is left alone as in July. Re-pinned then.
 */
const CATALOGS = [
  { name: 'the July catalog', indexer: createIndexer(real), juniors: JUNIORS, twinsHow: ['range', 'range'], diHow: 'mixed', july: true },
  { name: 'the modelled catalog', indexer: createIndexer(modelled(real, { members: 4 })), juniors: JUNIORS, twinsHow: ['range', 'range'], diHow: 'mixed', july: true },
  {
    name: 'the imported catalog',
    indexer: createIndexer(imported),
    juniors: ['audiobook-qc', 'dandori', 'glassroom', 'hozo', 'sutra'],
    twinsHow: ['seated'], // Forteller, Pālana's twin, is a seed and off the map
    diHow: 'mixed',
    july: false,
  },
];
const realIndexer = CATALOGS[0].indexer;

/** The field's radius convention. @param {number} importance */
const radiusOf = (importance) => LANDED_TUNERS.radiusBase + importance * LANDED_TUNERS.radiusScale;
/** @param {{ x: number, y: number }} a @param {{ x: number, y: number }} b */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** @param {import('../src/cartographer.js').CartographyField} field @param {string} id */
const peakOf = (field, id) => /** @type {import('../src/field.js').PositionedPeak} */ (field.peaks.find((p) => p.id === id));
/** The peaks whose seats differ between two fields. @param {import('../src/cartographer.js').CartographyField} a @param {import('../src/cartographer.js').CartographyField} b */
const moved = (a, b) => a.peaks.filter((p) => dist(p, peakOf(b, p.id)) > 1e-9).map((p) => p.id).sort();

describe('the Indexer answers the twin pairs', () => {
  it('each `paired_with` edge once, sorted, in id order', () => {
    expect(realIndexer.twins()).toEqual([
      ['forteller', 'palana'],
      ['glassroom', 'satori'],
      ['shodo', 'sutra'],
    ]);
  });

  // On the imported catalog, whose works carry status buckets: with `plot` unset the completion rule
  // draws a production work (ho-08.55; the July catalog has no buckets, so its works carry `plot`).
  it.each([false, true, undefined])('uses plot=%s for any shipped peak while retaining its record', (plot) => {
    const id = 'kanyo';
    const data = structuredClone(imported);
    const work = data.works.find((/** @type {{ id: string }} */ w) => w.id === id);
    if (plot === undefined) delete work.plot;
    else work.plot = plot;
    const indexer = createIndexer(data);
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    expect(indexer.getWork(id)?.status).toBe('shipped');
    expect(field.peaks.some((p) => p.id === id)).toBe(plot !== false);
  });

  it('a pair declared on both endpoints is one pair', () => {
    const data = structuredClone(real);
    data.works.find((/** @type {{ id: string }} */ w) => w.id === 'glassroom').relationships.push({ type: 'paired_with', target: 'satori' });
    expect(createIndexer(data).twins()).toHaveLength(3);
  });

  it('and the companion edges in the same form, writings and peaks alike', () => {
    const companions = realIndexer.companions();
    expect(companions).toContainEqual(['pink-teaming', 'reading-instrument']);
    expect(companions).toContainEqual(['audiobook-qc', 'm4bookmaker']);
    expect(companions).toContainEqual(['the-empty-container', 'the-same-lever']); // two writings: a road
    expect(companions.map((c) => c.join('|'))).toEqual(companions.map((c) => c.join('|')).sort());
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

describe.each(CATALOGS)('the pair, proven across seeds — $name', ({ indexer, juniors, twinsHow, diHow, july }) => {
  it('keeps the shipped Reading Instrument record and its relationships in the Indexer', () => {
    const id = 'reading-instrument';
    expect(indexer.getWork(id)).toMatchObject({ status: 'shipped', plot: false });
    if (july) {
      expect(indexer.getWork(id)).toEqual(realIndexer.getWork(id));
      expect(indexer.getIncoming(id)).toEqual(realIndexer.getIncoming(id));
      expect(indexer.getOutgoing(id)).toEqual(realIndexer.getOutgoing(id));
      expect(indexer.getIncoming(id, 'descends_from').map((e) => e.source)).toContain('pink-reader');
    }
    expect(indexer.getIncoming(id, 'documents').map((e) => e.source)).toContain('pink-teaming-how-the-page-reads');
    expect(indexer.getOutgoing(id, 'companion_to').map((e) => e.target)).toContain('pink-teaming');
    expect(indexer.getOutgoing(id, 'uses_pedagogy_of').map((e) => e.target)).toContain('resonance-field');
  });

  it.each(SEEDS)('seed %i: Glassroom stands beside Satori and each companion beside its work, on the main land, and no other peak has moved', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);
    const before = computeField(indexer, NEUTRAL, seed, { ...OPTS, pairGap: 0 });
    const satori = peakOf(field, 'satori');
    const glassroom = peakOf(field, 'glassroom');

    expect(dist(satori, glassroom)).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(7) + radiusOf(6)), 9);
    expect(moved(field, before)).toEqual(juniors);
    expect(field.pairs.find((p) => p.junior === 'glassroom')).toEqual({ type: 'paired_with', senior: 'satori', junior: 'glassroom', how: 'seated' });
    expect(field.pairs.filter((p) => p.type === 'paired_with' && p.junior !== 'glassroom').map((p) => p.how)).toEqual(twinsHow);
    expect(before.pairs.find((p) => p.junior === 'glassroom')?.how).toBe('off');
    const qc = peakOf(field, 'audiobook-qc');
    const maker = peakOf(field, 'm4bookmaker');
    expect(field.pairs.find((p) => p.junior === qc.id)).toEqual({ type: 'companion_to', senior: maker.id, junior: qc.id, how: 'seated' });
    expect(dist(maker, qc)).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(maker.importance) + radiusOf(qc.importance)), 9);
    expect(sampleField(field.heightfield, qc.x, qc.y), `Audiobook-QC stands in the sea (seed ${seed})`).toBeGreaterThan(0);
    // Pink Teaming is a companion of Destructive Interference too: DI stands in a range and is left
    // alone there (from ho-08.55 to ho-08.66 it stood in none, and was seated beside Pink Teaming).
    expect(field.pairs.find((p) => p.junior === 'destructive-interference')?.how).toBe(diHow);
    // Every seated junior stands its gap from its senior, on dry land.
    for (const pair of field.pairs.filter((p) => p.how === 'seated')) {
      const senior = peakOf(field, pair.senior);
      const junior = peakOf(field, pair.junior);
      expect(dist(senior, junior)).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(senior.importance) + radiusOf(junior.importance)), 9);
      expect(sampleField(field.heightfield, junior.x, junior.y), `${junior.id} stands in the sea (seed ${seed})`).toBeGreaterThan(0);
    }
    // Companions inside one range are the range's to seat.
    expect(field.pairs.filter((p) => p.type === 'companion_to' && p.how === 'range').length).toBeGreaterThan(0);

    // Dry land, both of them, and joined to each other without crossing the sea.
    const hf = field.heightfield;
    for (const p of [satori, glassroom]) expect(sampleField(hf, p.x, p.y), `${p.id} stands in the sea (seed ${seed})`).toBeGreaterThan(0);
    for (let t = 0; t <= 1; t += 0.05) {
      const x = satori.x + (glassroom.x - satori.x) * t;
      const y = satori.y + (glassroom.y - satori.y) * t;
      expect(sampleField(hf, x, y), `sea between the pair (seed ${seed})`).toBeGreaterThan(0);
    }
    // Clear of the furniture, and of the archipelago's strip where there is one — every seated peak.
    const strip = field.archipelago?.region;
    const pad = sinkReach();
    for (const j of juniors.map((id) => peakOf(field, id))) {
      for (const r of furnitureReserves(LANDED_TUNERS)) {
        expect(j.x < r.x || j.x > r.x + r.w || j.y < r.y || j.y > r.y + r.h, `${j.id} under the furniture (seed ${seed})`).toBe(true);
      }
      if (strip) {
        expect(
          j.x < strip.x - pad || j.x > strip.x + strip.w + pad || j.y < strip.y - pad || j.y > strip.y + strip.h + pad,
          `${j.id} stands in the islands' water (seed ${seed})`,
        ).toBe(true);
      }
    }
  });

  it.each([12345, 99])('seed %i: the gap dial moves the seated peaks and no other, and a filter moves nobody', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);
    const nearer = computeField(indexer, NEUTRAL, seed, { ...OPTS, pairGap: 0.6 });
    expect(moved(nearer, field)).toEqual(juniors);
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
    const indexer = withPair('pptx-builder', 'resonance-field'); // importance 2 and 3
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    const plain = computeField(realIndexer, NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.junior === 'pptx-builder')).toEqual({ type: 'paired_with', senior: 'resonance-field', junior: 'pptx-builder', how: 'seated' });
    expect(dist(peakOf(field, 'resonance-field'), peakOf(field, 'pptx-builder'))).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(3) + radiusOf(2)), 9);
    expect(moved(field, plain)).toEqual(['pptx-builder']);
  });

  it('a pair with one end in a range is left as the scatter put it, and named', () => {
    const indexer = withPair('pink-reader', 'kanyo');
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.senior === 'kanyo')?.how).toBe('mixed');
    expect(moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS))).toEqual([]);
  });

  it('a summit may have more than one peak seated beside it', () => {
    const indexer = withPair('pink-reader', 'satori');
    const field = computeField(indexer, NEUTRAL, 7, OPTS);
    expect(field.pairs.find((p) => p.junior === 'pink-reader')?.how).toBe('seated');
    expect(moved(field, computeField(realIndexer, NEUTRAL, 7, OPTS))).toEqual(['pink-reader']);
    expect(dist(peakOf(field, 'pink-reader'), peakOf(field, 'glassroom'))).toBeGreaterThan(20); // not on its fellow
  });

  it('a peak with two partners stands beside the greater, and is moved once', () => {
    const data = structuredClone(real);
    // Glassroom, Satori's twin (7), made a companion of the greater Pink Teaming (10) as well.
    data.works.find((/** @type {{ id: string }} */ w) => w.id === 'glassroom').relationships.push({ type: 'companion_to', target: 'pink-teaming' });
    const field = computeField(createIndexer(data), NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.type === 'companion_to' && p.junior === 'glassroom')?.how).toBe('seated');
    expect(field.pairs.find((p) => p.type === 'paired_with' && p.junior === 'glassroom')?.how).toBe('no-room');
    expect(dist(peakOf(field, 'glassroom'), peakOf(field, 'pink-teaming'))).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(10) + radiusOf(6)), 9);
    // A later seating may take a different side now that Glassroom stands there.
    const differ = moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS));
    expect(differ).toContain('glassroom');
    expect(differ.every((id) => JUNIORS.includes(id))).toBe(true);
  });

  it('a seated peak may have a lesser peak seated beside it in turn: the chain holds, whatever the ids (review F5)', () => {
    // Make Pink Reader (6) a companion of Pink Teaming (10). Give it lesser twins whose ids sort on either side.
    for (const lesser of ['audiobook-qc', 'resonance-field']) {
      const data = structuredClone(real);
      const reader = data.works.find((/** @type {{ id: string }} */ w) => w.id === 'pink-reader');
      reader.importance = 6;
      reader.relationships.push({ type: 'companion_to', target: 'pink-teaming' }, { type: 'paired_with', target: lesser });
      const field = computeField(createIndexer(data), NEUTRAL, 12345, OPTS);
      const middle = peakOf(field, 'pink-reader');
      expect(field.pairs.find((p) => p.junior === middle.id)?.how, lesser).toBe('seated');
      expect(dist(middle, peakOf(field, 'pink-teaming')), lesser).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(10) + radiusOf(6)), 9);
      const twin = /** @type {NonNullable<typeof field.pairs[number]>} */ (field.pairs.find((p) => p.type === 'paired_with' && p.junior === lesser));
      // Audiobook-QC is M4Bookmaker's companion too, and the two seniors are equal (6): the twin comes first.
      expect(twin.how, lesser).toBe('seated');
      expect(dist(peakOf(field, lesser), middle), lesser).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(6) + radiusOf(3)), 9);
    }
  });

  it('a chain of equals holds too: each stands beside the one above it (review pass 2, F5)', () => {
    const data = structuredClone(real);
    const work = (/** @type {string} */ id) => data.works.find((/** @type {{ id: string }} */ w) => w.id === id);
    // Satori (7) — Glassroom (6) — M4Bookmaker (6, Glassroom's twin by this edge) — Audiobook-QC (3).
    work('glassroom').relationships.push({ type: 'paired_with', target: 'm4bookmaker' });
    const field = computeField(createIndexer(data), NEUTRAL, 12345, OPTS);
    const gap = (/** @type {string} */ x, /** @type {string} */ y) => dist(peakOf(field, x), peakOf(field, y));
    expect(gap('glassroom', 'satori')).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(7) + radiusOf(6)), 9);
    expect(gap('m4bookmaker', 'glassroom')).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(6) + radiusOf(6)), 9);
    expect(gap('audiobook-qc', 'm4bookmaker')).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(6) + radiusOf(3)), 9);
    // Every edge reported seated has its two summits the gap apart: none says seated and stands elsewhere.
    for (const p of field.pairs.filter((q) => q.how === 'seated')) {
      const a = peakOf(field, p.senior);
      const b2 = peakOf(field, p.junior);
      expect(dist(a, b2), `${p.senior}+${p.junior}`).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(a.importance) + radiusOf(b2.importance)), 9);
    }
  });

  it('a work paired with itself is no pair: nothing moves and nothing is reported (review N5)', () => {
    const field = computeField(withPair('satori', 'satori'), NEUTRAL, 12345, OPTS);
    expect(field.pairs.some((p) => p.senior === p.junior)).toBe(false);
    expect(moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS))).toEqual([]);
  });

  it('two peaks joined by both edges are reported seated by both', () => {
    const data = structuredClone(real);
    data.works.find((/** @type {{ id: string }} */ w) => w.id === 'glassroom').relationships.push({ type: 'companion_to', target: 'satori' });
    const field = computeField(createIndexer(data), NEUTRAL, 12345, OPTS);
    expect(field.pairs.filter((p) => p.junior === 'glassroom').map((p) => `${p.type}:${p.how}`).sort()).toEqual(['companion_to:seated', 'paired_with:seated']);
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
    expect(field.pairs.filter((p) => p.type === 'paired_with').map((p) => p.how)).toEqual(['seated', 'seated', 'seated']);
    expect(field.pairs.every((p) => p.how === 'seated' || p.how === 'no-room')).toBe(true);
    expect(moved(field, computeField(indexer, NEUTRAL, 7, { ...OPTS, pairGap: 0 }))).toEqual(
      field.pairs.filter((p) => p.how === 'seated').map((p) => p.junior).sort(),
    );
  });
});

// Ho-08.45 inherited four crowded plates (real seed 7 under craft; the model's seed 1 unfiltered and seeds 314
// and 5150 under craft). With the towns off the summits none is crowded: the summit clearance is wider than the
// cloister's corner, and the rule measures a building's reach as this proof does.
/** @type {Set<string>} */
const KNOWN_CROWDED = new Set();

describe('the cloister', () => {
  it('is four wings round a square court, centred on the origin, turned as asked', () => {
    const wings = cloister(9, 0);
    expect(wings).toHaveLength(4);
    const t = 9 * CLOISTER_WING;
    // No wing reaches into the court, and none past the cloister's edge.
    for (const w of wings) {
      expect(Math.max(Math.abs(w.x) + w.w / 2, Math.abs(w.y) + w.h / 2)).toBeCloseTo(9, 9);
      expect(Math.max(Math.abs(w.x) - w.w / 2, Math.abs(w.y) - w.h / 2)).toBeCloseTo(9 - t, 9);
    }
    const turned = cloister(9, 30);
    expect(turned.every((w) => w.a === 30)).toBe(true);
    turned.forEach((w, i) => expect(Math.hypot(w.x, w.y)).toBeCloseTo(Math.hypot(wings[i].x, wings[i].y), 9));
  });
});

describe.each(CATALOGS)('the monastery, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: a cloister on Pink Teaming\'s summit, the beacon in its court, moving no town — and the same under a filter', (seed) => {
    for (const state of [NEUTRAL, CRAFT]) {
      const field = computeField(indexer, state, seed, OPTS);
      const { towns, monasteries, exceptions } = computeSettlements(indexer, state, field, OPTS);
      const hf = field.heightfield;
      const pt = peakOf(field, 'pink-teaming');
      const tag = `seed ${seed}, ${state.themes.join() || 'no filter'}`;
      expect(pt.importance).toBe(10);
      const id = 'reading-instrument';
      expect(field.peaks.some((p) => p.id === id), tag).toBe(false);
      expect(field.pairs.some((p) => p.junior === id || p.senior === id), tag).toBe(false);
      expect(towns.some((t) => t.id === id), tag).toBe(false);

      expect(monasteries.map((m) => m.id), tag).toEqual([...MONASTERIES]);
      const m = monasteries[0];
      // At the very top: its seat IS the summit, and nothing of it reaches farther than its own corner.
      expect(m.seat).toEqual({ x: pt.x, y: pt.y });
      expect(m.blocks).toHaveLength(4);
      const half = LANDED_TUNERS.monasterySize;
      expect(m.extent, tag).toBeLessThanOrEqual(half * Math.SQRT2 + 1e-9);
      // The fire burns in the court: the beacon's bright glow (3.4 px × the weight's root past 1,
      // src/beacon-map.js) fits inside the wings.
      const norm = pt.importance / 10;
      const scaled = LANDED_TUNERS.beaconOpacity * (1 - LANDED_TUNERS.beaconImportance + LANDED_TUNERS.beaconImportance * norm * norm);
      const glow = 3.4 * (scaled > 1 ? Math.sqrt(scaled) : 1);
      expect(half * (1 - CLOISTER_WING), `the glow does not fit the court (${tag})`).toBeGreaterThanOrEqual(glow);
      // Dry ground: the summit and the cloister's corners stand out of the sea and out of standing water.
      for (const [dx, dy] of [[0, 0], [half, half], [half, -half], [-half, half], [-half, -half]]) {
        if (state === NEUTRAL) expect(sampleField(hf, pt.x + dx, pt.y + dy), `the cloister in the sea (${tag})`).toBeGreaterThan(0);
        expect(isWet(field.water, hf, pt.x + dx, pt.y + dy), `the cloister in standing water (${tag})`).toBe(false);
      }
      // It follows its mountain under a filter.
      expect(m.match, tag).toBe(matchesFilter(/** @type {any} — the work exists: it is in MONASTERIES and on the map */ (indexer.getWork('pink-teaming')), state));
      expect(m.match).toBe(state === NEUTRAL);
      // Crowded says exactly this: some town building's drawn reach, with its clearing, meets the cloister's.
      const reaches = towns.some((t) =>
        t.blocks.some(
          (b) =>
            dist({ x: t.seat.x + b.x, y: t.seat.y + b.y }, pt) <
            (Math.hypot(b.w, b.h) * LANDED_TUNERS.townBlockScale) / 2 + LANDED_TUNERS.townClear + half * Math.SQRT2,
        ),
      );
      expect(m.crowded, tag).toBe(reaches);
      const plate = `${indexer === realIndexer ? 'real' : 'model'} ${tag}`;
      if (!KNOWN_CROWDED.has(plate)) expect(m.crowded, plate).toBe(false);
      // It moves no town: the towns are what they are without it.
      expect(computeSettlements(indexer, state, field, { ...OPTS, monasterySize: 0 })).toEqual({ towns, monasteries: [], exceptions });
      expect(computeTowns(indexer, state, field, OPTS)).toEqual(towns);
    }
  });
});

describe('the monastery\'s dials change the monastery and nothing else', () => {
  const field = computeField(realIndexer, NEUTRAL, 12345, OPTS);
  const landed = computeSettlements(realIndexer, NEUTRAL, field, OPTS);
  /** @param {object} dials */
  const withDials = (dials) => computeSettlements(realIndexer, NEUTRAL, field, { ...OPTS, ...dials });

  it('size: a wider cloister at a larger setting, none at zero, still on the summit, the towns untouched', () => {
    const large = withDials({ monasterySize: 14 });
    expect(large.towns).toEqual(landed.towns);
    expect(large.monasteries[0].seat).toEqual(landed.monasteries[0].seat);
    expect(large.monasteries[0].extent).toBeGreaterThan(landed.monasteries[0].extent);
    expect(withDials({ monasterySize: 0 }).monasteries).toEqual([]);
  });

  it('a town\'s building within reach makes it crowded; none does not', () => {
    expect(withDials({ monasterySize: 400 }).monasteries[0].crowded).toBe(true); // a cloister wider than the plate reaches every town
    expect(withDials({ monasterySize: 0.01 }).monasteries[0].crowded).toBe(false);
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
