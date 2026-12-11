import { describe, it, expect } from 'vitest';
import { layLakeGround, LAKE_COLLAR, computeWater } from '../src/hydrology.js';
import { lakeNameLayout, lakeNameSvg, lakeNameBox } from '../src/label-map.js';

/**
 * Unit proofs for ho-08.7's pieces: the reference ground laid round a held
 * lake, a held lake carried through computeWater, and the lake's name.
 */

/** A cell-4 heightfield from a height function. @param {number} cols @param {number} rows @param {(x: number, y: number) => number} fn */
function makeHf(cols, rows, fn) {
  const cell = 4;
  const field = new Float64Array(cols * rows);
  let max = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const v = Math.max(0, fn(i * cell, j * cell));
      field[j * cols + i] = v;
      if (v > max) max = v;
    }
  }
  return { field, cols, rows, cell, width: (cols - 1) * cell, height: (rows - 1) * cell, max };
}

/** A round lake mask of radius r cells at (ci, cj). @param {number} cols @param {number} rows @param {number} ci @param {number} cj @param {number} r */
function disc(cols, rows, ci, cj, r) {
  const mask = new Uint8Array(cols * rows);
  let cells = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (Math.hypot(i - ci, j - cj) <= r) {
        mask[j * cols + i] = 1;
        cells++;
      }
    }
  }
  return { mask, cells };
}

describe('layLakeGround (ho-08.7)', () => {
  it('lays the reference ground exactly in the collar, blends it beyond, and leaves the rest alone', () => {
    const cols = 61;
    const rows = 61;
    const hf = makeHf(cols, rows, () => 1);
    const ground = new Float64Array(cols * rows).fill(5);
    const { mask, cells } = disc(cols, rows, 30, 30, 4);
    const body = { kind: /** @type {'lake'} */ ('lake'), x: 120, y: 120, level: 5, mask, cells, outline: [] };
    const collar = layLakeGround(hf, { body, ground, site: { x: 120, y: 120 }, depth: 1, basinRadius: 10 });
    const at = (/** @type {number} */ i, /** @type {number} */ j) => hf.field[j * cols + i];
    expect(at(30, 30)).toBe(5); // the water
    const edgeI = 34; // the lake's edge cell on the row through its middle
    const exactCells = Math.floor(LAKE_COLLAR.exact / 4);
    expect(at(edgeI + exactCells, 30)).toBe(5); // inside the exact collar
    expect(collar[30 * cols + edgeI + exactCells]).toBe(1);
    const mid = edgeI + Math.round((LAKE_COLLAR.exact + LAKE_COLLAR.blend / 2) / 4);
    expect(at(mid, 30)).toBeGreaterThan(1);
    expect(at(mid, 30)).toBeLessThan(5);
    expect(collar[30 * cols + mid]).toBe(0);
    expect(at(0, 0)).toBe(1); // beyond the reach
  });
});

describe('computeWater with a held lake (ho-08.7)', () => {
  it('keeps the held lake exactly, even where the ground round it sank to the coast', () => {
    const cols = 61;
    const rows = 61;
    // The reference: a raised plateau with a basin in it.
    const refFn = (/** @type {number} */ x, /** @type {number} */ y) => {
      const d = Math.hypot(x - 120, y - 120);
      return d > 110 ? 0 : 4 - 2.5 * Math.exp(-(d * d) / (2 * 20 * 20));
    };
    const ref = makeHf(cols, rows, refFn);
    const { mask, cells } = disc(cols, rows, 30, 30, 3);
    const level = 2;
    for (let k = 0; k < mask.length; k++) if (mask[k]) ref.field[k] = level;
    const body = { kind: /** @type {'lake'} */ ('lake'), x: 120, y: 120, level, mask, cells, outline: [] };
    // The filtered ground: the plateau sunk nearly to the sea.
    const hf = makeHf(cols, rows, (x, y) => 0.05 * refFn(x, y));
    hf.max = ref.max;
    const { water } = computeWater(
      hf,
      {
        anchor: { x: 200, y: 200 },
        peaks: [{ x: 200, y: 200 }],
        springs: [],
        seed: 1,
        refMax: 4,
        site: { x: 120, y: 120 },
        lake: { body, ground: ref.field, site: { x: 120, y: 120 }, depth: 0, basinRadius: 20 },
      },
      { rivers: 1, basinDepth: 0.3 },
    );
    const lake = water.bodies.find((b) => b.kind === 'lake');
    expect(lake).toBeDefined();
    expect(Array.from(/** @type {NonNullable<typeof lake>} */ (lake).mask)).toEqual(Array.from(mask));
    expect(lake?.level).toBe(level);
    expect(water.site).toEqual({ x: 120, y: 120 });
    expect(water.basinRadius).toBe(20);
    for (let k = 0; k < mask.length; k++) if (mask[k]) expect(hf.field[k]).toBe(level);
  });

  it('forms its own lake when no lake is held, and ignores a held lake while the basin dial is 0', () => {
    const hf = makeHf(41, 41, (x, y) => 4 - Math.hypot(x - 80, y - 80) / 40);
    const { mask, cells } = disc(41, 41, 20, 20, 2);
    const body = { kind: /** @type {'lake'} */ ('lake'), x: 80, y: 80, level: 9, mask, cells, outline: [] };
    const { water } = computeWater(
      hf,
      {
        anchor: { x: 80, y: 80 },
        peaks: [],
        springs: [],
        seed: 1,
        refMax: 4,
        lake: { body, ground: new Float64Array(41 * 41).fill(9), site: { x: 80, y: 80 }, depth: 1, basinRadius: 10 },
      },
      { rivers: 1, basinDepth: 0 },
    );
    expect(water.bodies.some((b) => b.kind === 'lake')).toBe(false);
    expect(hf.field[20 * 41 + 20]).toBeLessThan(9);
  });
});

describe("the lake's name (ho-08.7)", () => {
  const grid = { cols: 80, rows: 40, cell: 4 };
  /** A level ellipse of water, semi-axes a × b cells. @param {number} a @param {number} b */
  const ellipse = (a, b) => {
    const mask = new Uint8Array(grid.cols * grid.rows);
    let cells = 0;
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        if (((i - 40) / a) ** 2 + ((j - 20) / b) ** 2 <= 1) {
          mask[j * grid.cols + i] = 1;
          cells++;
        }
      }
    }
    return { mask, cells };
  };

  it('is set inside a wide lake, along its long axis, at its full size', () => {
    const at = lakeNameLayout(ellipse(30, 10), grid, 'Lake Coherence', 1);
    expect(at).not.toBeNull();
    expect(at?.inside).toBe(true);
    expect(at?.size).toBe(9);
    expect(Math.abs(at?.angle ?? 99)).toBeLessThan(1);
    expect(Math.abs((at?.x ?? 0) - 160)).toBeLessThanOrEqual(2);
    expect(at?.y).toBeCloseTo(80, 0);
  });

  it('is sized down to fit a smaller lake, and set level below a lake too small for its least size', () => {
    const mid = lakeNameLayout(ellipse(10, 6), grid, 'Lake Coherence', 1);
    expect(mid?.inside).toBe(true);
    expect(mid?.size).toBeLessThan(9);
    expect(mid?.size).toBeGreaterThanOrEqual(6);
    const tiny = lakeNameLayout(ellipse(4, 3), grid, 'Lake Coherence', 1);
    expect(tiny?.inside).toBe(false);
    expect(tiny?.angle).toBe(0);
    expect(tiny?.y).toBeGreaterThan(23 * 4);
  });

  it('holds its tilt within 30 degrees on a steep lake', () => {
    const mask = new Uint8Array(grid.cols * grid.rows);
    let cells = 0;
    for (let t = -15; t <= 15; t++) {
      for (let w = -2; w <= 2; w++) {
        const i = 40 + t + w;
        const j = 20 + t;
        if (j >= 0 && j < grid.rows) {
          mask[j * grid.cols + i] = 1;
          cells++;
        }
      }
    }
    const at = lakeNameLayout({ mask, cells }, grid, 'Lake', 1);
    expect(Math.abs(at?.angle ?? 0)).toBeLessThanOrEqual(30);
  });

  it('is not set where the dial is 0, the name empty, or there is no water', () => {
    expect(lakeNameLayout(ellipse(30, 10), grid, 'Lake Coherence', 0)).toBeNull();
    expect(lakeNameLayout(ellipse(30, 10), grid, '', 1)).toBeNull();
    expect(lakeNameLayout({ mask: new Uint8Array(grid.cols * grid.rows), cells: 0 }, grid, 'Lake', 1)).toBeNull();
    expect(lakeNameSvg(null, 'Lake Coherence')).toBe('');
    expect(lakeNameBox(null)).toBeNull();
  });

  it('draws italic text in the water ink, haloed in the lake fill inside and in paper outside, and boxes it', () => {
    const inside = lakeNameLayout(ellipse(30, 10), grid, 'Lake Coherence', 1);
    const svg = lakeNameSvg(inside, 'Lake Coherence', 1);
    expect(svg).toContain('font-style="italic"');
    expect(svg).toContain('>Lake Coherence</text>');
    expect(svg).toContain('#8A7B6A');
    expect(svg).toContain('stroke="#E3EEF5"');
    expect(lakeNameSvg(inside, 'Lake Coherence', 0)).toBe('');
    const outside = lakeNameLayout(ellipse(4, 3), grid, 'Lake Coherence', 1);
    expect(lakeNameSvg(outside, 'Lake Coherence')).toContain('stroke="#FDFCF9"');
    const box = lakeNameBox(inside);
    expect(box).not.toBeNull();
    expect((box?.x2 ?? 0) - (box?.x1 ?? 0)).toBeCloseTo(inside?.length ?? 0, 0);
    const turned = lakeNameBox({ x: 0, y: 0, angle: 30, size: 8, inside: true, length: 60 });
    expect((turned?.y2 ?? 0) - (turned?.y1 ?? 0)).toBeGreaterThan(30);
  });
});
