import { describe, it, expect } from 'vitest';
import { createIndexer } from '../src/indexer.js';
import {
  isPeak,
  peakWorks,
  townWorks,
  relevance,
  computeField,
  computeTowns,
  computeRoadEdges,
  computeTrailEdges,
  createCartographer,
  TOWN_DOOR,
  sampled,
  isPublished,
  CAPITAL,
} from '../src/cartographer.js';
import { isWet, nearStandingWater } from '../src/hydrology.js';
import { smoothRiver } from '../src/river-map.js';
import { sampleField, footprintPoints, footprintGap, blocksOverlap, TOWN_DEFAULTS } from '../src/settlements.js';

/**
 * Three works: two peaks (a methodology, a production system) and one town (a
 * writing). Only the fields the Indexer and Cartographer read are populated.
 * @type {any}
 */
const data = {
  doors: [
    { id: 'methodology', number: 1, name: 'Methodology', intro: '' },
    { id: 'writing', number: 4, name: 'Writing', intro: '' },
  ],
  theme_vocabulary: {},
  works: [
    {
      id: 'ho-system',
      door: 'methodology', status_bucket: 'production-published',
      importance: 9,
      themes: ['craft'],
      media: ['methodology'],
      status: 'shipped',
      sort_order_within_door: 10,
      relationships: [],
    },
    {
      id: 'kanyo',
      door: 'production-systems', status_bucket: 'production-published',
      importance: 8,
      themes: ['agency'],
      media: ['software'],
      status: 'shipped',
      sort_order_within_door: 20,
      relationships: [],
    },
    {
      id: 'three-hours',
      name: 'Three Hours',
      door: 'writing', status_bucket: 'production-published',
      importance: 6,
      themes: ['craft'],
      media: ['writing'],
      status: 'published',
      sort_order_within_door: 10,
      relationships: [{ target: 'ho-system', type: 'documents', strength: 3 }],
    },
    {
      // a town with no documents edge — leans on its argues_for fallback anchor
      id: 'the-same-lever',
      name: 'The Same Lever',
      door: 'writing', status_bucket: 'production-published',
      importance: 6,
      themes: ['agency'],
      media: ['writing'],
      status: 'published',
      sort_order_within_door: 20,
      relationships: [{ target: 'kanyo', type: 'argues_for' }],
    },
  ],
};

const indexer = createIndexer(data);
const empty = { themes: [], media: [], status: [] };
/**
 * @param {string} id
 * @param {{ amplitude: number }[]} peaks
 * @param {{ id: string }[]} works
 */
const ampOf = (id, peaks, works) => peaks[works.findIndex((w) => w.id === id)].amplitude;

describe('cartographic role', () => {
  it('treats the Writing door as towns and everything else as peaks', () => {
    expect(TOWN_DOOR).toBe('writing');
    expect(isPeak(/** @type {any} */ ({ door: 'method' }))).toBe(true);
    expect(isPeak(/** @type {any} */ ({ door: 'software' }))).toBe(true);
    expect(isPeak(/** @type {any} */ ({ door: 'writing' }))).toBe(false);
  });

  it('peakWorks excludes commentary', () => {
    expect(peakWorks(indexer).map((w) => w.id)).toEqual(['ho-system', 'kanyo']);
  });

  it('townWorks is the Writing door', () => {
    expect(townWorks(indexer).map((w) => w.id)).toEqual(['three-hours', 'the-same-lever']);
  });
});

describe('the completion rule (ho-08.55 Decision 3)', () => {
  /** @param {object} fields @returns {any} */
  const w = (fields) => ({ status: 'shipped', ...fields });

  it('draws what Keisaku places, and leaves off what it keeps off, whatever else holds', () => {
    expect(sampled(w({ plot: true, door: 'writing', status_bucket: 'seed', status: 'archived' }))).toBe(true);
    expect(sampled(w({ plot: false, door: 'software', status_bucket: 'production-published' }))).toBe(false);
  });

  it('with no placement, leaves an archived work off', () => {
    expect(sampled(w({ door: 'software', status: 'archived', status_bucket: 'production-published' }))).toBe(false);
  });

  it('draws only published writing', () => {
    expect(sampled(w({ door: 'writing', status_bucket: 'production-published' }))).toBe(true);
    expect(sampled(w({ door: 'writing', status_bucket: 'in-development' }))).toBe(false);
    expect(sampled(w({ door: 'writing', status_bucket: 'seed' }))).toBe(false);
  });

  it('behind every other door, draws what is published or in development, and no seed', () => {
    for (const door of ['software', 'human-ai-collaboration', 'method', 'endeavors']) {
      expect(sampled(w({ door, status_bucket: 'production-published' }))).toBe(true);
      expect(sampled(w({ door, status_bucket: 'in-development' }))).toBe(true);
      expect(sampled(w({ door, status_bucket: 'seed' }))).toBe(false);
    }
  });

  it('leaves off a work with neither a bucket nor a placement', () => {
    expect(sampled(w({ door: 'software', status_bucket: null }))).toBe(false);
    expect(sampled(w({ door: 'software' }))).toBe(false);
  });

  it('keeps a work the rule leaves off in the Indexer, with its edges', () => {
    const off = createIndexer(/** @type {any} */ ({
      doors: [], theme_vocabulary: {},
      works: [
        { id: 'on', door: 'software', status: 'shipped', status_bucket: 'production-published', importance: 5, themes: [], media: [], relationships: [] },
        { id: 'seed', door: 'software', status: 'scaffolded', status_bucket: 'seed', importance: 5, themes: [], media: [], relationships: [{ target: 'on', type: 'companion_to' }] },
      ],
    }));
    expect(peakWorks(off).map((x) => x.id)).toEqual(['on']);
    expect(off.getWork('seed')).toBeDefined();
    expect(off.getIncoming('on', 'companion_to').map((e) => e.source)).toEqual(['seed']);
  });
});

describe('relevance', () => {
  it('is 1 for a match and the floor for a non-match', () => {
    const work = /** @type {any} */ ({ themes: ['craft'], media: ['x'], status: 's' });
    expect(relevance(work, { ...empty, themes: ['craft'] }, 0.15)).toBe(1);
    expect(relevance(work, { ...empty, themes: ['agency'] }, 0.15)).toBe(0.15);
  });
});

describe('computeField', () => {
  it('positions only peaks and is deterministic from the seed', () => {
    const a = computeField(indexer, empty, 42);
    expect(a.peaks.map((p) => p.id)).toEqual(['ho-system', 'kanyo']);
    expect(a.seed).toBe(42);
    expect(computeField(indexer, empty, 42)).toEqual(a);
  });

  it('with no filter, amplitude equals importance', () => {
    const { peaks } = computeField(indexer, empty, 42);
    const works = peakWorks(indexer);
    expect(ampOf('ho-system', peaks, works)).toBe(9);
    expect(ampOf('kanyo', peaks, works)).toBe(8);
  });

  it('sinks non-matching peaks under a filter (one terrain)', () => {
    const { peaks } = computeField(indexer, { ...empty, themes: ['agency'] }, 42, {
      relevanceFloor: 0.15,
    });
    const works = peakWorks(indexer);
    expect(ampOf('kanyo', peaks, works)).toBe(8); // matches agency → full
    expect(ampOf('ho-system', peaks, works)).toBeCloseTo(9 * 0.15); // craft, sunk
  });

  it('keeps positions stable across filter states (only heights change)', () => {
    const open = computeField(indexer, empty, 42);
    const filtered = computeField(indexer, { ...empty, themes: ['agency'] }, 42);
    expect(filtered.peaks.map((p) => [p.x, p.y])).toEqual(open.peaks.map((p) => [p.x, p.y]));
  });
});

describe('computeField — the emergenceScale hook (ho-07.2)', () => {
  it('scale 1 for all reproduces the default field exactly (no regression)', () => {
    const base = computeField(indexer, empty, 42);
    const scaled = computeField(indexer, empty, 42, { emergenceScale: () => 1 });
    expect(scaled).toEqual(base);
  });

  it('scale 0 removes a peak from the field and the returned peaks', () => {
    const onlyHo = computeField(indexer, empty, 42, {
      emergenceScale: (id) => (id === 'ho-system' ? 1 : 0),
    });
    expect(onlyHo.peaks.map((p) => p.id)).toEqual(['ho-system']);
    // The ground where the removed peak stood goes flat. (Under the blendExp
    // smooth-max the GLOBAL max no longer moves when a distant peak leaves —
    // the max is the tallest single summit, which is the composition's whole
    // point — so the assertion samples at the removed summit instead.)
    const both = computeField(indexer, empty, 42);
    const kanyo = /** @type {import('../src/field.js').PositionedPeak} */ (
      both.peaks.find((p) => p.id === 'kanyo')
    );
    const at = (/** @type {import('../src/field.js').Heightfield} */ hf) =>
      hf.field[Math.round(kanyo.y / hf.cell) * hf.cols + Math.round(kanyo.x / hf.cell)];
    expect(at(onlyHo.heightfield)).toBeLessThan(at(both.heightfield) * 0.5);
  });

  it('a peak rises in place — its position is unchanged as others emerge', () => {
    const full = computeField(indexer, empty, 42);
    const partial = computeField(indexer, empty, 42, {
      emergenceScale: (id) => (id === 'kanyo' ? 1 : 0),
    });
    const fullKanyo = full.peaks.find((p) => p.id === 'kanyo');
    const partialKanyo = partial.peaks.find((p) => p.id === 'kanyo');
    expect([partialKanyo?.x, partialKanyo?.y]).toEqual([fullKanyo?.x, fullKanyo?.y]);
  });

  it('all-zero scale yields a peakless field — only noise, no massifs', () => {
    const none = computeField(indexer, empty, 42, { emergenceScale: () => 0 });
    const both = computeField(indexer, empty, 42);
    expect(none.peaks).toEqual([]);
    // no massif remains: the max collapses to the faint value-noise ceiling,
    // far below any real peak's elevation
    expect(none.heightfield.max).toBeLessThan(0.5);
    expect(none.heightfield.max).toBeLessThan(both.heightfield.max);
  });
});

describe('computeTowns', () => {
  const dist = (/** @type {{x:number,y:number}} */ a, /** @type {{x:number,y:number}} */ b) =>
    Math.hypot(a.x - b.x, a.y - b.y);
  const centroidOf = (/** @type {{x:number,y:number}[]} */ pts) => ({
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  });

  it('places one town per writing work, deterministically', () => {
    const field = computeField(indexer, empty, 42);
    const towns = computeTowns(indexer, empty, field);
    expect(towns.map((t) => t.id)).toEqual(['three-hours', 'the-same-lever']);
    expect(computeTowns(indexer, empty, field)).toEqual(towns);
    towns.forEach((t) => {
      expect(Number.isFinite(t.seat.x) && Number.isFinite(t.seat.y)).toBe(true);
      expect(t.blocks.length).toBeGreaterThan(0);
      expect(t.extent).toBeGreaterThan(0);
    });
  });

  it('sizes the town from its settlement weight', () => {
    const field = computeField(indexer, empty, 42);
    const towns = computeTowns(indexer, empty, field);
    const threeHours = towns.find((t) => t.id === 'three-hours');
    const sameLever = towns.find((t) => t.id === 'the-same-lever');
    // three-hours documents ho-system@3 → ln(1+3) ≈ 1.386 → village (≥0.7, <1.5)
    expect(threeHours?.level).toBe(1);
    // the-same-lever documents nothing → weight 0 → hamlet
    expect(sameLever?.level).toBe(0);
  });

  it('seats a documented town toward its peak, off the centroid', () => {
    const field = computeField(indexer, empty, 42);
    const hoPos = field.peaks.find((p) => p.id === 'ho-system');
    const threeHours = computeTowns(indexer, empty, field).find((t) => t.id === 'three-hours');
    if (!hoPos || !threeHours) throw new Error('fixture missing ho-system peak or three-hours town');
    const centroid = centroidOf(field.peaks.map((p) => ({ x: p.x, y: p.y })));
    // anchored to ho-system → seat is pulled off the centroid toward the peak's foot
    expect(dist(threeHours.seat, hoPos)).toBeLessThan(dist(centroid, hoPos));
  });

  it('flags filter recession without moving the seat', () => {
    const field = computeField(indexer, empty, 42);
    const open = computeTowns(indexer, empty, field);
    const filtered = computeTowns(indexer, { ...empty, themes: ['craft'] }, field);
    const t = (/** @type {any[]} */ ts, /** @type {string} */ id) => ts.find((x) => x.id === id);
    // three-hours is craft → matches; the-same-lever is agency → recedes
    expect(t(filtered, 'three-hours').match).toBe(true);
    expect(t(filtered, 'the-same-lever').match).toBe(false);
    // seats are filter-independent (positions are seed-only)
    expect(t(filtered, 'three-hours').seat).toEqual(t(open, 'three-hours').seat);
  });
});

describe('edge assembly — computeRoadEdges / computeTrailEdges (ho-08)', () => {
  /**
   * Two peaks and two towns. The towns are companions of each other (declared
   * once, on three-hours — symmetric edges answer from both endpoints), and
   * three-hours is ALSO a companion of the peak kanyo (a town↔peak companion
   * is not a road). Each town documents one peak.
   * @type {any}
   */
  const edgeData = {
    doors: [
      { id: 'methodology', number: 1, name: 'Methodology', intro: '' },
      { id: 'writing', number: 4, name: 'Writing', intro: '' },
    ],
    theme_vocabulary: {},
    works: [
      {
        id: 'ho-system',
        door: 'methodology', status_bucket: 'production-published',
        importance: 9,
        themes: ['craft'],
        media: ['methodology'],
        status: 'shipped',
        sort_order_within_door: 10,
        relationships: [],
      },
      {
        id: 'kanyo',
        door: 'production-systems', status_bucket: 'production-published',
        importance: 8,
        themes: ['agency'],
        media: ['software'],
        status: 'shipped',
        sort_order_within_door: 20,
        relationships: [],
      },
      {
        id: 'three-hours',
        name: 'Three Hours',
        door: 'writing', status_bucket: 'production-published',
        importance: 6,
        themes: ['craft'],
        media: ['writing'],
        status: 'published',
        sort_order_within_door: 10,
        relationships: [
          { target: 'ho-system', type: 'documents', strength: 3 },
          { target: 'the-same-lever', type: 'companion_to' },
          { target: 'kanyo', type: 'companion_to' },
        ],
      },
      {
        id: 'the-same-lever',
        name: 'The Same Lever',
        door: 'writing', status_bucket: 'production-published',
        importance: 6,
        themes: ['agency'],
        media: ['writing'],
        status: 'published',
        sort_order_within_door: 20,
        relationships: [{ target: 'kanyo', type: 'documents', strength: 2 }],
      },
    ],
  };
  const idx = createIndexer(edgeData);
  const field = computeField(idx, empty, 42);
  const towns = computeTowns(idx, empty, field);
  const seatOf = (/** @type {string} */ id) => towns.find((t) => t.id === id)?.seat;

  it('builds one road per companion pair, deduplicated by sorted id pair', () => {
    const roads = computeRoadEdges(idx, towns);
    // The symmetric edge answers from BOTH towns' outgoing sets — one road results.
    expect(roads).toHaveLength(1);
    expect(roads[0].id).toBe('the-same-lever|three-hours');
    expect(roads[0].strength).toBe(2);
  });

  it('road endpoints are the two towns’ seats', () => {
    const [road] = computeRoadEdges(idx, towns);
    expect(road.from).toEqual(seatOf('three-hours'));
    expect(road.to).toEqual(seatOf('the-same-lever'));
  });

  it('skips companion edges whose far endpoint is a peak, not a settlement', () => {
    const roads = computeRoadEdges(idx, towns);
    expect(roads.some((r) => r.id.includes('kanyo'))).toBe(false);
  });

  it('returns no roads for no towns', () => {
    expect(computeRoadEdges(idx, [])).toEqual([]);
  });

  it('builds one trail per documents edge, town seat → peak position', () => {
    const trails = computeTrailEdges(idx, towns, field.peaks);
    expect(trails.map((t) => t.id)).toEqual(['three-hours→ho-system', 'the-same-lever→kanyo']);
    const ho = field.peaks.find((p) => p.id === 'ho-system');
    expect(trails[0].from).toEqual(seatOf('three-hours'));
    expect(trails[0].to).toEqual({ x: ho?.x, y: ho?.y });
  });

  it('skips documents edges to peaks absent from the field (mid-emergence)', () => {
    // Only ho-system has risen — the-same-lever's trail to kanyo has no endpoint yet.
    const risen = field.peaks.filter((p) => p.id === 'ho-system');
    const trails = computeTrailEdges(idx, towns, risen);
    expect(trails.map((t) => t.id)).toEqual(['three-hours→ho-system']);
  });

  it('returns no trails for no towns', () => {
    expect(computeTrailEdges(idx, [], field.peaks)).toEqual([]);
  });

  describe('hiking trails — validates edges between peaks', () => {
    /** Two peaks validating each other (declared both ways), one town bystander. @type {any} */
    const hikeData = {
      doors: [{ id: 'methodology', number: 1, name: 'Methodology', intro: '' }],
      theme_vocabulary: {},
      works: [
        {
          id: 'kanyo',
          door: 'methodology', status_bucket: 'production-published',
          importance: 8,
          themes: [],
          media: ['software'],
          status: 'shipped',
          sort_order_within_door: 10,
          relationships: [{ target: 'ho-system', type: 'validates' }],
        },
        {
          id: 'ho-system',
          door: 'methodology', status_bucket: 'production-published',
          importance: 9,
          themes: [],
          media: ['methodology'],
          status: 'shipped',
          sort_order_within_door: 20,
          relationships: [{ target: 'kanyo', type: 'validates' }],
        },
      ],
    };
    const hikeIdx = createIndexer(hikeData);
    const hikeField = computeField(hikeIdx, empty, 42);

    it('builds one hiking trail per validated peak pair, deduplicated by sorted id pair', () => {
      const trails = computeTrailEdges(hikeIdx, [], hikeField.peaks);
      expect(trails).toHaveLength(1); // declared both ways → one trail
      expect(trails[0].id).toBe('ho-system|kanyo');
    });

    it('carries both foot radii, scaled from each peak’s importance', () => {
      const [trail] = computeTrailEdges(hikeIdx, [], hikeField.peaks);
      // footFrac 0.75 × (radiusBase 12 + importance × radiusScale 8)
      const kanyoFoot = (12 + 8 * 8) * 0.75;
      const hoFoot = (12 + 9 * 8) * 0.75;
      // Edge is declared kanyo → ho-system first: start at kanyo, foot at ho-system.
      expect(trail.startRadius).toBeCloseTo(kanyoFoot, 6);
      expect(trail.footRadius).toBeCloseTo(hoFoot, 6);
    });

    it('endpoints are the two peak positions', () => {
      const [trail] = computeTrailEdges(hikeIdx, [], hikeField.peaks);
      const kanyo = hikeField.peaks.find((p) => p.id === 'kanyo');
      const ho = hikeField.peaks.find((p) => p.id === 'ho-system');
      expect(trail.from).toEqual({ x: kanyo?.x, y: kanyo?.y });
      expect(trail.to).toEqual({ x: ho?.x, y: ho?.y });
    });

    it('skips a hiking trail whose far peak has not risen (mid-emergence)', () => {
      const risen = hikeField.peaks.filter((p) => p.id === 'kanyo');
      expect(computeTrailEdges(hikeIdx, [], risen)).toEqual([]);
    });
  });
});

describe('createCartographer', () => {
  /** @param {number | null} urlSeed */
  const gateWith = (urlSeed, state = empty) => ({
    currentState: () => state,
    currentSeed: () => urlSeed,
  });

  it('uses the URL seed when present and ignores reseed (pinned)', () => {
    const carto = createCartographer(indexer, gateWith(555), { randomSeed: () => 1 });
    expect(carto.activeSeed()).toBe(555);
    carto.reseed();
    expect(carto.activeSeed()).toBe(555);
    expect(carto.field().seed).toBe(555);
  });

  it('rolls an ephemeral seed when the URL carries none, and reseed changes it', () => {
    let next = 100;
    const carto = createCartographer(indexer, gateWith(null), { randomSeed: () => next++ });
    expect(carto.activeSeed()).toBe(100);
    expect(carto.reseed()).toBe(101);
    expect(carto.activeSeed()).toBe(101);
  });

  it('falls back to a real random seed when none is injected', () => {
    const carto = createCartographer(indexer, gateWith(null));
    expect(Number.isInteger(carto.activeSeed())).toBe(true);
  });
});

describe('reserves — content keeps out of the furniture (ho-08)', () => {
  it('no peak seats inside the reserve; the terrain beneath is NOT flattened', () => {
    const reserve = { x: 700, y: 16, w: 220, h: 140 };
    const withR = computeField(indexer, empty, 12345, { reserves: [reserve] });
    for (const p of withR.peaks) {
      const inside =
        p.x >= reserve.x - 30 &&
        p.x <= reserve.x + reserve.w + 30 &&
        p.y >= reserve.y - 30 &&
        p.y <= reserve.y + reserve.h + 30;
      expect(inside).toBe(false);
    }
    // The field under the footprint generates freely (noise, skirts) — the
    // reserve must not have zeroed it (this superseded the earlier
    // deny-elevation approach: furniture claims no terrain, only content).
    const hf = withR.heightfield;
    let maxUnder = -Infinity;
    for (let y = reserve.y; y < reserve.y + reserve.h; y += hf.cell) {
      for (let x = reserve.x; x < reserve.x + reserve.w; x += hf.cell) {
        const v = hf.field[Math.round(y / hf.cell) * hf.cols + Math.round(x / hf.cell)];
        if (v > maxUnder) maxUnder = v;
      }
    }
    expect(maxUnder).toBeGreaterThan(0); // terrain lives under the furniture
  });

  it('a town seat inside the reserve nudges out through the nearest edge', () => {
    // Same field both times (positions fixed): find where a town seats with
    // no reserve, drop the reserve exactly on that seat, and re-place.
    const field = computeField(indexer, empty, 42);
    const t0 = computeTowns(indexer, empty, field)[0];
    const reserve = { x: t0.seat.x - 40, y: t0.seat.y - 30, w: 80, h: 60 };
    const t1 = computeTowns(indexer, empty, field, { reserves: [reserve] }).find(
      (t) => t.id === t0.id,
    );
    const pad = 24;
    const inside =
      t1 != null &&
      t1.seat.x > reserve.x - pad + 0.001 &&
      t1.seat.x < reserve.x + reserve.w + pad - 0.001 &&
      t1.seat.y > reserve.y - pad + 0.001 &&
      t1.seat.y < reserve.y + reserve.h + pad - 0.001;
    expect(inside).toBe(false);
    expect(t1?.seat).not.toEqual(t0.seat); // the nudge actually moved it
  });
});

describe('computeTowns — the capital and the towns (ho-08.2)', () => {
  const SUBSTACK = 'Substack — Constructive Interference';
  /** @param {string} id @param {number} importance @returns {any} */
  const peak = (id, importance) => ({ id, name: id, door: 'tools', status_bucket: 'production-published', importance, themes: [], media: ['software'], status: 'shipped', sort_order_within_door: 1, relationships: [] });
  /** @param {string} id @param {string | null} outlet @param {any[]} [relationships] @returns {any} */
  const essay = (id, outlet, relationships = []) => ({ id, name: id, door: 'writing', status_bucket: 'production-published', importance: 3, themes: [], media: ['writing'], status: 'published', publication_date: '2026-01-01', sort_order_within_door: 1, outlet, relationships });
  const doc = (/** @type {string} */ target, strength = 3) => ({ target, type: 'documents', strength });
  /** @param {any[]} writings @returns {any} */
  const catalog = (writings) => ({
    doors: [],
    theme_vocabulary: {},
    works: [peak('ho-system', 9), peak('kanyo', 8), peak('destructive-interference', 7), peak('glassroom', 6), ...writings],
  });
  const base = [
    essay(CAPITAL, SUBSTACK),
    essay('medium-outlet', null),
    essay('resident-a', SUBSTACK),
    essay('resident-b', SUBSTACK),
    essay('city-essay', SUBSTACK, [doc('kanyo'), doc('ho-system')]),
    essay('village-essay', SUBSTACK, [doc('glassroom', 2)]),
    essay('arguer', SUBSTACK, [{ target: 'ho-system', type: 'argues_for' }]),
    essay('stray', 'LinkedIn'),
    essay('medium-essay', 'Medium', [doc('glassroom', 1)]),
    essay('medium-essay-2', 'Medium', [doc('kanyo', 1)]),
  ];
  const idx = createIndexer(catalog(base));
  const field = computeField(idx, empty, 42);
  const towns = computeTowns(idx, empty, field);
  const town = (/** @type {string} */ id, list = towns) => /** @type {import('../src/cartographer.js').CartographyTown} */ (list.find((t) => t.id === id));
  const dist = (/** @type {{x:number,y:number}} */ a, /** @type {{x:number,y:number}} */ b) => Math.hypot(a.x - b.x, a.y - b.y);

  it('returns one town per writing, in catalog order', () => {
    expect(towns.map((t) => t.id)).toEqual(base.map((w) => w.id));
  });

  it('a venue is sized by what it publishes: five essays make the capital a city, two make Medium a village', () => {
    expect(town(CAPITAL).weight).toBeCloseTo(Math.log(6));
    expect(town(CAPITAL).level).toBe(3);
    expect(town('medium-outlet').weight).toBeCloseTo(Math.log(3));
    expect(town('medium-outlet').level).toBe(1);
  });

  it('a venue counts what it has published, whatever the map draws: placement off still counts, a placed draft does not (ho-08.55 review F9)', () => {
    const hidden = { ...essay('hidden-published', SUBSTACK), plot: false };
    const draft = { ...essay('placed-draft', SUBSTACK), status: 'in-development', publication_date: null, status_bucket: 'in-development', plot: true };
    const ix = createIndexer(catalog([...base, hidden, draft]));
    const f = computeField(ix, empty, 42);
    const capital = town(CAPITAL, computeTowns(ix, empty, f));
    expect(capital.weight).toBeCloseTo(Math.log(7)); // the five, and the hidden published essay
    expect(isPublished(/** @type {any} */ (hidden))).toBe(true);
    expect(isPublished(/** @type {any} */ (draft))).toBe(false);
    expect(isPublished(/** @type {any} */ ({ ...essay('undated', SUBSTACK), publication_date: null }))).toBe(false);
  });

  it('a draft placed on the map is a town of its own: not a resident, not drawn open, no landmark; a producer-published essay is a resident (ho-08.55 review F9)', () => {
    const draft = (/** @type {string} */ id, /** @type {any[]} */ rel = []) =>
      ({ ...essay(id, SUBSTACK, rel), status: 'in-development', publication_date: null, status_bucket: 'in-development', plot: true });
    const promoted = { ...essay('promoted', SUBSTACK), status: 'in-development', source_status: 'published', publication_date: '2026-12-13' };
    const ix = createIndexer(catalog([...base, draft('placed-draft'), draft('draft-city', [doc('kanyo'), doc('ho-system'), doc('glassroom')]), promoted]));
    const f = computeField(ix, empty, 42);
    const list = computeTowns(ix, empty, f);
    // The draft with nothing it writes about stands beside the capital, as a town of its own, solid.
    expect(town('placed-draft', list).town).toBe('placed-draft');
    expect(town('placed-draft', list).blocks.some((b) => b.open)).toBe(false);
    // The draft that documents peaks is a city out by them, drawn solid, and earns the capital no landmark.
    expect(town('draft-city', list).level).toBe(3);
    expect(town('draft-city', list).open).toBe(false);
    expect(town('draft-city', list).blocks.some((b) => b.open)).toBe(false);
    expect(town(CAPITAL, list).blocks.filter((b) => b.terra && b.open)).toHaveLength(1); // city-essay's alone
    // Published by its producer, though its local status lags: a resident.
    expect(isPublished(/** @type {any} */ (promoted))).toBe(true);
    expect(town('promoted', list).town).toBe(CAPITAL);
    expect(town(CAPITAL, list).weight).toBeCloseTo(Math.log(7)); // the five, and the promoted essay
  });

  it('essays with a venue and nothing they write about live in the capital, as its boroughs, solid', () => {
    for (const id of ['resident-a', 'resident-b']) {
      expect(town(id).town).toBe(CAPITAL);
      expect(town(id).open).toBe(false);
      expect(town(id).blocks.length).toBeGreaterThan(0);
      expect(town(id).blocks.some((b) => b.open)).toBe(false);
    }
    expect(town(CAPITAL).town).toBe(CAPITAL);
    // each borough has a seat of its own, on one of its buildings
    expect(dist(town('resident-a').seat, town('resident-b').seat)).toBeGreaterThan(1);
    expect(dist(town('resident-a').seat, town(CAPITAL).seat)).toBeGreaterThan(1);
    expect(town('resident-a').blocks.some((b) => b.x === 0 && b.y === 0)).toBe(true);
  });

  it('Medium and a venue-less, anchor-less essay seat beside the capital, apart from it and from each other', () => {
    for (const id of ['medium-outlet', 'stray']) {
      expect(town(id).town).toBe(id); // a town of its own — not in the capital, not on a neighbour
      expect(dist(town(id).seat, town(CAPITAL).seat)).toBeGreaterThan(69);
      expect(dist(town(id).seat, town(CAPITAL).seat)).toBeLessThan(200);
    }
    expect(dist(town('medium-outlet').seat, town('stray').seat)).toBeGreaterThanOrEqual(45);
    expect(town('stray').level).toBe(0);
  });

  it('a collected essay — published by a venue, seated outside it — draws open', () => {
    for (const id of ['city-essay', 'village-essay', 'medium-essay', 'medium-essay-2']) {
      expect(town(id).open).toBe(true);
      expect(town(id).blocks.every((b) => b.open)).toBe(true);
    }
    expect(town('stray').open).toBe(false);
  });

  it('the capital carries its own solid landmark and one open landmark per city it publishes', () => {
    expect(town('city-essay').level).toBe(3);
    const marks = town(CAPITAL).blocks.filter((b) => b.terra);
    expect(marks.filter((b) => !b.open)).toHaveLength(1);
    expect(marks.filter((b) => b.open)).toHaveLength(1);
  });

  it('with the gap and the spacing at zero nothing merges or moves: the residents stand on the capital’s own spot', () => {
    const apart = computeTowns(idx, empty, field, { boroughGap: 0, townSpacing: 0 });
    expect(town('resident-a', apart).town).toBe('resident-a');
    expect(town('resident-a', apart).seat).toEqual(town(CAPITAL, apart).seat);
  });

  it('settlement seats are at least the gap apart; every seat is distinct', () => {
    const leads = towns.filter((t) => t.id === t.town);
    for (let i = 0; i < leads.length; i++) {
      for (let j = i + 1; j < leads.length; j++) expect(dist(leads[i].seat, leads[j].seat)).toBeGreaterThanOrEqual(30);
    }
    for (let i = 0; i < towns.length; i++) {
      for (let j = i + 1; j < towns.length; j++) expect(dist(towns[i].seat, towns[j].seat)).toBeGreaterThan(1);
    }
  });

  it('no town runs into another: settlements stand clear by the sum of their sizes', () => {
    const crowded = computeTowns(idx, empty, field, { townSpacing: 0 });
    const spaced = computeTowns(idx, empty, field, { townSpacing: 1.5 });
    const closest = (/** @type {typeof towns} */ list) => {
      const leads = list.filter((t) => t.id === t.town);
      let min = Infinity;
      for (let i = 0; i < leads.length; i++) for (let j = i + 1; j < leads.length; j++) min = Math.min(min, dist(leads[i].seat, leads[j].seat));
      return min;
    };
    expect(closest(spaced)).toBeGreaterThan(closest(crowded));
    // the capital is never the one that moves
    expect(town(CAPITAL, spaced).seat).toEqual(town(CAPITAL, crowded).seat);
  });

  it('a heavier writing holds more of a merged town; with the dial at zero shares are by nearness alone', () => {
    const equal = computeTowns(idx, empty, field, { boroughWeight: 0 });
    const weighted = computeTowns(idx, empty, field, { boroughWeight: 2 });
    expect(town(CAPITAL, weighted).blocks.length).toBeGreaterThan(town(CAPITAL, equal).blocks.length);
    expect(town('resident-a', weighted).blocks.length).toBeGreaterThanOrEqual(1);
  });

  it('two essays that would sit on one spot become boroughs of one town, led by the heavier', () => {
    const twins = createIndexer(catalog([essay('twin-a', null, [doc('kanyo', 3)]), essay('twin-b', null, [doc('kanyo', 3), doc('kanyo', 3)])]));
    const f = computeField(twins, empty, 42);
    const t = computeTowns(twins, empty, f);
    expect(t.map((x) => x.town)).toEqual(['twin-b', 'twin-b']);
    expect(dist(t[0].seat, t[1].seat)).toBeGreaterThan(1);
    // sized by what the two document together: strengths 3 + 6 → ln 10 → a city
    expect(t[1].blocks.length + t[0].blocks.length).toBeGreaterThan(10);
    expect(t[0].level).toBe(1); // each borough keeps its own band for its label (ln 4 → a village)
  });

  it('a town that documents towns is anchored on their seats', () => {
    const about = createIndexer(catalog([...base, essay('about-towns', null, [doc('city-essay'), doc('village-essay')])]));
    const t = computeTowns(about, empty, computeField(about, empty, 42));
    const a = town('city-essay', t).seat;
    const b = town('village-essay', t).seat;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    expect(dist(town('about-towns', t).seat, mid)).toBeLessThan(dist(a, b) / 2 + 60);
    expect(dist(town('about-towns', t).seat, town(CAPITAL, t).seat)).toBeGreaterThan(1);
  });

  it('towns that document each other in a ring are still seated', () => {
    const ring = createIndexer(catalog([essay('ring-a', null, [doc('ring-b')]), essay('ring-b', null, [doc('ring-a'), doc('kanyo')])]));
    const t = computeTowns(ring, empty, computeField(ring, empty, 42));
    expect(t).toHaveLength(2);
    t.forEach((x) => expect(Number.isFinite(x.seat.x) && Number.isFinite(x.seat.y)).toBe(true));
  });

  it('an essay lives at its venue even when the venue is seated late', () => {
    // Medium documents a peak here, so it is an anchored town; its essay waits for it.
    const late = createIndexer(catalog([essay(CAPITAL, SUBSTACK), essay('medium-outlet', null, [doc('glassroom')]), essay('lodger', 'Medium')]));
    const t = computeTowns(late, empty, computeField(late, empty, 42));
    expect(town('lodger', t).town).toBe('medium-outlet');
    expect(town('lodger', t).open).toBe(false);
  });

  describe('on the water', () => {
    // A hand-made lake and river on the real field: a round lake 60 px east of
    // the anchor summit, and a river running south from ho-system.
    const hf = field.heightfield;
    const anchor = /** @type {{x:number,y:number}} */ (field.peaks.find((p) => p.id === 'destructive-interference'));
    const centre = { x: anchor.x + 60, y: anchor.y };
    const mask = new Uint8Array(hf.cols * hf.rows);
    for (let j = 0; j < hf.rows; j++) {
      for (let i = 0; i < hf.cols; i++) if (dist({ x: i * hf.cell, y: j * hf.cell }, centre) <= 24) mask[j * hf.cols + i] = 1;
    }
    /** @type {any} */
    const lake = { kind: 'lake', x: centre.x, y: centre.y, level: 0, mask, cells: 1, outline: [{}] };
    const spring = /** @type {{x:number,y:number}} */ (field.peaks.find((p) => p.id === 'ho-system'));
    const pts = Array.from({ length: 21 }, (_, k) => ({ x: spring.x, y: spring.y + k * 4 }));
    /** @type {any} */
    const river = { kind: 'river', id: 'arguer', peakId: 'ho-system', cells: [], pts, mouth: 'sea' };
    const wet = { ...field, water: { bodies: [lake], rivers: [river], site: centre, outletCut: 0 } };
    // The ho-08.2 rules alone: this river runs off a summit, and the summit rule (ho-08.45) would move its town.
    const t = computeTowns(idx, empty, wet, { summitClear: 0, townCeiling: 1 });

    it('the capital stands on the lake shore, on the side of the anchor summit', () => {
      const seat = town(CAPITAL, t).seat;
      expect(isWet(wet.water, hf, seat.x, seat.y)).toBe(false);
      expect(dist(seat, centre)).toBeLessThan(24 + 10 + 2 * hf.cell);
      expect(dist(seat, anchor)).toBeLessThan(dist(centre, anchor));
    });

    it('an arguing essay sits on the bank, half-way down its river', () => {
      const seat = town('arguer', t).seat;
      expect(Math.abs(seat.y - (spring.y + 40))).toBeLessThan(1);
      expect(Math.abs(Math.abs(seat.x - spring.x) - 9)).toBeLessThan(1);
    });

    it('off the summit (ho-08.45), it slides down its bank and no farther than the dial: lower, still on the river', () => {
      const off = computeTowns(idx, empty, wet);
      const seat = town('arguer', off).seat;
      expect(Math.abs(Math.abs(seat.x - spring.x) - 9)).toBeLessThan(1); // still on its bank
      expect(seat.y).toBeGreaterThan(spring.y + 40 - 1e-9); // down the river, never up it
      expect(dist(seat, town('arguer', t).seat)).toBeLessThanOrEqual(TOWN_DEFAULTS.summitShift + 1e-9);
    });

    it('no building stands in the water', () => {
      for (const x of t) {
        for (const b of x.blocks) {
          if (!b.terra) expect(isWet(wet.water, hf, x.seat.x + b.x, x.seat.y + b.y), `${x.id}`).toBe(false);
        }
      }
    });

    // Review F2: the ruling is about buildings as they are drawn — a turned
    // rectangle with area — and about every building, the landmarks among
    // them. One point at a building's centre proves neither.
    /** @param {{ water: import('../src/hydrology.js').Water }} f @param {ReturnType<typeof computeTowns>} towns @param {number} scale */
    const footprintsInWater = (f, towns, scale) => {
      const lines = f.water.rivers.map((r) => smoothRiver(r.pts));
      /** @type {string[]} */
      const found = [];
      for (const x of towns) {
        x.blocks.forEach((b, k) => {
          const at = { ...b, x: x.seat.x + b.x, y: x.seat.y + b.y };
          if (footprintPoints(at, scale, 1).some((p) => nearStandingWater(f.water, hf, p.x, p.y))) found.push(`${x.id} #${k} in standing water`);
          if (lines.some((line) => footprintGap(at, scale, line) < 0.8)) found.push(`${x.id} #${k} on a river`);
        });
      }
      return found;
    };

    it('no building\'s drawn footprint lies in a lake or across a river — landmarks included', () => {
      expect(footprintsInWater(wet, t, 1)).toEqual([]);
      // At the page's smaller building size too, passed in as an option.
      const small = computeTowns(idx, empty, wet, { townBlockScale: 0.64, summitClear: 0, townCeiling: 1 });
      expect(footprintsInWater(wet, small, 0.64)).toEqual([]);
      // A smaller building clears water a full-size one would touch, so no fewer stand.
      const count = (/** @type {typeof t} */ towns) => towns.reduce((n, x) => n + x.blocks.length, 0);
      expect(count(small)).toBeGreaterThanOrEqual(count(t));
    });

    it('a landmark that would stand in water is moved to dry ground, not dropped', () => {
      // A pond laid exactly over the capital's landmark.
      const capital = town(CAPITAL, t);
      const mark = /** @type {import('../src/settlements.js').Block} */ (capital.blocks.find((b) => b.terra && !b.open));
      const spot = { x: capital.seat.x + mark.x, y: capital.seat.y + mark.y };
      const pondMask = new Uint8Array(hf.cols * hf.rows);
      pondMask[Math.round(spot.y / hf.cell) * hf.cols + Math.round(spot.x / hf.cell)] = 1;
      /** @type {any} — a hand-made body, like the lake above */
      const pond = { kind: 'pond', x: spot.x, y: spot.y, level: 0, mask: pondMask, cells: 1, outline: [{}] };
      const ponded = { ...wet, water: { ...wet.water, bodies: [lake, pond] } };
      const towns = computeTowns(idx, empty, ponded);
      const after = town(CAPITAL, towns);
      expect(after.seat).toEqual(capital.seat); // the seat stands beside the pond's one cell, not in it
      const marks = after.blocks.filter((b) => b.terra && !b.open);
      expect(marks).toHaveLength(1);
      expect(dist({ x: after.seat.x + marks[0].x, y: after.seat.y + marks[0].y }, spot)).toBeGreaterThan(hf.cell);
      expect(footprintsInWater(ponded, towns, 1)).toEqual([]);
      // No house is left standing under the landmark where it landed.
      expect(after.blocks.filter((b) => !b.terra).some((b) => blocksOverlap(b, marks[0]))).toBe(false);
    });

    it('a settlement whose every building would stand in water keeps one, on dry ground', () => {
      // Water everywhere within 30 px of the river town's seat, except the seat's own cell.
      const seat = town('arguer', t).seat;
      const moat = new Uint8Array(hf.cols * hf.rows);
      const own = Math.round(seat.y / hf.cell) * hf.cols + Math.round(seat.x / hf.cell);
      for (let j = 0; j < hf.rows; j++) {
        for (let i = 0; i < hf.cols; i++) if (j * hf.cols + i !== own && dist({ x: i * hf.cell, y: j * hf.cell }, seat) <= 30) moat[j * hf.cols + i] = 1;
      }
      const moated = { ...field, water: { bodies: [{ ...lake, mask: moat }], rivers: [river], site: null, outletCut: 0 } };
      const towns = computeTowns(idx, empty, moated);
      const arguer = town('arguer', towns);
      expect(arguer.blocks.length).toBeGreaterThan(0);
      expect(footprintsInWater(moated, towns, 1)).toEqual([]);
    });

    // Review F3 — the river wins. Town spacing used to move a river town
    // with no thought for its river; it now keeps its bank and slides along.
    /** Distance from a point to the river as drawn. @param {{x:number,y:number}} p */
    const offRiver = (p) => footprintGap({ x: p.x, y: p.y, w: 0, h: 0, a: 0 }, 1, smoothRiver(pts));

    it('a river town is marked, and stands on the bank of the river as drawn', () => {
      expect(town('arguer', t).riverTown).toBe(true);
      expect(town(CAPITAL, t).riverTown).toBe(false);
      expect(offRiver(town('arguer', t).seat)).toBeCloseTo(9, 5);
    });

    it('however hard its neighbours crowd it, a river town ends on its bank', () => {
      for (const townSpacing of [1.85, 4, 8]) {
        const crowded = computeTowns(idx, empty, wet, { townSpacing, townShift: 200 });
        const arguer = town('arguer', crowded);
        expect(arguer.town).toBe('arguer'); // it leads its own settlement
        expect(offRiver(arguer.seat), `spacing ${townSpacing}`).toBeLessThanOrEqual(9 + 1e-6);
      }
      // With spacing that wide something really was pushed: the towns do not stand where they did.
      const wide = computeTowns(idx, empty, wet, { townSpacing: 8, townShift: 200 });
      expect(wide.some((x) => dist(x.seat, town(x.id, t).seat) > 20)).toBe(true);
    });

    it('a river with no buildable bank anywhere: the town stands on the nearest dry ground and is no river town', () => {
      const flood = new Uint8Array(hf.cols * hf.rows);
      for (let j = 0; j < hf.rows; j++) {
        for (let i = 0; i < hf.cols; i++) {
          const p = { x: i * hf.cell, y: j * hf.cell };
          if (Math.abs(p.x - spring.x) <= 16 && p.y >= spring.y - 16 && p.y <= spring.y + 96) flood[j * hf.cols + i] = 1;
        }
      }
      const drowned = { ...field, water: { bodies: [{ ...lake, mask: flood }], rivers: [river], site: null, outletCut: 0 } };
      const arguer = town('arguer', computeTowns(idx, empty, drowned));
      expect(arguer.riverTown).toBe(false);
      expect(isWet(drowned.water, hf, arguer.seat.x, arguer.seat.y)).toBe(false);
    });

    it('where the site is known but no lake formed, the capital seats at the site', () => {
      const bare = { ...field, water: { bodies: [], rivers: [], site: centre, outletCut: 0 } };
      expect(town(CAPITAL, computeTowns(idx, empty, bare)).seat).toEqual(centre);
    });

    it('a river town whose banks are both under water sits on the nearest dry ground', () => {
      const flood = new Uint8Array(hf.cols * hf.rows);
      for (let j = 0; j < hf.rows; j++) {
        for (let i = 0; i < hf.cols; i++) if (dist({ x: i * hf.cell, y: j * hf.cell }, { x: spring.x, y: spring.y + 40 }) <= 20) flood[j * hf.cols + i] = 1;
      }
      const drowned = { ...field, water: { bodies: [{ ...lake, mask: flood }], rivers: [river], site: null, outletCut: 0 } };
      const seat = town('arguer', computeTowns(idx, empty, drowned)).seat;
      expect(isWet(drowned.water, hf, seat.x, seat.y)).toBe(false);
      expect(sampleField(hf, seat.x, seat.y)).toBeGreaterThan(0);
      // It gave up its place half-way down, not its bank (review F3).
      expect(offRiver(seat)).toBeLessThanOrEqual(9 + 1e-6);
    });
  });
});
