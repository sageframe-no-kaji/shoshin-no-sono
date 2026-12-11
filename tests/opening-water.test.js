/**
 * ho-08.9 — the opening's water: which of the finished map's water stands at
 * each step, and how far each body's fill must reach. Unit cases on a small
 * synthetic grid, then the real catalog at the landed dials.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField } from '../src/cartographer.js';
import { buildEmergenceTimeline, emergencePlan } from '../src/emergence.js';
import { LANDED_TUNERS, fieldOptsFor } from '../src/landed.js';
import { risingWater, fillPlan, fillRadius, fillProgress } from '../src/opening-water.js';

// ── a 6×4 grid, 10 px cells ──────────────────────────────────────────────
const COLS = 6;
const ROWS = 4;
const HF = /** @type {any} */ ({ cols: COLS, rows: ROWS, cell: 10, width: 60, height: 40 });

/** @param {number[]} wet cell indices @returns {Uint8Array} */
const maskOf = (wet) => {
  const m = new Uint8Array(COLS * ROWS);
  for (const k of wet) m[k] = 1;
  return m;
};
/** @param {'lake' | 'tarn' | 'pond'} kind @param {number[]} wet @param {number} x @param {number} y */
const body = (kind, wet, x, y) =>
  /** @type {any} */ ({
    kind,
    x,
    y,
    level: 1,
    mask: maskOf(wet),
    cells: wet.length,
    outline: wet.length ? [[0, 0]] : [],
  });
/** @param {'river' | 'outlet'} kind @param {string} id @param {string} peakId @param {string} mouth @param {number[]} cells @param {Array<{x:number,y:number}>} [pts] */
const river = (
  kind,
  id,
  peakId,
  mouth,
  cells,
  pts = [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ],
) => /** @type {any} */ ({ kind, id, peakId, mouth, cells, pts });

const tarnA = body('tarn', [0, 1], 0, 0); // cells (0,0) (1,0)
const tarnB = body('tarn', [4, 5], 50, 0); // cells (4,0) (5,0)
const lake = body('lake', [14, 15, 20, 21], 20, 20); // a 2×2 block at (2..3, 2..3)
const pond = body('pond', [12, 18], 0, 20);
const speck = body('pond', [23], 50, 30); // one cell — lakesSvg draws nothing for it
const outlet = river(
  'outlet',
  'lake-outlet',
  '',
  'sea',
  [21, 22, 23],
  [
    { x: 30, y: 30 },
    { x: 55, y: 35 },
  ],
);
const water = /** @type {any} */ ({
  bodies: [lake, tarnA, tarnB, pond, speck],
  rivers: [
    river('river', 'r-alpha', 'alpha', 'tarn', [7, 1]), // ends in tarn A
    river('river', 'r-beta', 'beta', 'lake', [9, 14]),
    river('river', 'r-gamma', 'gamma', 'tarn', [10, 5]), // ends in tarn B
    river('river', 'r-dry', 'delta', 'tarn', []), // no route: never feeds a tarn
    outlet,
  ],
});

describe('risingWater — the rivers and mountain lakes standing while the world rises', () => {
  it('shows nothing before any source has risen', () => {
    expect(risingWater(water, new Set())).toEqual({ rivers: [], tarns: [] });
  });

  it('shows a river once its source peak has risen, and the mountain lake it ends in', () => {
    const w = risingWater(water, new Set(['alpha', 'beta']));
    expect(w.rivers.map((r) => r.id)).toEqual(['r-alpha', 'r-beta']);
    expect(w.tarns).toEqual([tarnA]);
  });

  it('never shows the outlet — it fills with the lake', () => {
    const w = risingWater(water, new Set(['alpha', 'beta', 'gamma', 'delta', '']));
    expect(w.rivers.some((r) => r.kind === 'outlet')).toBe(false);
    expect(w.tarns).toEqual([tarnA, tarnB]);
  });

  it('shows no mountain lake for a river with no route', () => {
    expect(risingWater(water, new Set(['delta'])).tarns).toEqual([]);
  });
});

describe('fillPlan — what the held beat fills', () => {
  const plan = fillPlan(water, HF);

  it('fills the lake and the drawn ponds, never a mountain lake or an undrawn speck', () => {
    expect(plan.map((f) => f.body)).toEqual([lake, pond]);
  });

  it('centres each fill on the body’s lowest point and gives the outlet to the lake only', () => {
    expect(plan.map((f) => [f.cx, f.cy])).toEqual([
      [20, 20],
      [0, 20],
    ]);
    expect(plan[0].outlet).toBe(outlet);
    expect(plan[1].outlet).toBe(null);
  });

  it('reaches the far end of the outlet', () => {
    expect(plan[0].radius).toBeGreaterThanOrEqual(Math.hypot(55 - 20, 35 - 20));
  });

  it('fills a lake with no outlet when the map has none', () => {
    const dry = fillPlan(
      { ...water, rivers: water.rivers.filter((/** @type {any} */ r) => r.kind !== 'outlet') },
      HF,
    );
    expect(dry[0].outlet).toBe(null);
  });
});

describe('fillRadius and fillProgress', () => {
  it('covers the far corner of every wet cell, with room for the cased shore', () => {
    // farthest wet cell centre from (20,20) is (30,30): 14.14; corner adds 7.07; shore adds 10
    expect(fillRadius(lake, HF)).toBeCloseTo(Math.hypot(10, 10) + 10 * (Math.SQRT1_2 + 1), 6);
  });

  it('stretches to extra points beyond the body', () => {
    expect(fillRadius(lake, HF, [{ x: 20, y: 120 }])).toBeCloseTo(100 + 10 * (Math.SQRT1_2 + 1), 6);
  });

  it('runs 0 → 1 over the duration, monotone, eased out, clamped', () => {
    const at = (/** @type {number} */ ms) => fillProgress(ms, 1000);
    expect(at(0)).toBe(0);
    expect(at(-50)).toBe(0);
    expect(at(1000)).toBe(1);
    expect(at(5000)).toBe(1);
    expect(at(250)).toBeGreaterThan(0.25); // ease-out: ahead of linear early
    const samples = [0, 100, 300, 500, 700, 900, 1000].map(at);
    expect([...samples]).toEqual([...samples].sort((a, b) => a - b));
  });

  it('is already full with no duration', () => {
    expect(fillProgress(0, 0)).toBe(1);
    expect(fillProgress(0, -1)).toBe(1);
  });
});

// ── the real catalog at the landed dials ────────────────────────────────
const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const indexer = createIndexer(data);
const NEUTRAL = { themes: [], media: [], status: [] };
const OPTS = fieldOptsFor(LANDED_TUNERS);
const steps = emergencePlan(buildEmergenceTimeline(indexer));
const holdAt = steps.findIndex((s) => s.kind === 'hold');

describe.each([7, 2026])('the opening’s water on the real catalog — seed %i', (seed) => {
  const final = computeField(indexer, NEUTRAL, seed, OPTS);
  const allRivers = final.water.rivers.filter((r) => r.kind === 'river');

  it('brings each river in on the beat its source peak rises, and keeps it', () => {
    expect(allRivers.length).toBeGreaterThan(0);
    for (const r of allRivers) {
      const first = steps.findIndex((s) =>
        risingWater(final.water, s.peakScale).rivers.includes(r),
      );
      expect(first, r.id).toBeGreaterThanOrEqual(0);
      expect(steps[first].kind, r.id).toBe('rise');
      expect(steps[first].ids, r.id).toContain(r.peakId);
      for (const s of steps.slice(first))
        expect(risingWater(final.water, s.peakScale).rivers, r.id).toContain(r);
    }
  });

  it('has every river and every mountain lake standing by the hold, and no lake or outlet before it', () => {
    const atHold = risingWater(final.water, steps[holdAt].peakScale);
    expect(atHold.rivers).toEqual(allRivers);
    expect(atHold.tarns).toEqual(final.water.bodies.filter((b) => b.kind === 'tarn'));
    for (const s of steps.slice(0, holdAt)) expect(s.lake).toBe(false);
    expect(steps[holdAt].lake).toBe(true);
  });

  it('fills Lake Coherence with its outlet from the lake’s lowest point, covering all of it', () => {
    const plan = fillPlan(final.water, final.heightfield);
    const lakeFill = plan.find((f) => f.body.kind === 'lake');
    if (!lakeFill) throw new Error('expected a lake at the landed dials');
    const { cols, cell } = final.heightfield;
    for (const f of plan) {
      f.body.mask.forEach((wet, k) => {
        if (!wet) return;
        const d = Math.hypot((k % cols) * cell - f.cx, Math.floor(k / cols) * cell - f.cy);
        expect(d).toBeLessThanOrEqual(f.radius);
      });
    }
    expect(lakeFill.outlet).toBe(final.water.rivers.find((r) => r.kind === 'outlet') ?? null);
    for (const p of lakeFill.outlet?.pts ?? []) {
      expect(Math.hypot(p.x - lakeFill.cx, p.y - lakeFill.cy)).toBeLessThanOrEqual(lakeFill.radius);
    }
  });
});
