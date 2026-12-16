/**
 * The Cartographer's Table (ho-08.64 Decision 4): its markup, its drawing
 * kept apart from the front map's, and its life — start, stop and start
 * again — against stand-ins for the page, the worker and the clock.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { composePlate } from '../src/plate.js';
import { createPlaygroundIndexer, DIALS, dialValues, plateOptions } from '../src/playground.js';
import { playOpening } from '../src/opening-player.js';
import { createTable, dialsHtml, scopedSurface, scopeIds, tableSideHtml, TABLE_HEADING, TABLE_TITLE } from '../src/table.js';

vi.mock('../src/opening-player.js', () => ({ playOpening: vi.fn() }));

const EMPTY = { themes: [], media: [], status: [] };

describe("the Table's side of the column", () => {
  const html = tableSideHtml();

  it('carries its heading, then its dials, and none of the garden\'s chips (ho-08.67)', () => {
    const at = [`id="${TABLE_HEADING}" tabindex="-1">${TABLE_TITLE}`, 'data-action="reset"', 'class="dials"', 'data-action="opening"'].map((m) => html.indexOf(m));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html).not.toContain('data-side');
  });

  it('sets every dial with its sentence, in the five groups', () => {
    const dials = dialsHtml();
    expect([...dials.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1])).toEqual(['The ground', 'The line', 'The water', 'The settlements', 'The telling']);
    expect([...dials.matchAll(/data-dial="([^"]+)"/g)].map((m) => m[1])).toEqual(DIALS.map((d) => d.key));
    for (const d of DIALS) expect(dials).toContain(`<p id="t-note-${d.key}">${d.sentence}</p>`);
    expect(dials).toContain('data-dial="seed" aria-describedby="t-note-seed" type="number"');
    expect(dials).toContain('data-dial="water" aria-describedby="t-note-water" type="checkbox"');
    expect(dials).toContain('data-dial="lake-rings" aria-describedby="t-note-lake-rings" type="range"');
  });

  it('takes no id the front page could use', () => {
    for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) expect(id).toMatch(/^t-|^table-/);
  });
});

describe('two maps in one document', () => {
  it("every id in the Table's drawing is its own, and every reference finds it", () => {
    const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
    const values = dialValues();
    const { svg } = composePlate(createPlaygroundIndexer(data), EMPTY, values.seed, plateOptions(values));
    const own = scopeIds(svg);
    const ids = [...own.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(5);
    expect(ids).toContain('table-plate-terrain');
    for (const id of ids) expect(id).toMatch(/^table-/);
    const refs = [...own.matchAll(/(?:url\(#|href="#)([^)"]+)/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(ids).toContain(ref);
    // Nothing but the ids has changed.
    expect(own.replaceAll('table-', '')).toBe(svg.replaceAll('table-', ''));
  });

  it('a surface prefixes what is written and finds what it wrote', () => {
    const inner = { innerHTML: '', setAttribute: vi.fn() };
    const el = { innerHTML: '', insertAdjacentHTML: vi.fn(), querySelector: vi.fn((/** @type {string} */ s) => (s === '#table-a circle' ? inner : null)) };
    const surface = scopedSurface(/** @type {any} */ (el));
    surface.innerHTML = '<g id="a"/><use href="#a"/><g data-id="a" clip-path="url(#b)"/>';
    expect(el.innerHTML).toBe('<g id="table-a"/><use href="#table-a"/><g data-id="a" clip-path="url(#table-b)"/>');
    expect(surface.innerHTML).toBe(el.innerHTML);
    surface.insertAdjacentHTML('beforeend', '<g id="c"/>');
    expect(el.insertAdjacentHTML).toHaveBeenCalledWith('beforeend', '<g id="table-c"/>');
    surface.querySelector('#a circle')?.setAttribute('r', '4');
    expect(inner.setAttribute).toHaveBeenCalledWith('r', '4');
    expect(surface.querySelector('#none')).toBeNull();
  });
});

/** A page for the Table to live in: just enough of each element, and every timer, job and opening counted. Motion is reduced unless `still` is false. */
function page(url = dialValues(), { still = true, kept = /** @type {any} a stand-in, or none */ (undefined) } = {}) {
  /** @type {Record<string, any>} */
  const inputs = {};
  /** @type {Record<string, any>} */
  const texts = {};
  for (const d of DIALS) {
    const type = d.key === 'seed' ? 'number' : d.min === 0 && d.max === 1 && d.step === 1 ? 'checkbox' : 'range';
    const row = { moved: false, toggleAttribute: (/** @type {string} */ _n, /** @type {boolean} */ on) => { row.moved = on; } };
    inputs[d.key] = { type, dataset: { dial: d.key }, value: '', checked: false, disabled: false, row, closest: () => row, get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); } };
    texts[d.key] = { textContent: '' };
  }
  /** @type {Record<string, (event: any) => void>} */
  const handlers = {};
  const side = {
    innerHTML: '',
    addEventListener: (/** @type {string} */ type, /** @type {(event: any) => void} */ fn) => { handlers[type] = fn; },
    querySelector: (/** @type {string} */ s) => {
      const [, what, key] = /** @type {RegExpMatchArray} */ (s.match(/data-(dial|value)="([^"]+)"/));
      return what === 'dial' ? inputs[key] : texts[key];
    },
  };
  const beacon = { held: false, play: () => { beacon.held = false; }, pause: () => { beacon.held = true; } };
  const map = { innerHTML: '', getAnimations: (/** @type {any} */ o) => (o.subtree ? [beacon] : []) };
  const status = { textContent: '' };

  let dials = url;
  /** @type {Array<() => void>} */
  const heard = [];
  const gate = {
    currentDials: () => dials,
    setDials: vi.fn((/** @type {any} */ next) => { dials = dialValues(next); heard.forEach((fn) => fn()); }),
    onChange: (/** @type {any} */ fn) => { heard.push(fn); },
  };
  /** @type {Map<number, () => void>} */
  const timers = new Map();
  let n = 0;
  const clock = { now: () => 0, later: (/** @type {() => void} */ fn) => { timers.set(++n, fn); return n; }, clear: (/** @type {any} */ h) => { timers.delete(h); }, frame: vi.fn() };
  const tick = () => { const due = [...timers]; timers.clear(); due.forEach(([, fn]) => fn()); };
  /** @type {any[]} */
  const workers = [];
  const worker = () => {
    const w = { jobs: /** @type {any[]} */ ([]), ended: false, onmessage: /** @type {any} */ (null), onerror: /** @type {any} */ (null), postMessage: (/** @type {any} */ v) => { w.jobs.push(v); }, terminate: () => { w.ended = true; } };
    workers.push(w);
    return w;
  };
  const table = createTable({ gate: /** @type {any} */ (gate), indexer: /** @type {any} */ ({}), worker, clock, reducedMotion: () => still, random: () => 0.5, kept });
  const mount = () => table.mount(/** @type {any} */ ({ map, side, status }));
  return {
    table, mount, gate, map, side, status, inputs, texts, timers, tick, workers, beacon,
    fire: (/** @type {string} */ type, /** @type {any} */ target) => handlers[type]({ type, target }),
    press: (/** @type {string} */ action) => handlers.click({ type: 'click', target: { closest: () => ({ dataset: { action } }) } }),
    go: (/** @type {any} */ next) => { dials = dialValues(next); heard.forEach((fn) => fn()); },
  };
}

describe("the Table's life", () => {
  /** @type {{ cancel: import('vitest').Mock }} */
  let opening;
  beforeEach(() => {
    opening = { cancel: vi.fn() };
    vi.mocked(playOpening).mockReset().mockReturnValue(/** @type {any} */ (opening));
  });

  it('does nothing until it is mounted and started', () => {
    const p = page();
    p.table.start();
    p.table.stop();
    p.mount();
    expect(p.side.innerHTML).toBe(tableSideHtml());
    p.go({ gap: 0.3 });
    expect(p.timers.size).toBe(0);
    expect(p.workers).toHaveLength(0);
  });

  it('starts: shows the dials, lets them settle, and draws once in its own ids', () => {
    const p = page({ ...dialValues(), gap: 0.3 });
    p.mount();
    p.table.start();
    p.table.start();
    expect(p.status.textContent).toBe('Drawing the garden…');
    expect(p.inputs.gap).toMatchObject({ value: '0.3', row: { moved: true } });
    expect(p.texts.gap.textContent).toBe('0.3 · Changed');
    expect(p.texts.water.textContent).toBe('On');
    expect(p.texts.seed.textContent).toBe('');
    expect(p.timers.size).toBe(1);
    p.tick();
    expect(p.workers).toHaveLength(1);
    expect(p.workers[0].jobs).toEqual([{ ...dialValues(), gap: 0.3 }]);
    p.workers[0].onmessage({ data: '<g id="plate-terrain"/>' });
    expect(p.map.innerHTML).toBe('<g id="table-plate-terrain"/>');
    expect(p.status.textContent).toBe('Seed 11');
  });

  it('shows the dials as the sheets begin to turn, and draws nothing until they have turned', () => {
    const p = page({ ...dialValues(), gap: 0.3 });
    p.table.show();
    expect(p.status.textContent).toBe('');
    p.mount();
    p.table.show();
    expect(p.inputs.gap).toMatchObject({ value: '0.3', row: { moved: true } });
    expect(p.status.textContent).toBe('Drawing the garden…');
    // A dial moved during the turn keeps the one moved before it.
    p.inputs.sea.value = '0.09';
    p.fire('input', p.inputs.sea);
    p.inputs.rough.value = '0.4';
    p.fire('input', p.inputs.rough);
    expect(p.table.values()).toMatchObject({ gap: 0.3, sea: 0.09, rough: 0.4 });
    expect(p.timers.size).toBe(0);
    expect(p.workers).toHaveLength(0);
    p.table.start();
    p.tick();
    expect(p.workers[0].jobs).toEqual([{ ...dialValues(), gap: 0.3, sea: 0.09, rough: 0.4 }]);
    p.workers[0].onmessage({ data: 'island' });
    p.table.show(); // already running: nothing to do
    p.table.stop();
    p.table.show();
    expect(p.status.textContent).toBe('Seed 11');
    // Turned back before the turn was done: the dials stand as they were.
    p.table.stop();
    p.go({ gap: 0.4 });
    expect(p.table.values().gap).toBe(0.3);
  });

  it('keeps one job under way and draws only the latest request after it', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.tick();
    const [w] = p.workers;
    p.go({ gap: 0.3 });
    p.tick();
    p.go({ gap: 0.4 });
    p.tick();
    expect(w.jobs).toHaveLength(1);
    w.onmessage({ data: 'late' });
    expect(p.map.innerHTML).toBe('');
    expect(w.jobs).toHaveLength(2);
    expect(w.jobs[1].gap).toBe(0.4);
    w.onmessage({ data: 'latest' });
    expect(p.map.innerHTML).toBe('latest');
  });

  it('stops mid-drawing: the job ends with its worker, and starting again draws afresh', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.tick();
    p.table.stop();
    p.table.stop();
    expect(p.workers[0].ended).toBe(true);
    expect(p.timers.size).toBe(0);
    expect(p.beacon.held).toBe(true);
    p.table.start();
    expect(p.beacon.held).toBe(false);
    p.tick();
    expect(p.workers).toHaveLength(2);
    p.workers[1].onmessage({ data: 'again' });
    expect(p.map.innerHTML).toBe('again');
  });

  it('stops before the dials settle: nothing is drawn', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.table.stop();
    expect(p.timers.size).toBe(0);
    p.tick();
    expect(p.workers).toHaveLength(0);
  });

  it('opens as it was left: an idle worker is kept, and an island already drawn is not drawn again', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.tick();
    p.workers[0].onmessage({ data: 'island' });
    p.table.stop();
    expect(p.workers[0].ended).toBe(false);
    p.table.start();
    expect(p.timers.size).toBe(0);
    expect(p.status.textContent).toBe('Seed 11');
    expect(p.map.innerHTML).toBe('island');
    // Dials the URL changed while it was away are drawn when it comes back.
    p.table.stop();
    p.go({ seed: 99 });
    expect(p.timers.size).toBe(0);
    p.table.start();
    expect(p.table.values().seed).toBe(99);
    p.tick();
    expect(p.workers[0].jobs).toHaveLength(2);
  });

  it('a dial writes the Gate on its own event, at its nearest stop', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.inputs.gap.value = '0.31';
    p.fire('change', p.inputs.gap);
    expect(p.gate.setDials).not.toHaveBeenCalled();
    p.fire('input', p.inputs.gap);
    expect(p.gate.setDials).toHaveBeenLastCalledWith({ ...dialValues(), gap: 0.32 });
    p.inputs.water.checked = false;
    p.fire('input', p.inputs.water);
    expect(p.gate.currentDials().water).toBe(0);
    // With the water off, the lake and river dials rest; the sea's does not.
    expect(p.inputs['lake-size'].disabled).toBe(true);
    expect(p.inputs.sea.disabled).toBe(false);
    p.inputs.seed.value = '';
    p.fire('input', p.inputs.seed);
    p.fire('change', p.inputs.seed);
    expect(p.inputs.seed.value).toBe('11');
    p.fire('input', { dataset: {} });
    expect(p.gate.setDials).toHaveBeenCalledTimes(3);
  });

  it('draws another ground, and resets', () => {
    const p = page({ ...dialValues(), gap: 0.3 });
    p.mount();
    p.table.start();
    p.press('another');
    expect(p.gate.currentDials()).toMatchObject({ seed: 0x40000000, gap: 0.3 });
    p.fire('click', { closest: () => null });
    expect(playOpening).not.toHaveBeenCalled();
    p.press('reset');
    expect(p.gate.currentDials()).toEqual(dialValues());
  });

  it('plays the opening on its own map, and a dial moved ends it', () => {
    const p = page(undefined, { still: false });
    p.mount();
    p.press('opening');
    expect(playOpening).not.toHaveBeenCalled();
    p.table.start();
    p.press('opening');
    expect(p.timers.size).toBe(0);
    expect(p.status.textContent).toBe('Playing the opening…');
    const opts = vi.mocked(playOpening).mock.calls.at(-1)?.[1];
    expect(opts).toMatchObject({ seed: 11, writing: true, reducedMotion: false });
    p.go({ gap: 0.3 });
    expect(opening.cancel).toHaveBeenCalled();
    expect(p.timers.size).toBe(1);
  });

  it('at rest the opening has drawn the island; a reset before then ends it and begins it again', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.press('opening');
    p.press('reset');
    expect(opening.cancel).toHaveBeenCalledTimes(1);
    expect(p.timers.size).toBe(0);
    expect(playOpening).toHaveBeenCalledTimes(2);
    vi.mocked(playOpening).mock.calls.at(-1)?.[1].onRest?.(/** @type {any} */ ({}));
    expect(p.status.textContent).toBe('Seed 11');
    p.table.stop();
    p.table.start();
    expect(p.timers.size).toBe(0);
  });

  it('stopped mid-opening, it draws the island when it starts again', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.tick();
    p.workers[0].onmessage({ data: 'island' });
    p.press('opening');
    p.table.stop();
    expect(opening.cancel).toHaveBeenCalled();
    p.table.start();
    p.tick();
    expect(p.workers[0].jobs).toHaveLength(2);
  });

  it('says when the island could not be drawn, and tries a new worker next time', () => {
    const p = page();
    p.mount();
    p.table.start();
    p.tick();
    p.workers[0].onerror({});
    expect(p.status.textContent).toMatch(/could not be drawn/);
    p.go({ gap: 0.3 });
    p.tick();
    expect(p.workers).toHaveLength(2);
  });

  it('mounts once', () => {
    const p = page();
    p.mount();
    p.side.innerHTML = 'kept';
    p.mount();
    expect(p.side.innerHTML).toBe('kept');
  });
});

describe('the sheet never stands empty (ho-08.67)', () => {
  const LANDED = JSON.stringify(dialValues());
  const settle = () => new Promise((r) => setTimeout(r));
  /** A place that keeps one island. @param {[string, string] | null} [first] */
  const place = (first = null) => {
    let held = first;
    return { find: vi.fn(async (/** @type {any} */ key) => (held && held[0] === key ? /** @type {any} */ ({ svg: held[1] }) : null)), keep: vi.fn(async (/** @type {any} */ key, /** @type {any} */ map) => { held = [key, map.svg]; }) };
  };
  beforeEach(() => {
    vi.mocked(playOpening).mockReset().mockReturnValue({ cancel: vi.fn() });
  });

  it('the island kept is laid before the turn, its beacons held until it is turned to', async () => {
    const p = page(undefined, { still: false, kept: place([LANDED, 'kept']) });
    p.mount();
    await p.table.prepare();
    expect([p.map.innerHTML, p.beacon.held]).toEqual(['kept', true]);
    p.table.show();
    p.table.start();
    expect([p.status.textContent, p.beacon.held, p.timers.size]).toEqual(['Seed 11', false, 0]);
    expect(playOpening).not.toHaveBeenCalled();
  });

  it('the island kept from before is laid, and nothing is drawn', async () => {
    const p = page(undefined, { still: false, kept: place([LANDED, 'kept']) });
    p.mount();
    p.table.show();
    p.table.start();
    await settle();
    expect([p.map.innerHTML, p.status.textContent]).toEqual(['kept', 'Seed 11']);
    expect([p.workers.length, p.timers.size]).toEqual([0, 0]);
    expect(playOpening).not.toHaveBeenCalled();
  });

  it('the first time, nothing is drawn ahead; it builds in front of the visitor, and is kept', async () => {
    const kept = place();
    const p = page(undefined, { still: false, kept });
    p.mount();
    await p.table.prepare();
    expect([p.map.innerHTML, p.workers.length]).toEqual(['', 0]);
    p.table.start();
    await settle();
    expect(playOpening).toHaveBeenCalledTimes(1);
    expect(p.status.textContent).toBe('Playing the opening…');
    vi.mocked(playOpening).mock.calls[0][1].onRest?.(/** @type {any} */ ({ svg: 'built' }));
    expect(kept.keep).toHaveBeenCalledWith(LANDED, expect.objectContaining({ svg: 'built' }), []);
    p.table.stop();
    p.table.start();
    expect(p.status.textContent).toBe('Seed 11');
    expect(playOpening).toHaveBeenCalledTimes(1); // the turns after find it there
  });

  it('an island kept at other dials is not shown for these', async () => {
    const p = page({ ...dialValues(), gap: 0.3 }, { kept: place([LANDED, 'kept']) });
    p.mount();
    await p.table.prepare();
    expect(p.map.innerHTML).toBe('');
  });

  it('Reset puts the dials back and builds the island again, even from the landed dials', async () => {
    const p = page(undefined, { still: false, kept: place([LANDED, 'kept']) });
    p.mount();
    p.table.start();
    await settle();
    p.press('reset');
    expect(playOpening).toHaveBeenCalledTimes(1);
    expect(p.timers.size).toBe(0);
    p.go({ gap: 0.3 });
    p.press('reset');
    expect(p.gate.currentDials()).toEqual(dialValues());
    expect(playOpening).toHaveBeenCalledTimes(2);
    expect(vi.mocked(playOpening).mock.calls[1][1].seed).toBe(11);
    expect(p.timers.size).toBe(0);
  });

  it('turned away again while the island is looked for, nothing begins', async () => {
    const p = page(undefined, { still: false, kept: place() });
    p.mount();
    p.table.start();
    p.table.stop();
    await settle();
    expect(playOpening).not.toHaveBeenCalled();
  });
});
