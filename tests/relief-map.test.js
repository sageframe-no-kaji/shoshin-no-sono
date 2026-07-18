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

/** All d attributes drawn in the given stroke color. @param {string} svg @param {string} color */
const pathsFor = (svg, color) =>
  [...svg.matchAll(new RegExp(`<path d="([^"]*)"[^>]*stroke="${color}"`, 'g'))].map((m) => m[1]);

describe('reliefSvg — the shaded pen-and-ink profile relief', () => {
  it('a flat sea draws only the water stroke; a flat plateau only land ink', () => {
    const seaOnly = reliefSvg(mkHf(() => 0));
    expect(pathsFor(seaOnly.svg, REGISTER.waterInk).length).toBeGreaterThan(0);
    expect(pathsFor(seaOnly.svg, REGISTER.ink)).toHaveLength(0);
    const landOnly = reliefSvg(mkHf(() => 5));
    expect(pathsFor(landOnly.svg, REGISTER.ink).length).toBeGreaterThan(0);
    expect(pathsFor(landOnly.svg, REGISTER.waterInk)).toHaveLength(0);
  });

  it('draws every sampled row when nothing occludes (11 rows at step 3 → 4 profiles)', () => {
    const { svg } = reliefSvg(mkHf(() => 5), { rowStep: 3 });
    const starts = pathsFor(svg, REGISTER.ink).join('').match(/M/g) ?? [];
    expect(starts).toHaveLength(4);
  });

  it('a tall front wall hides every farther profile (the running horizon)', () => {
    const wall = mkHf((i, j) => (j === 10 ? 50 : 1));
    // shear 0: the oblique shift would otherwise (correctly) expose the back
    // rows around the wall's flank — here we isolate the horizon itself.
    const { svg } = reliefSvg(wall, { rowStep: 3, shear: 0, shade: 0 });
    const starts = pathsFor(svg, REGISTER.ink).join('').match(/M/g) ?? [];
    expect(starts).toHaveLength(1); // only the wall itself
  });

  it('splits a shoreline row into water and land strokes that share the boundary', () => {
    const half = mkHf((i) => (i < 5 ? 0 : 6));
    const { svg } = reliefSvg(half, { rowStep: 20 }); // one row
    expect(pathsFor(svg, REGISTER.waterInk).length).toBeGreaterThan(0);
    expect(pathsFor(svg, REGISTER.ink).length).toBeGreaterThan(0);
  });

  it('shade 0 is uniform line work — one ink stroke, no hatching, base weight', () => {
    const ramp = mkHf((i) => (10 - i) * 2 + 1);
    const { svg } = reliefSvg(ramp, { shade: 0, weight: 1.2 });
    expect(pathsFor(svg, REGISTER.ink)).toHaveLength(1);
    expect(svg).toContain('stroke-width="1.20"');
  });

  it('the NW sun models the relief: a SE-falling slope goes to shadow ink + hatching, a NW-falling one stays lit', () => {
    const shadowSide = reliefSvg(mkHf((i) => (10 - i) * 2 + 1)); // falls toward the east
    const litSide = reliefSvg(mkHf((i) => i * 2 + 1)); // rises toward the east — faces the sun
    // Shadow flank: more than one ink pass (tone + hatch), heavier maximum weight.
    const widths = (/** @type {string} */ svg) =>
      [...svg.matchAll(/stroke="#2B2B2B" stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(pathsFor(shadowSide.svg, REGISTER.ink).length).toBeGreaterThan(1);
    expect(Math.max(...widths(shadowSide.svg))).toBeGreaterThan(Math.max(...widths(litSide.svg)));
  });

  it('sizes the viewBox from the field, the shear, and the exaggerated relief', () => {
    const r = reliefSvg(mkHf(() => 5), { shear: 90, zScale: 14 });
    expect(r.width).toBe(40 + 90);
    expect(r.height).toBeCloseTo(5 * 14 + 8 + 40 * 0.62 + 10, 5);
  });

  it('is deterministic', () => {
    const hf = mkHf((i, j) => ((i + j) % 4) + 1);
    expect(reliefSvg(hf).svg).toBe(reliefSvg(hf).svg);
  });
});
