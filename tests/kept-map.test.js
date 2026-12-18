/** The visitor's map (ho-08.65): within a visit a garden is drawn once, a reload draws a new one (ho-09.2), and nothing is kept where storage is refused. */
import { describe, expect, it } from 'vitest';
import { createKeptMap, keptFor, MAP_KEY, openingKey, reloaded, seedsAfter } from '../src/kept-map.js';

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

describe('the garden kept for a page (ho-09.2)', () => {
  it('is the one drawn for a return, by a link or by back and forward', () => {
    const tab = stub();
    createKeptMap(() => tab).keep(42);
    expect(keptFor(createKeptMap(() => tab), false)).toBe(42);
  });

  it('is none on a reload, so that a new one is drawn, which becomes the one kept', () => {
    const tab = stub();
    createKeptMap(() => tab).keep(42);
    const reload = createKeptMap(() => tab);
    let n = 100;
    const next = seedsAfter(keptFor(reload, true), () => ++n);
    const drawn = next();
    expect(drawn).toBe(101);
    reload.keep(drawn);
    expect(keptFor(createKeptMap(() => tab), false)).toBe(101);
    expect(seedsAfter(keptFor(createKeptMap(() => tab), true), () => ++n)()).toBe(102);
  });

  it('is none on every load where storage is refused', () => {
    const refused = createKeptMap(() => { throw new Error('refused'); });
    refused.keep(42);
    for (const reload of [false, true]) expect(keptFor(refused, reload)).toBeNull();
  });
});

describe('the seeds a page draws by (ho-08.67)', () => {
  it('are the garden kept, once, and then a new one each time', () => {
    let n = 100;
    const next = seedsAfter(0, () => ++n);
    expect([next(), next(), next()]).toEqual([0, 101, 102]);
  });

  it('are new from the first where no garden is kept, and the seeds the URL can carry', () => {
    expect(seedsAfter(null, () => 5)()).toBe(5);
    const rolled = seedsAfter(null)();
    expect(Number.isInteger(rolled) && rolled >= 0).toBe(true);
  });
});

it('a reload is told from an arrival and from a return (ho-08.67)', () => {
  const page = (/** @type {string[]} */ ...types) => /** @type {any} only the type is read */ ({ getEntriesByType: () => types.map((type) => ({ type })) });
  expect(reloaded(page('reload'))).toBe(true);
  for (const type of ['navigate', 'back_forward', 'prerender']) expect(reloaded(page(type))).toBe(false);
  expect(reloaded(page())).toBe(false);
});
