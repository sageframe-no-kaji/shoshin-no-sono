/**
 * The chips on the map (ho-09): how every mark stands under a choice of works,
 * and how it is set on the map. A small stand-in for the element holds the
 * marks; the real plate's are proved in tests/plate.test.js.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRecede, OPENING, planRecede, veilSvg } from '../src/recede.js';
import { setPlaceNames } from '../src/label-map.js';
import { LANDED_TUNERS } from '../src/landed.js';
import { labelOpts, LANDED_LAYERS } from '../src/plate.js';

const t = LANDED_TUNERS;
const opts = {
  ...labelOpts(t, LANDED_LAYERS),
  peakLabelScale: t.peakLabelScale,
  importanceScale: t.importanceScale,
  townLabelScale: t.townLabelScale,
  townLabelGap: t.townLabelGap,
  obstacles: [{ x1: 0, y1: 0, x2: 60, y2: 60 }],
};
const peak = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ y, importance = 5) => ({ id, x, y, name: id, native: null, importance });
const town = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ y) => ({ id, seat: { x, y }, extent: 10, name: id, capital: false, match: true, importance: 3 });

// "crowd" stands among the names round "tall", so at rest it has none.
const peaks = [peak('tall', 300, 300, 9), peak('lone', 700, 200), ...[0, 1, 2, 3, 4].map((i) => peak(`near-${i}`, 300 + i, 301 + i, 8)), peak('crowd', 302, 302, 7.9)];
const towns = [town('essay', 500, 450), town('letter', 800, 450)];
/** @type {import('../src/plate.js').PlateMarks} */
const marks = {
  mountains: peaks.map((p) => ({ id: p.id, x: p.x, y: p.y, reach: 40 })),
  towns: ['essay', 'letter'],
  ranges: { near: ['near-0', 'tall'], far: ['lone'], empty: [] },
  placed: Object.fromEntries(setPlaceNames(peaks, towns, opts).map((l) => [l.id, l.box])),
  names: { peaks, towns, opts },
};
const ids = (/** @type {string} */ svg) => [...svg.matchAll(/data-work="([^"]*)"/g)].map((m) => m[1]);

describe('how the marks stand', () => {
  it('with nothing chosen, as drawn', () => {
    const plan = planRecede(marks, null);
    expect([plan.work('essay'), plan.name('tall'), plan.ends('essay tall'), plan.range('far'), plan.heights, plan.names]).toEqual(['', '', '', '', '', '']);
    expect(plan.openings).toBeNull();
  });

  it('a mountain that does not match goes pale; a town leaves', () => {
    const plan = planRecede(marks, new Set(['lone', 'letter']));
    expect([plan.work('lone'), plan.work('tall'), plan.work('letter'), plan.work('essay')]).toEqual(['', 'pale', '', 'gone']);
    expect([plan.name('lone'), plan.name('tall'), plan.name('essay')]).toEqual(['', 'pale', 'gone']);
    expect(plan.heights).toBe('pale');
  });

  it('what joins two works stands with both, leaves with a town, and is otherwise pale', () => {
    const plan = planRecede(marks, new Set(['lone', 'letter']));
    expect(plan.ends('letter lone')).toBe('');
    expect(plan.ends('letter tall')).toBe('pale');
    expect(plan.ends('tall near-0')).toBe('pale');
    expect(plan.ends('letter essay')).toBe('gone');
    expect(plan.ends('essay tall')).toBe('gone');
  });

  it("a range's name stands while any of its works matches", () => {
    const plan = planRecede(marks, new Set(['tall']));
    expect([plan.range('near'), plan.range('far'), plan.range('empty'), plan.range('unknown')]).toEqual(['', 'pale', 'pale', 'pale']);
  });

  it('the veil opens at each matching mountain, and at no town', () => {
    expect(planRecede(marks, new Set(['lone', 'letter'])).openings).toEqual([{ x: 700, y: 200, r: 40 * OPENING }]);
    expect(planRecede(marks, new Set(['letter'])).openings).toEqual([]);
  });

  it('chips that match nothing leave the land pale and no town', () => {
    const plan = planRecede(marks, new Set());
    expect([plan.work('tall'), plan.work('essay'), plan.names]).toEqual(['pale', 'gone', '']);
    expect(plan.openings).toEqual([]);
  });

  it('a matching work without a name takes one, and the pale name it crosses leaves', () => {
    expect('crowd' in marks.placed).toBe(false);
    const plan = planRecede(marks, new Set(['crowd', 'lone']));
    expect(ids(plan.names)).toEqual(['crowd']);
    expect(plan.name('tall')).toBe('gone');
    expect(plan.work('tall')).toBe('pale'); // its beacon stays
    expect(plan.name('lone')).toBe('');
  });

  it('a new name keeps off those that stand, or is not set', () => {
    const plan = planRecede(marks, new Set(peaks.map((p) => p.id)));
    for (const id of ids(plan.names)) expect(id in marks.placed).toBe(false);
    for (const p of peaks) expect(plan.name(p.id)).toBe('');
    // With the whole sheet taken, there is no room for any.
    const full = { ...marks, names: { ...marks.names, opts: { ...opts, obstacles: [{ x1: 0, y1: 0, x2: 1000, y2: 620 }] } } };
    expect(planRecede(full, new Set(['crowd'])).names).toBe('');
  });

  it('the veil is the paper, masked, under ids of its own', () => {
    const svg = veilSvg([{ x: 1, y: 2, r: 3 }], { width: 1000, height: 620 }, 7);
    expect(svg).toContain('cx="1.0" cy="2.0" r="3.0"');
    expect(svg.match(/-7"/g)).toHaveLength(2);
    expect(svg.match(/#veil-(?:edge|open)-7\)/g)).toHaveLength(2);
    expect(svg).toContain('fill="#FDFCF9"');
  });
});

/** An element, as much of one as the module asks for. */
class El {
  /** @param {Record<string, string>} attrs @param {El[]} children */
  constructor(attrs = {}, children = []) {
    this.attrs = attrs;
    this.classes = new Set((attrs.class ?? '').split(' ').filter(Boolean));
    /** @type {El[]} */
    this.children = [];
    /** @type {El | null} */
    this.parent = null;
    this.html = '';
    for (const c of children) this.add(c);
    this.classList = {
      add: (/** @type {string} */ c) => void this.classes.add(c),
      remove: (/** @type {string} */ c) => void this.classes.delete(c),
      toggle: (/** @type {string} */ c, /** @type {boolean} */ on) => void (on ? this.classes.add(c) : this.classes.delete(c)),
    };
  }
  /** @param {El} c */
  add(c) { c.parent = this; this.children.push(c); }
  /** @param {string} s @returns {boolean} */
  is(s) { return s[0] === '#' ? this.attrs.id === s.slice(1) : s[0] === '.' ? this.classes.has(s.slice(1)) : s.slice(1, -1) in this.attrs; }
  /** @param {string} n */
  getAttribute(n) { return this.attrs[n] ?? null; }
  /** @param {string} s @returns {El[]} */
  querySelectorAll(s) { return this.children.flatMap((c) => [...(c.is(s) ? [c] : []), ...c.querySelectorAll(s)]); }
  /** @param {string} s */
  querySelector(s) { return this.querySelectorAll(s)[0] ?? null; }
  /** @param {string} s @returns {El | null} */
  closest(s) { return this.is(s) ? this : (this.parent?.closest(s) ?? null); }
  /** @returns {El | null} */
  get lastElementChild() { return this.children.at(-1) ?? null; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  /** @param {string} _where @param {string} html one group and what is in it */
  insertAdjacentHTML(_where, html) {
    const g = new El({ class: /** @type {string} */ (html.match(/^<g class="([^"]*)"/)?.[1]) }, ids(html).map((id) => new El({ 'data-work': id })));
    g.html = html;
    this.add(g);
  }
}

const sheet = { width: 1000, height: 620 };
/** An animation that ends when the test says. */
const animation = () => {
  let end = () => {};
  let fail = () => {};
  const finished = /** @type {Promise<void>} */ (new Promise((yes, no) => { end = () => yes(); fail = () => no(new Error('cancelled')); }));
  return { finished, end: () => end(), fail: () => fail(), currentTime: 0 };
};
const stage = (animationName = 'other') => {
  const beacon = new El({ 'data-work': 'tall' });
  const houses = new El({ 'data-work': 'essay' });
  const trail = new El({ 'data-ends': 'essay tall' });
  const name = new El({ 'data-work': 'tall' });
  const range = new El({ 'data-range': 'far' });
  const heights = new El({ id: 'plate-elevations' });
  const veil = new El({ id: 'plate-veil' });
  const names = new El({ id: 'plate-names' }, [name, range]);
  const map = new El({ id: 'map', role: 'img' }, [new El({ id: 'plate-terrain' }, [veil, heights, trail, houses, beacon, names])]);
  const frame = new El({}, [map]);
  /** The copies made, each with how the beacon stood in it, its breath and its fade. @type {{ el: El, beacon: string, beat: { animationName: string, currentTime: number, pause: () => void }, fade: ReturnType<typeof animation> | null }[]} */
  const copies = [];
  const breath = { animationName, currentTime: 1234, playState: 'running', pause: () => { breath.playState = 'paused'; }, play: () => { breath.playState = 'running'; } };
  const still = { currentTime: 9, playState: 'paused', pause: () => undefined, play: () => { still.playState = 'running'; } };
  /** @type {any} what the module asks of the map, over the stand-in */
  const mapEl = Object.assign(map, {
    getAnimations: () => [breath, still],
    after: (/** @type {El} */ el) => { el.parent = frame; frame.children.splice(1, 0, el); },
    cloneNode: () => {
      const el = new El({ id: 'map', role: 'img' });
      /** @type {(typeof copies)[number]} */
      const copy = { el, beacon: stands(beacon), beat: { animationName, currentTime: 0, pause: vi.fn() }, fade: null };
      copies.push(copy);
      return Object.assign(el, {
        setAttribute: (/** @type {string} */ k, /** @type {string} */ v) => { el.attrs[k] = v; },
        removeAttribute: (/** @type {string} */ k) => { delete el.attrs[k]; },
        getAnimations: () => [copy.beat],
        animate: () => (copy.fade = animation()),
      });
    },
  });
  /** @type {(() => void)[]} */
  const waiting = [];
  const recede = createRecede(mapEl, { painted: (then) => void waiting.push(then) });
  const stands = (/** @type {El} */ el) => [...el.classes].join(' ');
  const paint = () => { for (const then of waiting.splice(0)) then(); };
  return { breath, still, recede, frame, copies, paint, beacon, houses, trail, name, range, heights, veil, names, stands };
};
const settled = () => new Promise((done) => { setTimeout(done, 0); });

describe('setting it on the map', () => {
  it('sets every mark, and puts every one back', () => {
    const s = stage();
    s.recede.set(marks, new Set(['crowd']), sheet, false);
    expect([s.beacon, s.houses, s.trail, s.name, s.range, s.heights].map(s.stands)).toEqual(['pale', 'gone', 'gone', 'gone', 'pale', 'pale']);
    expect(s.veil.children.map(s.stands)).toEqual(['veil']);
    expect(s.names.lastElementChild?.children.map((/** @type {El} */ c) => [c.attrs['data-work'], s.stands(c)])).toEqual([['crowd', '']]);
    s.recede.set(marks, new Set(['crowd', 'lone']), sheet, false); // again: one veil, and the name set late is not taken for the plate's
    expect(s.veil.children).toHaveLength(1);
    expect(s.names.children).toHaveLength(3);
    s.recede.set(marks, null, sheet, false);
    expect([s.beacon, s.houses, s.trail, s.name, s.range, s.heights].map(s.stands)).toEqual(['', '', '', '', '', '']);
    expect(s.veil.children).toEqual([]);
    expect(s.names.children).toHaveLength(2);
    expect(s.copies).toEqual([]); // nothing was asked to ease
  });

  it('changes once, under a copy of the map as it was, which fades when the change is painted', async () => {
    const s = stage();
    s.recede.set(marks, new Set(['lone']), sheet, true);
    const [copy] = s.copies;
    expect([copy.beacon, s.stands(s.beacon)]).toEqual(['', 'pale']);
    expect(copy.el.attrs).toEqual({ id: 'map-before', 'aria-hidden': 'true' });
    expect(copy.beat.currentTime).toBe(1234);
    expect(copy.fade).toBeNull();
    expect(s.breath.playState).toBe('paused');
    s.paint();
    expect(copy.fade).not.toBeNull();
    copy.fade?.end();
    await settled();
    expect(s.frame.children).toHaveLength(1);
    expect([s.breath.playState, s.still.playState]).toEqual(['running', 'paused']); // only what it held goes on
  });

  it('matches the copied beacon phase without taking playback control from CSS', () => {
    const s = stage('emgBeacon');
    s.recede.set(marks, new Set(['lone']), sheet, true);
    const [copy] = s.copies;
    expect(copy.beat.currentTime).toBe(s.breath.currentTime);
    expect(copy.beat.pause).not.toHaveBeenCalled();
    expect(s.breath.playState).toBe('running'); // the stand-in does not apply CSS
    s.recede.finish();
  });

  it('a chip pressed while a copy fades lays the next beneath it, and no more than two stand', async () => {
    const s = stage();
    for (const id of ['tall', 'lone', 'crowd']) {
      s.recede.set(marks, new Set([id]), sheet, true);
      s.paint();
    }
    const [first, second, third] = s.copies;
    expect(s.frame.children.slice(1)).toEqual([third.el, second.el]);
    first.fade?.fail(); // gone already
    second.fade?.fail();
    third.fade?.end();
    await settled();
    expect(s.frame.children).toHaveLength(1);
  });

  it('has done with every copy when it is told to', () => {
    const s = stage();
    s.recede.set(marks, new Set(['tall']), sheet, true);
    s.recede.finish();
    s.paint(); // too late for it
    expect(s.copies[0].fade).toBeNull();
    expect(s.breath.playState).toBe('running');
    expect(s.frame.children).toHaveLength(1);
    expect(s.stands(s.beacon)).toBe('');
    expect(s.stands(s.houses)).toBe('gone');
  });

  it('a map without the places for them is left alone', () => {
    const bare = new El({}, []);
    const recede = createRecede(/** @type {any} the stand-in has what the module asks for */ (bare), { painted: () => undefined });
    expect(() => recede.set(marks, new Set(['tall']), sheet, false)).not.toThrow();
    expect(bare.children).toEqual([]);
  });
});

it("the styles hold Andrew's setting, and the copy stands on the sheet's own paper", () => {
  const css = readFileSync('styles.css', 'utf8');
  expect(css).toContain('--veil: 0.65;');
  const copy = css.slice(css.indexOf('#map-before {'));
  expect(copy.slice(0, copy.indexOf('}'))).toContain('background: var(--sheet-paper);');
});
