import { describe, it, expect } from 'vitest';
import { createIndexer } from '../src/indexer.js';
import {
  buildEmergenceTimeline,
  emergencePlan,
  scaleFn,
  finalStep,
  CORPUS_FLOOR,
} from '../src/emergence.js';
import { computeField } from '../src/cartographer.js';

/**
 * A fixture catalog exercising every shape of the timeline: the archived floor,
 * same-day rises, a renamed work that rises early and pulses late at an ordinal
 * slot between other rises, and two writing towns (one pair same-day). Only the
 * fields emergence + the Indexer read are populated.
 * @type {any}
 */
const data = {
  doors: [],
  theme_vocabulary: {},
  works: [
    // floor — archived, never rises
    { id: 'old', door: 'archived', status_bucket: 'production-published', status: 'archived', importance: 2, conceived: '2022-11-04', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    // peaks
    { id: 'genesis', door: 'methodology', status_bucket: 'production-published', status: 'shipped', importance: 10, conceived: '2025-04-01', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    // a renamed work — conceived early, named later (the pulse)
    { id: 'renamed-a', door: 'infrastructure', status_bucket: 'production-published', status: 'shipped', importance: 3, conceived: '2025-08-01', named: '2026-03-21', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    { id: 'renamed-b', door: 'infrastructure', status_bucket: 'production-published', status: 'shipped', importance: 3, conceived: '2025-08-01', named: '2026-03-21', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    // same-day rises
    { id: 'twin-1', door: 'methodology', status_bucket: 'production-published', status: 'shipped', importance: 9, conceived: '2025-12-12', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    { id: 'twin-2', door: 'production-systems', status_bucket: 'production-published', status: 'shipped', importance: 8, conceived: '2025-12-12', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    // a rise that brackets the pulse date on the high side
    { id: 'mid', door: 'methodology', status_bucket: 'production-published', status: 'shipped', importance: 6, conceived: '2026-03-15', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    { id: 'late', door: 'methodology', status_bucket: 'production-published', status: 'shipped', importance: 6, conceived: '2026-04-09', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    // writing towns — one pair same-day
    { id: 'town-early', name: 'Early', door: 'writing', status_bucket: 'production-published', status: 'published', importance: 5, conceived: '2026-03-03', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    { id: 'town-x', name: 'X', door: 'writing', status_bucket: 'production-published', status: 'published', importance: 5, conceived: '2026-04-15', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
    { id: 'town-y', name: 'Y', door: 'writing', status_bucket: 'production-published', status: 'published', importance: 5, conceived: '2026-04-15', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
  ],
};

const indexer = createIndexer(data);

describe('buildEmergenceTimeline — floor and corpus constant', () => {
  it('puts the archived work in the floor, never in a beat', () => {
    const t = buildEmergenceTimeline(indexer);
    expect(t.floorIds).toEqual(['old']);
    const allIds = [...t.world, ...t.writing].flatMap((b) => b.ids);
    expect(allIds).not.toContain('old');
  });

  it('carries the injected 2025-11-11 corpus floor, not read from data', () => {
    const t = buildEmergenceTimeline(indexer);
    expect(t.corpusFloor).toEqual(CORPUS_FLOOR);
    expect(t.corpusFloor.date).toBe('2025-11-11');
  });
});

describe('buildEmergenceTimeline — world partition (rise + pulse)', () => {
  const t = buildEmergenceTimeline(indexer);

  it('orders rises by conceived date', () => {
    const rises = t.world.filter((b) => b.kind === 'rise');
    expect(rises.map((b) => b.date)).toEqual([
      '2025-04-01',
      '2025-08-01',
      '2025-12-12',
      '2026-03-15',
      '2026-04-09',
    ]);
  });

  it('collapses same-day conceptions into one rise beat', () => {
    const twins = t.world.find((b) => b.date === '2025-12-12');
    expect(twins?.kind).toBe('rise');
    expect(twins?.ids).toEqual(['twin-1', 'twin-2']);
    const pair = t.world.find((b) => b.kind === 'rise' && b.date === '2025-08-01');
    expect(pair?.ids).toEqual(['renamed-a', 'renamed-b']);
  });

  it('merges the pulse into the world at its named-date ordinal slot', () => {
    // 2026-03-21 falls between mid (2026-03-15) and late (2026-04-09)
    const kinds = t.world.map((b) => `${b.kind}@${b.date}`);
    const pulseAt = kinds.indexOf('pulse@2026-03-21');
    const midAt = kinds.indexOf('rise@2026-03-15');
    const lateAt = kinds.indexOf('rise@2026-04-09');
    expect(midAt).toBeLessThan(pulseAt);
    expect(pulseAt).toBeLessThan(lateAt);
    const pulse = t.world[pulseAt];
    expect(pulse.ids).toEqual(['renamed-a', 'renamed-b']);
  });

  it('indexes world beats from 0, contiguously', () => {
    expect(t.world.map((b) => b.index)).toEqual(t.world.map((_, i) => i));
  });
});

describe('buildEmergenceTimeline — writing partition', () => {
  const t = buildEmergenceTimeline(indexer);

  it('is all arrive beats, after the world, in date order', () => {
    expect(t.writing.every((b) => b.kind === 'arrive')).toBe(true);
    expect(t.writing.map((b) => b.date)).toEqual(['2026-03-03', '2026-04-15']);
    expect(t.writing[0].index).toBe(t.world.length);
  });

  it('collapses a same-day town pair into one arrive beat', () => {
    const shared = t.writing.find((b) => b.date === '2026-04-15');
    expect(shared?.ids).toEqual(['town-x', 'town-y']);
  });
});

describe('emergencePlan — cumulative reveal and the held seam', () => {
  const t = buildEmergenceTimeline(indexer);
  const steps = emergencePlan(t);

  it('seeds the floor into peakScale from the very first step', () => {
    expect(steps[0].peakScale.has('old')).toBe(true);
  });

  it('accumulates risen peaks and leaves pulses non-additive', () => {
    const pulse = steps.find((s) => s.kind === 'pulse');
    const riseBefore = steps.find((s) => s.kind === 'rise' && s.date === '2026-03-15');
    // the pulsed peaks are already in scale from their 2025-08 rise
    expect(pulse?.peakScale.has('renamed-a')).toBe(true);
    // a pulse adds no new peak — same scale size as the rise just before it
    expect(pulse?.peakScale.size).toBe(riseBefore?.peakScale.size);
    expect(pulse?.ids).toEqual(['renamed-a', 'renamed-b']);
  });

  it('inserts exactly one hold step between world and writing', () => {
    const holds = steps.filter((s) => s.kind === 'hold');
    expect(holds.length).toBe(1);
    const holdAt = steps.findIndex((s) => s.kind === 'hold');
    const firstArrive = steps.findIndex((s) => s.kind === 'arrive');
    const lastWorld = steps.map((s) => s.kind).lastIndexOf('rise');
    expect(lastWorld).toBeLessThan(holdAt);
    expect(holdAt).toBeLessThan(firstArrive);
    // the held seam carries the full risen world and no town yet
    expect(steps[holdAt].towns.size).toBe(0);
    expect(steps[holdAt].ids).toEqual([]);
  });

  it('reveals towns cumulatively after the hold', () => {
    const arrives = steps.filter((s) => s.kind === 'arrive');
    expect([...arrives[0].towns]).toEqual(['town-early']);
    expect([...arrives[1].towns].sort()).toEqual(['town-early', 'town-x', 'town-y']);
  });

  it('reaches a final step that is every peak and every town', () => {
    const last = finalStep(steps);
    if (!last) throw new Error('expected a final step');
    const peakIds = data.works
      .filter((/** @type {any} */ w) => w.door !== 'writing')
      .map((/** @type {any} */ w) => w.id);
    const townIds = data.works
      .filter((/** @type {any} */ w) => w.door === 'writing')
      .map((/** @type {any} */ w) => w.id);
    expect([...last.peakScale].sort()).toEqual([...peakIds].sort());
    expect([...last.towns].sort()).toEqual([...townIds].sort());
  });
});

describe('scaleFn — the computeField bridge', () => {
  const t = buildEmergenceTimeline(indexer);
  const steps = emergencePlan(t);

  it('returns 1 for risen-or-floor and 0 for not-yet-risen', () => {
    const first = scaleFn(steps[0]);
    expect(first('old')).toBe(1); // floor
    expect(first('genesis')).toBe(1); // risen on step 0
    expect(first('late')).toBe(0); // not yet
  });

  it('returns 1 for every peak at the final step', () => {
    const last = finalStep(steps);
    if (!last) throw new Error('expected a final step');
    const fn = scaleFn(last);
    for (const w of data.works.filter((/** @type {any} */ x) => x.door !== 'writing')) {
      expect(fn(w.id)).toBe(1);
    }
  });
});

describe('the snap target — final step renders the static map exactly', () => {
  const t = buildEmergenceTimeline(indexer);
  const steps = emergencePlan(t);
  const state = { themes: [], media: [], status: [] };

  it('computeField under the final step equals the unscaled static field', () => {
    const last = finalStep(steps);
    if (!last) throw new Error('expected a final step');
    const emerged = computeField(indexer, state, 7, { emergenceScale: scaleFn(last) });
    const stat = computeField(indexer, state, 7);
    expect(emerged).toEqual(stat);
  });
});

describe('emergencePlan — degenerate catalogs', () => {
  it('omits the hold step when there is no writing', () => {
    const peaksOnly = createIndexer(
      /** @type {any} */ ({
        doors: [],
        theme_vocabulary: {},
        works: [
          { id: 'p', door: 'methodology', status_bucket: 'production-published', status: 'shipped', importance: 5, conceived: '2025-01-01', themes: [], media: [], sort_order_within_door: 0, relationships: [] },
        ],
      }),
    );
    const steps = emergencePlan(buildEmergenceTimeline(peaksOnly));
    expect(steps.map((s) => s.kind)).toEqual(['rise']);
  });

  it('produces no steps and a null final for an empty catalog', () => {
    const blank = createIndexer({ doors: [], theme_vocabulary: {}, works: [] });
    const steps = emergencePlan(buildEmergenceTimeline(blank));
    expect(steps).toEqual([]);
    expect(finalStep(steps)).toBe(null);
  });
});

describe('the date-ordered catalog carries no ordinal (ho-08.9 preserves old inputs)', () => {
  it('marks every beat unranked when no work carries an ordinal', () => {
    const t = buildEmergenceTimeline(indexer);
    expect([...t.world, ...t.writing].every((b) => b.ordinal === null)).toBe(true);
  });
});

/**
 * Build a minimal work for the ranked fixtures — only the fields emergence and
 * the Indexer read.
 * @param {string} id @param {string} door @param {string} conceived
 * @param {Record<string, unknown>} [extra]
 * @returns {any}
 */
const work = (id, door, conceived, extra = {}) => ({
  id,
  name: id,
  door,
  status_bucket: 'production-published',
  status: door === 'archived' ? 'archived' : 'shipped',
  importance: 5,
  conceived,
  themes: [],
  media: [],
  sort_order_within_door: 0,
  relationships: [],
  ...extra,
});

/** @param {any[]} works */
const catalog = (works) => createIndexer(/** @type {any} */ ({ doors: [], theme_vocabulary: {}, works }));

/**
 * The ho-08.9 opening order: ranked works rise in ordinal order against their
 * conceived dates, ties share one beat, unranked works follow by date, the
 * archived floor ignores its ordinal, renamed works still pulse, and ranked
 * towns are founded before the dated essays.
 */
const ranked = catalog([
  work('old', 'archived', '2022-11-04', { ordinal: 3 }), // floor: its ordinal is ignored
  work('unplotted', 'methodology', '2025-01-05', { ordinal: 5, plot: false }), // off the map
  work('alpha', 'methodology', '2025-09-01', { ordinal: 1 }),
  work('beta', 'production-systems', '2025-01-01', { ordinal: 2, named: '2025-02-01' }),
  work('gamma-a', 'infrastructure', '2025-06-01', { ordinal: 4, named: '2025-12-01' }),
  work('gamma-b', 'infrastructure', '2025-03-01', { ordinal: 4 }),
  work('delta', 'methodology', '2025-11-01', { ordinal: 6, named: '2026-06-01' }),
  work('u1', 'personal-utilities', '2025-02-01'),
  work('u3', 'personal-utilities', '2026-01-01'),
  work('u2', 'personal-utilities', '2025-02-01'),
  work('e2', 'writing', '2026-03-03'),
  work('cap', 'writing', '2026-01-15', { ordinal: 8 }),
  work('e1', 'writing', '2026-02-10'),
  work('med', 'writing', '2026-03-01', { ordinal: 9 }),
]);

describe('buildEmergenceTimeline — ranked order (ho-08.9)', () => {
  const t = buildEmergenceTimeline(ranked);
  const rises = t.world.filter((b) => b.kind === 'rise');

  it('raises ranked works in ordinal order, then unranked works by date', () => {
    expect(rises.map((b) => b.ids)).toEqual([
      ['alpha'],
      ['beta'],
      ['gamma-a', 'gamma-b'],
      ['delta'],
      ['u1', 'u2'],
      ['u3'],
    ]);
  });

  it('records the shared ordinal on ranked beats and null on date-ordered ones', () => {
    expect(rises.map((b) => b.ordinal)).toEqual([1, 2, 4, 6, null, null]);
  });

  it('keeps the historical date on a ranked beat — the earliest conception among its works', () => {
    expect(rises.map((b) => b.date)).toEqual([
      '2025-09-01',
      '2025-01-01',
      '2025-03-01',
      '2025-11-01',
      '2025-02-01',
      '2026-01-01',
    ]);
  });

  it('leaves the archived floor out of the order whatever its ordinal, and skips unplotted works', () => {
    expect(t.floorIds).toEqual(['old']);
    const ids = [...t.world, ...t.writing].flatMap((b) => b.ids);
    expect(ids).not.toContain('old');
    expect(ids).not.toContain('unplotted');
  });

  it('founds ranked towns first, then the essays by date', () => {
    expect(t.writing.map((b) => b.ids)).toEqual([['cap'], ['med'], ['e1'], ['e2']]);
    expect(t.writing.map((b) => b.ordinal)).toEqual([8, 9, null, null]);
    expect(t.writing[0].index).toBe(t.world.length);
  });

  it('numbers the whole sequence contiguously', () => {
    const all = [...t.world, ...t.writing];
    expect(all.map((b) => b.index)).toEqual(all.map((_, i) => i));
  });
});

describe('buildEmergenceTimeline — rename pulses in a ranked world', () => {
  const t = buildEmergenceTimeline(ranked);
  const order = t.world.map((b) => `${b.kind}:${b.ids.join('+')}`);

  it('never pulses a work before it has risen, even where its naming date falls earlier', () => {
    // beta is named 2025-02-01, before alpha's 2025-09-01 conception — by date alone
    // the pulse would open the world; it waits for beta's own rise.
    expect(order.indexOf('pulse:beta')).toBe(order.indexOf('rise:beta') + 1);
  });

  it('slots a pulse before the first following rise dated after its naming', () => {
    // gamma-a, named 2025-12-01: delta (2025-11-01) and u1+u2 (2025-02-01) are
    // dated earlier and pass; u3 (2026-01-01) is the first rise dated after.
    expect(order.indexOf('pulse:gamma-a')).toBe(order.indexOf('rise:u3') - 1);
    expect(order.indexOf('rise:u1+u2')).toBeLessThan(order.indexOf('pulse:gamma-a'));
  });

  it('ends the world on a pulse named after every rise', () => {
    expect(order[order.length - 1]).toBe('pulse:delta');
    expect(t.world[t.world.length - 1].ordinal).toBe(null);
  });

  it('keeps pulses in naming-date order among themselves', () => {
    // p-early is named after p-late, but its own rise comes first and the next rise
    // (mid, 2025-07-01) is dated after its naming — without the date floor it
    // would jump ahead of p-late's earlier pulse.
    const tt = buildEmergenceTimeline(
      catalog([
        work('p-early', 'methodology', '2025-01-02', { ordinal: 1, named: '2025-06-01' }),
        work('mid', 'methodology', '2025-07-01', { ordinal: 2 }),
        work('p-late', 'methodology', '2025-01-01', { ordinal: 3, named: '2025-05-01' }),
        work('end', 'methodology', '2025-12-01', { ordinal: 4 }),
      ]),
    );
    expect(tt.world.map((b) => `${b.kind}:${b.ids.join('+')}`)).toEqual([
      'rise:p-early',
      'rise:mid',
      'rise:p-late',
      'pulse:p-late',
      'pulse:p-early',
      'rise:end',
    ]);
  });

  it('shares one pulse beat for works named on the same day across different rise beats', () => {
    const tt = buildEmergenceTimeline(
      catalog([
        work('pa', 'infrastructure', '2025-08-01', { ordinal: 5, named: '2026-03-21' }),
        work('fo', 'infrastructure', '2025-08-01', { ordinal: 6, named: '2026-03-21' }),
        work('after', 'methodology', '2026-04-09', { ordinal: 7 }),
      ]),
    );
    expect(tt.world.map((b) => `${b.kind}:${b.ids.join('+')}`)).toEqual([
      'rise:pa',
      'rise:fo',
      'pulse:pa+fo',
      'rise:after',
    ]);
  });
});

describe('emergencePlan — the lake fills on the seam (ho-08.9)', () => {
  it('keeps the lake dry while the world rises and fills it from the hold on', () => {
    const steps = emergencePlan(buildEmergenceTimeline(ranked));
    const holdAt = steps.findIndex((s) => s.kind === 'hold');
    expect(holdAt).toBeGreaterThan(0);
    expect(steps.slice(0, holdAt).every((s) => s.lake === false)).toBe(true);
    expect(steps.slice(holdAt).every((s) => s.lake === true)).toBe(true);
    // the lake stands before the first town is founded
    expect(steps[holdAt].towns.size).toBe(0);
  });

  it('applies the same staging to the date-ordered catalog', () => {
    const steps = emergencePlan(buildEmergenceTimeline(indexer));
    expect(steps.map((s) => s.lake)).toEqual(steps.map((s) => s.kind === 'hold' || s.kind === 'arrive'));
  });

  it('fills the lake with the last rise when the catalog has no writing', () => {
    const steps = emergencePlan(
      buildEmergenceTimeline(
        catalog([work('p', 'methodology', '2025-01-01', { ordinal: 1 }), work('q', 'methodology', '2025-02-01')]),
      ),
    );
    expect(steps.map((s) => [s.kind, s.lake])).toEqual([
      ['rise', false],
      ['rise', true],
    ]);
  });

  it('stands every town beside water when there is no world to rise', () => {
    const steps = emergencePlan(buildEmergenceTimeline(catalog([work('t', 'writing', '2026-01-01')])));
    expect(steps.map((s) => [s.kind, s.lake])).toEqual([['arrive', true]]);
  });
});

describe('the snap target holds under the ranked order', () => {
  it('reaches every peak, every town and the lake, and renders the static field', () => {
    const steps = emergencePlan(buildEmergenceTimeline(ranked));
    const last = finalStep(steps);
    if (!last) throw new Error('expected a final step');
    expect(last.lake).toBe(true);
    expect([...last.towns].sort()).toEqual(['cap', 'e1', 'e2', 'med']);
    const state = { themes: [], media: [], status: [] };
    expect(computeField(ranked, state, 7, { emergenceScale: scaleFn(last) })).toEqual(
      computeField(ranked, state, 7),
    );
  });
});
