/** The visitor's map (ho-08.65): within a visit a garden is drawn once, and nothing is kept where storage is refused. */
import { describe, expect, it } from 'vitest';
import { createKeptMap, MAP_KEY, openingKey } from '../src/kept-map.js';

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
    const reload = createKeptMap(() => tab);
    expect(reload.seed()).toBe(42);
    expect(reload.drawn(42)).toBe(true);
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
