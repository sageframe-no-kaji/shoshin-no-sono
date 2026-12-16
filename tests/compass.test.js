/**
 * The turning compass (ho-08.67), against a stand-in for its box: where it
 * lies, how it slows, and that a map overtaken by another leaves it alone.
 */
import { describe, expect, it } from 'vitest';
import { angleAt, compassBox, compassSvg, createCompass, settleFrom, SLOWING, TURN_MS } from '../src/compass.js';
import { roseLayerSvg } from '../src/plate.js';
import { LANDED_TUNERS } from '../src/landed.js';

/** A box with just enough of an element, its animations run by hand. */
function box() {
  /** @type {any[]} */
  const played = [];
  const animates = (/** @type {string} */ name) => (/** @type {any} */ keyframes, /** @type {any} */ timing) => {
    /** @type {any} */
    const a = { name, keyframes, timing, state: 'playing', currentTime: 0 };
    a.finished = new Promise((resolve, reject) => {
      a.finish = () => { a.state = 'finished'; resolve(a); };
      a.cancel = () => { a.state = 'cancelled'; reject(new Error('cancelled')); };
    });
    a.finished.catch(() => undefined);
    played.push(a);
    return a;
  };
  const points = { animate: animates('points') };
  const el = {
    style: /** @type {Record<string, string>} */ ({}), hidden: true, innerHTML: '',
    querySelector: () => points,
    animate: animates('box'),
    getAnimations: () => played.filter((a) => a.name === 'box' && a.state === 'playing'),
  };
  /** @type {Array<() => void>} */
  const waiting = [];
  const compass = createCompass(/** @type {any} */ (el), (fn) => { waiting.push(fn); });
  return {
    el, played, compass,
    paint: () => waiting.splice(0).forEach((fn) => fn()),
    tick: () => new Promise((r) => setTimeout(r)),
    now: () => played.map((a) => `${a.name} ${a.state}`),
  };
}

describe('the compass at rest', () => {
  it("is drawn as the plate's own rose, in its own place on the sheet", () => {
    const drawing = compassSvg(42).replace(/<\/?svg[^>]*>/g, '');
    expect(drawing).toBe(roseLayerSvg(/** @type {any} only the seed is read */ ({ seed: 42 }), LANDED_TUNERS));
    expect(compassBox()).toEqual({ left: '90.4800%', top: '84.6452%', width: '8.5200%', height: '13.7419%' });
  });

  it('stops on an eighth of a turn, with room to slow down, from any angle', () => {
    for (let angle = 0; angle < 360; angle += 0.5) {
      const { to, ms } = settleFrom(angle);
      expect(to % 45).toBe(0);
      expect(to - angle).toBeGreaterThanOrEqual(22.5);
      expect(to - angle).toBeLessThan(67.5);
      // Twice the time full speed would take: what SLOWING needs to start at full speed.
      expect(ms / TURN_MS).toBeCloseTo((2 * (to - angle)) / 360, 10);
    }
    const [x1, y1] = SLOWING.match(/[\d.]+/g)?.map(Number) ?? [];
    expect(y1 / x1).toBeCloseTo(2, 2);
  });

  it('knows its angle after any number of turns', () => {
    expect(angleAt(0)).toBe(0);
    expect(angleAt(TURN_MS * 3 + TURN_MS / 4)).toBe(90);
  });
});

describe('the compass while a map draws', () => {
  it('turns, then slows from where it stands once the plate is painted, fades and is gone', async () => {
    const b = box();
    b.compass.turn(42);
    expect(b.el.hidden).toBe(false);
    expect(b.played[0].timing.iterations).toBe(Infinity);
    b.compass.settle();
    b.played[0].currentTime = TURN_MS / 4; // the page's clock catches up as the plate is painted
    expect(b.now()).toEqual(['points playing']);
    b.paint();
    expect(b.now()).toEqual(['points cancelled', 'points playing']);
    expect(b.played[1].keyframes).toEqual([{ transform: 'rotate(90deg)' }, { transform: 'rotate(135deg)' }]);
    b.played[1].finish();
    await b.tick();
    expect(b.el.hidden).toBe(false);
    b.played[2].finish();
    await b.tick();
    expect([b.el.hidden, b.el.innerHTML]).toEqual([true, '']);
    expect(b.played[2].state).toBe('cancelled'); // nothing is left holding it unseen
  });

  it('another map asked for while it turns keeps it turning from where it stands', () => {
    const b = box();
    b.compass.turn(1);
    b.played[0].currentTime = 1234;
    b.compass.settle();
    b.compass.turn(2);
    expect(b.played[1].currentTime).toBe(1234);
    b.paint(); // the first map's rest comes late
    expect(b.now()).toEqual(['points cancelled', 'points playing']);
  });

  it('another map asked for while it slows, or while it fades, has the compass to itself', async () => {
    for (const fading of [false, true]) {
      const b = box();
      b.compass.turn(1);
      b.compass.settle();
      b.paint();
      if (fading) {
        b.played[1].finish();
        await b.tick();
      }
      b.compass.turn(2);
      if (!fading) b.played[1].finish();
      await b.tick();
      expect(b.el.hidden).toBe(false);
      expect(b.played.at(-1).state).toBe('playing');
      expect(b.el.getAnimations()).toEqual([]);
    }
  });

  it('is never shown for a map that comes straight to rest', () => {
    const b = box();
    b.compass.clear();
    b.compass.settle();
    b.paint();
    expect([b.el.hidden, b.played]).toEqual([true, []]);
  });
});
