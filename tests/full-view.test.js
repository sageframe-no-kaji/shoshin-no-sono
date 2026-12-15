/**
 * The full view (ho-08.66), against stand-ins for the page: what is lifted,
 * what is made inert, where focus goes, that nothing fades in before it has
 * been painted, and that the way back is whole however it is taken.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createFullView, FULL_MS, paintedBy } from '../src/full-view.js';

/** A page with just enough of each element, its fades run by hand. */
function page({ reduced = false } = {}) {
  /** @type {string[]} */
  const log = [];
  /** @type {any[]} */
  const fades = [];
  /** @type {Array<() => void>} */
  const waiting = [];
  const element = (/** @type {string} */ name) => {
    /** @type {Map<string, string>} */
    const attributes = new Map();
    return {
      name, attributes, inert: false, hidden: false, style: { minHeight: '' },
      getBoundingClientRect: () => ({ height: 640 }),
      setAttribute: (/** @type {string} */ k, /** @type {string} */ v) => { attributes.set(k, v); },
      removeAttribute: (/** @type {string} */ k) => { attributes.delete(k); },
      showPopover: () => log.push(`show ${attributes.get('popover')}`),
      hidePopover: () => log.push('hide'),
      focus: () => log.push(`focus ${name}`),
      animate: (/** @type {any} */ keyframes, /** @type {any} */ timing) => {
        /** @type {any} */
        const a = { name, keyframes, way: timing.direction === 'reverse' ? 'out' : 'in', timing, state: 'playing' };
        a.finished = new Promise((resolve, reject) => { a.finish = () => resolve(a); a.cancel = () => { a.state = 'cancelled'; reject(new Error('cancelled')); }; });
        a.finished.catch(() => undefined);
        a.pause = () => { a.state = 'paused'; };
        a.play = () => { a.state = 'playing'; };
        fades.push(a);
        return a;
      },
    };
  };
  const els = { well: element('well'), frame: element('frame'), sheet: element('sheet'), bar: element('bar'), closeButton: element('close') };
  els.bar.hidden = true;
  const beneath = [element('header'), element('filters'), element('column')];
  const view = createFullView(/** @type {any} */ ({
    ...els, beneath: () => beneath, reducedMotion: () => reduced,
    painted: (/** @type {() => void} */ fn) => { waiting.push(fn); }, giveFocusBack: () => log.push('focus back'),
  }));
  const paint = () => waiting.splice(0).forEach((fn) => fn());
  /** Every fade that is playing comes to its end. */
  const end = async () => { fades.filter((f) => f.state === 'playing').forEach((f) => f.finish()); await new Promise((r) => setTimeout(r)); };
  const now = () => fades.map((f) => `${f.name} ${f.way} ${f.state}`);
  return { ...els, beneath, view, log, fades, paint, end, now };
}

const atRest = (/** @type {ReturnType<typeof page>} */ p) => {
  expect(p.view.isOpen()).toBe(false);
  expect([...p.well.attributes]).toEqual([]);
  expect(p.bar.hidden).toBe(true);
  expect(p.sheet.style.minHeight).toBe('');
  expect(p.beneath.map((b) => b.inert)).toEqual([false, false, false]);
};

describe('the full view', () => {
  it('lifts the well over the page: the rest inert, the sheet as tall as it was, focus on Close', () => {
    const p = page();
    p.view.open();
    p.view.open();
    expect(p.view.isOpen()).toBe(true);
    expect(p.log).toEqual(['show manual', 'focus close']);
    expect(p.beneath.every((b) => b.inert)).toBe(true);
    expect([p.well.inert, p.frame.inert, p.sheet.inert]).toEqual([false, false, false]);
    expect(p.sheet.style.minHeight).toBe('640px');
    expect(p.bar.hidden).toBe(false);
    expect(p.well.attributes.get('aria-modal')).toBe('true');
    expect(p.well.attributes.get('role')).toBe('dialog');
  });

  it('fades in once it has been painted; fades out, and then the map fades in on the page', async () => {
    const p = page();
    p.view.open();
    expect(p.now()).toEqual(['well in paused']);
    expect(p.fades[0].keyframes[0].opacity).toBeGreaterThan(0); // painted, though it cannot be seen
    expect(p.fades[0].timing.duration).toBe(FULL_MS);
    p.paint();
    expect(p.now()).toEqual(['well in playing']);
    await p.end();
    expect(p.now()).toEqual(['well in cancelled']); // nothing is left holding it
    p.view.close();
    p.view.close();
    expect(p.now().slice(1)).toEqual(['well out playing']);
    expect(p.log).not.toContain('hide');
    await p.end();
    atRest(p);
    expect(p.log.slice(2)).toEqual(['focus back', 'hide']); // focus first, while the button it goes to can take it
    expect(p.now().slice(1)).toEqual(['well out cancelled', 'frame in paused']);
    p.paint();
    await p.end();
    expect(p.now().at(-1)).toBe('frame in cancelled');
  });

  it('fades by opacity alone: to move or scale the map would have it painted again', () => {
    const p = page();
    p.view.open();
    for (const f of p.fades) for (const k of f.keyframes) expect(Object.keys(k)).toEqual(['opacity']);
  });

  it('opened again while the map is still fading in on the page', async () => {
    const p = page();
    p.view.open();
    p.view.close();
    await p.end();
    p.view.open();
    expect(p.view.isOpen()).toBe(true);
    expect(p.now()).toEqual(['well in cancelled', 'well out cancelled', 'frame in cancelled', 'well in paused']);
    p.paint();
    expect(p.now().at(-1)).toBe('well in playing');
    expect(p.now().filter((f) => f.endsWith('playing'))).toHaveLength(1);
  });

  it('with reduced motion it opens and closes at once, as often as asked', () => {
    const p = page({ reduced: true });
    for (let i = 0; i < 2; i++) {
      p.view.open();
      expect(p.view.isOpen()).toBe(true);
      p.view.close();
      atRest(p);
    }
    expect(p.fades).toEqual([]);
  });

  it('closes at once when the page is about to turn, even on its way out, and does nothing at rest', () => {
    const p = page();
    p.view.close(true);
    expect(p.log).toEqual([]);
    p.view.open();
    p.view.close();
    expect(p.view.isOpen()).toBe(true);
    p.view.close(true);
    atRest(p);
    expect(p.now().every((f) => f.endsWith('cancelled'))).toBe(true);
  });

  it('is asked to make inert the page’s containers alone, never the map’s sheet', () => {
    const main = readFileSync('src/main.js', 'utf8');
    const list = main.match(/beneath: \(\) => \[(.+)\],/)?.[1] ?? '';
    expect(list).toMatch(/masthead-row.*filtersEl.*turnEl\.parentElement/);
    expect(list).not.toMatch(/map/i);
  });
});

describe('waiting for a painting', () => {
  /** Run `paintedBy` through frames at these times. @param {number[]} times @returns {number | null} when it called back */
  const calledAt = (times) => {
    let now = 0;
    /** @type {Array<() => void>} */
    const queue = [];
    /** @type {number | null} */
    let at = null;
    paintedBy({ now: () => now, frame: (fn) => queue.push(fn) })(() => { at = now; });
    for (const t of times) {
      now = t;
      queue.splice(0).forEach((fn) => fn());
    }
    return at;
  };

  it('passes the quick frames, the long one, and goes on the first quick one after it', () => {
    expect(calledAt([16, 33, 60, 524, 540, 556])).toBe(540);
  });

  it('where nothing is long it waits a moment and no more', () => {
    expect(calledAt([16, 33, 50, 66, 83, 100, 116, 133, 150])).toBe(133);
  });

  it('on a machine where every frame is long it gives up waiting', () => {
    expect(calledAt([300, 600, 900, 1200, 1400, 1600, 1900])).toBe(1600);
  });
});
