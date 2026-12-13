import { describe, it, expect } from 'vitest';
import { createIndexer } from '../src/indexer.js';
import { computeField, rangeUnits, rangeMeta } from '../src/cartographer.js';

/**
 * A family-bearing catalog: the Kanyō bonded pair, a parent range holding one
 * child group, a rangeless peak, and one town. Only fields the Indexer and
 * Cartographer read.
 * @type {any}
 */
const data = {
  doors: [
    { id: 'tools', number: 1, name: 'Tools', intro: '' },
    { id: 'writing', number: 4, name: 'Writing', intro: '' },
  ],
  theme_vocabulary: {},
  works: [
    { id: 'kanyo', name: 'Kanyō', door: 'tools', status_bucket: 'production-published', importance: 7, themes: ['agency'], media: ['software'], status: 'shipped', sort_order_within_door: 10, relationships: [], family: 'kanyo', peak: 'peak' },
    { id: 'kanyo-viewer', name: 'Viewer', door: 'tools', status_bucket: 'production-published', importance: 4, themes: ['agency'], media: ['software'], status: 'shipped', sort_order_within_door: 20, relationships: [], family: 'kanyo', peak: 'sub-peak' },
    { id: 'palana', name: 'Pālana', door: 'tools', status_bucket: 'production-published', importance: 3, themes: ['craft'], media: ['software'], status: 'shipped', sort_order_within_door: 30, relationships: [], family: 'shojiki', peak: 'peak' },
    { id: 'forteller', name: 'Forteller', door: 'tools', status_bucket: 'production-published', importance: 3, themes: ['craft'], media: ['software'], status: 'shipped', sort_order_within_door: 40, relationships: [], family: 'shojiki', peak: 'sub-peak' },
    { id: 'satori', name: 'Satori', door: 'tools', status_bucket: 'production-published', importance: 5, themes: ['craft'], media: ['software'], status: 'shipped', sort_order_within_door: 50, relationships: [] },
    { id: 'essay', name: 'Essay', door: 'writing', status_bucket: 'production-published', importance: 5, themes: ['craft'], media: ['writing'], status: 'published', sort_order_within_door: 10, relationships: [{ target: 'kanyo', type: 'documents', strength: 2 }] },
  ],
  families: [
    { id: 'kanyo', name: 'Kanyō', closeness: 'bonded', peak_id: 'kanyo', parent: null, description: null, color: '#8A6D3B' },
    { id: 'ops', name: 'Kṣetra-Ops', closeness: 'suite', peak_id: 'palana', parent: null, description: null, color: null },
    { id: 'shojiki', name: 'Shōjiki (正直)', closeness: 'suite', peak_id: 'palana', parent: 'ops', description: null, color: null },
  ],
};

const indexer = createIndexer(data);
const empty = { themes: [], media: [], status: [] };

describe('rangeUnits', () => {
  it('assembles top-level units with children nested and towns excluded', () => {
    const units = rangeUnits(indexer);
    expect(units.map((u) => u.id)).toEqual(['kanyo', 'ops']);
    const kanyo = units[0];
    expect(kanyo.members.map((m) => m.id)).toEqual(['kanyo', 'kanyo-viewer']);
    expect(kanyo.members[1]).toMatchObject({ role: 'sub-peak', anchorId: 'kanyo' });
    const ops = units[1];
    expect(ops.members).toEqual([]); // the parent holds no direct peak
    expect(ops.children.map((c) => c.id)).toEqual(['shojiki']);
    expect(ops.children[0].members.map((m) => m.id)).toEqual(['palana', 'forteller']);
  });
});

describe('rangeMeta', () => {
  it('is flat — children beside parents — with color and member ids', () => {
    const meta = rangeMeta(indexer);
    expect(meta.map((r) => r.id)).toEqual(['kanyo', 'ops', 'shojiki']);
    expect(meta[0]).toMatchObject({ color: '#8A6D3B', memberIds: ['kanyo', 'kanyo-viewer'] });
    expect(meta[1].memberIds).toEqual([]); // parent qualifies via its child
    expect(meta[2].parent).toBe('ops');
  });
});

describe('computeField over a family catalog', () => {
  it('is deterministic, positions every peak work, and carries the range metadata', () => {
    const a = computeField(indexer, empty, 42);
    const b = computeField(indexer, empty, 42);
    expect(b).toEqual(a);
    expect(a.peaks.map((p) => p.id)).toEqual(['kanyo', 'kanyo-viewer', 'palana', 'forteller', 'satori']);
    expect(a.ranges.map((r) => r.id)).toEqual(['kanyo', 'ops', 'shojiki']);
  });

  it('draws family members adjacent — the bonded pair sits closer than the field scatter', () => {
    const { peaks } = computeField(indexer, empty, 42);
    const at = (/** @type {string} */ id) =>
      /** @type {import('../src/field.js').PositionedPeak} */ (peaks.find((p) => p.id === id));
    const gap = Math.hypot(at('kanyo').x - at('kanyo-viewer').x, at('kanyo').y - at('kanyo-viewer').y);
    expect(gap).toBeLessThan(70); // nested against a radius-68 summit
  });

  it('keeps saddles out of the returned peaks (heightfield-only, no beacon, no label)', () => {
    const { peaks } = computeField(indexer, empty, 42);
    expect(peaks.some((p) => p.id.startsWith('saddle:'))).toBe(false);
  });

  it('binds the pair in the heightfield — the col between members holds above the unsaddled field', () => {
    const base = computeField(indexer, empty, 42, { noiseWeight: 0 });
    const flat = computeField(indexer, empty, 42, { noiseWeight: 0, saddleSub: 0, saddleBonded: 0, saddleShared: 0, saddleSuite: 0 });
    const at = (/** @type {import('../src/cartographer.js').CartographyField} */ f, /** @type {string} */ id) =>
      /** @type {import('../src/field.js').PositionedPeak} */ (f.peaks.find((p) => p.id === id));
    const a = at(base, 'kanyo');
    const b = at(base, 'kanyo-viewer');
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const sample = (/** @type {import('../src/field.js').Heightfield} */ hf) => {
      const i = Math.round(mx / hf.cell);
      const j = Math.round(my / hf.cell);
      return hf.field[j * hf.cols + i];
    };
    expect(at(flat, 'kanyo')).toMatchObject({ x: a.x, y: a.y }); // saddle dials never move positions
    expect(sample(base.heightfield)).toBeGreaterThan(sample(flat.heightfield));
  });

  it('positions are stable across filter states and mid-emergence (rise in place)', () => {
    const open = computeField(indexer, empty, 42);
    const filtered = computeField(indexer, { ...empty, themes: ['agency'] }, 42);
    expect(filtered.peaks.map((p) => [p.id, p.x, p.y])).toEqual(open.peaks.map((p) => [p.id, p.x, p.y]));
    const partial = computeField(indexer, empty, 42, {
      emergenceScale: (id) => (id === 'kanyo' || id === 'satori' ? 1 : 0),
    });
    expect(partial.peaks.map((p) => p.id)).toEqual(['kanyo', 'satori']);
    const kanyoOpen = open.peaks.find((p) => p.id === 'kanyo');
    const kanyoPartial = partial.peaks.find((p) => p.id === 'kanyo');
    expect(kanyoPartial).toMatchObject({ x: kanyoOpen?.x, y: kanyoOpen?.y });
  });

  it('a family-less catalog still answers with empty ranges (the pre-v5 path)', () => {
    const plain = createIndexer({
      ...data,
      works: data.works.map((/** @type {any} */ w) => {
        const rest = { ...w };
        delete rest.family;
        delete rest.peak;
        delete rest.peak_of;
        return rest;
      }),
      families: [],
    });
    const field = computeField(plain, empty, 42);
    expect(field.ranges).toEqual([]);
    expect(field.peaks).toHaveLength(5);
  });
});

describe('computeField — the drawn crest segments', () => {
  it('resolves each connector to member positions with its grade', () => {
    const field = computeField(indexer, empty, 42);
    const pairs = field.crests.map((c) => [[c.aId, c.bId].sort().join('|'), c.grade]);
    expect(pairs).toContainEqual(['kanyo|kanyo-viewer', 'sub']);
    expect(pairs).toContainEqual(['forteller|palana', 'sub']);
    const kanyoCrest = /** @type {import('../src/cartographer.js').CartographyCrest} */ (
      field.crests.find((c) => c.bId === 'kanyo-viewer')
    );
    const summit = /** @type {import('../src/field.js').PositionedPeak} */ (
      field.peaks.find((p) => p.id === 'kanyo')
    );
    expect(kanyoCrest.ax).toBe(summit.x);
    expect(kanyoCrest.ay).toBe(summit.y);
  });

  it('a crest exists only while both members stand (mid-emergence, family-less)', () => {
    const partial = computeField(indexer, empty, 42, {
      emergenceScale: (id) => (id === 'kanyo-viewer' ? 0 : 1),
    });
    expect(partial.crests.some((c) => c.bId === 'kanyo-viewer')).toBe(false);
    const plain = createIndexer({
      ...data,
      works: data.works.map((/** @type {any} */ w) => {
        const rest = { ...w };
        delete rest.family;
        delete rest.peak;
        delete rest.peak_of;
        return rest;
      }),
      families: [],
    });
    expect(computeField(plain, empty, 42).crests).toEqual([]);
  });
});

describe('archived works are off the recto (practitioner-ruled, range pass)', () => {
  const withArchived = {
    ...data,
    works: [
      ...data.works,
      { id: 'old-talk', name: 'Old Talk — 2002', door: 'archived', status_bucket: 'production-published', importance: 2, themes: [], media: ['writing'], status: 'archived', sort_order_within_door: 10, relationships: [] },
      { id: 'old-essay', name: 'Old Essay', door: 'writing', status_bucket: 'production-published', importance: 2, themes: [], media: ['writing'], status: 'archived', sort_order_within_door: 90, relationships: [] },
    ],
  };
  const arch = createIndexer(withArchived);

  it('samples neither archived peaks nor archived writings', () => {
    const field = computeField(arch, empty, 42);
    expect(field.peaks.some((p) => p.id === 'old-talk')).toBe(false);
    expect(field.peaks.map((p) => p.id)).toEqual(['kanyo', 'kanyo-viewer', 'palana', 'forteller', 'satori']);
  });

  it('keeps the sea datum steady no matter how the families stack (refMax)', () => {
    // With the datum referenced to the tallest single summit, sea level is
    // fraction × 7 here — well below every standing peak's own summit.
    const field = computeField(arch, empty, 42, { seaFraction: 0.18, noiseWeight: 0 });
    for (const p of field.peaks) {
      const i = Math.round(p.x / field.heightfield.cell);
      const j = Math.round(p.y / field.heightfield.cell);
      expect(field.heightfield.field[j * field.heightfield.cols + i]).toBeGreaterThan(0);
    }
  });
});
