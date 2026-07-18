import { describe, it, expect } from 'vitest';
import { reliefSvg, reliefRidgesSvg } from '../src/relief-map.js';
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

describe('reliefRidgesSvg — the ridge-and-fall-line atlas mountains', () => {
  /** An E-W ridge: a crest at row 5 falling off symmetrically to N and S. @param {number} cols */
  const ewRidge = (cols = 31) => mkHf((_i, j) => Math.max(0, 8 - Math.abs(j - 5) * 2), cols, 11);

  /** Ink paths with their weight and subpath (M) count. The crest path is the
   * only one carrying stroke-linejoin; fall buckets differ by weight. @param {string} svg */
  const inkPaths = (svg) =>
    [...svg.matchAll(/<path d="([^"]*)"[^>]*stroke="#2B2B2B" stroke-width="([\d.]+)"([^>]*)>/g)].map((m) => ({
      d: m[1],
      w: Number(m[2]),
      m: (m[1].match(/M/g) ?? []).length,
      crest: m[3].includes('stroke-linejoin'),
    }));

  it('is deterministic from (hf, seed)', () => {
    const hf = ewRidge();
    expect(reliefRidgesSvg(hf, { seed: 9 }).svg).toBe(reliefRidgesSvg(hf, { seed: 9 }).svg);
  });

  it('a different seed jitters the strokes to a different drawing', () => {
    const hf = ewRidge();
    expect(reliefRidgesSvg(hf, { seed: 1 }).svg).not.toBe(reliefRidgesSvg(hf, { seed: 2 }).svg);
  });

  it('draws crest strokes for a ridge and none for a flat sea (only waterlines)', () => {
    const ridge = reliefRidgesSvg(ewRidge(), { seed: 3 });
    // The crest path is the one marked with stroke-linejoin.
    expect(ridge.svg).toContain('stroke-linejoin="round"');
    expect(pathsFor(ridge.svg, REGISTER.ink).length).toBeGreaterThan(0);

    const sea = reliefRidgesSvg(mkHf(() => 0), { seed: 3 });
    expect(pathsFor(sea.svg, REGISTER.ink)).toHaveLength(0);
    expect(sea.svg).not.toContain('stroke-linejoin');
    expect(pathsFor(sea.svg, REGISTER.waterInk).length).toBeGreaterThan(0);
  });

  it('the NW sun models the ridge: fall strokes are denser and heavier on the SE flank than the NW', () => {
    // A near-orthographic view (tiny zScale, shear 0) exposes BOTH flanks so
    // the shading can be compared side by side — at full exaggeration the crest
    // occludes its own NW (back) slope, which is itself part of the look but
    // would leave nothing to compare. The two non-crest ink paths are the two
    // flank buckets, distinct by weight.
    const { svg } = reliefRidgesSvg(ewRidge(), { shade: 1, shear: 0, zScale: 0.5, seed: 4 });
    const fall = inkPaths(svg)
      .filter((p) => !p.crest)
      .sort((a, b) => a.w - b.w);
    expect(fall).toHaveLength(2); // lit (light) and shadow (heavy)
    const [lit, shadow] = fall;
    expect(shadow.w).toBeGreaterThan(lit.w); // SE flank strokes are heavier
    expect(shadow.m).toBeGreaterThan(lit.m); // and there are more of them
  });

  it('the shade dial changes the drawing — 0 is symmetric, 1 is full chiaroscuro', () => {
    const hf = ewRidge();
    const flat = reliefRidgesSvg(hf, { shade: 0, shear: 0, zScale: 0.5, seed: 6 });
    const chiaro = reliefRidgesSvg(hf, { shade: 1, shear: 0, zScale: 0.5, seed: 6 });
    expect(flat.svg).not.toBe(chiaro.svg);
    // Shade 0 pools every fall stroke into one symmetric bucket (mid weight);
    // shade 1 splits them into a heavy shadow and a faint lit bucket.
    expect(inkPaths(flat.svg).filter((p) => !p.crest)).toHaveLength(1);
    expect(inkPaths(chiaro.svg).filter((p) => !p.crest).length).toBeGreaterThan(1);
  });

  it('sizes the viewBox from the field, the shear, and the exaggerated relief', () => {
    const r = reliefRidgesSvg(mkHf(() => 5), { shear: 90, zScale: 14 });
    expect(r.width).toBe(40 + 90);
    expect(r.height).toBeCloseTo(5 * 14 + 8 + 40 * 0.62 + 10, 5);
  });

  it('a tall front wall suppresses the back-terrain strokes (the running horizon)', () => {
    // A back ridge (crest at row 2) that draws on its own; a 50-unit wall on the
    // front row. shear 0 keeps the wall square in front, so it occludes the
    // whole back range.
    const back = (/** @type {number} */ _i, /** @type {number} */ j) => Math.max(0, 8 - Math.abs(j - 2) * 3);
    const open = reliefRidgesSvg(mkHf(back, 21, 11), { shear: 0, seed: 8 });
    const walled = reliefRidgesSvg(mkHf((i, j) => (j === 10 ? 50 : back(i, j)), 21, 11), { shear: 0, seed: 8 });
    const inkSubpaths = (/** @type {string} */ svg) =>
      pathsFor(svg, REGISTER.ink).reduce((n, d) => n + (d.match(/M/g) ?? []).length, 0);
    expect(inkSubpaths(open.svg)).toBeGreaterThan(0);
    expect(inkSubpaths(walled.svg)).toBe(0); // the wall hides every farther mark
  });
});
