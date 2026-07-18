import { describe, it, expect } from 'vitest';
import { reliefSvg, reliefPencilSvg } from '../src/relief-map.js';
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

describe('reliefPencilSvg — the pencil-hachure rendered relief (session 12)', () => {
  /** A round island: a central peak falling to the exact-0 sea before the rim. */
  const island = (cols = 21, rows = 21) =>
    mkHf((i, j) => Math.max(0, 8 - Math.hypot(i - 10, j - 10) * 1.2), cols, rows);

  /** Total subpath (M) count across every ink-colored path. @param {string} svg */
  const inkSubpaths = (svg) => pathsFor(svg, REGISTER.ink).reduce((n, d) => n + (d.match(/M/g) ?? []).length, 0);

  it('is deterministic from (hf, seed); a different seed redraws', () => {
    const hf = island();
    expect(reliefPencilSvg(hf, { seed: 9 }).svg).toBe(reliefPencilSvg(hf, { seed: 9 }).svg);
    expect(reliefPencilSvg(hf, { seed: 1 }).svg).not.toBe(reliefPencilSvg(hf, { seed: 2 }).svg);
  });

  it('an island draws all four systems: engraved sea, hachure tone, cased coast, crest', () => {
    const { svg } = reliefPencilSvg(island(), { seed: 3 });
    expect(pathsFor(svg, REGISTER.waterInk).length).toBeGreaterThan(0); // wave bands/combs
    expect(pathsFor(svg, REGISTER.paper).length).toBeGreaterThan(0); // the coast's cream casing
    expect(svg).toContain('opacity="0.95"'); // the coast ink over it
    expect(svg).toContain('opacity="0.85"'); // the drawn crest line
    expect(pathsFor(svg, REGISTER.ink).length).toBeGreaterThan(2); // hachure buckets + coast + crest
  });

  it('a flat sea or a flat plateau renders bare paper — no landform, no marks', () => {
    // Sea: no land → no shore to comb, no coast, no crests, no hachure.
    expect(reliefPencilSvg(mkHf(() => 0)).svg).not.toContain('<path');
    // Plateau: every sample is summit — fully snow-bleached; no shore in-grid.
    expect(reliefPencilSvg(mkHf(() => 5)).svg).not.toContain('<path');
  });

  it('the NW sun models the tone: an east-falling slope hachures dark, a sun-facing one stays near paper', () => {
    const shadow = reliefPencilSvg(mkHf((i) => (10 - i) * 2 + 1), { seed: 4 });
    const lit = reliefPencilSvg(mkHf((i) => i * 2 + 1), { seed: 4 });
    expect(inkSubpaths(shadow.svg)).toBeGreaterThan(inkSubpaths(lit.svg));
    expect(shadow.svg).toContain(`stroke="${REGISTER.ink}" stroke-width="0.52"`); // the dark bucket
  });

  it('shade 0 is the quiet plate: no hachure at all, the coast and crest still drawn', () => {
    const { svg } = reliefPencilSvg(island(), { shade: 0, seed: 5 });
    for (const w of ['0.52', '0.42', '0.34']) expect(svg).not.toContain(`stroke="${REGISTER.ink}" stroke-width="${w}"`);
    expect(svg).toContain('opacity="0.85"'); // crest
    expect(svg).toContain('opacity="0.95"'); // coast ink
  });

  it('the stride dial thins the hachure (2 lays fewer strokes than 1)', () => {
    const hf = island();
    const dense = inkSubpaths(reliefPencilSvg(hf, { seed: 6 }).svg);
    const thin = inkSubpaths(reliefPencilSvg(hf, { stride: 2, seed: 6 }).svg);
    expect(dense).toBeGreaterThan(thin);
    expect(thin).toBeGreaterThan(0);
  });

  it('a tall front wall suppresses every back-terrain mark (the running horizon)', () => {
    const back = (/** @type {number} */ _i, /** @type {number} */ j) => Math.max(0, 8 - Math.abs(j - 2) * 3);
    const open = reliefPencilSvg(mkHf(back, 21, 11), { shear: 0, seed: 8 });
    const walled = reliefPencilSvg(mkHf((i, j) => (j === 10 ? 50 : back(i, j)), 21, 11), { shear: 0, seed: 8 });
    expect(inkSubpaths(open.svg)).toBeGreaterThan(0);
    expect(inkSubpaths(walled.svg)).toBe(0); // the wall hides every farther mark
  });

  it('sizes the viewBox from the field, the shear, and the exaggerated relief', () => {
    const r = reliefPencilSvg(mkHf(() => 5), { shear: 80, zScale: 18 });
    expect(r.width).toBe(40 + 80);
    expect(r.height).toBeCloseTo(5 * 18 + 8 + 40 * 0.58 + 12, 5);
  });

  it('a saddle shore (two diagonal cells) still draws a coastline and its sea', () => {
    // TL/BR high, TR/BL sea in one cell square — the marching-squares 4-edge case.
    const hf = mkHf((i, j) => ((i === 5 && j === 5) || (i === 6 && j === 6) ? 2 : 0), 21, 21);
    const { svg } = reliefPencilSvg(hf, { seed: 7 });
    expect(pathsFor(svg, REGISTER.paper).length).toBeGreaterThan(0); // cased coast survived
    expect(pathsFor(svg, REGISTER.waterInk).length).toBeGreaterThan(0); // sea bands march out
  });

  it('the coastline is cream-cased: a paper stroke 2px wider under the ink weight', () => {
    const { svg } = reliefPencilSvg(island(), { coastWeight: 1.4, seed: 9 });
    expect(svg).toContain(`stroke="${REGISTER.paper}" stroke-width="3.40"`);
    expect(svg).toContain(`stroke="${REGISTER.ink}" stroke-width="1.40"`);
  });
  it('seaPad surrounds the island with open sea and grows the plate', () => {
    const hf = island();
    const tight = reliefPencilSvg(hf, { seed: 3 });
    const roomy = reliefPencilSvg(hf, { seaPad: 40, seed: 3 }); // 10 cells per side
    expect(roomy.width).toBe(tight.width + 80);
    expect(roomy.height).toBeCloseTo(tight.height + 80 * 0.58, 5);
    // more sea to march through -> more wave-band ink than the tight plate
    const seaInk = (/** @type {string} */ svg) =>
      pathsFor(svg, REGISTER.waterInk).reduce((n, d) => n + (d.match(/M/g) ?? []).length, 0);
    expect(seaInk(roomy.svg)).toBeGreaterThan(seaInk(tight.svg));
  });

  it('towns seat as block clusters on cream clearings; non-matching towns recede', () => {
    const hf = island();
    const towns = [
      { id: 'alpha', x: 40, y: 52, level: 2, match: true },
      { id: 'beta', x: 52, y: 40, level: 0, match: false },
    ];
    const { svg } = reliefPencilSvg(hf, { towns, seed: 3 });
    expect(svg).toContain('<ellipse'); // the clearings
    expect((svg.match(/<rect x=/g) ?? []).length).toBeGreaterThan(4); // blocks (beyond the paper plate rect)
    expect(svg).toContain(`opacity="0.92"`); // the matching town's blocks
    expect(svg).toContain(`opacity="0.3"`); // the receded town's blocks
  });

  it('a town behind the wall is suppressed entirely (occlusion holds for marks)', () => {
    const back = (/** @type {number} */ _i, /** @type {number} */ j) => Math.max(0, 8 - Math.abs(j - 2) * 3);
    const town = [{ id: 'hidden', x: 40, y: 8, level: 3, match: true }]; // on the back ridge
    const open = reliefPencilSvg(mkHf(back, 21, 11), { shear: 0, towns: town, seed: 8 });
    const walled = reliefPencilSvg(mkHf((i, j) => (j === 10 ? 50 : back(i, j)), 21, 11), { shear: 0, towns: town, seed: 8 });
    expect(open.svg).toContain('<ellipse');
    expect(walled.svg).not.toContain('<ellipse');
    expect(walled.svg).not.toMatch(/<rect [^>]*fill="#2B2B2B"/); // no blocks either
  });

  it('beacons burn at summits in their resolved hue; glow 0 stays dark', () => {
    const hf = island();
    const lit = reliefPencilSvg(hf, { beacons: [{ x: 40, y: 40, hue: '#D4952A', glow: 1 }], seed: 3 });
    expect(lit.svg).toContain('fill="#D4952A"');
    expect((lit.svg.match(/<circle/g) ?? []).length).toBe(3); // halo, glow, core
    const dark = reliefPencilSvg(hf, { beacons: [{ x: 40, y: 40, hue: '#D4952A', glow: 0 }], seed: 3 });
    expect(dark.svg).not.toContain('<circle');
  });
});
