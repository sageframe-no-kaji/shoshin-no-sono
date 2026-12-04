import { describe, it, expect } from 'vitest';
import { riversSvg, smoothRiver, deltaPath } from '../src/river-map.js';
import { REGISTER } from '../src/register.js';

const line = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => ({ x: i * 4, y: (i % 2) * 4 }));

describe('smoothRiver', () => {
  it('holds the endpoints and rounds the corners between', () => {
    const pts = line(6);
    const out = smoothRiver(pts);
    expect(out[0]).toEqual(pts[0]);
    expect(out[out.length - 1]).toEqual(pts[pts.length - 1]);
    expect(out.length).toBeGreaterThan(pts.length);
    // A two-point river has no corner to cut.
    expect(smoothRiver(pts.slice(0, 2))).toEqual(pts.slice(0, 2));
  });

  it('passes through a held route point, and draws the route itself between held neighbours (review F4)', () => {
    const has = (/** @type {{x:number,y:number}[]} */ out, /** @type {{x:number,y:number}} */ p) => out.some((q) => q.x === p.x && q.y === p.y);
    // Route point 2 is not a stride point: unheld, the line cuts past it.
    const free = line(9);
    expect(has(smoothRiver(free), free[2])).toBe(false);
    const held = line(9).map((p, i) => (i === 2 ? { ...p, hold: true } : p));
    const out = smoothRiver(held);
    expect(has(out, free[2])).toBe(true);
    // The marker is the hydrology's; it does not leak into the drawn points.
    expect(out.every((p) => Object.keys(p).join() === 'x,y')).toBe(true);
    // Every point held: no corner is cut anywhere, the line IS the route.
    expect(smoothRiver(line(9).map((p) => ({ ...p, hold: true })))).toEqual(line(9));
    // The held point is in the path that ships.
    expect(riversSvg([{ pts: held }])).toContain('L8.0 0.0');
  });

  it('returns its vertices at the precision the path is written at', () => {
    const out = smoothRiver(Array.from({ length: 13 }, (_, i) => ({ x: i * 4.37, y: (i % 3) * 3.11 })));
    for (const p of out.slice(1, -1)) {
      expect(p.x).toBe(Number(p.x.toFixed(1)));
      expect(p.y).toBe(Number(p.y.toFixed(1)));
    }
    const d = riversSvg([{ pts: Array.from({ length: 13 }, (_, i) => ({ x: i * 4.37, y: (i % 3) * 3.11 })) }]);
    for (const p of out) expect(d).toContain(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  });
});

describe('riversSvg', () => {
  it('draws nothing with the dial at zero, with no rivers, or for a river of one point', () => {
    expect(riversSvg([{ pts: line(8) }], { ink: 0 })).toBe('');
    expect(riversSvg([])).toBe('');
    expect(riversSvg([{ pts: line(1) }])).toBe('');
  });

  it('draws every casing before any ink, in the water ink, tapering from spring to mouth', () => {
    const svg = riversSvg([{ pts: line(30) }, { pts: line(12) }], { springWeight: 0.4, mouthWeight: 2, clear: 1 });
    const lastCasing = svg.lastIndexOf(`stroke="${REGISTER.paper}"`);
    const firstInk = svg.indexOf(`stroke="${REGISTER.freshWater}"`);
    expect(lastCasing).toBeGreaterThan(-1);
    expect(firstInk).toBeGreaterThan(lastCasing);
    expect(svg).toContain('stroke-width="4.00"'); // casing = mouth weight + 2 × clear
    const widths = [...svg.matchAll(new RegExp(`stroke="${REGISTER.freshWater}" stroke-width="([\\d.]+)"`, 'g'))].map((m) => Number(m[1]));
    const first = widths.slice(0, 14);
    expect(first[0]).toBeLessThan(first[first.length - 1]);
    expect([...first].sort((a, b) => a - b)).toEqual(first);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(0.4);
    expect(Math.max(...widths)).toBeLessThanOrEqual(2);
  });

  it('scales the layer by the master ink and falls back to the session-11 weights', () => {
    expect(riversSvg([{ pts: line(8) }], { ink: 0.5 })).toContain('opacity="0.50"');
    const svg = riversSvg([{ pts: line(3) }]);
    expect(svg).toContain('opacity="1.00"');
    expect(svg).toContain('stroke-width="4.00"'); // 1.6 + 2 × 1.2
  });
});

describe('the delta', () => {
  const straight = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => ({ x: 100, y: i * 2 }));

  it('fans the last reach into two side channels that land either side of the mouth', () => {
    const pts = straight(40);
    const d = deltaPath(pts, 10);
    const ends = [...d.matchAll(/Q[\d.-]+ [\d.-]+ ([\d.-]+) ([\d.-]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    expect(ends).toHaveLength(2);
    ends.sort((a, b) => a.x - b.x);
    expect(ends[0].x).toBeLessThan(100);
    expect(ends[1].x).toBeGreaterThan(100);
    expect(ends[0].y).toBeCloseTo(78, 0);
    // Both leave the main channel at the same split point, upstream of the mouth.
    const starts = [...d.matchAll(/M([\d.-]+) ([\d.-]+)/g)].map((m) => Number(m[2]));
    expect(starts[0]).toBe(starts[1]);
    expect(starts[0]).toBeLessThan(78);
    // A river shorter than half the fan does not split.
    expect(deltaPath(straight(2), 10)).toBe('');
  });

  it('is drawn only for rivers that reach the sea on the sheet, and only when the dial is up', () => {
    const pts = straight(40);
    const fanned = riversSvg([{ pts, mouth: 'sea' }], { delta: 10, sheet: { width: 400, height: 400 } });
    expect(fanned).toContain('Q');
    expect(riversSvg([{ pts, mouth: 'sea' }], { delta: 0 })).not.toContain('Q');
    expect(riversSvg([{ pts, mouth: 'lake' }], { delta: 10 })).not.toContain('Q');
    // A river that leaves the map at its edge runs off the sheet with no delta.
    expect(riversSvg([{ pts, mouth: 'sea' }], { delta: 10, sheet: { width: 400, height: 78 } })).not.toContain('Q');
    expect(riversSvg([{ pts: [{ x: 0.5, y: 5 }, { x: 0.5, y: 30 }], mouth: 'sea' }], { delta: 10, sheet: { width: 400, height: 400 } })).not.toContain('Q');
    expect(riversSvg([{ pts: [{ x: 399.5, y: 5 }, { x: 399.5, y: 30 }], mouth: 'sea' }], { delta: 10, sheet: { width: 400, height: 400 } })).not.toContain('Q');
    expect(riversSvg([{ pts: [{ x: 50, y: 30 }, { x: 50, y: 0.5 }], mouth: 'sea' }], { delta: 10, sheet: { width: 400, height: 400 } })).not.toContain('Q');
  });
});
