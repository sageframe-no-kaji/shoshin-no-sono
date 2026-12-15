import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, REFERENCE_SITES_KEPT } from '../src/cartographer.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';

vi.setConfig({ testTimeout: 60_000 }); // ho-08.635: the file took 10 s on a quiet machine, under coverage; a limit at least four times that

/**
 * The reference lake site (joint review of ho-08.1 and ho-08.2, finding F8).
 * Under a filter the lake site is taken from the reference field — the same
 * seed with nothing sunk — and that field is as costly to build as the one
 * drawn, so its site is remembered. These tests watch the reference build
 * through the catalog itself: every water pass asks the Indexer for each
 * work's `argues_for` edges once, so the count of those queries says how many
 * fields had their water computed.
 */
const real = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
/** The tester's plate on a grid of half the resolution: these tests are about what is rebuilt, not the terrain's detail. */
const TESTER = { ...townOptsFor(LANDED_TUNERS), cell: 8 };
const CRAFT = { themes: ['craft'], media: [], status: [] };
const NEUTRAL = { themes: [], media: [], status: [] };

/** A fresh catalog (so nothing is remembered from another test) that counts its outgoing-edge queries. */
function counted() {
  const inner = createIndexer(real);
  const seen = { queries: 0 };
  /** @type {ReturnType<typeof createIndexer>} */
  const indexer = {
    ...inner,
    getOutgoing: (id, type) => {
      seen.queries++;
      return inner.getOutgoing(id, type);
    },
  };
  /** Run `fn` and return how many water passes it made. */
  const passes = (/** @type {() => void} */ fn) => {
    const before = seen.queries;
    fn();
    return (seen.queries - before) / inner.works().length;
  };
  return { indexer, passes };
}

describe('the reference lake site under a filter', () => {
  it('a display-only dial does not rebuild the reference terrain, and the plate\'s geometry does not move', () => {
    const { indexer, passes } = counted();
    /** @type {import('../src/cartographer.js').CartographyField[]} */
    const fields = [];
    const draw = (/** @type {object} */ dials) => passes(() => fields.push(computeField(indexer, CRAFT, 12345, { ...TESTER, ...dials })));
    // The first filtered field pays for two water passes: its own and the reference field's.
    expect(draw({ openShade: 0.65 })).toBe(2);
    expect(draw({ openShade: 0.65 })).toBe(1);
    // The outlined-building shade is ink. It used to be part of the memo key,
    // so this call built the reference field again.
    expect(draw({ openShade: 0.66 })).toBe(1);
    expect(draw({ openShade: 0.66 })).toBe(1);
    // So are a label size and a town dial.
    expect(draw({ openShade: 0.66, townLabelScale: 0.9, boroughGap: 44 })).toBe(1);

    // The geometry: the same site, the same ground, the same water on every one of them …
    const [first, ...rest] = fields;
    expect(first.water.site).not.toBeNull();
    for (const f of rest) {
      expect(f.water.site).toEqual(first.water.site);
      expect(f.heightfield.field).toEqual(first.heightfield.field);
      expect(f.water.rivers.map((r) => r.cells)).toEqual(first.water.rivers.map((r) => r.cells));
    }
    // … and the site is the unfiltered field's own, which is what the memo stands for.
    expect(first.water.site).toEqual(computeField(indexer, NEUTRAL, 12345, TESTER).water.site);
  });

  it('a dial the site depends on does rebuild it', () => {
    const { indexer, passes } = counted();
    const draw = (/** @type {number} */ seed, /** @type {object} */ dials) => passes(() => computeField(indexer, CRAFT, seed, { ...TESTER, ...dials }));
    expect(draw(12345, {})).toBe(2);
    expect(draw(12345, { lakeRingMax: 200 })).toBe(2); // a water dial
    expect(draw(12345, { blendExp: 3 })).toBe(2); // a field dial
    expect(draw(12345, { seaFraction: 0.1 })).toBe(2); // the datum
    expect(draw(12345, { reserves: [] })).toBe(2); // the furniture the peaks keep out of
    expect(draw(7, {})).toBe(2); // the seed
    expect(draw(12345, {})).toBe(1); // and the first is still remembered
  });

  it('keeps a bounded number of sites, dropping the least recently used', () => {
    const { indexer, passes } = counted();
    const draw = (/** @type {number} */ ring) => passes(() => computeField(indexer, CRAFT, 12345, { ...TESTER, cell: 16, lakeRingMax: ring }));
    const rings = Array.from({ length: REFERENCE_SITES_KEPT }, (_, i) => 150 + 10 * i);
    for (const ring of rings) expect(draw(ring)).toBe(2);
    for (const ring of rings) expect(draw(ring)).toBe(1); // all kept
    // One more setting pushes out the oldest — which, after the pass above, is the first ring.
    expect(draw(400)).toBe(2);
    expect(draw(rings[1])).toBe(1);
    expect(draw(rings[0])).toBe(2);
  });
});
