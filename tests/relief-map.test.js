import { describe, it, expect } from 'vitest';
import { reliefSvg, reliefPencilSvg } from '../src/relief-map.js';
import { townInkColor } from '../src/settlement-map.js';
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
    expect(svg).toContain(`fill="${townInkColor(0)}" opacity="0.92"`); // the matching town's blocks, at ink 0
    expect(svg).toContain(`opacity="0.3"`); // the receded town's blocks
  });

  it('a town behind the wall is suppressed entirely (occlusion holds for marks)', () => {
    const back = (/** @type {number} */ _i, /** @type {number} */ j) => Math.max(0, 8 - Math.abs(j - 2) * 3);
    const town = [{ id: 'hidden', x: 40, y: 8, level: 3, match: true }]; // on the back ridge
    const open = reliefPencilSvg(mkHf(back, 21, 11), { shear: 0, towns: town, seed: 8 });
    const walled = reliefPencilSvg(mkHf((i, j) => (j === 10 ? 50 : back(i, j)), 21, 11), { shear: 0, towns: town, seed: 8 });
    expect(open.svg).toContain('<ellipse');
    expect(walled.svg).not.toContain('<ellipse');
    expect(walled.svg).not.toMatch(/<rect [^>]*fill="rgb/); // no blocks either
  });

  it('beacons burn at summits in their resolved hue; glow 0 stays dark', () => {
    const hf = island();
    const lit = reliefPencilSvg(hf, { beacons: [{ x: 40, y: 40, hue: '#D4952A', glow: 1 }], seed: 3 });
    expect(lit.svg).toContain('fill="#D4952A"');
    expect((lit.svg.match(/<circle/g) ?? []).length).toBe(3); // halo, glow, core
    const dark = reliefPencilSvg(hf, { beacons: [{ x: 40, y: 40, hue: '#D4952A', glow: 0 }], seed: 3 });
    expect(dark.svg).not.toContain('<circle');
  });
  it('turn rotates the world: quarter-turn viewBox swaps the axes, marks travel with it', () => {
    const hf = mkHf((i, j) => Math.max(0, 6 - Math.hypot(i - 10, j - 5) * 1.2), 21, 11);
    const beacon = [{ x: 40, y: 20, hue: '#D4952A', glow: 1 }];
    const t0 = reliefPencilSvg(hf, { beacons: beacon, shear: 80, zScale: 18, seed: 3 });
    const t1 = reliefPencilSvg(hf, { beacons: beacon, shear: 80, zScale: 18, seed: 3, turn: 1 });
    expect(t0.width).toBe(80 + 80); // 21-col field + shear
    expect(t1.width).toBe(40 + 80); // the 11-row axis becomes the width
    expect(t1.svg).not.toBe(t0.svg);
    expect(t1.svg).toContain('fill="#D4952A"'); // the beacon still burns in the turned world
    expect(reliefPencilSvg(hf, { beacons: beacon, shear: 80, zScale: 18, seed: 3, turn: 1 }).svg).toBe(t1.svg);
  });

  it('townScale grows the clusters — bigger blocks at 2x than at 1x', () => {
    const towns = [{ id: 'alpha', x: 40, y: 52, level: 2, match: true }];
    const maxBlockH = (/** @type {string} */ svg) =>
      Math.max(0, ...[...svg.matchAll(/<rect [^>]*height="([\d.]+)" fill="rgb/g)].map((m) => Number(m[1])));
    const small = reliefPencilSvg(island(), { towns, townScale: 1, seed: 3 });
    const big = reliefPencilSvg(island(), { towns, townScale: 2, seed: 3 });
    expect(maxBlockH(big.svg)).toBeGreaterThan(maxBlockH(small.svg));
  });

  it('the coastline draws above the town blocks (the recto law)', () => {
    const towns = [{ id: 'alpha', x: 40, y: 52, level: 2, match: true }];
    const { svg } = reliefPencilSvg(island(), { towns, seed: 3 });
    const firstBlock = svg.search(/<rect [^>]*fill="rgb/);
    const coastInk = svg.indexOf('opacity="0.95"');
    expect(firstBlock).toBeGreaterThan(-1);
    expect(coastInk).toBeGreaterThan(firstBlock);
  });

  it('cliff emphasis changes the hachure on steep ground and 0 restores it', () => {
    const steepIsland = mkHf((i, j) => Math.max(0, 8 - Math.hypot(i - 10, j - 10) * 2.4), 21, 21);
    const flat = reliefPencilSvg(steepIsland, { cliff: 0, seed: 3 });
    const cliffed = reliefPencilSvg(steepIsland, { cliff: 1, seed: 3 });
    expect(cliffed.svg).not.toBe(flat.svg);
  });

  it('roads drape as a cream-cased line, trails as a rail with rungs', () => {
    const across = [{ x: 16, y: 52 }, { x: 40, y: 52 }, { x: 64, y: 52 }];
    const { svg } = reliefPencilSvg(island(), {
      roads: [{ id: 'r', pts: across }],
      trails: [{ id: 't', pts: across.map((p) => ({ x: p.x, y: p.y - 8 })) }],
      seed: 3,
    });
    expect(svg).toContain(`stroke="${REGISTER.paper}" stroke-width="2.6"`); // road casing
    expect(svg).toContain('stroke-width="0.85"'); // road ink
    const trailPaths = [...svg.matchAll(/stroke-width="0.45"/g)];
    expect(trailPaths.length).toBe(2); // rail + rungs
  });
  it('a low flat shelf keeps a continuous shore — the coast never loses the z-fight with its own sea', () => {
    // The crossing lands a hair short of the next (sea) row line: without the
    // probe lift the whole front shore reads "hidden" behind level water.
    const shelf = mkHf((_i, j) => (j <= 5 ? 0.05 : 0), 21, 11);
    const { svg } = reliefPencilSvg(shelf, { seed: 3 });
    expect(svg).toContain('opacity="0.95"'); // the coast ink is drawn
  });

  it('townInk lightens the blocks through the recto ramp', () => {
    const towns = [{ id: 'alpha', x: 40, y: 52, level: 2, match: true }];
    const dark = reliefPencilSvg(island(), { towns, townInk: 0, seed: 3 });
    const light = reliefPencilSvg(island(), { towns, townInk: 1, seed: 3 });
    expect(dark.svg).toContain(`fill="${townInkColor(0)}"`);
    expect(light.svg).toContain(`fill="${townInkColor(1)}"`);
  });
});
