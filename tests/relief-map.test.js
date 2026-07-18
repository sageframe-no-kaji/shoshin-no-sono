import { describe, it, expect } from 'vitest';
import { reliefSvg } from '../src/relief-map.js';
import { REGISTER } from '../src/register.js';

/**
 * Build a tiny heightfield from an elevation function.
 * @param {(i: number, j: number) => number} fn
 * @param {number} [cols] @param {number} [rows] @param {number} [cell]
 * @returns {import('../src/field.js').Heightfield}
 */
const mkHf = (fn, cols = 11, rows = 11, cell = 4) => {
  const field = new Float64Array(cols * rows);
  let max = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = fn(i, j);
      field[j * cols + i] = v;
      if (v > max) max = v;
    }
  return { field, cols, rows, cell, width: (cols - 1) * cell, height: (rows - 1) * cell, max };
};

/** Count path starts in a d attribute for the given stroke color. @param {string} svg @param {string} color */
const pathFor = (svg, color) => {
  const m = new RegExp(`<path d="([^"]*)"[^>]*stroke="${color}"`).exec(svg);
  return m ? m[1] : null;
};

describe('reliefSvg — the pen-and-ink profile relief', () => {
  it('a flat sea draws only the water stroke; a flat plateau only the land stroke', () => {
    const seaOnly = reliefSvg(mkHf(() => 0));
    expect(pathFor(seaOnly.svg, REGISTER.waterInk)).toBeTruthy();
    expect(pathFor(seaOnly.svg, REGISTER.ink)).toBeNull();
    const landOnly = reliefSvg(mkHf(() => 5));
    expect(pathFor(landOnly.svg, REGISTER.ink)).toBeTruthy();
    expect(pathFor(landOnly.svg, REGISTER.waterInk)).toBeNull();
  });

  it('draws every sampled row when nothing occludes (11 rows at step 3 → 4 profiles)', () => {
    const { svg } = reliefSvg(mkHf(() => 5), { rowStep: 3 });
    const d = /** @type {string} */ (pathFor(svg, REGISTER.ink));
    expect((d.match(/M/g) ?? []).length).toBe(4);
  });

  it('a tall front wall hides every farther profile (the running horizon)', () => {
    const wall = mkHf((i, j) => (j === 10 ? 50 : 1));
    // shear 0: the oblique shift would otherwise (correctly) expose the back
    // rows around the wall's flank — here we isolate the horizon itself.
    const { svg } = reliefSvg(wall, { rowStep: 3, shear: 0 });
    const d = /** @type {string} */ (pathFor(svg, REGISTER.ink));
    expect((d.match(/M/g) ?? []).length).toBe(1); // only the wall itself
  });

  it('splits a shoreline row into water and land strokes that share the boundary', () => {
    const half = mkHf((i) => (i < 5 ? 0 : 6));
    const { svg } = reliefSvg(half, { rowStep: 20 }); // one row
    expect(pathFor(svg, REGISTER.waterInk)).toBeTruthy();
    expect(pathFor(svg, REGISTER.ink)).toBeTruthy();
  });

  it('sizes the viewBox from the field, the shear, and the exaggerated relief', () => {
    const r = reliefSvg(mkHf(() => 5), { shear: 90, zScale: 14 });
    expect(r.width).toBe(40 + 90);
    expect(r.height).toBeCloseTo(5 * 14 + 8 + 40 * 0.62 + 10, 5);
  });

  it('is deterministic and honors the weight dial', () => {
    const hf = mkHf((i, j) => (i + j) % 4);
    const a = reliefSvg(hf, { weight: 1.2 });
    expect(reliefSvg(hf, { weight: 1.2 }).svg).toBe(a.svg);
    expect(a.svg).toContain('stroke-width="1.20"');
  });
});
