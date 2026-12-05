import { describe, it, expect } from 'vitest';
import {
  ARCHIPELAGO_DEFAULTS,
  ARCHIPELAGO_KEYS,
  ISLAND_FLOOR,
  archipelagoRegions,
  seatIslands,
  regionSink,
  sinkReach,
  raiseIslands,
  labelSeat,
} from '../src/archipelago.js';
import { buildHeightfield, applySeaDatum } from '../src/field.js';

const FURNITURE = [
  { x: 744, y: 16, w: 240, h: 150 }, // the cartouche, top right
  { x: 10, y: 522, w: 159, h: 88 }, // the key, bottom left
  { x: 905, y: 525, w: 85, h: 85 }, // the rose, bottom right
];
const WORKS = [
  { id: 'a', importance: 10 },
  { id: 'b', importance: 9 },
  { id: 'c', importance: 7 },
  { id: 'd', importance: 3 },
];
const SEA = 0.8;

/** @param {{x:number,y:number,w:number,h:number}} a @param {{x:number,y:number,w:number,h:number}} b */
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('archipelagoRegions — where the islands may stand', () => {
  it('every candidate lies against an edge of the plate, inside it, and clear of the furniture by the feather', () => {
    const regions = archipelagoRegions(12345, FURNITURE);
    expect(regions.length).toBeGreaterThan(10);
    const pad = ARCHIPELAGO_DEFAULTS.islandFeather;
    for (const r of regions) {
      expect(r.w).toBe(ARCHIPELAGO_DEFAULTS.islandRegionW);
      expect(r.h).toBe(ARCHIPELAGO_DEFAULTS.islandRegionH);
      expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1000 && r.y + r.h <= 620).toBe(true);
      expect(r.x === 0 || r.y === 0 || r.x + r.w === 1000 || r.y + r.h === 620).toBe(true);
      const grown = { x: r.x - pad + 0.01, y: r.y - pad + 0.01, w: r.w + 2 * pad - 0.02, h: r.h + 2 * pad - 0.02 };
      for (const f of FURNITURE) expect(overlap(grown, f)).toBe(false);
    }
  });

  it('is the seed\'s own order: the same seed the same list, another seed another first choice somewhere', () => {
    expect(archipelagoRegions(7, FURNITURE)).toEqual(archipelagoRegions(7, FURNITURE));
    const firsts = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => JSON.stringify(archipelagoRegions(s, FURNITURE)[0])));
    expect(firsts.size).toBeGreaterThan(1);
    // The same candidates whatever the seed — only the order differs.
    const sorted = (/** @type {number} */ s) => archipelagoRegions(s, FURNITURE).map((r) => `${r.x},${r.y}`).sort();
    expect(sorted(1)).toEqual(sorted(2));
  });

  it('is empty when the furniture leaves no stretch of edge, and clamps a region larger than the plate', () => {
    expect(archipelagoRegions(1, [{ x: 0, y: 0, w: 1000, h: 620 }])).toEqual([]);
    const huge = archipelagoRegions(1, [], { islandRegionW: 5000, islandRegionH: 5000 });
    expect(huge).toEqual([{ x: 0, y: 0, w: 1000, h: 620 }, { x: 0, y: 0, w: 1000, h: 620 }]);
  });
});

describe('seatIslands — one island per work, packed in the region', () => {
  const region = { x: 300, y: 0, w: 360, h: 300 };

  it('keeps every disc inside the region by the channel, and the channel between any two', () => {
    for (const seed of [12345, 7, 2026, 1]) {
      const { islands } = seatIslands(WORKS, region, seed, SEA, { coastRuggedness: 0.64 });
      const ch = ARCHIPELAGO_DEFAULTS.islandChannel;
      expect(islands.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
      for (const i of islands) {
        expect(i.x - i.reach).toBeGreaterThanOrEqual(region.x + ch - 1e-9);
        expect(i.x + i.reach).toBeLessThanOrEqual(region.x + region.w - ch + 1e-9);
        expect(i.y - i.reach).toBeGreaterThanOrEqual(region.y + ch - 1e-9);
        expect(i.y + i.reach).toBeLessThanOrEqual(region.y + region.h - ch + 1e-9);
        for (const j of islands) {
          if (i === j) continue;
          expect(Math.hypot(i.x - j.x, i.y - j.y)).toBeGreaterThanOrEqual(i.reach + j.reach + ch - 1e-9);
        }
      }
    }
  });

  it('an island\'s height is its importance × the island height, never under the floor; its radius the ordinary radius × the scale', () => {
    const { islands, shrink } = seatIslands([{ id: 'a', importance: 10 }, { id: 'z', importance: 1 }], region, 5, SEA);
    expect(shrink).toBe(1);
    expect(islands[0].height).toBeCloseTo(10 * ARCHIPELAGO_DEFAULTS.islandHeight, 9);
    expect(islands[0].radius).toBeCloseTo((12 + 10 * 8) * ARCHIPELAGO_DEFAULTS.islandScale, 9);
    expect(islands[1].height).toBeCloseTo(ISLAND_FLOOR * SEA, 9); // 1 × 0.7 is under two sea levels
    expect(islands[1].reach).toBeGreaterThan(0);
    // A taller island of the same footprint reaches farther.
    const tall = seatIslands([{ id: 'a', importance: 10 }], region, 5, SEA, { islandHeight: 1 }).islands[0];
    expect(tall.reach).toBeGreaterThan(islands[0].reach);
  });

  it('shrinks every island by the same factor when they do not fit, and is deterministic', () => {
    const many = [...WORKS, { id: 'e', importance: 9 }, { id: 'f', importance: 8 }, { id: 'g', importance: 8 }];
    const a = seatIslands(many, region, 99, SEA, { islandScale: 0.6 });
    expect(a.shrink).toBeLessThan(1);
    const full = (12 + 10 * 8) * 0.6;
    expect(a.islands[0].radius).toBeCloseTo(full * a.shrink, 9);
    expect(a.islands[3].radius).toBeCloseTo((12 + 3 * 8) * 0.6 * a.shrink, 9);
    for (const i of a.islands) for (const j of a.islands) {
      if (i !== j) expect(Math.hypot(i.x - j.x, i.y - j.y)).toBeGreaterThanOrEqual(i.reach + j.reach + ARCHIPELAGO_DEFAULTS.islandChannel - 1e-9);
    }
    expect(seatIslands(many, region, 99, SEA, { islandScale: 0.6 })).toEqual(a);
  });

  it('a region with no room at any size stands the islands at its middle', () => {
    const slit = { x: 100, y: 0, w: 40, h: 40 }; // narrower than two channels
    const { islands, shrink } = seatIslands(WORKS, slit, 3, SEA);
    expect(shrink).toBeLessThan(0.01);
    for (const i of islands) expect([i.x, i.y]).toEqual([120, 20]);
  });
});

describe('regionSink — the main land yields the region', () => {
  const region = { x: 300, y: 0, w: 360, h: 300 };

  it('is 0 across the region, 1 beyond the sinking\'s reach, and between them in between', () => {
    const sink = regionSink(region, 42);
    const reach = sinkReach();
    expect(reach).toBe(2 * ARCHIPELAGO_DEFAULTS.islandFeather);
    expect(sink(480, 150)).toBe(0);
    expect(sink(300, 0)).toBe(0);
    expect(sink(660 + reach, 150)).toBe(1);
    expect(sink(480, 300 + reach + 1)).toBe(1);
    let between = 0;
    for (let d = 1; d < reach; d += 3) {
      const v = sink(660 + d, 150);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0 && v < 1) between++;
    }
    expect(between).toBeGreaterThan(3);
  });

  it('the sunk edge wanders: it is not the same distance out all along the region', () => {
    const sink = regionSink(region, 42);
    /** How far below the region the ground stays fully sunk at this x. @param {number} x */
    const sunkTo = (x) => {
      let d = 0;
      while (d < 200 && sink(x, 300 + d + 1) === 0) d++;
      return d;
    };
    const depths = [320, 380, 440, 500, 560, 620].map(sunkTo);
    expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(3);
    for (const d of depths) expect(d).toBeLessThanOrEqual(ARCHIPELAGO_DEFAULTS.islandFeather);
    expect(regionSink(region, 43)(680, 150)).not.toBe(sink(680, 150)); // another seed, another shore
  });

  it('a feather of zero is held to one px', () => {
    expect(sinkReach({ islandFeather: 0 })).toBe(2);
    expect(regionSink(region, 1, { islandFeather: 0 })(663, 150)).toBe(1);
  });
});

describe('raiseIslands — the islands\' own field, confined to their discs', () => {
  const region = { x: 300, y: 0, w: 360, h: 300 };
  const opts = { coastRuggedness: 0.64 };
  /** A sea-level plate with one main-land hill well away from the region. */
  const plate = () =>
    applySeaDatum(buildHeightfield([{ id: 'm', importance: 10, amplitude: 10, x: 150, y: 450 }], 11, {}), 0.08, { seed: 11 });

  it('raises land at every summit, none outside the discs, and leaves the rest of the plate alone', () => {
    const { islands } = seatIslands(WORKS, region, 11, SEA, opts);
    const before = plate();
    const hf = raiseIslands(plate(), islands.map((i) => ({ ...i, amplitude: i.height })), 11, SEA, opts);
    const { cols, cell } = hf;
    for (const i of islands) expect(hf.field[Math.round(i.y / cell) * cols + Math.round(i.x / cell)]).toBeGreaterThan(0);
    for (let k = 0; k < hf.field.length; k++) {
      const x = (k % cols) * cell;
      const y = Math.floor(k / cols) * cell;
      if (islands.some((i) => Math.hypot(x - i.x, y - i.y) < i.reach)) continue;
      expect(hf.field[k]).toBe(before.field[k]);
    }
    expect(hf.max).toBeGreaterThanOrEqual(before.max);
  });

  it('an island taller than the main land raises the field\'s max; one at zero is absent; no sea, no islands', () => {
    const { islands } = seatIslands(WORKS, region, 11, SEA, opts);
    const tall = raiseIslands(plate(), [{ ...islands[0], amplitude: 30 }], 11, SEA, opts);
    expect(tall.max).toBeGreaterThan(20);
    const before = plate();
    expect(raiseIslands(plate(), islands.map((i) => ({ ...i, amplitude: 0 })), 11, SEA, opts).field).toEqual(before.field);
    expect(raiseIslands(plate(), islands.map((i) => ({ ...i, amplitude: i.height })), 11, 0, opts).field).toEqual(before.field);
    expect(raiseIslands(plate(), [], 11, SEA).field).toEqual(before.field);
  });

  it('never lowers ground that already stands higher', () => {
    const { islands } = seatIslands(WORKS, region, 11, SEA, opts);
    const hf = plate();
    const at = Math.round(islands[0].y / hf.cell) * hf.cols + Math.round(islands[0].x / hf.cell);
    hf.field[at] = 99;
    raiseIslands(hf, islands.map((i) => ({ ...i, amplitude: i.height })), 11, SEA, opts);
    expect(hf.field[at]).toBe(99);
  });
});

describe('labelSeat — the widest water among the islands', () => {
  const region = { x: 0, y: 0, w: 360, h: 300 };

  it('keeps the box inside the region and as far from the islands as it can be', () => {
    const islands = [{ x: 80, y: 80, reach: 60 }, { x: 280, y: 90, reach: 50 }];
    const at = labelSeat(region, islands, 120, 30);
    expect(at.x - 60).toBeGreaterThanOrEqual(0);
    expect(at.x + 60).toBeLessThanOrEqual(360);
    expect(at.y + 15).toBeLessThanOrEqual(300);
    expect(at.y).toBeGreaterThan(180); // the open water is below both islands
    expect(at.clearance).toBeGreaterThan(40);
  });

  it('reports a negative clearance when the box must overlap an island, and centres a box wider than the region', () => {
    const at = labelSeat(region, [{ x: 180, y: 150, reach: 400 }], 120, 30);
    expect(at.clearance).toBeLessThan(0);
    const wide = labelSeat(region, [], 900, 900);
    expect([wide.x, wide.y]).toEqual([180, 150]);
    expect(wide.clearance).toBe(Infinity);
  });
});

describe('the dials', () => {
  it('ARCHIPELAGO_KEYS names every dial', () => {
    expect([...ARCHIPELAGO_KEYS].sort()).toEqual(Object.keys(ARCHIPELAGO_DEFAULTS).sort());
  });
});
