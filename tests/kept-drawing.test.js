/** The drawing a visit keeps (ho-08.67): whole, with its works where they stood, and for its own garden and catalog only. */
import { describe, expect, it } from 'vitest';
import { catalogStamp, createKeptDrawing, DRAWING_KEY, ISLAND_KEY } from '../src/kept-drawing.js';

const stub = (/** @type {Record<string, string>} */ held = {}) => ({
  held,
  getItem: (/** @type {string} */ k) => held[k] ?? null,
  setItem: (/** @type {string} */ k, /** @type {string} */ v) => { held[k] = v; },
  removeItem: (/** @type {string} */ k) => { delete held[k]; },
});
const MARKS = /** @type {any} only its passage is tested, not its shape */ ({ mountains: [{ id: 'palana', x: 12.5, y: 40, reach: 30 }], towns: ['essay'] });
const map = (/** @type {string} */ svg) => ({
  svg, width: 1000, height: 620, marks: MARKS,
  workPosition: (/** @type {string} */ id) => (id === 'palana' ? { x: 12.5, y: 40 } : null),
});
const SVG = `<g id="plate-terrain"><g data-work="palana">初心の園 …</g>${'<path d="M1 2L3 4"/>'.repeat(5000)}</g>`;

describe('the drawing a visit keeps', () => {
  it('comes back whole, each work where it stood, and takes far less room', async () => {
    const tab = stub();
    await createKeptDrawing(() => tab, 'a').keep(42, map(SVG), ['palana', 'unseen']);
    const back = await createKeptDrawing(() => tab, 'a').find(42);
    expect(back?.svg).toBe(SVG);
    expect([back?.width, back?.height]).toEqual([1000, 620]);
    expect(back?.workPosition('palana')).toEqual({ x: 12.5, y: 40 });
    expect(back?.workPosition('unseen')).toBeNull();
    expect(back?.marks).toEqual(MARKS);
    expect(tab.held[DRAWING_KEY].length).toBeLessThan(SVG.length / 10);
  });

  it('is for its own garden, and for the catalog it was drawn from', async () => {
    const tab = stub();
    await createKeptDrawing(() => tab, 'a').keep(42, map(SVG), []);
    expect(await createKeptDrawing(() => tab, 'a').find(7)).toBeNull();
    expect(await createKeptDrawing(() => tab, 'b').find(42)).toBeNull();
    expect(catalogStamp({ works: [1] })).not.toBe(catalogStamp({ works: [2] }));
    expect(catalogStamp({ works: [1] })).toBe(catalogStamp({ works: [1] }));
  });

  it('of two handed over, the later is kept', async () => {
    const tab = stub();
    const kept = createKeptDrawing(() => tab, 'a');
    await Promise.all([kept.keep(1, map('<g/>'), []), kept.keep(2, map(SVG), [])]);
    expect(await kept.find(1)).toBeNull();
    expect((await kept.find(2))?.svg).toBe(SVG);
  });

  it('is not put away once it is no longer wanted, and the newer is left as it was (ho-09.2)', async () => {
    const tab = stub();
    await createKeptDrawing(() => tab, 'a').keep(2, map(SVG), []);
    let current = 1;
    const stale = createKeptDrawing(() => tab, 'a').keep(1, map('<g/>'), [], () => current === 1);
    current = 2; // the visit moves on while the older drawing is being compressed
    await stale;
    const kept = createKeptDrawing(() => tab, 'a');
    expect(await kept.find(1)).toBeNull();
    expect((await kept.find(2))?.svg).toBe(SVG);
  });

  it('is none, and does no harm, where storage is refused, full, empty or spoiled', async () => {
    const refused = createKeptDrawing(() => { throw new Error('refused'); }, 'a');
    await refused.keep(1, map(SVG), []);
    expect(await refused.find(1)).toBeNull();
    const full = createKeptDrawing(() => ({ ...stub(), setItem: () => { throw new Error('full'); } }), 'a');
    await full.keep(1, map(SVG), []);
    expect(await full.find(1)).toBeNull();
    expect(await createKeptDrawing(() => stub({ [DRAWING_KEY]: '{"seed":1,"stamp":"a","svg":"AAAA","points":[]}' }), 'a').find(1)).toBeNull();
  });

  it("the Table's island is kept beside the garden, each under its own key", async () => {
    const tab = stub();
    const garden = createKeptDrawing(() => tab, 'a');
    const island = createKeptDrawing(() => tab, 'a', ISLAND_KEY);
    await garden.keep(42, map(SVG), []);
    await island.keep('{"gap":0.3}', map('<g/>'), []);
    expect((await garden.find(42))?.svg).toBe(SVG);
    expect((await island.find('{"gap":0.3}'))?.svg).toBe('<g/>');
  });
});
