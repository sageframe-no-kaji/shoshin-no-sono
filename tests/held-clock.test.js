/** The clock that can be held (ho-08.67): held, nothing comes due; let go, it goes on from where it stood. */
import { describe, expect, it, vi } from 'vitest';
import { createHeldClock } from '../src/held-clock.js';

function page() {
  let now = 0;
  let id = 0;
  /** @type {Map<number, { at: number, fn: () => void }>} */
  const timers = new Map();
  /** @type {Array<() => void>} */
  let frames = [];
  const real = {
    now: () => now,
    later: (/** @type {() => void} */ fn, /** @type {number} */ ms) => { timers.set(++id, { at: now + ms, fn }); return id; },
    clear: (/** @type {any} */ h) => { timers.delete(h); },
    frame: (/** @type {() => void} */ fn) => frames.push(fn),
  };
  return {
    clock: createHeldClock(real), timers,
    pass(/** @type {number} */ ms) {
      now += ms;
      for (const [h, t] of [...timers]) if (t.at <= now) { timers.delete(h); t.fn(); }
    },
    paint() { const due = frames; frames = []; due.forEach((fn) => fn()); },
  };
}

describe('a clock that can be held', () => {
  it('is the page\'s own until it is held', () => {
    const p = page();
    const fn = vi.fn();
    p.clock.later(fn, 100);
    p.clock.frame(fn);
    p.paint();
    p.pass(100);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(p.clock.now()).toBe(100);
  });

  it('held, its time stands still and nothing comes due; let go, what was left of each wait is waited', () => {
    const p = page();
    const timer = vi.fn();
    const frame = vi.fn();
    p.clock.later(timer, 100);
    p.clock.frame(frame);
    p.pass(40);
    p.clock.hold();
    p.clock.hold();
    p.paint(); // the browser's frame, asked for before
    p.pass(5000);
    expect([p.clock.now(), timer.mock.calls.length, frame.mock.calls.length, p.timers.size]).toEqual([40, 0, 0, 0]);
    p.clock.release();
    p.clock.release();
    p.paint();
    expect(frame).toHaveBeenCalledTimes(1);
    p.pass(59);
    expect(timer).not.toHaveBeenCalled();
    p.pass(1);
    expect(timer).toHaveBeenCalledTimes(1);
    expect(p.clock.now()).toBe(100);
  });

  it('what is asked for while it is held waits for it, and can be taken back', () => {
    const p = page();
    const wanted = vi.fn();
    const not = vi.fn();
    const before = p.clock.later(not, 10);
    p.clock.hold();
    p.clock.later(wanted, 10);
    const gone = p.clock.later(not, 10);
    p.clock.clear(gone);
    p.clock.clear(before);
    p.clock.release();
    p.clock.clear(p.clock.later(not, 5));
    p.pass(10);
    expect([wanted.mock.calls.length, not.mock.calls.length]).toEqual([1, 0]);
  });
});
