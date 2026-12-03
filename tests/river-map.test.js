import { describe, it, expect } from 'vitest';
import { riversSvg, smoothRiver } from '../src/river-map.js';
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
