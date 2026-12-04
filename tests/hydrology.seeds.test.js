import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeTowns, LAKE_ANCHOR, CAPITAL } from '../src/cartographer.js';
import { isWet, COAST_FRACTION, FALL_TOLERANCE } from '../src/hydrology.js';
import { smoothRiver } from '../src/river-map.js';
import { sampleField, TOWN_DEFAULTS } from '../src/settlements.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';

/**
 * The ho-08.1 seed proofs (Decision 4). Nothing about the water is tuned to
 * one seed's arrangement, and the keisaku cutover will reshuffle the layout,
 * so every claim is asserted on the whole seed list, on the real catalog AND
 * on a catalog with the Interference range modelled the way the projection is
 * expected to deliver it.
 *
 * The proofs run at the tester's own settings, through the same functions
 * the tester calls (src/landed.js): every landed dial, the furniture
 * reserves, the size-band thresholds. An earlier version carried its own
 * copy of a few dials and so certified a different terrain from the plate —
 * no reserves, and a peak blend of 4 where the page lands 3.5 (joint review,
 * finding F7).
 */
const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
/** The plate as the tester draws it. */
const TESTER = townOptsFor(LANDED_TUNERS);
/** The water's own dials, by name — the values the assertions quote. */
const WATER_KEYS = /** @type {const} */ ([
  'rivers', 'basinDepth', 'basinRadius', 'lakeRingMin', 'lakeRingMax', 'lakeArea', 'lakeFill', 'lakeOutlet',
  'notchBudget', 'notchWidth', 'tarnArea', 'tarnFill', 'ponds', 'pondDepth', 'pondArea', 'pondFill',
]);
const PROOF_DIALS = Object.fromEntries(WATER_KEYS.map((k) => [k, LANDED_TUNERS[k]]));
/** The same plate with no water dial set at all — the field as it was before ho-08.1. */
const LANDED = Object.fromEntries(Object.entries(TESTER).filter(([k]) => !(/** @type {readonly string[]} */ (WATER_KEYS)).includes(k)));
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
  const tol = tallest * FALL_TOLERANCE; // one part in a thousand of the tallest summit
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
    // Nor does the line that ships (review F4). The cells above are the
    // route; the plate draws `smoothRiver(r.pts)`, which leaves them. Its
    // vertices come back at the precision they are written to the page, and
    // none may stand above the lowest vertex before it — which bounds every
    // step between two vertices and every slow climb across several. This
    // samples the ground at the drawn vertices, not along the segments
    // between them.
    if (r.pts.length >= 2) {
      let low = Infinity;
      smoothRiver(r.pts).forEach((p, i) => {
        const v = sampleField(hf, p.x, p.y);
        if (v > low + tol) expect.fail(`${r.id}: the drawn line climbs ${(v - low).toFixed(6)} by vertex ${i} at (${p.x}, ${p.y}) (seed ${seed})`);
        low = Math.min(low, v);
      });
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
    // A peak the filter has sunk can go under the sea at the tester's
    // settings (pptx-builder, Craft, seed 2026). That is ho-08's parked
    // "drowned works under a filter" case, older than the water and not its
    // doing; the sea proof here is for peaks standing at full height.
    const sunk = p.amplitude < p.importance;
    if (!sunk) expect(sampleField(hf, p.x, p.y), `${p.id} drowned (seed ${seed})`).toBeGreaterThan(0);
    expect(isWet(field.water, hf, p.x, p.y), `${p.id} in a lake (seed ${seed})`).toBe(false);
  }
  // Every town seat is dry.
  const towns = computeTowns(indexer, state, field, opts);
  for (const t of towns) {
    expect(sampleField(hf, t.seat.x, t.seat.y), `${t.id} seat drowned (seed ${seed})`).toBeGreaterThan(0);
    expect(isWet(field.water, hf, t.seat.x, t.seat.y), `${t.id} seat in a lake (seed ${seed})`).toBe(false);
  }
  proveTowns(towns, field, seed);
  return { field, lake, tallest };
}

/**
 * The ho-08.2 proofs, on the same field: no two towns land on one another,
 * the capital stands on the lake shore with Medium beside it, residents are
 * its boroughs, and no building stands in water.
 * @param {import('../src/cartographer.js').CartographyTown[]} towns
 * @param {import('../src/cartographer.js').CartographyField} field
 * @param {number} seed
 */
function proveTowns(towns, field, seed) {
  const hf = field.heightfield;
  const dist = (/** @type {{x:number,y:number}} */ a, /** @type {{x:number,y:number}} */ b) => Math.hypot(a.x - b.x, a.y - b.y);
  const town = (/** @type {string} */ id) => /** @type {(typeof towns)[number]} */ (towns.find((t) => t.id === id));

  // Settlements stand at least the merge gap apart; towns that would not are
  // boroughs of one settlement, and every borough has a seat of its own.
  const leads = towns.filter((t) => t.id === t.town);
  for (let i = 0; i < leads.length; i++) {
    for (let j = i + 1; j < leads.length; j++) {
      expect(dist(leads[i].seat, leads[j].seat), `${leads[i].id} lands on ${leads[j].id} (seed ${seed})`).toBeGreaterThanOrEqual(TOWN_DEFAULTS.boroughGap);
    }
  }
  for (let i = 0; i < towns.length; i++) {
    expect(leads.some((l) => l.id === towns[i].town), `${towns[i].id} has no settlement (seed ${seed})`).toBe(true);
    for (let j = i + 1; j < towns.length; j++) {
      expect(dist(towns[i].seat, towns[j].seat), `${towns[i].id} coincides with ${towns[j].id} (seed ${seed})`).toBeGreaterThan(1);
    }
  }

  // The capital: a city on the lake shore, Medium a smaller town beside it.
  const capital = town(CAPITAL);
  const medium = town('medium-outlet');
  expect(capital.level).toBe(3);
  expect(medium.level).toBeLessThan(3);
  expect(medium.town, `Medium was swallowed (seed ${seed})`).not.toBe(CAPITAL);
  expect(dist(medium.seat, capital.seat)).toBeLessThan(TOWN_DEFAULTS.besideDist * 3);
  const lake = field.water.bodies.find((b) => b.kind === 'lake' && b.outline.length > 0);
  if (lake) {
    let shore = Infinity;
    for (let k = 0; k < lake.mask.length; k++) {
      if (lake.mask[k]) shore = Math.min(shore, dist(capital.seat, { x: (k % hf.cols) * hf.cell, y: Math.floor(k / hf.cols) * hf.cell }));
    }
    expect(shore, `the capital is off the shore (seed ${seed})`).toBeLessThanOrEqual(TOWN_DEFAULTS.shoreStandoff + 2 * hf.cell);
  }

  // Residents are the capital's boroughs and draw solid; a collected essay
  // (published by a venue, seated outside it) draws open.
  for (const id of ['the-bootstrapper-s-catch-22', 'everybody-is-making-out-with-ai-in-the-back-of-the-bus']) {
    expect(town(id).town).toBe(CAPITAL);
    expect(town(id).open).toBe(false);
  }
  for (const t of towns) {
    expect(t.blocks.length, `${t.id} has no building (seed ${seed})`).toBeGreaterThan(0);
    expect(t.blocks.every((b) => Boolean(b.open) === (t.open || Boolean(b.terra && b.open)))).toBe(true);
    // No building in the water — a lake or the sea. (The capital's own
    // landmark stands on its seat, which is proven dry above.)
    for (const b of t.blocks) {
      if (b.terra) continue;
      const x = t.seat.x + b.x;
      const y = t.seat.y + b.y;
      expect(isWet(field.water, hf, x, y), `${t.id} has a building in a lake (seed ${seed})`).toBe(false);
      expect(sampleField(hf, x, y), `${t.id} has a building in the sea (seed ${seed})`).toBeGreaterThan(0);
    }
  }
  expect(capital.blocks.filter((b) => b.terra && !b.open)).toHaveLength(1);
}

describe.each(CATALOGS)('the water, proven across seeds — $name', ({ indexer }) => {
  it.each(SEEDS)('seed %i: rivers fall to water, summits and towns stay dry, the lake stands under the range, no two towns coincide', (seed) => {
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
