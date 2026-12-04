import { describe, it, expect } from 'vitest';
import {
  WATER_DEFAULTS,
  noWater,
  seaCells,
  flood,
  descend,
  drainage,
  traceRiver,
  lakeCandidates,
  computeWater,
  isWet,
  isAbove,
  nearStandingWater,
  standsAbove,
  nudgeDry,
  riverLine,
  holdLine,
  bedRivers,
  seekOutlet,
  FALL_TOLERANCE,
} from '../src/hydrology.js';
import { sampleField } from '../src/settlements.js';

/**
 * A small heightfield from a height function. cell 4, so field px = index × 4.
 * @param {number} cols @param {number} rows @param {(x: number, y: number) => number} fn
 * @returns {import('../src/field.js').Heightfield}
 */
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

/** A round island: a cone of the given height and radius, sea beyond. */
const cone = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ h, /** @type {number} */ r) =>
  (/** @type {number} */ x, /** @type {number} */ y) => h * (1 - Math.hypot(x - cx, y - cy) / r);

/** A Gaussian dimple to subtract. */
const dimple = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ d, /** @type {number} */ s) =>
  (/** @type {number} */ x, /** @type {number} */ y) => d * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s));

const at = (/** @type {import('../src/field.js').Heightfield} */ hf, /** @type {number} */ x, /** @type {number} */ y) =>
  Math.round(y / hf.cell) * hf.cols + Math.round(x / hf.cell);

/** Does the field ever rise along a river's cells? */
const rises = (/** @type {Float64Array} */ F, /** @type {number[]} */ cells) =>
  cells.some((c, i) => i > 0 && F[c] > F[cells[i - 1]] + 1e-9);

describe('seaCells', () => {
  it('marks the boundary-connected zero as sea and leaves an enclosed zero pocket as land', () => {
    // An island with a crater whose floor is clamped to zero.
    const hf = makeHf(41, 41, (x, y) => cone(80, 80, 10, 70)(x, y) - dimple(80, 80, 30, 8)(x, y));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    expect(sea[0]).toBe(1);
    expect(hf.field[at(hf, 80, 80)]).toBe(0);
    expect(sea[at(hf, 80, 80)]).toBe(0);
    expect(sea[at(hf, 80, 40)]).toBe(0);
  });
});

describe('flood', () => {
  it('on an open cone every cell drains to the sea without filling', () => {
    const hf = makeHf(41, 41, cone(80, 80, 10, 70));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const { filled, down } = flood(hf.field, hf.cols, hf.rows, sea);
    for (let k = 0; k < filled.length; k++) expect(filled[k]).toBe(hf.field[k]);
    let k = at(hf, 80, 80);
    while (!sea[k]) k = down[k];
    expect(sea[k]).toBe(1);
  });

  it('fills a hollow to its rim', () => {
    const hf = makeHf(41, 41, (x, y) => cone(80, 80, 10, 70)(x, y) - dimple(100, 80, 3, 6)(x, y));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const { filled } = flood(hf.field, hf.cols, hf.rows, sea);
    const bottom = at(hf, 100, 80);
    expect(filled[bottom]).toBeGreaterThan(hf.field[bottom] + 0.5);
  });
});

describe('drainage', () => {
  it('sends an open slope down its fall line and still ends every path at a sink', () => {
    const hf = makeHf(41, 41, (x, y) => cone(80, 80, 10, 70)(x, y) - dimple(104, 80, 2, 6)(x, y));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const { down } = drainage(hf.field, hf.cols, hf.rows, sea);
    // Due east of the summit the fall line runs due east.
    const k = at(hf, 132, 80);
    expect(down[k]).toBe(k + 1);
    for (let start = 0; start < down.length; start += 37) {
      let c = start;
      let steps = 0;
      while (!sea[c] && steps++ < 5000) c = down[c];
      expect(sea[c]).toBe(1);
    }
  });
});

describe('descend', () => {
  it('walks to the sea on a cone and stops at once in a pit', () => {
    const hf = makeHf(41, 41, cone(80, 80, 10, 70));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const path = descend(hf.field, hf.cols, hf.rows, at(hf, 84, 80), sea);
    expect(sea[path[path.length - 1]]).toBe(1);
    const pit = makeHf(41, 41, (x, y) => cone(80, 80, 10, 70)(x, y) - dimple(100, 80, 3, 6)(x, y));
    const sea2 = seaCells(pit.field, pit.cols, pit.rows);
    expect(descend(pit.field, pit.cols, pit.rows, at(pit, 100, 80), sea2)).toEqual([]);
  });
});

describe('traceRiver', () => {
  const pitted = () => makeHf(41, 41, (x, y) => cone(80, 80, 10, 70)(x, y) - dimple(104, 80, 2, 6)(x, y));

  it('runs to the sea on open ground with nothing to cut', () => {
    const hf = makeHf(41, 41, cone(80, 80, 10, 70));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const { down } = flood(hf.field, hf.cols, hf.rows, sea);
    const t = traceRiver(hf.field, down, sea, at(hf, 84, 80), 0);
    expect(t.end).toBe('sea');
    expect(t.cuts).toEqual([]);
  });

  it('cuts through a hollow within the budget and ends in one beyond it', () => {
    const hf = pitted();
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const { down } = flood(hf.field, hf.cols, hf.rows, sea);
    const start = at(hf, 104, 80);
    const through = traceRiver(hf.field, down, sea, start, 5);
    expect(through.end).toBe('sea');
    expect(through.cuts.length).toBeGreaterThan(0);
    const stuck = traceRiver(hf.field, down, sea, start, 0.01);
    expect(stuck.end).toBe('hollow');
    expect(stuck.cuts).toEqual([]);
    // It reports the climb that stopped it: more than the budget it had,
    // and no more than a budget that gets through.
    expect(stuck.need).toBeGreaterThan(0.01);
    expect(traceRiver(hf.field, down, sea, start, /** @type {number} */ (stuck.need)).end).toBe('sea');
    expect(through.need).toBeUndefined();
  });

  it('ends in the lake when the way down reaches a lake sink, and pools short of a lake that stands above it', () => {
    const hf = makeHf(41, 41, cone(80, 80, 10, 70));
    const sink = seaCells(hf.field, hf.cols, hf.rows);
    const lakeCell = at(hf, 120, 80);
    hf.field[lakeCell] = 0.5; // a lake standing low in the flank
    sink[lakeCell] = 2;
    const { down } = flood(hf.field, hf.cols, hf.rows, sink);
    expect(traceRiver(hf.field, down, sink, at(hf, 116, 80), 0).end).toBe('lake');
    // A lake whose surface stands above the river's low ground cannot be entered.
    const hf2 = pitted();
    const sink2 = seaCells(hf2.field, hf2.cols, hf2.rows);
    const fall = descend(hf2.field, hf2.cols, hf2.rows, at(hf2, 104, 80), sink2);
    const pit = fall[fall.length - 1];
    const beside = pit - 1; // the uphill neighbor of the hollow's low point
    expect(hf2.field[beside]).toBeGreaterThan(hf2.field[pit]);
    sink2[beside] = 2;
    const fl = flood(hf2.field, hf2.cols, hf2.rows, sink2);
    const t = traceRiver(hf2.field, fl.down, sink2, pit, 100);
    expect(t.end).toBe('hollow');
    expect(t.need).toBeLessThanOrEqual(100); // not the depth of the cut: the water it reaches stands higher
  });
});

describe('lakeCandidates', () => {
  it('keeps to the ring, clear of summits and the coast, lowest first', () => {
    const hf = makeHf(61, 61, cone(120, 120, 10, 110));
    const sea = seaCells(hf.field, hf.cols, hf.rows);
    const anchor = { x: 120, y: 120 };
    const picked = lakeCandidates(hf, sea, anchor, [anchor, { x: 160, y: 120 }], {
      ringMin: 30,
      ringMax: 60,
      sigma: 10,
      limit: 4,
      minHeight: 1,
    });
    expect(picked.length).toBe(4);
    for (const p of picked) {
      const d = Math.hypot(p.x - 120, p.y - 120);
      expect(d).toBeGreaterThanOrEqual(30);
      expect(d).toBeLessThanOrEqual(60);
      expect(Math.hypot(p.x - 160, p.y - 120)).toBeGreaterThanOrEqual(15);
    }
    // A ring that reaches the shore and the map edge yields only inland sites.
    const wide = lakeCandidates(hf, sea, anchor, [], { ringMin: 0, ringMax: 400, sigma: 10, limit: 500, minHeight: 0 });
    for (const p of wide) expect(Math.hypot(p.x - 120, p.y - 120)).toBeLessThan(110);
    // Ground below the minimum height is never a site.
    expect(lakeCandidates(hf, sea, anchor, [], { ringMin: 0, ringMax: 400, sigma: 10, limit: 9, minHeight: 99 })).toEqual([]);
  });
});

describe('computeWater', () => {
  /** A broad island with one summit; springs on its flank. */
  const island = () => makeHf(81, 81, cone(160, 160, 10, 150));
  const base = {
    anchor: { x: 160, y: 160 },
    peaks: [{ x: 160, y: 160 }],
    springs: [{ id: 'essay-a', peakId: 'p', x: 160, y: 160, radius: 40 }],
    seed: 7,
    refMax: 10,
  };

  it('is off at the master dial, and on a field with no land', () => {
    const hf = island();
    const before = Float64Array.from(hf.field);
    const off = computeWater(hf, base, { basinDepth: 0.3, notchBudget: 0.1, tarnFill: 0.5 });
    expect(off.water).toEqual(noWater());
    expect(hf.field).toEqual(before);
    const flat = makeHf(9, 9, () => 0);
    expect(computeWater(flat, base, { rivers: 1, basinDepth: 0.3 }).water).toEqual(noWater());
    expect(WATER_DEFAULTS.rivers).toBe(0);
    expect(WATER_DEFAULTS.basinDepth).toBe(0);
    expect(WATER_DEFAULTS.notchBudget).toBe(0);
    expect(WATER_DEFAULTS.tarnFill).toBe(0);
  });

  it('with the deformation dials at zero routes rivers and leaves the field untouched', () => {
    const hf = makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - dimple(220, 160, 2, 8)(x, y));
    const before = Float64Array.from(hf.field);
    const { water } = computeWater(hf, base, { rivers: 1, lakeFill: Number.NaN });
    expect(hf.field).toEqual(before);
    expect(water.site).toBeNull();
    expect(water.rivers).toHaveLength(1);
    expect(rises(hf.field, water.rivers[0].cells)).toBe(false);
  });

  it('carves a lake under the anchor whose outline is the carved contour, and keeps the summit dry', () => {
    const hf = island();
    const before = Float64Array.from(hf.field);
    const { water } = computeWater(hf, base, { rivers: 1, basinDepth: 0.3, basinRadius: 12, lakeRingMin: 40, lakeRingMax: 90 });
    const lake = water.bodies[0];
    expect(lake.kind).toBe('lake');
    expect(lake.cells).toBeGreaterThan(4);
    expect(lake.outline.length).toBeGreaterThan(4);
    expect(water.site).not.toBeNull();
    expect(isWet(water, hf, 160, 160)).toBe(false);
    expect(isWet(water, hf, lake.x, lake.y)).toBe(true);
    // The water surface is flat at the lake level; no cut exceeds the basin depth.
    for (let k = 0; k < hf.field.length; k++) {
      if (lake.mask[k]) expect(hf.field[k]).toBe(lake.level);
      expect(before[k] - hf.field[k]).toBeLessThanOrEqual(3 + 1e-9);
    }
    // Every outline point lies beside the water.
    for (const s of lake.outline) {
      expect(Math.hypot(s[0].x - lake.x, s[0].y - lake.y)).toBeLessThan(60);
    }
  });

  it('sends a river into the lake when the lake lies on its way down', () => {
    const hf = island();
    // Fix the site directly below the spring's flank.
    const springs = [{ id: 'essay-a', peakId: 'p', x: 160, y: 160, radius: 0 }];
    const { water } = computeWater(
      hf,
      { ...base, springs, site: { x: 220, y: 160 } },
      { rivers: 1, basinDepth: 0.3, basinRadius: 14, notchBudget: 0.2 },
    );
    expect(water.bodies[0].kind).toBe('lake');
    expect(water.site).toEqual({ x: 220, y: 160 });
    // A second spring set just above the basin runs into it.
    const hf2 = island();
    const near = [{ id: 'essay-b', peakId: 'p', x: 200, y: 160, radius: 0 }];
    const two = computeWater(
      hf2,
      { ...base, springs: near, site: { x: 220, y: 160 } },
      { rivers: 1, basinDepth: 0.3, basinRadius: 14 },
    ).water;
    expect(two.rivers[0].mouth).toBe('lake');
    const last = two.rivers[0].cells[two.rivers[0].cells.length - 1];
    expect(two.bodies[0].mask[last]).toBe(1);
    expect(rises(hf2.field, two.rivers[0].cells)).toBe(false);
  });

  it('opens no lake where the fixed site drains away or stands in the sea', () => {
    const steep = makeHf(81, 81, cone(160, 160, 60, 150));
    const a = computeWater(steep, { ...base, site: { x: 230, y: 160 } }, { rivers: 1, basinDepth: 0.02, basinRadius: 4 });
    expect(a.water.bodies).toEqual([]);
    expect(a.water.site).toEqual({ x: 230, y: 160 }); // a fixed site is reported even with no lake on it
    const b = computeWater(island(), { ...base, site: { x: 4, y: 4 } }, { rivers: 1, basinDepth: 0.3 });
    expect(b.water.bodies).toEqual([]);
    // No anchor, no lake.
    const c = computeWater(island(), { ...base, anchor: null }, { rivers: 1, basinDepth: 0.3 });
    expect(c.water.site).toBeNull();
  });

  it('notches a shallow hollow so the river falls all the way to the sea', () => {
    const hf = makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - dimple(220, 160, 1.5, 8)(x, y));
    const before = Float64Array.from(hf.field);
    const springs = [{ id: 'essay-a', peakId: 'p', x: 204, y: 160, radius: 0 }];
    const { water } = computeWater(hf, { ...base, springs }, { rivers: 1, notchBudget: 0.5, notchWidth: 10 });
    const r = water.rivers[0];
    expect(r.mouth).toBe('sea');
    expect(rises(hf.field, r.cells)).toBe(false);
    let maxCut = 0;
    let changed = 0;
    for (let k = 0; k < before.length; k++) {
      expect(hf.field[k]).toBeLessThanOrEqual(before[k]);
      if (before[k] !== hf.field[k]) changed++;
      maxCut = Math.max(maxCut, before[k] - hf.field[k]);
    }
    expect(maxCut).toBeGreaterThan(0);
    expect(maxCut).toBeLessThanOrEqual(5 + 1e-9);
    expect(changed).toBeGreaterThan(r.cells.length / 4); // the V lowers ground beside the river too
    expect(r.pts[0]).toEqual({ x: 204, y: 160 });
  });

  it('pools a river in a mountain lake when the hollow is deeper than the budget, shared by rivers that meet there', () => {
    const fn = (/** @type {number} */ x, /** @type {number} */ y) => cone(160, 160, 10, 150)(x, y) - dimple(220, 160, 3, 10)(x, y);
    const hf = makeHf(81, 81, fn);
    const springs = [
      { id: 'essay-a', peakId: 'p', x: 200, y: 156, radius: 0 },
      { id: 'essay-b', peakId: 'p', x: 200, y: 164, radius: 0 },
    ];
    const { water } = computeWater(hf, { ...base, springs }, { rivers: 1, notchBudget: 0.01, tarnFill: 0.5 });
    expect(water.rivers.map((r) => r.mouth)).toEqual(['tarn', 'tarn']);
    expect(water.bodies).toHaveLength(1);
    const tarn = water.bodies[0];
    expect(tarn.kind).toBe('tarn');
    expect(tarn.cells).toBeGreaterThan(1);
    for (const r of water.rivers) {
      expect(rises(hf.field, r.cells)).toBe(false);
      expect(tarn.mask[r.cells[r.cells.length - 1]]).toBe(1);
      // The river stops at the water's edge: only its last cell is wet.
      expect(r.cells.slice(0, -1).some((c) => tarn.mask[c])).toBe(false);
    }
    // At tarnFill 0 the river ends at the bare low point and the field is untouched.
    const hf0 = makeHf(81, 81, fn);
    const before = Float64Array.from(hf0.field);
    const dry = computeWater(hf0, { ...base, springs }, { rivers: 1 }).water;
    expect(hf0.field).toEqual(before);
    expect(dry.rivers[0].mouth).toBe('tarn');
    expect(dry.bodies[0].outline).toEqual([]);
  });

  it('backs a mountain lake off until no summit stands in it', () => {
    const fn = (/** @type {number} */ x, /** @type {number} */ y) => cone(160, 160, 10, 150)(x, y) - dimple(220, 160, 3, 10)(x, y);
    const springs = [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }];
    const free = computeWater(makeHf(81, 81, fn), { ...base, springs }, { rivers: 1, tarnFill: 0.9 }).water.bodies[0];
    // A "summit" declared on the hollow's wall: the wet cell farthest from the low point.
    let wall = { x: free.x, y: free.y };
    for (let k = 0; k < free.mask.length; k++) {
      if (!free.mask[k]) continue;
      const p = { x: (k % 81) * 4, y: Math.floor(k / 81) * 4 };
      if (Math.hypot(p.x - free.x, p.y - free.y) > Math.hypot(wall.x - free.x, wall.y - free.y)) wall = p;
    }
    expect(Math.hypot(wall.x - free.x, wall.y - free.y)).toBeGreaterThan(8);
    const hf = makeHf(81, 81, fn);
    const { water } = computeWater(hf, { ...base, springs, peaks: [wall] }, { rivers: 1, tarnFill: 0.9 });
    expect(water.bodies[0].cells).toBeLessThan(free.cells);
    expect(isWet(water, hf, wall.x, wall.y)).toBe(false);
    // A summit on the very floor leaves only the bare low point.
    const hf2 = makeHf(81, 81, fn);
    const floor = computeWater(hf2, { ...base, springs, peaks: [{ x: free.x, y: free.y }] }, { rivers: 1, tarnFill: 0.9 }).water;
    expect(floor.bodies[0].level).toBeLessThan(free.level);
  });

  it('a river that pools beside the sea or the lake takes that as its mouth', () => {
    // A hollow whose low side falls straight into the sea once the river walks on.
    const hf = makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - dimple(220, 160, 3, 10)(x, y));
    const springs = [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }];
    const { water } = computeWater(hf, { ...base, springs }, { rivers: 1, notchBudget: 0 });
    expect(['tarn', 'sea', 'lake']).toContain(water.rivers[0].mouth);
  });

  it('a spring that would land in the sea falls back to the summit', () => {
    const hf = island();
    const springs = [{ id: 'essay-a', peakId: 'p', x: 160, y: 160, radius: 5000 }];
    const { water } = computeWater(hf, { ...base, springs }, { rivers: 1 });
    expect(water.rivers[0].pts[0]).toEqual({ x: 160, y: 160 });
  });
});

describe('lake size and the coast', () => {
  const input = {
    anchor: { x: 160, y: 160 },
    peaks: [{ x: 160, y: 160 }],
    springs: [],
    seed: 1,
    refMax: 10,
    site: { x: 220, y: 160 },
  };
  const lakeOf = (/** @type {import('../src/hydrology.js').WaterOpts} */ o) =>
    computeWater(makeHf(81, 81, cone(160, 160, 10, 150)), input, { rivers: 1, basinDepth: 0.3, basinRadius: 16, lakeFill: 0.9, ...o }).water.bodies[0];

  it('fills the lake to its target area; the size governs and the basin widens to hold it', () => {
    const free = lakeOf({});
    const half = Math.floor(free.cells / 2);
    expect(half).toBeGreaterThan(4);
    const small = lakeOf({ lakeArea: 16 * half }); // half the free lake's cells (a cell is 4 × 4 px)
    expect(small.cells).toBeLessThanOrEqual(half);
    expect(small.cells).toBeGreaterThan(half / 3);
    // A target far larger than the dialed basin could hold is still reached:
    // the basin grows with it, and the level cap gives way to the size.
    const big = lakeOf({ lakeArea: 16 * free.cells * 4, lakeFill: 0.3 });
    expect(big.cells).toBeGreaterThan(lakeOf({ lakeFill: 0.3 }).cells);
    expect(big.cells).toBeLessThanOrEqual(free.cells * 4);
    // Of the dialed basin and the widened one, the wider lake is kept — never a smaller one.
    expect(big.cells).toBeGreaterThanOrEqual(lakeOf({ lakeArea: 16 * free.cells * 4, basinRadius: 16 }).cells);
  });

  it('draws a river to the coastline, not to the middle of the first sea cell', () => {
    const hf = makeHf(81, 81, cone(160, 160, 10, 150));
    const springs = [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }];
    const { water } = computeWater(hf, { ...input, anchor: null, site: null, springs }, { rivers: 1 });
    const r = water.rivers[0];
    expect(r.mouth).toBe('sea');
    const end = r.pts[r.pts.length - 1];
    const cellCentre = { x: (r.cells[r.cells.length - 1] % 81) * 4, y: Math.floor(r.cells[r.cells.length - 1] / 81) * 4 };
    const before = r.pts[r.pts.length - 2];
    // The end sits between the last land cell and the first sea cell.
    expect(Math.hypot(end.x - before.x, end.y - before.y)).toBeLessThan(Math.hypot(cellCentre.x - before.x, cellCentre.y - before.y));
    expect(Math.hypot(end.x - 160, end.y - 160)).toBeGreaterThan(Math.hypot(before.x - 160, before.y - 160));
  });
});

describe('the lake outlet', () => {
  const input = {
    anchor: { x: 160, y: 160 },
    peaks: [{ x: 160, y: 160 }],
    springs: [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }],
    seed: 1,
    refMax: 10,
    site: { x: 220, y: 160 },
  };
  const dials = { rivers: 1, basinDepth: 0.3, basinRadius: 14, lakeFill: 0.6 };

  it('drains the lake to the sea through a cut in its rim, and the river still ends in the lake', () => {
    const hf = makeHf(81, 81, cone(160, 160, 10, 150));
    const { water } = computeWater(hf, input, { ...dials, lakeOutlet: 1 });
    const lake = water.bodies[0];
    const outlet = water.rivers.find((r) => r.kind === 'outlet');
    expect(outlet?.mouth).toBe('sea');
    expect(lake.mask[/** @type {any} */ (outlet).cells[0]]).toBe(1);
    expect(rises(hf.field, /** @type {any} */ (outlet).cells)).toBe(false);
    expect(water.outletCut).toBeGreaterThan(0);
    const river = water.rivers.find((r) => r.kind === 'river');
    expect(river?.mouth).toBe('lake');
    // Without the dial there is no outlet and nothing is cut for one.
    const inland = computeWater(makeHf(81, 81, cone(160, 160, 10, 150)), input, dials).water;
    expect(inland.rivers.some((r) => r.kind === 'outlet')).toBe(false);
    expect(inland.outletCut).toBe(0);
  });

  it('a river that meets the outlet joins it', () => {
    // A spring on the seaward side of the lake, beside the outlet's channel.
    const hf0 = makeHf(81, 81, cone(160, 160, 10, 150));
    const first = computeWater(hf0, { ...input, springs: [] }, { ...dials, lakeOutlet: 1 }).water;
    const channel = /** @type {any} */ (first.rivers.find((r) => r.kind === 'outlet')).pts;
    const mid = channel[Math.floor(channel.length / 2)];
    const hf = makeHf(81, 81, cone(160, 160, 10, 150));
    const springs = [{ id: 'essay-b', peakId: 'p', x: mid.x, y: mid.y + 8, radius: 0 }];
    const { water } = computeWater(hf, { ...input, springs }, { ...dials, lakeOutlet: 1, notchBudget: 0.05 });
    const r = /** @type {any} */ (water.rivers.find((x) => x.kind === 'river'));
    expect(['outlet', 'sea']).toContain(r.mouth);
    expect(rises(hf.field, r.cells)).toBe(false);
  });

  it('the rim allowance stops at the rim: beyond it the outlet cuts no deeper than the notch budget (review F5)', () => {
    // The same island with a hollow on the outlet's way down, between 0.1 and
    // 0.2 deep — shallower than the rim cut (0.35), so an outlet allowed to
    // spend the rim's allowance downstream would cut straight through it. The
    // hollow is a moat, all the way round the island: a single dimple here
    // is one the outlet now goes round (the next test; review F6, round 2),
    // and this test is about a climb that cannot be avoided. (Stepping corner
    // to corner the search DOES find a way across this moat at the tight
    // budget — between samples, where the drawn line would climb. That outlet
    // is thrown out and the water built again along the grid, which is the
    // fall-back this test also witnesses: review F6, pass 3.)
    const hollowed = () =>
      makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - Math.exp(-((Math.hypot(x - 160, y - 160) - 112) ** 2) / (2 * 6 * 6)));
    const quiet = { ...input, springs: [] };
    const run = (/** @type {number} */ notchBudget, /** @type {number} */ lakeOutlet) => {
      const hf = hollowed();
      return { hf, water: computeWater(hf, quiet, { ...dials, notchBudget, lakeOutlet }).water };
    };
    // Budget 0.1: the hollow is deeper, so the outlet may not cross it. The
    // lake keeps no outlet, no rim cut is recorded, and the ground is exactly
    // the ground of the same lake with the outlet dial off.
    const tight = run(0.01, 1);
    expect(tight.water.bodies[0].kind).toBe('lake');
    expect(tight.water.rivers).toEqual([]);
    expect(tight.water.outletCut).toBe(0);
    expect(tight.hf.field).toEqual(run(0.01, 0).hf.field);
    // The lake says why it does not drain: the climb out of that hollow.
    expect(tight.water.outletBlock).toBeGreaterThan(0.1);
    expect(tight.water.outletBlock).toBeLessThanOrEqual(0.2);
    // Budget 0.2: the outlet crosses the hollow and reaches the sea. Its rim
    // is cut deeper than the budget — the one exception — and every cell
    // beyond the rim is cut by no more than the budget.
    const loose = run(0.02, 1);
    const uncut = run(0.02, 0).hf.field;
    const lake = loose.water.bodies[0];
    const outlet = /** @type {import('../src/hydrology.js').River} */ (loose.water.rivers.find((r) => r.kind === 'outlet'));
    expect(outlet.mouth).toBe('sea');
    expect(loose.water.outletCut).toBeGreaterThan(0.2);
    let rimEnd = 1;
    while (loose.hf.field[outlet.cells[rimEnd]] === lake.level) rimEnd++;
    expect(rimEnd).toBeGreaterThan(1);
    const cut = (/** @type {number} */ c) => uncut[c] - loose.hf.field[c];
    expect(Math.max(...outlet.cells.slice(1, rimEnd).map(cut))).toBeCloseTo(loose.water.outletCut, 9);
    const beyond = outlet.cells.slice(rimEnd).map(cut);
    expect(Math.max(...beyond)).toBeGreaterThan(0.1); // the hollow really was cut through
    expect(Math.max(...beyond)).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(rises(loose.hf.field, outlet.cells)).toBe(false);
    expect(loose.water.outletBlock).toBe(0);
  });

  it('a hollow deeper than the budget on the lowest way out is gone round, not given up at (review F6, round 2)', () => {
    // One dimple on the outlet's way down, deeper than the budget. Following
    // the drainage runs into it and stops; the ground to either side of it
    // falls to the sea untroubled.
    const dimpled = () => makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - dimple(272, 160, 1, 6)(x, y));
    const quiet = { ...input, springs: [] };
    const hf = dimpled();
    const { water } = computeWater(hf, quiet, { ...dials, notchBudget: 0.01, lakeOutlet: 1 });
    const uncutHf = dimpled();
    computeWater(uncutHf, quiet, { ...dials, notchBudget: 0.01, lakeOutlet: 0 });
    const outlet = /** @type {import('../src/hydrology.js').River} */ (water.rivers.find((r) => r.kind === 'outlet'));
    expect(outlet.mouth).toBe('sea');
    expect(water.outletBlock).toBe(0);
    expect(rises(hf.field, outlet.cells)).toBe(false);
    // It does not go through the dimple, and beyond its rim nothing on it is cut past the budget.
    expect(outlet.cells).not.toContain(at(hf, 272, 160));
    const lake = water.bodies[0];
    let rimEnd = 1;
    while (hf.field[outlet.cells[rimEnd]] === lake.level) rimEnd++;
    for (const c of outlet.cells.slice(rimEnd)) expect(uncutHf.field[c] - hf.field[c]).toBeLessThanOrEqual(0.1 + 1e-9);
    for (let k = 0; k < hf.field.length; k++) expect(uncutHf.field[k] - hf.field[k]).toBeLessThanOrEqual(water.outletCut + 0.1 + 1e-9);
  });

  it('where the lowest way out runs into ground below the sea that the sea does not reach, the outlet goes round it (review F6)', () => {
    // The same island with a small pit on the outlet's way down, close to the
    // shore: its floor is under the drawn coast level, and land stands
    // between it and the sea. A river that ran down into it could not leave —
    // the sea it must reach stands higher than the floor.
    const pitted = () => makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - dimple(292, 160, 1.5, 3)(x, y));
    const hf = pitted();
    const coast = 0.02 * hf.max;
    const sea = seaCells(hf.field, hf.cols, hf.rows, coast);
    const pit = at(hf, 292, 160);
    expect(hf.field[pit]).toBeLessThan(coast);
    expect(sea[pit]).toBe(0);
    // The lowest way out of the lake does run into it.
    const plainHf = pitted();
    const plain = computeWater(plainHf, { ...input, springs: [] }, { ...dials, notchBudget: 0.05 }).water;
    const lakeCell = at(hf, plain.bodies[0].x, plain.bodies[0].y);
    const { down } = drainage(hf.field, hf.cols, hf.rows, sea);
    let k = lakeCell;
    const lowest = [];
    while (!sea[k]) {
      lowest.push(k);
      k = down[k];
    }
    expect(lowest).toContain(pit);
    // The lake still drains: the outlet reaches the sea without entering the
    // pit, stands above the sea all the way to its mouth, never rises, and
    // cuts no deeper beyond its rim than the notch budget.
    const { water } = computeWater(hf, { ...input, springs: [] }, { ...dials, notchBudget: 0.05, lakeOutlet: 1 });
    const outlet = /** @type {import('../src/hydrology.js').River} */ (water.rivers.find((r) => r.kind === 'outlet'));
    expect(outlet.mouth).toBe('sea');
    expect(water.outletBlock).toBe(0);
    expect(outlet.cells).not.toContain(pit);
    for (const c of outlet.cells.slice(0, -1)) expect(hf.field[c]).toBeGreaterThan(coast);
    expect(rises(hf.field, outlet.cells)).toBe(false);
    const lake = water.bodies[0];
    let rimEnd = 1;
    while (hf.field[outlet.cells[rimEnd]] === lake.level) rimEnd++;
    for (const c of outlet.cells.slice(rimEnd)) expect(plainHf.field[c] - hf.field[c]).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it('a lake standing below the drawn sea level keeps no outlet', () => {
    // A very low island: the basin floor sits under the coast level.
    const hf = makeHf(81, 81, cone(160, 160, 10, 150));
    const low = computeWater(hf, { ...input, springs: [], site: { x: 296, y: 160 } }, { ...dials, basinDepth: 0.05, basinRadius: 6, lakeOutlet: 1 }).water;
    expect(low.rivers.some((r) => r.kind === 'outlet' && r.mouth !== 'sea')).toBe(false);
  });
});

describe('the outlet search (review F6, round 2)', () => {
  // A walled board, nine by seven. Ground is 9 unless set; the right-hand
  // column is the sea, at 0; the lake is one cell at (1, 3), level 5.
  const cols = 9;
  const rows = 7;
  const k = (/** @type {number} */ i, /** @type {number} */ j) => j * cols + i;
  /** @param {[number, number, number][]} ground cells as [i, j, height] */
  const board = (ground) => {
    const F = new Float64Array(cols * rows).fill(9);
    const sea = new Uint8Array(cols * rows);
    const lake = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      sea[k(8, j)] = 1;
      F[k(8, j)] = 0;
    }
    lake[k(1, 3)] = 1;
    F[k(1, 3)] = 5;
    for (const [i, j, h] of ground) F[k(i, j)] = h;
    return { F, sea, lake };
  };
  /** A rim at (2, 3), then a channel falling east along row 3 to the sea. @type {[number, number, number][]} */
  const channel = [[2, 3, 6], [3, 3, 4], [4, 3, 3], [5, 3, 2], [6, 3, 1], [7, 3, 0.5]];
  const row3 = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => k(i, 3));
  const seek = (/** @type {ReturnType<typeof board>} */ b, budget = 1, rimCap = 7, /** @type {any} */ first = undefined) =>
    seekOutlet(b.F, cols, rows, b.sea, b.lake, 5, budget, rimCap, first);

  it('leaves the lake over its rim, cut to the lake\'s level, and falls to the sea', () => {
    const found = seek(board(channel));
    expect(found?.trace.cells).toEqual(row3);
    expect(found?.trace.end).toBe('sea');
    expect(found?.rim).toEqual([k(2, 3)]);
    expect(found?.rimCut).toBe(1);
    expect(found?.trace.cuts).toEqual([{ k: k(2, 3), target: 5 }]);
  });

  it('cuts a climb inside the budget down to the level the water has reached', () => {
    const found = seek(board([...channel, [5, 3, 3.5]]));
    expect(found?.trace.cells).toEqual(row3);
    expect(found?.trace.cuts).toEqual([{ k: k(2, 3), target: 5 }, { k: k(5, 3), target: 3 }]);
  });

  it('goes round a climb over the budget where the ground beside it lets it, and takes the shortest way round', () => {
    // (5, 3) stands 5 above the water: no way through. Row 4 goes round it — and so, the long way, does row 2.
    const b = board([...channel, [5, 3, 8], [4, 4, 2.9], [5, 4, 2.8], [6, 4, 2.7], [4, 2, 2.9], [4, 1, 2.9], [5, 1, 2.8], [6, 1, 2.7], [6, 2, 2.6]]);
    const found = seek(b);
    expect(found?.trace.cells).toEqual([k(1, 3), k(2, 3), k(3, 3), k(4, 3), k(4, 4), k(5, 4), k(6, 4), k(6, 3), k(7, 3), k(8, 3)]);
    expect(found?.trace.cuts).toEqual([{ k: k(2, 3), target: 5 }]);
    // With no way round, there is no outlet — until the budget covers the climb.
    const walled = board([...channel, [5, 3, 8]]);
    expect(seek(walled)).toBeNull();
    expect(seek(walled, 4.9)).toBeNull();
    expect(seek(walled, 5)?.trace.cuts).toContainEqual({ k: k(5, 3), target: 3 });
  });

  it('never asks the water to rise: the sea is entered only at or below the level carried', () => {
    const b = board(channel);
    b.F[k(8, 3)] = 0.8; // the sea cell at the channel's foot stands above the channel's last cell
    expect(seek(b)).toBeNull();
    b.F[k(7, 3)] = 0.8;
    expect(seek(b)?.trace.cells).toEqual(row3);
  });

  it('takes the lowest rim crossing that has a way, and none whose rim stands above the cap', () => {
    // The low rim (6) leads into a pocket with no way on; a higher rim (6.5), north of the lake, leads to the sea.
    const b = board([[2, 3, 6], [3, 3, 4], [1, 2, 6.5], [1, 1, 4], [2, 1, 3], [3, 1, 2], [4, 1, 1.5], [5, 1, 1], [6, 1, 0.8], [7, 1, 0.5]]);
    const found = seek(b);
    expect(found?.trace.cells).toEqual([k(1, 3), k(1, 2), k(1, 1), k(2, 1), k(3, 1), k(4, 1), k(5, 1), k(6, 1), k(7, 1), k(8, 1)]);
    expect(found?.rimCut).toBe(1.5);
    expect(found?.rim).toEqual([k(1, 2)]);
    expect(seek(b, 1, 6.4)).toBeNull(); // that rim is over the cap
    // The crossing handed in is tried before any other, whatever its rim — unless the ground beyond it stands above the lake.
    const handed = { exit: k(1, 3), rim: [k(1, 2)], beyond: k(1, 1) };
    expect(seek(b, 1, 6.4, handed)?.rimCut).toBe(1.5);
    b.F[k(1, 1)] = 5.5;
    expect(seek(b, 0.1, 6.4, handed)).toBeNull();
  });

  it('a rim that runs straight into the sea is an outlet of its own', () => {
    const b = board([[2, 3, 6]]);
    b.sea[k(3, 3)] = 1;
    b.F[k(3, 3)] = 0;
    expect(seek(b)?.trace.cells).toEqual([k(1, 3), k(2, 3), k(3, 3)]);
  });

  it('the sheet\'s edge standing above the lake is no way out', () => {
    const b = board([[2, 3, 6]]);
    b.sea[k(3, 3)] = 1; // sea by decree (the frame), but its ground is at 9
    expect(seek(b)).toBeNull();
  });

  it('a tail that comes back through its own rim leaves by the rim as far as that cell', () => {
    // The rim is two cells, (2, 3) and (3, 3); beyond it (4, 3) is a pocket.
    // The only way on is back through (3, 3) and north. So the outlet leaves
    // by (2, 3) and (3, 3) and turns north there; the pocket is not on it.
    const b = board([[2, 3, 6], [3, 3, 5.5], [4, 3, 4], [3, 2, 3.9], [3, 1, 3.8], [4, 1, 3], [5, 1, 2], [6, 1, 1], [7, 1, 0.5]]);
    const handed = { exit: k(1, 3), rim: [k(2, 3), k(3, 3)], beyond: k(4, 3) };
    const found = seek(b, 2, 7, handed);
    expect(found?.trace.cells).toEqual([k(1, 3), k(2, 3), k(3, 3), k(3, 2), k(3, 1), k(4, 1), k(5, 1), k(6, 1), k(7, 1), k(8, 1)]);
    expect(found?.trace.cuts).toEqual([{ k: k(2, 3), target: 5 }, { k: k(3, 3), target: 5 }]);
    expect(found?.rimCut).toBe(1);
  });

  it('a second crossing does not go over ground a first has already been over at the same level', () => {
    // Two rims of the same height into the same closed pocket: the second finds nothing new, and there is no outlet.
    const b = board([[2, 3, 6], [3, 3, 4], [1, 4, 6], [1, 5, 4.5], [2, 5, 4.2], [3, 5, 4.1], [3, 4, 4]]);
    expect(seek(b)).toBeNull();
  });
});

describe('the drawn line and the ground (review F4)', () => {
  // A canyon in a plateau: it runs east along one row, then turns south.
  // The floor falls gently all the way; the plateau stands 5 above it.
  const elbow = () => {
    const hf = makeHf(21, 21, () => 10);
    /** @type {{ x: number, y: number, hold?: boolean }[]} */
    const pts = [];
    for (let i = 0; i <= 10; i++) pts.push({ x: i * 4, y: 20 });
    for (let j = 6; j <= 15; j++) pts.push({ x: 40, y: j * 4 });
    pts.forEach((p, n) => (hf.field[at(hf, p.x, p.y)] = 5 - 0.01 * n));
    return { hf, pts };
  };
  /** The highest any vertex of the drawn line stands above the lowest vertex before it. */
  const climb = (/** @type {import('../src/field.js').Heightfield} */ hf, /** @type {{x:number,y:number}[]} */ line) => {
    let low = Infinity;
    let worst = 0;
    for (const p of line) {
      const v = sampleField(hf, p.x, p.y);
      worst = Math.max(worst, v - low);
      low = Math.min(low, v);
    }
    return worst;
  };
  const tol = FALL_TOLERANCE * 10;

  it('the cut corner climbs out of the canyon; held, the drawn line falls with the route', () => {
    const { hf, pts } = elbow();
    const ground = Float64Array.from(hf.field);
    // The route's cells fall at every step — and the line drawn through them does not.
    expect(climb(hf, pts)).toBe(0);
    expect(climb(hf, riverLine(pts))).toBeGreaterThan(1);
    holdLine(hf, pts, tol);
    expect(climb(hf, riverLine(pts))).toBeLessThanOrEqual(tol);
    // The line was moved, not the ground.
    expect(hf.field).toEqual(ground);
    // The elbow is held; the straight reaches away from it are left to the smoothing.
    expect(pts[10].hold).toBe(true);
    expect(pts.slice(0, 5).some((p) => p.hold)).toBe(false);
    expect(pts.slice(-5).some((p) => p.hold)).toBe(false);
  });

  it('a line that already falls is left alone', () => {
    const hf = makeHf(21, 21, (x) => 10 - x / 10);
    const pts = Array.from({ length: 15 }, (_, i) => ({ x: i * 4, y: 20 + (i % 2) * 4 }));
    holdLine(hf, pts, tol);
    expect(pts.some((p) => 'hold' in p)).toBe(false);
  });

  it('computeWater holds every river it returns', () => {
    const hf = makeHf(81, 81, (x, y) => cone(160, 160, 10, 150)(x, y) - dimple(230, 190, 2, 10)(x, y));
    const springs = [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }];
    const { water } = computeWater(hf, { anchor: null, peaks: [{ x: 160, y: 160 }], springs, seed: 3, refMax: 10 }, { rivers: 1, notchBudget: 0.3, notchWidth: 10 });
    expect(water.rivers).toHaveLength(1);
    for (const r of water.rivers) expect(climb(hf, riverLine(r.pts))).toBeLessThanOrEqual(tol);
  });
});

describe('the drawn line between its vertices (review F4, round 2)', () => {
  const cols = 16;
  const tol = FALL_TOLERANCE * 10;
  // A canyon running down the diagonal of a plateau: eleven cells, each a
  // hundredth lower than the last, the plateau 5 above them. Every vertex of
  // the route falls; every step crosses a grid square over two plateau corners.
  const canyon = () => {
    const hf = makeHf(cols, cols, () => 10);
    /** @type {number[]} */
    const cells = [];
    for (let n = 0; n <= 10; n++) {
      cells.push((2 + n) * cols + 2 + n);
      hf.field[cells[n]] = 5 - 0.01 * n;
    }
    /** @type {import('../src/hydrology.js').River} */
    const river = { kind: 'river', id: 'essay', peakId: 'p', cells, pts: [], mouth: 'sea' };
    return { hf, river, F: hf.field };
  };
  /** @param {import('../src/field.js').Heightfield} hf @param {Partial<import('../src/hydrology.js').Bed>} [over] @returns {import('../src/hydrology.js').Bed} */
  const bedOf = (hf, over = {}) => ({
    fixed: new Uint8Array(hf.field.length),
    water: new Float64Array(hf.field.length).fill(NaN),
    floor: () => -Infinity,
    points: (r) => r.cells.map((c) => ({ x: (c % cols) * 4, y: Math.floor(c / cols) * 4 })),
    tol,
    ...over,
  });
  /** The worst climb along a line, sampled every twentieth of a pixel — vertices and everything between. */
  const climbAlong = (/** @type {import('../src/field.js').Heightfield} */ hf, /** @type {{x:number,y:number}[]} */ line) => {
    let low = Infinity;
    let worst = 0;
    for (let i = 1; i < line.length; i++) {
      const steps = Math.ceil(Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y) / 0.05);
      for (let q = 0; q <= steps; q++) {
        const v = sampleField(hf, line[i - 1].x + ((line[i].x - line[i - 1].x) * q) / steps, line[i - 1].y + ((line[i].y - line[i - 1].y) * q) / steps);
        worst = Math.max(worst, v - low);
        low = Math.min(low, v);
      }
    }
    return worst;
  };
  const upper = (/** @type {number} */ k) => k % cols > Math.floor(k / cols); // the corners on one side of the diagonal

  it('holding cannot mend a diagonal step: the vertices fall, the ground between them does not', () => {
    const { hf, river, F } = canyon();
    const ground = Float64Array.from(F);
    const pts = bedOf(hf).points(river);
    const stuck = holdLine(hf, pts, tol);
    expect(stuck).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); // every step of the route
    expect(pts.every((p) => p.hold)).toBe(true);
    const line = riverLine(pts);
    let low = Infinity;
    for (const p of line) {
      expect(sampleField(hf, p.x, p.y)).toBeLessThanOrEqual(low); // vertex by vertex it falls
      low = sampleField(hf, p.x, p.y);
    }
    expect(climbAlong(hf, line)).toBeGreaterThan(2); // and midway across each square it stands 2.5 higher
    expect(F).toEqual(ground); // holdLine never touches the ground
  });

  it('the bed: both corners are cut down to the cell above, no further, and the line falls', () => {
    const { hf, river, F } = canyon();
    const cells = [...river.cells];
    expect(bedRivers(hf, [river], bedOf(hf))).toEqual([]);
    expect(river.cells).toEqual(cells); // the route is the route still
    expect(climbAlong(hf, riverLine(river.pts))).toBeLessThanOrEqual(tol);
    for (let n = 0; n < cells.length - 1; n++) {
      expect(F[cells[n] + 1]).toBe(F[cells[n]]);
      expect(F[cells[n] + cols]).toBe(F[cells[n]]);
    }
    expect(F[cells[0] - 1]).toBe(10); // nothing else moved
    expect(F.filter((v) => v < 10)).toHaveLength(11 + 20);
  });

  it('the bed, one corner already low: the other is cut only until the two sum to twice the cell above', () => {
    const { hf, river, F } = canyon();
    const [A] = river.cells;
    F[A + 1] = F[A] - 0.004; // between the cell above (5) and the cell below (4.99)
    bedRivers(hf, [river], bedOf(hf));
    expect(F[A + 1]).toBe(5 - 0.004);
    expect(F[A + cols]).toBeCloseTo(5 + 0.004, 12);
    expect(climbAlong(hf, riverLine(river.pts))).toBeLessThanOrEqual(tol);
  });

  it('the bend: where only one corner may be cut the river goes round by it, along the grid', () => {
    const { hf, river, F } = canyon();
    const before = [...river.cells];
    expect(bedRivers(hf, [river], bedOf(hf, { floor: (k) => (upper(k) ? -Infinity : Infinity) }))).toEqual([]);
    expect(river.cells).toHaveLength(21);
    expect(river.pts).toHaveLength(21);
    for (let n = 1; n < river.cells.length; n++) {
      const d = Math.abs(river.cells[n] - river.cells[n - 1]);
      expect(d === 1 || d === cols).toBe(true); // every step along the grid
      expect(F[river.cells[n]]).toBeLessThanOrEqual(F[river.cells[n - 1]]);
    }
    for (const k of before) expect(F[k + cols]).toBe(10); // the corners that may not be cut were not
    expect(climbAlong(hf, riverLine(river.pts))).toBeLessThanOrEqual(tol);
  });

  it('a step that cannot be mended inside the budget is left, and reported', () => {
    const { hf, river, F } = canyon();
    const ground = Float64Array.from(F);
    const left = bedRivers(hf, [river], bedOf(hf, { floor: () => 9 })); // a budget of 1 against a cut of 5
    expect(left).toHaveLength(10);
    expect(left[0]).toEqual({ id: 'essay', a: river.cells[0], b: river.cells[1] });
    expect(F).toEqual(ground);
  });

  it('no summit is cut and no shore is cut below its water', () => {
    const { hf, river, F } = canyon();
    const [A, B] = river.cells;
    const fixed = new Uint8Array(F.length);
    fixed[A + 1] = 255; // a summit on one corner of the first step
    const water = new Float64Array(F.length).fill(NaN);
    water[B + 2] = 6; // water standing at 6 beside a corner of the second step
    const left = bedRivers(hf, [river], bedOf(hf, { fixed, water }));
    expect(left).toEqual([]);
    expect(F[A + 1]).toBe(10);
    expect(river.cells.slice(0, 3)).toEqual([A, A + cols, B]); // round by the other corner
    expect(F[B + 1]).toBe(10); // beside the water: left standing
    expect(river.cells.slice(2, 5)).toEqual([B, B + cols, B + cols + 1]);
  });

  it('the deepening: a river that dips under the cell below has its channel cut down to the dip', () => {
    const { hf, river, F } = canyon();
    const [, , , A, B, next] = river.cells;
    F[A + 1] = 4.9;
    F[A + cols] = 4.92; // both corners lie under B (4.96)
    expect(bedRivers(hf, [river], bedOf(hf))).toEqual([]);
    expect(F[B]).toBeCloseTo(4.91, 12); // the corners' mean
    expect(F[next]).toBeCloseTo(4.91, 12); // and the channel below, as far as it stood higher
    expect(F[river.cells[9]]).toBeCloseTo(4.91, 12);
    expect(F[river.cells[10]]).toBe(4.9); // already below the dip: not touched
    expect(F[A]).toBe(5 - 0.03);
    for (let n = 1; n < river.cells.length; n++) expect(F[river.cells[n]]).toBeLessThanOrEqual(F[river.cells[n - 1]]);
    expect(climbAlong(hf, riverLine(river.pts))).toBeLessThanOrEqual(tol);
  });

  it('the deepening stops at water: the mouth is not cut, and the step is reported', () => {
    const { hf, river, F } = canyon();
    const A = river.cells[9];
    const B = river.cells[10];
    F[A + 1] = 4.8;
    F[A + cols] = 4.8;
    const fixed = new Uint8Array(F.length);
    fixed[B] = 1;
    const left = bedRivers(hf, [river], bedOf(hf, { fixed }));
    expect(left).toEqual([{ id: 'essay', a: A, b: B }]);
    expect(F[B]).toBe(4.9);
  });

  it('at the mouth, a corner in the same water is where the river ends', () => {
    const { hf, river, F } = canyon();
    const A = river.cells[9];
    const B = river.cells[10];
    const fixed = new Uint8Array(F.length);
    fixed[B] = 1;
    fixed[A + 1] = 1; // the sea reaches the corner too
    F[A + 1] = F[B];
    expect(bedRivers(hf, [river], bedOf(hf, { fixed, floor: (k) => (k === A + cols ? Infinity : -Infinity) }))).toEqual([]);
    expect(river.cells[10]).toBe(A + 1);
    expect(river.cells).toHaveLength(11);
    expect(F[A + cols]).toBe(10);
    // Water of another kind is no mouth for it: the step stays.
    const again = canyon();
    const fixed2 = new Uint8Array(F.length);
    fixed2[again.river.cells[10]] = 1;
    fixed2[again.river.cells[9] + 1] = 2;
    again.F[again.river.cells[9] + 1] = again.F[again.river.cells[10]];
    const left = bedRivers(again.hf, [again.river], bedOf(again.hf, { fixed: fixed2, floor: (k) => (k === again.river.cells[9] + cols ? Infinity : -Infinity) }));
    expect(left).toEqual([{ id: 'essay', a: again.river.cells[9], b: again.river.cells[10] }]);
  });

  it('a corner that is another river\'s cell is cut with that river\'s channel below it', () => {
    const { hf, river, F } = canyon();
    const [A, B] = river.cells;
    // A second river comes down through the corner beside the first step and joins at B.
    const C = A + 1;
    F[C - cols] = 7;
    F[C] = 6;
    /** @type {import('../src/hydrology.js').River} */
    const other = { kind: 'river', id: 'other', peakId: 'p', cells: [C - cols, C, B], pts: [], mouth: 'outlet' };
    expect(bedRivers(hf, [river, other], bedOf(hf))).toEqual([]);
    expect(F[C]).toBe(F[A]); // cut to the cell above, as any corner
    expect(F[C - cols]).toBe(7); // upstream of it nothing moves
    for (const r of [river, other]) {
      for (let n = 1; n < r.cells.length; n++) expect(F[r.cells[n]]).toBeLessThanOrEqual(F[r.cells[n - 1]]);
      expect(climbAlong(hf, riverLine(r.pts))).toBeLessThanOrEqual(tol);
    }
  });

  it('a river of one cell has nothing to lay', () => {
    const { hf, river } = canyon();
    river.cells = river.cells.slice(0, 1);
    expect(bedRivers(hf, [river], bedOf(hf))).toEqual([]);
    expect(river.pts).toHaveLength(1);
  });

  it('computeWater beds the rivers it returns, inside the notch budget', () => {
    const fn = (/** @type {number} */ x, /** @type {number} */ y) => cone(160, 160, 10, 150)(x, y) - dimple(230, 190, 2, 10)(x, y);
    const hf = makeHf(81, 81, fn);
    const plain = makeHf(81, 81, fn);
    const springs = [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }, { id: 'essay-b', peakId: 'p', x: 130, y: 120, radius: 0 }];
    const { water } = computeWater(hf, { anchor: null, peaks: [{ x: 160, y: 160 }], springs, seed: 3, refMax: 10 }, { rivers: 1, notchBudget: 0.3, notchWidth: 10 });
    expect(water.climbs).toEqual([]);
    for (const r of water.rivers) expect(climbAlong(hf, riverLine(r.pts))).toBeLessThanOrEqual(tol);
    for (let k = 0; k < hf.field.length; k++) expect(plain.field[k] - hf.field[k]).toBeLessThanOrEqual(3 + 1e-9);
  });
});

describe('ponds', () => {
  // An island with three hollows of different depths and no rivers at all.
  const fn = (/** @type {number} */ x, /** @type {number} */ y) =>
    cone(160, 160, 10, 150)(x, y) - dimple(220, 160, 3, 10)(x, y) - dimple(100, 160, 2, 10)(x, y) - dimple(160, 230, 1.4, 6)(x, y);
  const input = { anchor: null, peaks: [{ x: 160, y: 160 }], springs: [], seed: 1, refMax: 10 };
  const run = (/** @type {import('../src/hydrology.js').WaterOpts} */ o) => {
    const hf = makeHf(81, 81, fn);
    return { hf, water: computeWater(hf, input, { rivers: 1, ...o }).water };
  };

  it('fills the deepest natural hollows first, up to the count, with no river needed', () => {
    expect(run({}).water.bodies).toEqual([]); // off by default
    const one = run({ ponds: 1 }).water.bodies;
    expect(one).toHaveLength(1);
    expect(one[0].kind).toBe('pond');
    expect(Math.hypot(one[0].x - 220, one[0].y - 160)).toBeLessThan(24); // the deepest hollow
    const all = run({ ponds: 9 }).water.bodies;
    expect(all).toHaveLength(3);
    // A depth floor keeps only the real basins.
    const real = run({ ponds: 9, pondDepth: 0.1 }).water.bodies;
    expect(real.length).toBeGreaterThanOrEqual(1);
    expect(real.length).toBeLessThan(3);
    expect(run({ ponds: 9, pondDepth: 5 }).water.bodies).toEqual([]);
  });

  it('holds a pond to its target area and its level cap, and wets what stands in it', () => {
    const { hf, water } = run({ ponds: 1, pondArea: 16 * 12 });
    const pond = water.bodies[0];
    expect(pond.cells).toBeLessThanOrEqual(12);
    expect(pond.cells).toBeGreaterThan(1);
    expect(isWet(water, hf, pond.x, pond.y)).toBe(true);
    const free = run({ ponds: 1, pondArea: 0 }).water.bodies[0];
    expect(free.cells).toBeGreaterThan(pond.cells);
    expect(run({ ponds: 1, pondArea: 0, pondFill: 0.2 }).water.bodies[0].cells).toBeLessThan(free.cells);
    // With a size set, the size governs and the level cap is not consulted.
    expect(run({ ponds: 1, pondArea: 16 * 12, pondFill: 0.2 }).water.bodies[0].cells).toBe(pond.cells);
  });

  it('leaves the hollow a river already pools in to that river', () => {
    const hf = makeHf(81, 81, fn);
    const springs = [{ id: 'essay-a', peakId: 'p', x: 200, y: 160, radius: 0 }];
    const { water } = computeWater(hf, { ...input, springs }, { rivers: 1, tarnFill: 0.5, ponds: 9 });
    expect(water.bodies.filter((b) => b.kind === 'tarn')).toHaveLength(1);
    expect(water.bodies.filter((b) => b.kind === 'pond').every((b) => Math.hypot(b.x - 220, b.y - 160) > 24)).toBe(true);
  });
});

describe('the sheet edge', () => {
  it('a river on land that runs off the map ends at the edge instead of following the frame', () => {
    // A ramp falling to the east edge, never reaching sea level: land to the frame.
    const hf = makeHf(41, 41, (x) => 10 - x / 20);
    const { water } = computeWater(
      hf,
      { anchor: null, peaks: [], springs: [{ id: 'essay-a', peakId: 'p', x: 40, y: 80, radius: 0 }], seed: 3, refMax: 10 },
      { rivers: 1 },
    );
    const r = water.rivers[0];
    expect(r.mouth).toBe('sea');
    const last = r.cells[r.cells.length - 1];
    expect(last % hf.cols).toBe(hf.cols - 1);
    expect(r.cells.slice(0, -1).every((c) => c % hf.cols < hf.cols - 1)).toBe(true);
  });
});

describe('isWet and nudgeDry', () => {
  it('moves a point out of the lake to the nearest dry land and leaves dry points alone', () => {
    const hf = makeHf(81, 81, cone(160, 160, 10, 150));
    const input = {
      anchor: { x: 160, y: 160 },
      peaks: [{ x: 160, y: 160 }],
      springs: [],
      seed: 1,
      refMax: 10,
      site: { x: 220, y: 160 },
    };
    const { water } = computeWater(hf, input, { rivers: 1, basinDepth: 0.3, basinRadius: 14 });
    const lake = water.bodies[0];
    const inLake = { x: lake.x, y: lake.y };
    expect(isWet(water, hf, inLake.x, inLake.y)).toBe(true);
    const moved = nudgeDry(inLake, water, hf, 0);
    expect(isWet(water, hf, moved.x, moved.y)).toBe(false);
    expect(Math.hypot(moved.x - inLake.x, moved.y - inLake.y)).toBeLessThan(80);
    const dry = { x: 160, y: 160 };
    expect(nudgeDry(dry, water, hf)).toBe(dry);
    expect(isWet(noWater(), hf, 0, 0)).toBe(false);
    // A floor no land clears: the point comes back unchanged.
    expect(nudgeDry(inLake, water, hf, 1e9)).toBe(inLake);
    // A wet point at the map edge searches past the edge without leaving the field.
    const edge = { ...lake, mask: new Uint8Array(lake.mask.length).fill(1) };
    edge.mask[at(hf, 40, 40)] = 0;
    const out = nudgeDry({ x: 0, y: 0 }, { bodies: [edge], rivers: [], site: null, outletCut: 0 }, hf, -1);
    expect(out).toEqual(expect.objectContaining({ x: expect.any(Number) }));
    expect(out.x).toBeGreaterThanOrEqual(0);
    // A point in the sea, with no inland water at all, comes ashore.
    const ashore = nudgeDry({ x: 4, y: 160 }, noWater(), hf, 0.2);
    expect(ashore.x).toBeGreaterThan(4);
    expect(hf.field[at(hf, ashore.x, ashore.y)]).toBeGreaterThan(0);
  });

  // Review F1: the floor is the drawn coast, which stands above zero. Ground
  // that is positive and still under the floor is in the drawn sea; nudgeDry
  // used to hand such a point straight back.
  it('moves a point off ground that is above zero but under the floor it was given', () => {
    const hf = makeHf(81, 81, cone(160, 160, 10, 150));
    const low = { x: 20, y: 160 };
    const here = hf.field[at(hf, low.x, low.y)];
    expect(here).toBeGreaterThan(0);
    expect(here).toBeLessThan(2);
    const moved = nudgeDry(low, noWater(), hf, 2);
    expect(moved).not.toBe(low);
    expect(isAbove(hf, moved.x, moved.y, 2)).toBe(true);
    expect(hf.field[at(hf, moved.x, moved.y)]).toBeGreaterThan(2);
    // Above the floor already: untouched.
    const high = { x: 150, y: 160 };
    expect(nudgeDry(high, noWater(), hf, 2)).toBe(high);
  });

  it('isAbove asks the smooth ground and the nearest grid sample both', () => {
    // One high sample in flat low ground: half-way to it the smooth ground is
    // above 1 while the nearest sample may not be, and the other way round.
    const hf = makeHf(5, 5, (x, y) => (x === 8 && y === 8 ? 4 : 0));
    const c = hf.cell;
    expect(isAbove(hf, 2 * c, 2 * c, 1)).toBe(true);
    expect(isAbove(hf, 1.4 * c, 2 * c, 1)).toBe(false); // smooth ground 1.6, nearest sample 0
    expect(isAbove(hf, 1.9 * c, 1.9 * c, 3.5)).toBe(false); // nearest sample 4, smooth ground 3.24
    expect(isAbove(hf, 0, 0, -1)).toBe(true);
  });

  it('nearStandingWater reaches the grid squares beside a body, isWet only its own cells', () => {
    const hf = makeHf(9, 9, () => 1);
    const c = hf.cell;
    const mask = new Uint8Array(81);
    mask[4 * 9 + 4] = 1;
    /** @type {any} — a hand-made body: only the fields the two functions read */
    const body = { kind: 'pond', mask, outline: [{}] };
    const water = { bodies: [body], rivers: [], site: null, outletCut: 0 };
    const p = { x: 4.9 * c, y: 4 * c }; // nearest sample is (5, 4): dry by isWet
    expect(isWet(water, hf, p.x, p.y)).toBe(false);
    expect(nearStandingWater(water, hf, p.x, p.y)).toBe(true);
    expect(nearStandingWater(water, hf, 5.1 * c, 4 * c)).toBe(false);
    expect(nearStandingWater(water, hf, 5.1 * c, 4 * c, 0.2 * c)).toBe(true); // the pad
    expect(nearStandingWater(noWater(), hf, p.x, p.y)).toBe(false);
    // A body too small to draw wets nothing.
    expect(nearStandingWater({ ...water, bodies: [{ ...body, outline: [] }] }, hf, p.x, p.y)).toBe(false);
    // At the sheet's corner the search stays on the grid.
    expect(nearStandingWater(water, hf, 0, 0, 3)).toBe(false);
    const flooded = { ...water, bodies: [{ ...body, mask: new Uint8Array(81).fill(1) }] };
    expect(nearStandingWater(flooded, hf, 4 * c, 20 * c)).toBe(true); // off the sheet, beside a flooded edge
  });

  it('standsAbove asks every grid sample around the point, widened by the pad', () => {
    const hf = makeHf(5, 5, (x, y) => (x === 8 && y === 8 ? 0 : 4));
    const c = hf.cell;
    expect(standsAbove(hf, 0.5 * c, 0.5 * c, 1)).toBe(true);
    expect(standsAbove(hf, 1.5 * c, 1.5 * c, 1)).toBe(false); // the low sample is a corner of its square
    expect(standsAbove(hf, 0.9 * c, 0.5 * c, 1)).toBe(true);
    expect(standsAbove(hf, 0.9 * c, 1.5 * c, 1, 0.2 * c)).toBe(false); // within the pad
    expect(standsAbove(hf, 0, 0, -Infinity)).toBe(true);
    expect(standsAbove(hf, 4 * c, 4 * c, 1, 2)).toBe(true); // at the corner the search stays on the grid
    // Off the sheet a point is judged by the sheet's edge, never waved through.
    const sea = makeHf(5, 5, () => 0);
    expect(standsAbove(sea, 2 * c, 9 * c, 1)).toBe(false);
    expect(standsAbove(sea, -3 * c, 2 * c, 1)).toBe(false);
  });
});
