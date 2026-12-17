/**
 * The turn of a sheet (ho-08.66), against stand-ins for the sheet and its
 * faces: while no turn is running, a face turned away cannot be seen, however the
 * turn ended; and while one is, both faces have their opacity.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createTurn, stilled, TURN_LIMIT, TURNED_AWAY } from '../src/turn.js';

/** A sheet of three faces, its turns and its timers run by hand. */
function page({ reduced = false } = {}) {
  /** @type {any[]} */
  const running = [];
  /** @type {Array<{ fn: () => void, ms: number }>} */
  const timers = [];
  const style = { transition: '', get transform() { return this.to; }, to: '', set transform(/** @type {string} */ v) {
    // A new turn takes the place of the one running, which is cancelled.
    running.splice(0).forEach((a) => a.cancel());
    this.to = v;
    if (reduced || this.transition === 'none') return;
    /** @type {any} */
    const a = {};
    a.finished = new Promise((resolve, reject) => {
      a.finish = () => { running.splice(running.indexOf(a), 1); resolve(a); };
      a.cancel = () => reject(new Error('cancelled'));
    });
    running.push(a);
  } };
  const faces = [0, 1, 2].map(() => ({ style: { opacity: '' } }));
  const sheet = { style, offsetWidth: 1, getAnimations: () => [...running] };
  const turn = createTurn(/** @type {any} */ (sheet), /** @type {any} */ (faces), (fn, ms) => timers.push({ fn, ms }));
  const to = (/** @type {number} */ i, immediate = false) => turn.to(/** @type {any} */ (faces[i]), 180 * i, immediate);
  const opacities = () => faces.map((f) => (f.style.opacity === TURNED_AWAY ? 'away' : f.style.opacity)).join(' ');
  const settle = () => new Promise((r) => setTimeout(r));
  return { turn, to, sheet, running, timers, opacities, settle };
}

describe('a face turned away cannot be seen while no turn is running', () => {
  it('on arrival, with no turn played', () => {
    const p = page();
    p.to(0, true);
    expect(p.opacities()).toBe('1 away away');
    expect(p.sheet.style.transform).toBe('rotateY(0deg)');
    expect(p.sheet.style.transition).toBe('');
    expect(p.timers).toEqual([]);
  });

  it('through a turn both faces show, and the one that left goes as it ends', async () => {
    const p = page();
    p.to(0, true);
    p.to(1);
    expect(p.opacities()).toBe('1 1 1');
    await p.settle();
    expect(p.opacities()).toBe('1 1 1');
    p.running[0].finish();
    await p.settle();
    expect(p.opacities()).toBe('away 1 away');
  });

  it('a turn overtaken by another takes nothing from it', async () => {
    const p = page();
    p.to(0, true);
    p.to(1);
    p.to(2);
    await p.settle();
    p.timers[0].fn(); // the first turn's own limit
    expect(p.opacities()).toBe('1 1 1');
    p.running[0].finish();
    await p.settle();
    expect(p.opacities()).toBe('away away 1');
  });

  it('where motion is reduced, at once', () => {
    const p = page({ reduced: true });
    p.to(0, true);
    p.to(1);
    expect(p.opacities()).toBe('away 1 away');
  });

  it('when the browser never says the turn is over, at a limit well past it', () => {
    const p = page();
    p.to(0, true);
    p.to(1);
    expect(p.timers.map((t) => t.ms)).toEqual([TURN_LIMIT]);
    const turn = Number(readFileSync('styles.css', 'utf8').match(/--turn: (\d+)ms/)?.[1]);
    expect(TURN_LIMIT).toBeGreaterThanOrEqual(2 * turn);
    p.timers[0].fn();
    expect(p.opacities()).toBe('away 1 away');
  });

  it('when the page is left in the middle of a turn, at once', () => {
    const p = page();
    p.turn.finish(); // nothing has turned yet: the styles stand
    expect(p.opacities()).toBe('  ');
    p.to(0, true);
    p.to(1);
    p.turn.finish();
    expect(p.running).toEqual([]);
    expect(p.opacities()).toBe('away 1 away');
  });
});

it('the page turns its sheets by this rule alone, and the Table’s map arrives by it', () => {
  const main = readFileSync('src/main.js', 'utf8');
  expect(main).toContain('createTurn(turnEl, columnFaces, later)');
  expect(main).toContain('createTurn(mapTurnEl, [mapSheetEl, tableSheetEl], later)');
  expect(main).not.toMatch(/(turnEl|mapTurnEl)\.style|\.style\.opacity/);
  expect(main).toMatch(/'pageswap', \(\) => \{[^}]*mapTurn\.finish\(\);\s*columnTurn\.finish\(\);/);
  expect(readFileSync('styles.css', 'utf8')).toMatch(/^\.table-sheet \{\s*transform: rotateY\(180deg\);\s*opacity: 0\.001;\s*\}/m);
  // At 0 WebKit drops the layer, and paints the whole map again before the next turn is seen; at this no ink shows.
  expect(TURNED_AWAY).toBe('0.001');
});

it('a face keeps what it carries, so nothing on it shows through its back', () => {
  expect(readFileSync('styles.css', 'utf8').match(/^\.face \{([^}]*)\}/m)?.[1]).toContain('isolation: isolate;');
});

describe('stilled: when the sheets have stopped moving (ho-09)', () => {
  /** An element with animations run by hand. */
  const moving = () => {
    /** @type {any[]} */
    const anims = [];
    const add = () => {
      /** @type {any} */
      const a = {};
      a.finished = new Promise((resolve, reject) => {
        a.finish = () => resolve(a);
        a.cancel = () => reject(new Error('cancelled'));
      });
      anims.push(a);
      return a;
    };
    return { el: { getAnimations: () => [...anims] }, add };
  };

  it('is null where nothing moves, and where there is no element', () => {
    expect(stilled([moving().el, null, undefined])).toBeNull();
  });

  it('settles only once every movement has finished or been cancelled', async () => {
    const column = moving();
    const sheet = moving();
    const turn = column.add();
    const other = sheet.add();
    const still = stilled([column.el, sheet.el]);
    expect(still).not.toBeNull();
    let done = false;
    void still?.then(() => { done = true; });
    turn.finish();
    await new Promise((r) => setTimeout(r));
    expect(done).toBe(false);
    other.cancel();
    await new Promise((r) => setTimeout(r));
    expect(done).toBe(true);
  });
});
