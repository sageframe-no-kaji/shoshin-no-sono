import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, computeTowns, MONASTERIES } from '../src/cartographer.js';
import { matchesFilter } from '../src/filter.js';
import { seatBeside } from '../src/ranges.js';
import { sampleField, bodyRadius, footprintPoints, footprintGap } from '../src/settlements.js';
import { nearStandingWater, standsAbove, COAST_FRACTION } from '../src/hydrology.js';
import { smoothRiver } from '../src/river-map.js';
import { sinkReach } from '../src/archipelago.js';
import { peakLabelBox } from '../src/label-map.js';
import { beaconRadii } from '../src/beacon-map.js';
import { monasteryInkColor, townInkColor, mixColor, MONASTERY_PINK } from '../src/settlement-map.js';
import { LANDED_TUNERS, townOptsFor, furnitureReserves } from '../src/landed.js';
import { modelled } from './fixtures/modelled-catalog.js';

/**
 * The pair and the monastery, proven across seeds (ho-08.4) at the landed
 * dials (src/landed.js — the tester's own settings), on the real catalog and
 * on the modelled one, and under a filter.
 *
 * The pair: Satori and Glassroom are `paired_with` and stand in no range, so
 * the lesser, Glassroom, is set beside the greater. Companion works are
 * seated the same way (practitioner, 2026-12-07): Reading Instrument beside
 * Pink Teaming, Audiobook-QC beside M4Bookmaker. No other peak moves.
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

/** The beacon's two dials, as the tester lands them. */
const BEACON_DIALS = { beaconOpacity: LANDED_TUNERS.beaconOpacity, beaconImportance: LANDED_TUNERS.beaconImportance };
/** The label dials the tester hands the name layer, with no halo: the box of the lettering alone (review N2). */
const LABEL_OPTS = {
  labelRed: LANDED_TUNERS.labelRed,
  labelGlow: LANDED_TUNERS.labelGlow,
  hachure: false,
  peakLabelScale: LANDED_TUNERS.peakLabelScale,
  importanceScale: LANDED_TUNERS.importanceScale,
  townLabelScale: LANDED_TUNERS.townLabelScale,
  townLabelGap: LANDED_TUNERS.townLabelGap,
};
/**
 * The options the TESTER computes the settlements with (its `settlementOpts`): the landed town
 * options, the box Pink Teaming's name is set in and the square its beacon's glow burns in. The
 * monastery proofs use these, so they certify the monastery the plate draws (review N3, N4).
 * @param {import('../src/cartographer.js').CartographyField} field @param {ReturnType<typeof createIndexer>} indexer
 */
const drawnOpts = (field, indexer) => {
  const p = field.peaks.find((q) => q.id === 'pink-teaming');
  const w = indexer.getWork('pink-teaming');
  /** @type {{ x1: number, y1: number, x2: number, y2: number }[]} */
  const keepClear = [];
  if (p && w) {
    keepClear.push(peakLabelBox({ x: p.x, y: p.y, name: w.name, native: w.native_script, importance: p.importance }, LABEL_OPTS));
    const { glow } = beaconRadii(p.importance, BEACON_DIALS);
    keepClear.push({ x1: p.x - glow, y1: p.y - glow, x2: p.x + glow, y2: p.y + glow });
  }
  return { ...OPTS, keepClear };
};

/** The field's radius convention. @param {number} importance */
const radiusOf = (importance) => LANDED_TUNERS.radiusBase + importance * LANDED_TUNERS.radiusScale;
/** @param {{ x: number, y: number }} a @param {{ x: number, y: number }} b */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** @param {import('../src/cartographer.js').CartographyField} field @param {string} id */
const peakOf = (field, id) => /** @type {import('../src/field.js').PositionedPeak} */ (field.peaks.find((p) => p.id === id));
/** The peaks whose seats differ between two fields. @param {import('../src/cartographer.js').CartographyField} a @param {import('../src/cartographer.js').CartographyField} b */
const moved = (a, b) => a.peaks.filter((p) => dist(p, peakOf(b, p.id)) > 1e-9).map((p) => p.id).sort();
/** The peaks the landed catalog seats beside another: Satori's twin, and the two companion works. */
const JUNIORS = ['audiobook-qc', 'glassroom', 'reading-instrument'];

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

describe.each(CATALOGS)('the pair, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: Glassroom stands beside Satori and each companion beside its work, on the main land, and no other peak has moved', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);
    const before = computeField(indexer, NEUTRAL, seed, { ...OPTS, pairGap: 0 });
    const satori = peakOf(field, 'satori');
    const glassroom = peakOf(field, 'glassroom');

    expect(dist(satori, glassroom)).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(7) + radiusOf(6)), 9);
    expect(moved(field, before)).toEqual(JUNIORS);
    expect(field.pairs.find((p) => p.junior === 'glassroom')).toEqual({ type: 'paired_with', senior: 'satori', junior: 'glassroom', how: 'seated' });
    expect(field.pairs.filter((p) => p.type === 'paired_with' && p.junior !== 'glassroom').map((p) => p.how)).toEqual(['range', 'range']);
    expect(before.pairs.find((p) => p.junior === 'glassroom')?.how).toBe('off');
    // The companion works: seated the same way, each the gap from its own.
    for (const [seniorId, juniorId] of [['pink-teaming', 'reading-instrument'], ['m4bookmaker', 'audiobook-qc']]) {
      const a = peakOf(field, seniorId);
      const b = peakOf(field, juniorId);
      expect(field.pairs.find((p) => p.junior === juniorId)).toEqual({ type: 'companion_to', senior: seniorId, junior: juniorId, how: 'seated' });
      expect(dist(a, b), `${juniorId} (seed ${seed})`).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(a.importance) + radiusOf(b.importance)), 9);
      expect(sampleField(field.heightfield, b.x, b.y), `${juniorId} stands in the sea (seed ${seed})`).toBeGreaterThan(0);
    }
    // Pink Teaming is a companion of Destructive Interference too, which stands in a range: left alone.
    expect(field.pairs.find((p) => p.junior === 'destructive-interference')?.how).toBe('mixed');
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
    for (const j of JUNIORS.map((id) => peakOf(field, id))) {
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
    expect(moved(nearer, field)).toEqual(JUNIORS);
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
    const field = computeField(indexer, NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.junior === 'pink-reader')?.how).toBe('seated');
    expect(moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS))).toEqual(['pink-reader']);
    expect(dist(peakOf(field, 'pink-reader'), peakOf(field, 'glassroom'))).toBeGreaterThan(20); // not on its fellow
  });

  it('a peak with two partners stands beside the greater, and is moved once', () => {
    const data = structuredClone(real);
    // Glassroom, Satori's twin (7), made a companion of the greater Pink Teaming (8) as well.
    data.works.find((/** @type {{ id: string }} */ w) => w.id === 'glassroom').relationships.push({ type: 'companion_to', target: 'pink-teaming' });
    const field = computeField(createIndexer(data), NEUTRAL, 12345, OPTS);
    expect(field.pairs.find((p) => p.type === 'companion_to' && p.junior === 'glassroom')?.how).toBe('seated');
    expect(field.pairs.find((p) => p.type === 'paired_with' && p.junior === 'glassroom')?.how).toBe('no-room');
    expect(dist(peakOf(field, 'glassroom'), peakOf(field, 'pink-teaming'))).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(8) + radiusOf(6)), 9);
    // Pink Teaming's other companion may take a different side now that Glassroom stands there too; no one else moves.
    const differ = moved(field, computeField(realIndexer, NEUTRAL, 12345, OPTS));
    expect(differ).toContain('glassroom');
    expect(differ.every((id) => JUNIORS.includes(id))).toBe(true);
  });

  it('a seated peak may have a lesser peak seated beside it in turn: the chain holds, whatever the ids (review F5)', () => {
    // Reading Instrument (6) stands beside Pink Teaming (8); give it lesser twins whose ids sort before and after it.
    for (const lesser of ['audiobook-qc', 'resonance-field']) {
      const field = computeField(withPair(lesser, 'reading-instrument'), NEUTRAL, 12345, OPTS);
      const ri = peakOf(field, 'reading-instrument');
      expect(field.pairs.find((p) => p.junior === 'reading-instrument')?.how, lesser).toBe('seated');
      expect(dist(ri, peakOf(field, 'pink-teaming')), lesser).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(8) + radiusOf(6)), 9);
      const twin = /** @type {NonNullable<typeof field.pairs[number]>} */ (field.pairs.find((p) => p.type === 'paired_with' && p.junior === lesser));
      // Audiobook-QC is M4Bookmaker's companion too, and the two seniors are equal (6): the twin comes first.
      expect(twin.how, lesser).toBe('seated');
      expect(dist(peakOf(field, lesser), ri), lesser).toBeCloseTo(LANDED_TUNERS.pairGap * (radiusOf(6) + radiusOf(3)), 9);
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

/** Every plate on which the monastery was crowded, for the count below. @type {string[]} */
const crowdedPlates = [];

describe.each(CATALOGS)('the monastery, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: a small town high on Pink Teaming, dry, clear of every town, moving none — and the same under a filter', (seed) => {
    for (const state of [NEUTRAL, CRAFT]) {
      const field = computeField(indexer, state, seed, OPTS);
      const { towns, monasteries } = computeSettlements(indexer, state, field, drawnOpts(field, indexer));
      const hf = field.heightfield;
      const pt = peakOf(field, 'pink-teaming');
      const tag = `seed ${seed}, ${state.themes.join() || 'no filter'}`;

      expect(monasteries.map((m) => m.id), tag).toEqual([...MONASTERIES]);
      const m = monasteries[0];
      // Crowded only where a town already stands on the summit itself — its body reaching past the
      // summit to the monastery's seat — so that no seat high on the mountain is clear of it (the real
      // catalog's seed 314: a town 69 px across, 43 px from the summit). ho-08.45 takes towns off the
      // summits; this allowance goes with it.
      if (m.crowded) {
        crowdedPlates.push(tag);
        expect(
          towns.some((t) => dist(t.seat, pt) <= bodyRadius(t.blocks)),
          `crowded with no town on the summit (${tag})`,
        ).toBe(true);
      }
      expect(m.blocks.length, tag).toBeGreaterThan(0);
      // It follows its mountain under a filter.
      expect(m.match, tag).toBe(matchesFilter(/** @type {any} — the work exists: it is in MONASTERIES and on the map */ (indexer.getWork('pink-teaming')), state));
      expect(m.match).toBe(state === NEUTRAL);

      // On its own mountain: inside the mountain's radius, and nearer its summit than any other.
      const r = dist(m.seat, pt);
      expect(r, tag).toBeLessThanOrEqual(radiusOf(pt.importance));
      for (const q of field.peaks) expect(dist(m.seat, q), `nearer ${q.id} (${tag})`).toBeGreaterThanOrEqual(r);
      // High: at the dial's height, or stepped down from it by no more than the search allows
      // (0.4 of the summit's height), and never above the dial's tenth over.
      const top = sampleField(hf, pt.x, pt.y);
      const h = sampleField(hf, m.seat.x, m.seat.y) / top;
      expect(h, tag).toBeGreaterThanOrEqual(LANDED_TUNERS.monasteryHeight - 0.4 - 0.03);
      expect(h, tag).toBeLessThanOrEqual(LANDED_TUNERS.monasteryHeight + 0.1 + 1e-9);

      // Dry, as the plate DRAWS it (review F3): every building's whole footprint at the page's
      // building size — above the drawn coast, out of every lake, tarn and pond with its
      // shoreline stroke, and off every river's ink and casing.
      const scale = LANDED_TUNERS.townBlockScale;
      const step = hf.cell / 2;
      const slack = step * Math.SQRT1_2;
      const coast = COAST_FRACTION * hf.max;
      const channel = Math.max(LANDED_TUNERS.riverSpring, LANDED_TUNERS.riverMouth) / 2 + LANDED_TUNERS.riverClear;
      const rivers = field.water.rivers.filter((r) => r.pts.length >= 2).map((r) => smoothRiver(r.pts));
      for (const b of m.blocks) {
        const at = { ...b, x: m.seat.x + b.x, y: m.seat.y + b.y };
        for (const p of footprintPoints(at, scale, step)) {
          expect(standsAbove(hf, p.x, p.y, coast, slack), `a building in the drawn sea (${tag})`).toBe(true);
          expect(nearStandingWater(field.water, hf, p.x, p.y, slack + LANDED_TUNERS.lakeWeight / 2), `a building in standing water (${tag})`).toBe(false);
        }
        for (const line of rivers) expect(footprintGap(at, scale, line), `a building in a river (${tag})`).toBeGreaterThanOrEqual(channel);
      }
      // Clear of the summit's fire and out from under its name (Question 5; review N4, F2) — crowded
      // or not: no corner of any building's drawn footprint inside the beacon's glow, and none in
      // the box the name is first set in.
      const { glow } = beaconRadii(pt.importance, BEACON_DIALS);
      const nameBox = /** @type {{ x1: number, y1: number, x2: number, y2: number }} */ (drawnOpts(field, indexer).keepClear[0]);
      for (const b of m.blocks) {
        for (const p of footprintPoints({ ...b, x: m.seat.x + b.x, y: m.seat.y + b.y }, scale, step)) {
          expect(dist(p, pt), `a building in the beacon's glow (${tag})`).toBeGreaterThan(glow);
          expect(p.x > nameBox.x1 && p.x < nameBox.x2 && p.y > nameBox.y1 && p.y < nameBox.y2, `a building under the name (${tag})`).toBe(false);
        }
      }
      // Clear of every town (review F1): its seat the settlement gap from every town's seat, and
      // no building of its own within the two clearings of any town's building, as drawn.
      if (!m.crowded) {
        for (const t of towns) {
          expect(dist(m.seat, t.seat), `${t.id} within the gap (${tag})`).toBeGreaterThanOrEqual(LANDED_TUNERS.boroughGap);
          for (const tb of t.blocks) {
            for (const b of m.blocks) {
              const apart = dist({ x: m.seat.x + b.x, y: m.seat.y + b.y }, { x: t.seat.x + tb.x, y: t.seat.y + tb.y });
              const reach = ((Math.hypot(b.w, b.h) + Math.hypot(tb.w, tb.h)) * scale) / 2 + 2 * LANDED_TUNERS.townClear;
              expect(apart, `a building on one of ${t.id}'s (${tag})`).toBeGreaterThanOrEqual(reach - 1e-9);
            }
          }
        }
      }
      // It moves no town: the towns are what they are without it.
      expect(computeSettlements(indexer, state, field, { ...drawnOpts(field, indexer), monasterySize: 0 })).toEqual({ towns, monasteries: [] });
      expect(computeTowns(indexer, state, field, OPTS)).toEqual(towns);
    }
  });
});

describe.each(CATALOGS)('the monastery keeps out from under its mountain\'s name — $name', ({ indexer }) => {
  // The page passes the box Pink Teaming's name is set in (`keepClear`); the name is placed as it
  // always was, and the monastery's buildings stay out of the box (practitioner, 2026-12-07).
  it.each(SEEDS)('seed %i: no building of it stands in the name\'s box, it is still high and clear, and no town has moved', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, OPTS);
    const pt = peakOf(field, 'pink-teaming');
    const box = /** @type {{ x1: number, y1: number, x2: number, y2: number }} */ (drawnOpts(field, indexer).keepClear[0]);
    expect(box.x2 - box.x1).toBeGreaterThan(60); // a real box, over the summit
    expect(box.y2).toBeLessThan(pt.y);
    const { towns, monasteries } = computeSettlements(indexer, NEUTRAL, field, { ...OPTS, keepClear: [box] });
    const m = monasteries[0];
    expect(m.crowded, `crowded (seed ${seed})`).toBe(false);
    for (const b of m.blocks) {
      const r = (Math.hypot(b.w, b.h) * LANDED_TUNERS.townBlockScale) / 2;
      const x = m.seat.x + b.x;
      const y = m.seat.y + b.y;
      expect(x + r > box.x1 && x - r < box.x2 && y + r > box.y1 && y - r < box.y2, `a building under the name (seed ${seed})`).toBe(false);
    }
    const top = sampleField(field.heightfield, pt.x, pt.y);
    expect(sampleField(field.heightfield, m.seat.x, m.seat.y) / top).toBeGreaterThanOrEqual(LANDED_TUNERS.monasteryHeight - 0.4 - 0.03);
    expect(towns).toEqual(computeTowns(indexer, NEUTRAL, field, OPTS));
  });

  it('the box is the lettering\'s alone: the halo and the hachure layer do not enter it (review N2)', () => {
    const p = { x: 500, y: 300, name: 'Pink Teaming', native: null, importance: 8 };
    const plain = peakLabelBox(p, LABEL_OPTS);
    expect(peakLabelBox(p, { ...LABEL_OPTS, labelGlow: 1 })).toEqual(plain);
    const haloed = peakLabelBox(p, { ...LABEL_OPTS, hachure: true });
    expect(haloed.x2 - haloed.x1).toBeGreaterThan(plain.x2 - plain.x1); // which is why the tester asks for it without
  });
});

describe('the monastery is crowded on few plates', () => {
  it('no more than two of the thirty-two proven above (a town on the summit: ho-08.45 removes the cause)', () => {
    expect(crowdedPlates.length, crowdedPlates.join('; ')).toBeLessThanOrEqual(2);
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

  it('with no seat clear of the towns anywhere it takes the clearest of them, and says it is crowded', () => {
    const packed = withDials({ boroughGap: 2000 }); // no point of the plate is that far from every town
    expect(packed.monasteries).toHaveLength(1);
    expect(packed.monasteries[0].crowded).toBe(true);
  });

  it('crowded, it still keeps out from under the name and off the beacon; with no ground outside them there is no monastery (review, pass 4)', () => {
    const drawn = drawnOpts(field, realIndexer);
    const packed = computeSettlements(realIndexer, NEUTRAL, field, { ...drawn, boroughGap: 2000 });
    expect(packed.monasteries[0].crowded).toBe(true);
    const m = packed.monasteries[0];
    for (const b of m.blocks) {
      const r = (Math.hypot(b.w, b.h) * LANDED_TUNERS.townBlockScale) / 2;
      const x = m.seat.x + b.x;
      const y = m.seat.y + b.y;
      for (const k of drawn.keepClear) expect(x + r > k.x1 && x - r < k.x2 && y + r > k.y1 && y - r < k.y2).toBe(false);
    }
    const nowhere = computeSettlements(realIndexer, NEUTRAL, field, { ...OPTS, keepClear: [{ x1: 0, y1: 0, x2: 1000, y2: 620 }] });
    expect(nowhere.monasteries).toEqual([]);
    expect(nowhere.towns).toEqual(landed.towns);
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
