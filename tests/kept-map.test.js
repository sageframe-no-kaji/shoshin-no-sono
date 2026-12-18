/** The visitor's map (ho-08.65): within a visit a garden is drawn once, a reload draws a new one (ho-09.2), and nothing is kept where storage is refused. */
import { describe, expect, it } from 'vitest';
import { createKeptMap, MAP_KEY, openingKey, reloaded, restored, seedsFor, supersededBy } from '../src/kept-map.js';

const stub = (/** @type {Record<string, string>} */ held = {}) => ({
  getItem: (/** @type {string} */ k) => held[k] ?? null,
  setItem: (/** @type {string} */ k, /** @type {string} */ v) => { held[k] = v; },
});

describe("the visitor's map", () => {
  it('is none on the first arrival, then the garden drawn, for every load after it', () => {
    const tab = stub();
    const first = createKeptMap(() => tab);
    expect(first.seed()).toBeNull();
    expect(first.drawn(42)).toBe(false);
    first.keep(42);
    const back = createKeptMap(() => tab);
    expect(back.seed()).toBe(42);
    expect(back.drawn(42)).toBe(true);
  });

  it('another seed asked for is drawn, and becomes the one kept; the first is not drawn again', () => {
    const tab = stub();
    const kept = createKeptMap(() => tab);
    kept.keep(42);
    expect(kept.drawn(0)).toBe(false);
    kept.keep(0);
    expect(kept.seed()).toBe(0);
    expect(kept.drawn(42)).toBe(true);
  });

  it('reads nothing that is not a whole number', () => {
    for (const raw of ['', 'abc', '4.5', '1e3', ' 7']) expect(createKeptMap(() => stub({ [MAP_KEY]: raw })).seed()).toBeNull();
    expect(createKeptMap(() => stub({ [openingKey(7)]: '0' })).drawn(7)).toBe(false);
  });

  it('keeps nothing, and does no harm, where storage is refused', () => {
    const kept = createKeptMap(() => { throw new Error('refused'); });
    expect(() => kept.keep(42)).not.toThrow();
    expect(kept.seed()).toBeNull();
    expect(kept.drawn(42)).toBe(false);
  });
});

describe('the seeds a page draws by (ho-08.67, ho-09.2)', () => {
  it('on a return, are the garden kept, once, and then a new one each time', () => {
    let n = 100;
    const seeds = seedsFor(0, false, () => ++n);
    expect([seeds.next(), seeds.next(), seeds.next()]).toEqual([0, 101, 102]);
  });

  it('on a reload, are a new one from the first, which the page then keeps', () => {
    const tab = stub();
    createKeptMap(() => tab).keep(42);
    const reload = createKeptMap(() => tab);
    let n = 100;
    const seeds = seedsFor(reload.seed(), true, () => ++n);
    const drawn = seeds.next();
    expect(drawn).toBe(101);
    reload.keep(drawn);
    const back = createKeptMap(() => tab);
    expect(seedsFor(back.seed(), false, () => ++n).next()).toBe(101);
    expect(seedsFor(back.seed(), true, () => ++n).next()).toBe(102);
  });

  it('on a reload, are never the garden just before it, though the roll repeat it', () => {
    expect(seedsFor(42, true, () => 42).next()).not.toBe(42);
    expect(seedsFor(0x7ffffffe, true, () => 0x7ffffffe).next()).toBe(0);
    const rolls = [7, 7];
    const seeds = seedsFor(42, true, () => /** @type {number} */ (rolls.shift()));
    expect([seeds.next(), seeds.next()]).toEqual([7, 7]); // only the first is held to it; "New map" is as it was
  });

  it('are new from the first where no garden is kept, and the seeds the URL can carry', () => {
    expect(seedsFor(null, false, () => 5).next()).toBe(5);
    expect(seedsFor(null, true, () => 5).next()).toBe(5);
    const rolled = seedsFor(null, false).next();
    expect(Number.isInteger(rolled) && rolled >= 0 && rolled < 0x7fffffff).toBe(true);
  });

  it('give the garden the page is told of next, and then go on rolling', () => {
    let n = 100;
    const seeds = seedsFor(null, true, () => ++n);
    expect(seeds.next()).toBe(101);
    seeds.resume(42);
    expect([seeds.next(), seeds.next()]).toEqual([42, 102]);
  });

  it('are none kept, and every one new, where storage is refused', () => {
    const refused = createKeptMap(() => { throw new Error('refused'); });
    refused.keep(42);
    let n = 100;
    for (const reload of [false, true]) expect(seedsFor(refused.seed(), reload, () => ++n).next()).toBeGreaterThan(100);
  });
});

describe('a garden chosen before it is drawn (ho-09.2)', () => {
  it('is the one kept, with its opening still to come', () => {
    const tab = stub();
    const kept = createKeptMap(() => tab);
    kept.keep(42);
    kept.choose(7);
    const via = createKeptMap(() => tab);
    expect(via.seed()).toBe(7);
    expect(via.drawn(7)).toBe(false);
    expect(via.drawn(42)).toBe(true);
  });

  it('does no harm where storage is refused', () => {
    const refused = createKeptMap(() => { throw new Error('refused'); });
    expect(() => refused.choose(7)).not.toThrow();
    expect(refused.seed()).toBeNull();
  });
});

describe('a page brought back from the browser\'s cache (ho-09.2)', () => {
  it('shows the garden the visit has chosen since it was left', () => {
    expect(supersededBy(7, 42, false)).toBe(7);
  });

  it('keeps its own where that is still the one kept, where nothing is kept, or where its address names it', () => {
    expect(supersededBy(42, 42, false)).toBeNull();
    expect(supersededBy(null, 42, false)).toBeNull();
    expect(supersededBy(7, 42, true)).toBeNull();
  });
});

describe('what a page brought back from the cache does (ho-09.2, review pass 2)', () => {
  const page = (/** @type {Partial<Parameters<typeof restored>[0]>} */ over = {}) => ({
    kept: 42, shown: 42, named: false, begun: true, settled: true, tableUp: false, drawn: () => true, ...over,
  });

  it('stays as it is where its own garden is settled, or nothing is drawn yet', () => {
    expect(restored(page())).toEqual({ act: 'stay', seed: 42 });
    expect(restored(page({ begun: false, settled: false }))).toEqual({ act: 'stay', seed: 42 });
  });

  it('settles its own garden where it was left half drawn (F04), named or not', () => {
    expect(restored(page({ settled: false }))).toEqual({ act: 'settle', seed: 42 });
    expect(restored(page({ settled: false, named: true, kept: 7 }))).toEqual({ act: 'settle', seed: 42 });
  });

  it('keeps the garden its address names', () => {
    expect(restored(page({ kept: 7, named: true }))).toEqual({ act: 'stay', seed: 42 });
  });

  it('draws the garden chosen since: at rest or with its opening, where it can be seen', () => {
    expect(restored(page({ kept: 7 }))).toEqual({ act: 'draw', seed: 7 });
    expect(restored(page({ kept: 7, drawn: () => false }))).toEqual({ act: 'draw', seed: 7 });
    expect(restored(page({ kept: 7, tableUp: true }))).toEqual({ act: 'draw', seed: 7 });
  });

  it('waits, its opening unspent, where the Table covers a garden chosen since and not yet seen (F05)', () => {
    expect(restored(page({ kept: 7, tableUp: true, drawn: (seed) => seed !== 7 }))).toEqual({ act: 'wait', seed: 7 });
    expect(restored(page({ kept: 7, tableUp: true, begun: false, settled: false }))).toEqual({ act: 'wait', seed: 7 });
  });
});

it('a reload is told from an arrival and from a return (ho-08.67)', () => {
  const page = (/** @type {string[]} */ ...types) => /** @type {any} only the type is read */ ({ getEntriesByType: () => types.map((type) => ({ type })) });
  expect(reloaded(page('reload'))).toBe(true);
  for (const type of ['navigate', 'back_forward', 'prerender']) expect(reloaded(page(type))).toBe(false);
  expect(reloaded(page())).toBe(false);
});
