import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeTowns, LAKE_ANCHOR } from '../src/cartographer.js';
import { isWet, COAST_FRACTION } from '../src/hydrology.js';
import { sampleField } from '../src/settlements.js';

/**
 * The ho-08.1 seed proofs (Decision 4). Nothing about the water is tuned to
 * one seed's arrangement, and the keisaku cutover will reshuffle the layout,
 * so every claim is asserted on the whole seed list, on the real catalog AND
 * on a catalog with the Interference range modelled the way the projection is
 * expected to deliver it.
 *
 * PROOF_DIALS mirrors the tester's defaults (src/cartography-page.js) — the
 * practitioner's by-feel landing of 2026-12-03. Move the two together: the
 * page defaults may sit only where this file passes.
 */
const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const PROOF_DIALS = {
  rivers: 1,
  basinDepth: 0.27,
  basinRadius: 33,
  lakeRingMin: 35,
  lakeRingMax: 235,
  lakeArea: 6700,
  lakeFill: 0.6,
  lakeOutlet: 1,
  notchBudget: 0.035,
  notchWidth: 11,
  tarnArea: 700,
  tarnFill: 0.65,
  ponds: 15,
  pondDepth: 0.02,
  pondArea: 900,
  pondFill: 0.9,
};
/** The field dials as landed on the tester (src/cartography-page.js). */
const LANDED = { margin: 105, seaFraction: 0.08, coastRuggedness: 0.64 };
const NEUTRAL = { themes: [], media: [], status: [] };

const real = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));

/**
 * The catalog after the cutover, approximated: a new range Interference
 * nested in Kekkai (Destructive Interference its summit; Kiku, Voice DNA,
 * Superposition and a new Impedance its members), and the interference site
 * no longer a work.
 * @returns {any}
 */
function modelled() {
  const data = structuredClone(real);
  data.families.push({
    id: 'interference',
    name: 'Interference',
    closeness: 'suite',
    peak_id: 'destructive-interference',
    parent: 'kekkai',
    description: null,
    color: null,
  });
  data.works = data.works.filter((/** @type {any} */ w) => w.id !== 'interference');
  for (const w of data.works) {
    if (['destructive-interference', 'kiku', 'voice-dna', 'superposition'].includes(w.id)) {
      w.family = 'interference';
      w.peak = w.id === 'destructive-interference' ? 'peak' : 'sub-peak';
      w.peak_of = null;
    }
  }
  const voice = data.works.find((/** @type {any} */ w) => w.id === 'voice-dna');
  data.works.push({ ...structuredClone(voice), id: 'impedance', name: 'Impedance', relationships: [] });
  return data;
}

const CATALOGS = [
  { name: 'the catalog as it stands', indexer: createIndexer(real) },
  { name: 'the catalog with the Interference range modelled', indexer: createIndexer(modelled()) },
];

/**
 * Assert the Decision-4 proofs on one computed field.
 * @param {ReturnType<typeof createIndexer>} indexer
 * @param {import('../src/gate.js').FilterState} state
 * @param {number} seed
 */
function prove(indexer, state, seed) {
  const opts = { ...LANDED, ...PROOF_DIALS };
  const field = computeField(indexer, state, seed, opts);
  const hf = field.heightfield;
  const F = hf.field;
  const tallest = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0);
  const tol = tallest / 1000;
  const { rivers, bodies } = field.water;
  const lake = bodies.find((b) => b.kind === 'lake');
  const tarns = bodies.filter((b) => b.kind === 'tarn');

  // One river per argues_for edge whose peak stands.
  const edges = indexer.works().flatMap((w) => indexer.getOutgoing(w.id, 'argues_for'));
  expect(rivers.filter((r) => r.kind === 'river').map((r) => r.id).sort()).toEqual(edges.map((e) => e.source).sort());

  for (const r of rivers) {
    // The ground never rises from spring to mouth.
    for (let i = 1; i < r.cells.length; i++) {
      expect(F[r.cells[i]], `${r.id} rises at step ${i} (seed ${seed})`).toBeLessThanOrEqual(F[r.cells[i - 1]] + tol);
    }
    // The mouth is in the lake, a mountain lake, or the sea.
    const mouth = r.cells[r.cells.length - 1];
    if (r.mouth === 'sea') {
      // At the drawn coastline — or at the sheet's edge, where the land runs off the map.
      const i = mouth % hf.cols;
      const j = (mouth - i) / hf.cols;
      const onEdge = i === 0 || j === 0 || i === hf.cols - 1 || j === hf.rows - 1;
      if (!onEdge) expect(F[mouth]).toBeLessThanOrEqual(COAST_FRACTION * hf.max);
      // Only the mouth itself touches the edge: no river runs along the frame.
      for (const c of r.cells.slice(0, -1)) {
        const ci = c % hf.cols;
        const cj = (c - ci) / hf.cols;
        expect(ci > 0 && cj > 0 && ci < hf.cols - 1 && cj < hf.rows - 1, `${r.id} runs along the frame (seed ${seed})`).toBe(true);
      }
    }
    else if (r.mouth === 'lake') expect(lake?.mask[mouth]).toBe(1);
    else if (r.mouth === 'outlet') expect(rivers.find((o) => o.kind === 'outlet')?.cells).toContain(mouth); // it joins the lake's outlet
    else expect(tarns.some((b) => b.mask[mouth] === 1)).toBe(true);
    expect(r.pts).toHaveLength(r.cells.length);
  }

  // Every summit is dry: above the sea and outside every lake.
  for (const p of field.peaks) {
    expect(sampleField(hf, p.x, p.y), `${p.id} drowned (seed ${seed})`).toBeGreaterThan(0);
    expect(isWet(field.water, hf, p.x, p.y), `${p.id} in a lake (seed ${seed})`).toBe(false);
  }
  // Every town seat is dry.
  for (const t of computeTowns(indexer, state, field, opts)) {
    expect(sampleField(hf, t.seat.x, t.seat.y), `${t.id} seat drowned (seed ${seed})`).toBeGreaterThan(0);
    expect(isWet(field.water, hf, t.seat.x, t.seat.y), `${t.id} seat in a lake (seed ${seed})`).toBe(false);
  }
  return { field, lake, tallest };
}

describe.each(CATALOGS)('the water, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: rivers fall to water, summits and towns stay dry, the lake stands under the range', (seed) => {
    const { field, lake, tallest } = prove(indexer, NEUTRAL, seed);
    // The lake draws on every seed, in the ring under the anchor summit.
    expect(lake, `no lake on seed ${seed}`).toBeDefined();
    const anchor = field.peaks.find((p) => p.id === LAKE_ANCHOR);
    const site = /** @type {{ x: number, y: number }} */ (field.water.site);
    const d = Math.hypot(site.x - /** @type {any} */ (anchor).x, site.y - /** @type {any} */ (anchor).y);
    expect(d).toBeGreaterThanOrEqual(PROOF_DIALS.lakeRingMin);
    expect(d).toBeLessThanOrEqual(PROOF_DIALS.lakeRingMax);
    expect(lake?.outline.length).toBeGreaterThan(0);

    // Bounded: against the same field with the water off, no sample is cut
    // deeper than the basin plus one notch, and none is raised above the
    // level of the water standing on it.
    const dry = computeField(indexer, NEUTRAL, seed, { ...LANDED, ...PROOF_DIALS, rivers: 0 });
    const bound = (PROOF_DIALS.basinDepth + PROOF_DIALS.notchBudget) * tallest + field.water.outletCut + 1e-9;
    // The outlet, where there is one, runs from the lake all the way to the sea.
    const outlet = field.water.rivers.find((r) => r.kind === 'outlet');
    if (outlet) {
      expect(outlet.mouth).toBe('sea');
      expect(lake?.mask[outlet.cells[0]]).toBe(1);
    } else expect(field.water.outletCut).toBe(0);
    const F = field.heightfield.field;
    const D = dry.heightfield.field;
    for (let k = 0; k < F.length; k++) {
      expect(D[k] - F[k]).toBeLessThanOrEqual(bound);
      if (F[k] > D[k]) expect(field.water.bodies.some((b) => b.mask[k] === 1 && F[k] === b.level)).toBe(true);
    }
    expect(dry.water.rivers).toEqual([]);
  }, 30000);
});

describe('the water at zero', () => {
  const indexer = CATALOGS[0].indexer;

  it.each([12345, 99])('seed %i: with the deformation dials at zero the heightfield is identical to today\'s', (seed) => {
    const today = computeField(indexer, NEUTRAL, seed, LANDED);
    const off = computeField(indexer, NEUTRAL, seed, { ...LANDED, ...PROOF_DIALS, rivers: 0 });
    const zero = computeField(indexer, NEUTRAL, seed, { ...LANDED, rivers: 1 });
    expect(off.heightfield.field).toEqual(today.heightfield.field);
    expect(zero.heightfield.field).toEqual(today.heightfield.field);
    expect(today.water.rivers).toEqual([]);
    expect(zero.water.rivers).toHaveLength(6);
    expect(zero.water.bodies.every((b) => b.kind === 'tarn')).toBe(true);
    // With the master off the towns stand exactly where they stand today.
    const seats = (/** @type {typeof today} */ f) => computeTowns(indexer, NEUTRAL, f, LANDED).map((t) => t.seat);
    expect(seats(off)).toEqual(seats(today));
  }, 30000);
});

describe('the water under a filter and during the emergence', () => {
  const indexer = CATALOGS[0].indexer;

  it.each([12345, 2026])('seed %i: a filter never moves the lake site, and the proofs still hold on the sunk field', (seed) => {
    const state = { themes: ['craft'], media: [], status: [] };
    const open = computeField(indexer, NEUTRAL, seed, { ...LANDED, ...PROOF_DIALS });
    const { field } = prove(indexer, state, seed);
    expect(field.peaks.some((p) => p.amplitude < p.importance)).toBe(true); // something really sank
    expect(field.water.site).toEqual(open.water.site);
  }, 30000);

  it('no water while any peak is still rising; the water arrives when the last one stands', () => {
    const opts = { ...LANDED, ...PROOF_DIALS };
    const rising = computeField(indexer, NEUTRAL, 7, { ...opts, emergenceScale: (id) => (id === 'kanyo' ? 0.5 : 1) });
    expect(rising.water.rivers).toEqual([]);
    expect(rising.water.bodies).toEqual([]);
    const risen = computeField(indexer, NEUTRAL, 7, { ...opts, emergenceScale: () => 1 });
    expect(risen.water.rivers.filter((r) => r.kind === 'river')).toHaveLength(6);
  }, 30000);
});
