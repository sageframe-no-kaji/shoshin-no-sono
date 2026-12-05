import { describe, it, expect } from 'vitest';
import {
  ARCHIPELAGO_DEFAULTS,
  ARCHIPELAGO_KEYS,
  ISLAND_FLOOR,
  archipelagoRegions,
  seatIslands,
  regionSink,
  sinkReach,
  STRIP,
  SHORE_FEATHER,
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

describe('archipelagoRegions — where the chain may stand', () => {
  it('every candidate is the fixed strip, against the top edge in the left half or the bottom edge about the middle, clear of the furniture', () => {
    const regions = archipelagoRegions(12345, FURNITURE);
    expect(regions.length).toBeGreaterThan(8);
    const pad = sinkReach();
    let top = 0;
    let bottom = 0;
    for (const r of regions) {
      expect([r.w, r.h]).toEqual([STRIP.length, STRIP.depth]);
      if (r.y === 0) {
        top++;
        expect(r.x + r.w).toBeLessThanOrEqual(520); // the upper left
      } else {
        bottom++;
        expect(r.y + r.h).toBe(620);
        expect(Math.abs(r.x + r.w / 2 - 500)).toBeLessThanOrEqual(200); // the lower middle
      }
      const grown = { x: r.x - pad + 0.01, y: r.y - pad + 0.01, w: r.w + 2 * pad - 0.02, h: r.h + 2 * pad - 0.02 };
      for (const f of FURNITURE) expect(overlap(grown, f)).toBe(false);
    }
    expect(top).toBeGreaterThan(0);
    expect(bottom).toBeGreaterThan(0);
  });

  it('is the seed\'s own order, and no dial of the islands changes the candidates', () => {
    expect(archipelagoRegions(7, FURNITURE)).toEqual(archipelagoRegions(7, FURNITURE));
    const firsts = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => JSON.stringify(archipelagoRegions(s, FURNITURE)[0])));
    expect(firsts.size).toBeGreaterThan(1);
    expect(archipelagoRegions(7, FURNITURE, { islandScale: 0.4, islandChannel: 40, islandHeight: 1 })).toEqual(archipelagoRegions(7, FURNITURE));
  });

  it('is empty when the furniture leaves no room, and clamps the strip to a small plate', () => {
    expect(archipelagoRegions(1, [{ x: 0, y: 0, w: 1000, h: 620 }])).toEqual([]);
    const small = archipelagoRegions(1, [], { width: 200, height: 60 });
    expect(small.length).toBeGreaterThan(0);
    for (const r of small) expect([r.w, r.h]).toEqual([200, 60]);
  });
});

describe('seatIslands — an island chain along the strip', () => {
  const top = { x: 100, y: 0, w: STRIP.length, h: STRIP.depth };
  const bottom = { x: 300, y: 620 - STRIP.depth, w: STRIP.length, h: STRIP.depth };

  it('stands the islands in a line, largest at one end and trailing off by size, each clear of its neighbours and of the strip\'s sides', () => {
    for (const region of [top, bottom]) {
      for (const seed of [12345, 7, 2026, 1, 42, 99]) {
        const { islands } = seatIslands(WORKS, region, seed, SEA);
        expect(islands.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
        const chain = [...islands].sort((p, q) => p.x - q.x);
        const sizes = chain.map((i) => i.reach);
        const falling = sizes.every((r, n) => n === 0 || r <= sizes[n - 1]);
        const rising = sizes.every((r, n) => n === 0 || r >= sizes[n - 1]);
        expect(falling || rising, `the chain is not ordered by size (seed ${seed})`).toBe(true);
        for (let n = 1; n < chain.length; n++) {
          expect(chain[n].x - chain[n - 1].x).toBeGreaterThanOrEqual(chain[n].reach + chain[n - 1].reach + 14 - 1e-9);
        }
        for (const i of islands) {
          expect(i.x - i.reach).toBeGreaterThanOrEqual(region.x + 10 - 1e-9);
          expect(i.x + i.reach).toBeLessThanOrEqual(region.x + region.w - 10 + 1e-9);
          // 8 px of water to the plate's edge, 12 to the strip's inner side.
          const edgeward = region === top ? i.y - i.reach : 620 - (i.y + i.reach);
          const inward = region === top ? region.h - (i.y + i.reach) : i.y - i.reach - region.y;
          expect(edgeward).toBeGreaterThanOrEqual(8 - 1e-9);
          expect(inward).toBeGreaterThanOrEqual(12 - 1e-9);
        }
      }
    }
  });

  it('the seed chooses the end the largest stands at and the way the arc bows', () => {
    const ends = new Set();
    const bows = new Set();
    for (let seed = 1; seed <= 24; seed++) {
      const { islands } = seatIslands(WORKS, top, seed, SEA);
      ends.add(islands[0].x < islands[3].x);
      bows.add(islands[1].y > islands[3].y);
    }
    expect(ends.size).toBe(2);
    expect(bows.size).toBe(2);
  });

  it('an island\'s height is its importance × the island height, never under the floor; its radius the ordinary radius × the scale', () => {
    const { islands, shrink } = seatIslands([{ id: 'a', importance: 10 }, { id: 'z', importance: 1 }], top, 5, SEA);
    expect(shrink).toBe(1);
    expect(islands[0].height).toBeCloseTo(10 * ARCHIPELAGO_DEFAULTS.islandHeight, 9);
    expect(islands[0].radius).toBeCloseTo((12 + 10 * 8) * ARCHIPELAGO_DEFAULTS.islandScale, 9);
    expect(islands[1].height).toBeCloseTo(ISLAND_FLOOR * SEA, 9); // 1 × 0.75 is under three sea levels
    expect(islands[1].reach).toBeGreaterThan(0);
    const tall = seatIslands([{ id: 'a', importance: 10 }], top, 5, SEA, { islandHeight: 1 }).islands[0];
    expect(tall.reach).toBeGreaterThan(islands[0].reach);
  });

  it('shrinks every island by the same factor when the chain is too long or too deep, and is deterministic', () => {
    const a = seatIslands(WORKS, top, 99, SEA, { islandScale: 0.4 });
    expect(a.shrink).toBeLessThan(1);
    expect(a.islands[0].radius).toBeCloseTo((12 + 10 * 8) * 0.4 * a.shrink, 9);
    expect(a.islands[3].radius).toBeCloseTo(Math.max(7, (12 + 3 * 8) * 0.4 * a.shrink), 9);
    for (const i of a.islands) expect(2 * i.reach).toBeLessThanOrEqual(STRIP.depth - 20 + 1e-9);
    expect(seatIslands(WORKS, top, 99, SEA, { islandScale: 0.4 })).toEqual(a);
    // A channel dialed under the least is held to it: two shores never touch.
    const tight = seatIslands(WORKS, top, 3, SEA, { islandChannel: 0 }).islands.sort((p, q) => p.x - q.x);
    for (let n = 1; n < tight.length; n++) expect(tight[n].x - tight[n - 1].x).toBeGreaterThanOrEqual(tight[n].reach + tight[n - 1].reach + 12 - 1e-9);
  });

  it('one island alone stands mid-arc; a strip with no room at any size still stands them', () => {
    const one = seatIslands([{ id: 'a', importance: 10 }], top, 4, SEA).islands[0];
    expect(one.x).toBeGreaterThan(top.x);
    expect(one.y).toBeGreaterThan(0);
    const { islands, shrink } = seatIslands(WORKS, { x: 100, y: 0, w: 18, h: 18 }, 3, SEA);
    expect(shrink).toBeLessThan(0.01);
    expect(islands).toHaveLength(4);
    for (const i of islands) expect(i.radius).toBe(7); // never smaller than the least island
    for (const i of islands) expect(Number.isFinite(i.x) && Number.isFinite(i.y)).toBe(true);
  });
});

describe('regionSink — the main land yields the islands their water', () => {
  const top = { x: 100, y: 0, w: STRIP.length, h: STRIP.depth };
  const bottom = { x: 300, y: 620 - STRIP.depth, w: STRIP.length, h: STRIP.depth };

  it('is 0 on every island, within the offshore distance of it, and from it out to the plate\'s edge; 1 well away', () => {
    for (const region of [top, bottom]) {
      const { islands } = seatIslands(WORKS, region, 42, SEA);
      const sink = regionSink(region, islands, 42);
      for (const i of islands) {
        expect(sink(i.x, i.y)).toBe(0);
        expect(sink(i.x + i.reach + 11, i.y)).toBe(0);
        expect(sink(i.x, region === top ? 0 : 620)).toBe(0); // seaward, to the edge
        const inland = region === top ? i.y + i.reach + 12 + sinkReach() + 1 : i.y - i.reach - 12 - sinkReach() - 1;
        expect(sink(i.x, inland)).toBe(1);
      }
      expect(sink(region.x - 200, 310)).toBe(1);
    }
  });

  it('rises between 0 and 1 across the feather, from a margin that wanders', () => {
    const { islands } = seatIslands(WORKS, top, 42, SEA);
    const sink = regionSink(top, islands, 42);
    const big = islands[0];
    let between = 0;
    /** @type {number[]} */
    const margins = [];
    for (let a = 0.2; a < Math.PI - 0.2; a += 0.3) {
      let first = -1;
      for (let d = 0; d <= sinkReach(); d += 1) {
        const r = big.reach + 12 + d;
        const v = sink(big.x + Math.cos(a) * r, big.y + Math.sin(a) * r);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        if (v > 0 && v < 1) between++;
        if (v > 0 && first < 0) first = d;
      }
      margins.push(first);
    }
    expect(between).toBeGreaterThan(10);
    expect(new Set(margins).size).toBeGreaterThan(1);
    expect(sinkReach()).toBe(2 * SHORE_FEATHER);
  });
});

describe('raiseIslands — the islands\' own field, confined to their discs', () => {
  const region = { x: 300, y: 0, w: STRIP.length, h: STRIP.depth };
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
    const tall = raiseIslands(plate(), [{ ...islands[0], amplitude: 60 }], 11, SEA, opts);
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

describe('the volcano — a crater in the tallest island', () => {
  const region = { x: 300, y: 0, w: STRIP.length, h: STRIP.depth };
  const plate = () => applySeaDatum(buildHeightfield([{ id: 'm', importance: 10, amplitude: 10, x: 150, y: 450 }], 11, {}), 0.08, { seed: 11 });
  /** The field's height at the nearest sample to a point. @param {import('../src/field.js').Heightfield} hf @param {{x:number,y:number}} p */
  const at = (hf, p) => hf.field[Math.round(p.y / hf.cell) * hf.cols + Math.round(p.x / hf.cell)];

  it('lowers the tallest island\'s summit by the crater dial, and no other island\'s', () => {
    const { islands } = seatIslands(WORKS.slice(0, 2), region, 11, SEA, { islandScale: 0.3 });
    const now = islands.map((i) => ({ ...i, amplitude: i.height }));
    const flat = raiseIslands(plate(), now, 11, SEA, { islandScale: 0.3, islandCrater: 0 });
    const cut = raiseIslands(plate(), now, 11, SEA, { islandScale: 0.3, islandCrater: 0.4 });
    expect(at(cut, islands[0])).toBeLessThan(at(flat, islands[0]) * 0.75);
    expect(at(cut, islands[0])).toBeGreaterThan(0); // the crater's floor is dry
    expect(at(cut, islands[1])).toBe(at(flat, islands[1]));
    // The rim stands above the crater's floor.
    let rim = 0;
    for (let a = 0; a < 2 * Math.PI; a += 0.4) rim = Math.max(rim, at(cut, { x: islands[0].x + Math.cos(a) * islands[0].radius * 0.35, y: islands[0].y + Math.sin(a) * islands[0].radius * 0.35 }));
    expect(rim).toBeGreaterThan(at(cut, islands[0]));
    // The dial is held to half the island's height.
    const deep = raiseIslands(plate(), now, 11, SEA, { islandScale: 0.3, islandCrater: 5 });
    expect(at(deep, islands[0])).toBeGreaterThan(at(flat, islands[0]) * 0.45);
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
