import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { historicalIndexer, BEFORE_SUMMITS, julyCatalog } from './fixtures/historical-map.js';
import { computeField, computeTowns, LAKE_ANCHOR, CAPITAL } from '../src/cartographer.js';
import { isWet, isAbove, seaCells, drainage, layHeldLake, COAST_FRACTION, FALL_TOLERANCE, BED_STRETCH } from '../src/hydrology.js';
import { smoothRiver } from '../src/river-map.js';
import { seaMask } from '../src/water-map.js';
import { sampleField, TOWN_DEFAULTS } from '../src/settlements.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';
import { modelled, modelInterference } from './fixtures/modelled-catalog.js';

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
const CRAFT = { themes: ['craft'], media: [], status: [] };

/**
 * Built fields, kept: several proofs look at the same plate, and a field is
 * the costly thing here. Nothing mutates a field once it is returned.
 * @type {Map<string, import('../src/cartographer.js').CartographyField>}
 */
const built = new Map();
/**
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 * @param {'wet' | 'dry'} which
 * @param {boolean} [original] the lake as it was generated before ho-08.7: formed anew on the filtered ground
 *   (`lakeHold` 0), where the pinned witnesses below were found. Otherwise the tester's setting, which holds
 *   the unfiltered lake under a filter.
 * @returns {import('../src/cartographer.js').CartographyField}
 */
function builtField(indexer, state, seed, which, original = false) {
  const key = `${which}|${original}|${proofIndexers.indexOf(indexer)}|${seed}|${JSON.stringify(state)}`;
  let field = built.get(key);
  if (!field) {
    field = computeField(indexer, state, seed, {
      ...LANDED,
      ...PROOF_DIALS,
      ...(which === 'dry' ? { rivers: 0 } : {}),
      // The pinned review witnesses are particular plates — a seed, a filter, a lake with one
      // way out. They stay on the ground they were found on: ho-08.4 seats Glassroom beside
      // Satori, which moves that ground, so for them the pair is left unseated. The proofs over
      // the seed list (CATALOGS) run with the pair seated, as the tester draws it.
      ...(indexer === PINNED || indexer === PINNED_REAL ? { pairGap: 0 } : {}),
      ...(original ? { lakeHold: 0 } : {}),
    });
    built.set(key, field);
  }
  return field;
}
/**
 * The plate at the tester's settings, water and all.
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 */
const wetField = (indexer, state, seed, original = false) => builtField(indexer, state, seed, 'wet', original);
/**
 * The dry field: the same plate with the water's master dial at 0.
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 */
const dryField = (indexer, state, seed, original = false) => builtField(indexer, state, seed, 'dry', original);

/**
 * The ground a plate's water is measured from. Ordinarily the dry field: the
 * same plate with the water off. But a filtered plate that holds the
 * unfiltered lake (ho-08.7) first lays the reference basin and the reference
 * ground round the water, and only then builds its water; so its water is
 * measured from the dry field with that same ground laid (`held: true`), and
 * the basin is not carved again. A plate is taken to hold the lake when it is
 * filtered and its lake is the unfiltered lake, cell for cell.
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 * @param {import('../src/cartographer.js').CartographyField} field the water on
 * @returns {import('../src/cartographer.js').CartographyField & { held?: boolean }}
 */
function baselineFor(indexer, state, seed, field) {
  const dry = dryField(indexer, state, seed);
  if (JSON.stringify(state) === JSON.stringify(NEUTRAL)) return dry;
  const ref = wetField(indexer, NEUTRAL, seed);
  const refLake = ref.water.bodies.find((b) => b.kind === 'lake');
  const lake = field.water.bodies.find((b) => b.kind === 'lake');
  if (!refLake || !lake || !ref.water.site || lake.mask.some((v, k) => v !== refLake.mask[k])) return dry;
  const hf = { ...dry.heightfield, field: Float64Array.from(dry.heightfield.field) };
  layHeldLake(hf, {
    body: refLake,
    ground: ref.heightfield.field,
    site: ref.water.site,
    depth: ref.water.basinDepth ?? 0,
    basinRadius: ref.water.basinRadius ?? 0,
  });
  return { ...dry, heightfield: hf, held: true };
}

/**
 * Are two heightfields identical, sample for sample? Returns the index of the
 * first sample that differs, or -1. (A plain loop: deep equality over forty
 * thousand samples is the slowest thing in this file.)
 * @param {Float64Array} a @param {Float64Array} b
 */
function firstDifference(a, b) {
  if (a.length !== b.length) return Math.min(a.length, b.length);
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return k;
  return -1;
}

// The July catalog (tests/fixtures/catalog-2026-07.json): the terrain every pinned hash and review
// witness in this file was found on, kept so they go on proving what they were pinned for. The
// properties are proven again on the imported catalog (ho-08.55 Decision 4), added to the loops below.
const real = julyCatalog();
const imported = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));

/**
 * The catalog the review's witnesses were found on: the Interference range
 * modelled and nothing else. Each of those cases names a seed, a filter and
 * often the very cells of one terrain; on about one seed in four the main
 * land makes room for the archipelago's chain (ho-08.3) and is a different
 * terrain — so they stay on the terrain they were pinned to, while the
 * general proofs run on the grown model.
 */
const PINNED = historicalIndexer(modelInterference(real));
/** The real catalog for the pinned plates of the real catalog (the bed-stretch seeds): like PINNED, built with the pair unseated. */
const PINNED_REAL = historicalIndexer(real);

const CATALOGS = [
  { name: 'the July catalog', indexer: createIndexer(real) },
  // The modelled catalog (tests/fixtures/modelled-catalog.js): the Interference range, and since
  // ho-08.3 the Endeavors works — three, as keisaku's projection lists them — with one essay on them.
  { name: 'the catalog with the Interference range and the Endeavors modelled', indexer: createIndexer(modelled(real)) },
  { name: 'the imported catalog', indexer: createIndexer(imported) },
];
const proofIndexers = [...CATALOGS.map((c) => c.indexer), PINNED, PINNED_REAL];

/**
 * How far the ground climbs along a drawn line — the whole line, between its
 * vertices as well as at them (review F4, round 2; the reviewer's method).
 * Each segment is split at every grid line it crosses. Inside one grid square
 * the plate's ground is bilinear, so along a straight piece it is a
 * quadratic, fixed by its heights at the piece's two ends and its middle: the
 * ends and the quadratic's one stationary point, where it has one inside the
 * piece, are every extreme the ground has there. They are taken in
 * downstream order against the lowest point before them. Written here from
 * `sampleField`, not taken from the code under test.
 * @param {import('../src/field.js').Heightfield} hf
 * @param {{ x: number, y: number }[]} line
 * @returns {{ rise: number, x: number, y: number }} the worst climb above the lowest point before it, and where
 */
function drawnClimb(hf, line) {
  const { cell } = hf;
  let low = Infinity;
  const worst = { rise: 0, x: line[0].x, y: line[0].y };
  const see = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ v) => {
    if (v - low > worst.rise) Object.assign(worst, { rise: v - low, x, y });
    low = Math.min(low, v);
  };
  see(line[0].x, line[0].y, sampleField(hf, line[0].x, line[0].y));
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const dx = line[i].x - a.x;
    const dy = line[i].y - a.y;
    const ts = [0, 1];
    for (const [from, d] of [[a.x, dx], [a.y, dy]]) {
      if (d === 0) continue;
      for (let g = Math.ceil(Math.min(from, from + d) / cell); g * cell <= Math.max(from, from + d); g++) {
        const t = (g * cell - from) / d;
        if (t > 0 && t < 1) ts.push(t);
      }
    }
    ts.sort((p, q) => p - q);
    const at = (/** @type {number} */ t) => ({ x: a.x + dx * t, y: a.y + dy * t });
    const h = (/** @type {number} */ t) => sampleField(hf, a.x + dx * t, a.y + dy * t);
    for (let k = 1; k < ts.length; k++) {
      const t0 = ts[k - 1];
      const t1 = ts[k];
      if (t1 - t0 < 1e-12) continue;
      const h0 = h(t0);
      const hm = h((t0 + t1) / 2);
      const h1 = h(t1);
      // h0 + p·s + q·s² through the three heights, s from 0 to 1 along the piece.
      const q = 2 * (h0 + h1 - 2 * hm);
      const p = h1 - h0 - q;
      const s = Math.abs(q) > 1e-15 ? -p / (2 * q) : -1;
      if (s > 0 && s < 1) {
        const peak = at(t0 + (t1 - t0) * s);
        see(peak.x, peak.y, h(t0 + (t1 - t0) * s));
      }
      const end = at(t1);
      see(end.x, end.y, h1);
    }
  }
  return worst;
}

/**
 * Could the lake drain inside the notch budget? An independent search, by the
 * reviewer's rule (review F6, round 2) — it does not read `outletBlock`, the
 * outlet, or any ground the water code returned.
 *
 * The ground is rebuilt from the field with the water OFF: the basin's
 * Gaussian carved at the reported site and radius (land only, never below
 * one and a half times the drawn coast level), then the lake's mask
 * flattened to its level. The way out of the lake is the lowest one — the
 * drainage toward the sea, followed from the lake's low point to the last
 * lake cell, then over the rim (ground above the lake's level) to the first
 * ground at or below it. `drainage` is the water's own routing primitive;
 * everything after it is this function's.
 *
 * From that first cell beyond the rim the tail is searched for: it carries
 * the lowest ground reached so far; a step (along the grid, four ways) onto
 * land is admissible when the land is no higher, or when lowering it to the
 * level carried costs at most the budget; a sea cell — at or below the drawn
 * coast and connected to the sheet's edge — is entered only at or below the
 * level carried; a cell reached again carrying a higher level is gone
 * through again, for a higher level can do all a lower one can.
 *
 * What it reaches: whether ANY tail from the lowest rim's exit drains within
 * the budget. What it does not: the rim's other crossings, which the code
 * also tries — so the code may drain a lake this says cannot, never the
 * other way round.
 * @param {import('../src/cartographer.js').CartographyField} field the water on
 * @param {import('../src/cartographer.js').CartographyField & { held?: boolean }} dry the same field with `rivers: 0`
 *   (baselineFor: with a held lake's ground laid, `held`, and then the basin is already carved)
 * @param {number} [notchBudget] the dial
 * @returns {{ feasible: boolean, rim: number[], rimCut: number, deepest: number, ground: Float64Array } | null} null = no standing lake
 */
function outletWitness(field, dry, notchBudget = PROOF_DIALS.notchBudget) {
  const { cols, rows, cell } = dry.heightfield;
  const lake = field.water.bodies.find((b) => b.kind === 'lake');
  const site = field.water.site;
  if (!lake || !site) return null;
  const tallest = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0);
  const coast = COAST_FRACTION * dry.heightfield.max;
  const F = Float64Array.from(dry.heightfield.field);
  const sea = seaCells(F, cols, rows, coast);
  // The sheet's edge is where a river leaves the map: the water treats it as a mouth and never carves it.
  const edge = Uint8Array.from(sea);
  for (let i = 0; i < cols; i++) edge[i] = edge[(rows - 1) * cols + i] = 1;
  for (let j = 0; j < rows; j++) edge[j * cols] = edge[j * cols + cols - 1] = 1;
  const sigma = dry.held ? 0 : /** @type {number} */ (field.water.basinRadius);
  const span = Math.ceil((3 * sigma) / cell);
  const ci = Math.round(site.x / cell);
  const cj = Math.round(site.y / cell);
  for (let j = Math.max(0, cj - span); j <= Math.min(rows - 1, cj + span); j++) {
    for (let i = Math.max(0, ci - span); i <= Math.min(cols - 1, ci + span); i++) {
      const k = j * cols + i;
      if (edge[k] || F[k] <= 1.5 * coast) continue;
      const fall = PROOF_DIALS.basinDepth * tallest * Math.exp(-((i * cell - site.x) ** 2 + (j * cell - site.y) ** 2) / (2 * sigma * sigma));
      F[k] = Math.max(1.5 * coast, F[k] - fall);
    }
  }
  for (let k = 0; k < F.length; k++) if (lake.mask[k]) F[k] = lake.level;

  const { down } = drainage(F, cols, rows, edge);
  let at = Math.round(lake.y / cell) * cols + Math.round(lake.x / cell);
  let exit = at;
  while (!edge[at]) {
    if (lake.mask[at]) exit = at;
    at = down[at];
  }
  /** @type {number[]} */
  const rim = [];
  let beyond = down[exit];
  while (!edge[beyond] && F[beyond] > lake.level) {
    rim.push(beyond);
    beyond = down[beyond];
  }
  const rimCut = rim.reduce((m, c) => Math.max(m, F[c] - lake.level), 0);

  const budget = notchBudget * tallest;
  const carried = new Float64Array(F.length).fill(-Infinity);
  const prev = new Int32Array(F.length).fill(-1);
  carried[beyond] = F[beyond];
  const work = [beyond];
  let mouth = sea[beyond] ? beyond : -1;
  while (work.length > 0 && mouth < 0) {
    const c = /** @type {number} */ (work.pop());
    const run = carried[c];
    const i = c % cols;
    for (const m of [i > 0 ? c - 1 : -1, i < cols - 1 ? c + 1 : -1, c - cols, c + cols]) {
      if (m < 0 || m >= F.length || lake.mask[m]) continue;
      if (sea[m]) {
        if (F[m] > run) continue;
        prev[m] = c;
        mouth = m;
        break;
      }
      const next = F[m] <= run ? F[m] : F[m] - run <= budget ? run : -Infinity;
      if (next > carried[m]) {
        carried[m] = next;
        prev[m] = c;
        work.push(m);
      }
    }
  }
  // The deepest cut on the tail found, walked again from its start.
  let deepest = 0;
  if (mouth >= 0) {
    /** @type {number[]} */
    const path = [];
    for (let c = mouth; c >= 0; c = prev[c]) path.push(c);
    let run = F[beyond];
    for (const c of path.reverse()) {
      if (F[c] > run) deepest = Math.max(deepest, F[c] - run);
      else run = F[c];
    }
  }
  return { feasible: mouth >= 0, rim, rimCut, deepest, ground: F };
}

/**
 * Assert the Decision-4 proofs on one computed field.
 * @param {ReturnType<typeof createIndexer>} indexer
 * @param {import('../src/gate.js').FilterState} state
 * @param {number} seed
 * @param {boolean} [original] the lake formed as before ho-08.7 (see builtField)
 */
function prove(indexer, state, seed, original = false) {
  const opts = { ...LANDED, ...PROOF_DIALS };
  const field = wetField(indexer, state, seed, original);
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
      // And between the vertices (review F4, round 2). A straight segment
      // whose two ends stand at the same height can cross a grid square over
      // its two higher corners: modelled seed 42's outlet did, from (560, 196)
      // to (564, 192), both at 0.828360, by way of 1.020375. So the ground is
      // followed along the whole rendered path, segment interiors included,
      // and nowhere may it stand more than the tolerance above the lowest
      // point before it. This reaches the line as `smoothRiver` returns it —
      // the vertices river-map.js writes — over the plate's bilinear ground;
      // it does not reach the stroke's width, the casing or the delta's fan.
      const climb = drawnClimb(hf, smoothRiver(r.pts));
      if (climb.rise > tol) {
        expect.fail(`${r.id}: the drawn line climbs ${climb.rise.toFixed(6)} to (${climb.x.toFixed(2)}, ${climb.y.toFixed(2)}), over the tolerance ${tol.toFixed(6)} (seed ${seed})`);
      }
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
  // No step was left climbing for want of budget.
  expect(field.water.climbs, `a river's line was left climbing (seed ${seed})`).toEqual([]);

  // A lake that stands, with the outlet dial on, drains: its outlet runs from
  // the lake all the way to the sea (review F6 — this used to accept a
  // missing outlet whenever no rim cut was recorded, which is every time an
  // outlet is missing). The one way out of that is the cut limit: a lake
  // keeps no outlet where the climb on its way to the sea is deeper than the
  // notch budget, and then it says so and nothing was cut for it.
  const outlet = rivers.find((r) => r.kind === 'outlet');
  if (lake && PROOF_DIALS.lakeOutlet > 0) {
    // What the lake says of itself is not the evidence (review F6, round 2:
    // the recorded obstruction was 0.412 on a lake with a way out that cut
    // 0.296). The evidence is a search this file makes on its own: where it
    // finds a way to the sea inside the budget, the lake has an outlet.
    const could = outletWitness(field, baselineFor(indexer, state, seed, field));
    if (could?.feasible) {
      expect(outlet, `the lake has a way to the sea cutting ${could.deepest.toFixed(6)} — inside the budget — and no outlet (seed ${seed})`).toBeDefined();
    }
    if (outlet) {
      expect(outlet.mouth).toBe('sea');
      expect(lake.mask[outlet.cells[0]]).toBe(1);
      expect(field.water.outletBlock).toBe(0);
    } else {
      expect(field.water.outletCut).toBe(0);
      expect(field.water.outletBlock, `the lake keeps no outlet and nothing over budget stops it (seed ${seed})`).toBeGreaterThan(PROOF_DIALS.notchBudget * tallest);
      // A measured climb — not the other stop there is, a way that ends in ground below the sea.
      expect(Number.isFinite(field.water.outletBlock)).toBe(true);
    }
  } else expect(outlet).toBeUndefined();

  // Every summit is dry: above the sea and outside every lake.
  const drawnSea = seaCells(F, hf.cols, hf.rows, COAST_FRACTION * hf.max);
  for (const p of field.peaks) {
    // A peak the filter has sunk can go under the sea at the tester's
    // settings (pptx-builder, Craft, seed 2026). That is ho-08's parked
    // "drowned works under a filter" case, older than the water and not its
    // doing; the sea proof here is for peaks standing at full height.
    const sunk = p.amplitude < p.importance;
    if (!sunk) expect(sampleField(hf, p.x, p.y), `${p.id} drowned (seed ${seed})`).toBeGreaterThan(0);
    // Positive ground is not yet dry ground: the plate draws the sea out to
    // the coast level, above zero (review F7). A standing summit is outside
    // the sea as it is drawn.
    const cellAt = Math.round(p.y / hf.cell) * hf.cols + Math.round(p.x / hf.cell);
    if (!sunk) expect(drawnSea[cellAt], `${p.id} stands in the drawn sea (seed ${seed})`).toBe(0);
    expect(isWet(field.water, hf, p.x, p.y), `${p.id} in a lake (seed ${seed})`).toBe(false);
  }
  // Every town seat is dry — the FINAL seat, after spacing and borough
  // seating, against the sea as the plate draws it (review F1): outside the
  // rendered sea mask at the coast level (src/water-map.js seaMask, the cell
  // nearest the seat) and on ground above the drawn coastline, not merely
  // above zero.
  const towns = computeTowns(indexer, state, field, opts);
  const coast = COAST_FRACTION * hf.max;
  const paintedSea = seaMask(hf, coast);
  for (const t of towns) {
    const seatCell = Math.round(t.seat.y / hf.cell) * hf.cols + Math.round(t.seat.x / hf.cell);
    expect(paintedSea[seatCell], `${t.id} seat stands in the drawn sea at (${t.seat.x.toFixed(1)}, ${t.seat.y.toFixed(1)}) (seed ${seed})`).toBe(0);
    expect(sampleField(hf, t.seat.x, t.seat.y), `${t.id} seat is below the drawn coast (seed ${seed})`).toBeGreaterThan(coast);
    expect(isWet(field.water, hf, t.seat.x, t.seat.y), `${t.id} seat in a lake (seed ${seed})`).toBe(false);
  }
  // The same towns before town spacing moves any of them: what Medium's place is measured from.
  proveTowns(towns, field, seed, computeTowns(indexer, state, field, { ...opts, townSpacing: 0 }));
  return { field, lake, tallest };
}

/**
 * Decision 4's bounds, cell by cell: "no notch is deeper than the budget; no
 * basin is deeper than its dial" — and the lake rim's exception reaches no
 * further than the rim (review F5). Against the same field with the water
 * off, every sample has its own allowance, the sum of whichever of these
 * reach it, and nothing else may be cut at all:
 *
 *   the basin   the dialed depth under the carved Gaussian, inside the window
 *               it is carved in around the lake site — nowhere else
 *   the notch   the notch budget, within a notch's width of a river or of
 *               the mountain lake one ends in
 *   the rim     the recorded rim cut, within a notch's width of the outlet's
 *               rim — the cells between the lake and the first ground that
 *               was not cut down to the lake's level
 *
 * An earlier version allowed the sum of all three on every sample of the
 * field, which hid an outlet spending the rim's allowance downstream. And no
 * sample is raised, except to the level of the water standing on it.
 * @param {import('../src/cartographer.js').CartographyField} field the water on
 * @param {import('../src/cartographer.js').CartographyField} dry the same field with `rivers: 0`
 * @param {number} seed
 * @param {{ notchBudget: number, notchWidth: number, basinDepth: number }} [dials]
 */
function proveBounds(field, dry, seed, dials = /** @type {any} — PROOF_DIALS is built by key, so its shape is a plain record */ (PROOF_DIALS)) {
  const hf = field.heightfield;
  const { cols, rows, cell } = hf;
  const F = hf.field;
  const D = dry.heightfield.field;
  const tallest = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0);
  const { rivers, bodies, site, outletCut } = field.water;
  const lake = bodies.find((b) => b.kind === 'lake');
  const outlet = rivers.find((r) => r.kind === 'outlet');
  expect(dry.water.rivers).toEqual([]);

  // Within a notch's width of a set of cells.
  const reach = Math.floor(dials.notchWidth / cell);
  const near = (/** @type {number[]} */ cells) => {
    const mask = new Uint8Array(cols * rows);
    for (const c of cells) {
      const i = c % cols;
      const j = (c - i) / cols;
      for (let dj = -reach; dj <= reach; dj++) {
        for (let di = -reach; di <= reach; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= cols || jj >= rows || Math.hypot(di, dj) * cell >= dials.notchWidth) continue;
          mask[jj * cols + ii] = 1;
        }
      }
    }
    return mask;
  };
  // The rim: the outlet's cells from the lake's edge on that stand exactly at
  // the lake's level — the ground that was cut down to it.
  /** @type {number[]} */
  const rim = [];
  if (outlet && lake) {
    for (let i = 1; i < outlet.cells.length && !lake.mask[outlet.cells[i]] && F[outlet.cells[i]] === lake.level; i++) rim.push(outlet.cells[i]);
  }
  if (rim.length === 0) expect(outletCut, `a rim cut with no rim (seed ${seed})`).toBe(0);
  // No outlet cuts its rim deeper than the lake would spill of its own accord
  // (practitioner, 2026-12-04; review F6).
  if (field.water.spillCut != null) {
    expect(outletCut, `the rim is cut above the lake's spill (seed ${seed})`).toBeLessThanOrEqual(field.water.spillCut + 1e-9);
  }
  const nearRim = near(rim);
  // A river that ends in a mountain lake ran on to the hollow's low point,
  // and the lake then covered the last of its course: its notch can lie
  // under and beside that water (seed 314, the tarn two rivers share).
  const under = bodies.filter((b) => b.kind === 'tarn').flatMap((b) => Array.from(b.mask.keys()).filter((k) => b.mask[k] === 1));
  const nearRiver = near([...rivers.flatMap((r) => r.cells), ...under]);
  const onRoute = new Uint8Array(F.length);
  for (const r of rivers) for (const c of r.cells) onRoute[c] = 1;
  const sigma = field.water.basinRadius ?? 0;
  const window = 3 * sigma + cell;

  for (let k = 0; k < F.length; k++) {
    if (F[k] > D[k]) {
      if (!bodies.some((b) => b.mask[k] === 1 && F[k] === b.level)) expect.fail(`cell ${k} is raised and no water stands on it (seed ${seed})`);
      continue;
    }
    const x = (k % cols) * cell;
    const y = Math.floor(k / cols) * cell;
    let allowed = 1e-9;
    if (site && sigma > 0 && Math.abs(x - site.x) <= window && Math.abs(y - site.y) <= window) {
      allowed += dials.basinDepth * tallest * Math.exp(-((x - site.x) ** 2 + (y - site.y) ** 2) / (2 * sigma * sigma));
    }
    // The notch keeps its budget on the route itself; a river bed's CORNER — a sample beside
    // the route, not on it — may run BED_STRETCH past it (practitioner, 2026-12-05; review F3:
    // the stretch was first allowed on every sample near a river).
    if (nearRiver[k]) allowed += dials.notchBudget * tallest * (onRoute[k] ? 1 : BED_STRETCH);
    if (nearRim[k]) allowed += outletCut;
    if (D[k] - F[k] > allowed) {
      expect.fail(
        `cell ${k} at (${x}, ${y}) is cut ${(D[k] - F[k]).toFixed(6)}, allowed ${allowed.toFixed(6)} ` +
          `(river ${nearRiver[k]}, rim ${nearRim[k]}, seed ${seed})`,
      );
    }
  }
}

/**
 * What holds for every town's FINAL seat — a settlement's lead after town
 * spacing and whatever adjustment follows it, and every borough's — round 2
 * of the joint review, findings F1 and F9. (The sea and the standing water
 * are held on the same seats in `prove`.)
 * @param {import('../src/cartographer.js').CartographyTown[]} towns
 * @param {import('../src/cartographer.js').CartographyTown[]} unspaced the same towns computed with town spacing at 0
 * @param {import('../src/cartographer.js').CartographyField} field
 * @param {number} seed
 */
function proveSeats(towns, unspaced, field, seed) {
  /** Distance from a point to a segment. @param {{x:number,y:number}} p @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
  const segDist = (p, a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy;
    const f = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
    return Math.hypot(p.x - a.x - dx * f, p.y - a.y - dy * f);
  };
  // No seat stands in a river (review F1, round 2; ho-08.1 Decision 3). Every
  // seat keeps the clearance its buildings keep: half the heaviest stroke and
  // the casing, from the centreline of EVERY river as `smoothRiver` draws it,
  // its own included. Spacing used to be able to put a seat in another
  // essay's river: modelled seed 99 under Agency, `everybody-is-lying`, 0.112
  // px from the centreline of `walking-without-google-maps`. This reaches the
  // centreline's distance; it does not measure the fan at a sea mouth.
  const channelClear = Math.max(LANDED_TUNERS.riverSpring, LANDED_TUNERS.riverMouth) / 2 + LANDED_TUNERS.riverClear;
  const lines = field.water.rivers.filter((r) => r.pts.length >= 2).map((r) => ({ id: r.id, line: smoothRiver(r.pts) }));
  for (const t of towns) {
    for (const c of lines) {
      let off = Infinity;
      for (let i = 1; i < c.line.length; i++) off = Math.min(off, segDist(t.seat, c.line[i - 1], c.line[i]));
      if (off < channelClear) {
        expect.fail(`${t.id}: its seat at (${t.seat.x.toFixed(3)}, ${t.seat.y.toFixed(3)}) stands ${off.toFixed(3)} px from the river ${c.id}, inside its ink and casing (${channelClear}) (seed ${seed})`);
      }
    }
  }
  // No town ends farther than the `farthest move` dial from its unspaced
  // seat (review F9) — measured on the final seat, against the same towns
  // computed with town spacing at 0, for every town: leads, which spacing
  // moves, and boroughs, which are seated again on the moved settlement's
  // buildings. The dry-ground step after the push used to be free to leave
  // the reach (real seed 12345 under Agency, `the-fourth-boundary`: 113.34
  // px), and a borough was never held to it at all.
  for (const t of towns) {
    const from = /** @type {(typeof towns)[number]} */ (unspaced.find((u) => u.id === t.id)).seat;
    const moved = Math.hypot(t.seat.x - from.x, t.seat.y - from.y);
    expect(moved, `${t.id} ends ${moved.toFixed(3)} px from its unspaced seat, past the farthest-move dial (seed ${seed})`).toBeLessThanOrEqual(TOWN_DEFAULTS.townShift + 1e-6);
  }
}

/**
 * The ho-08.2 proofs, on the same field: no two towns land on one another,
 * the capital stands on the lake shore with Medium beside it, residents are
 * its boroughs, and no building stands in water.
 * @param {import('../src/cartographer.js').CartographyTown[]} towns
 * @param {import('../src/cartographer.js').CartographyField} field
 * @param {number} seed
 * @param {import('../src/cartographer.js').CartographyTown[]} unspaced the same towns computed with town spacing at 0
 */
function proveTowns(towns, field, seed, unspaced) {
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
  // "Beside the capital", held to what the code guarantees (review F7; this
  // was one loose bound, three times the dial). Three facts, each exact:
  //   1. Medium is SEATED on the ring around the capital at the `beside the
  //      capital` dial. (The code widens the ring by 1.4, up to three times,
  //      only when a ring has no free buildable ground; on no plate proven
  //      here does it need to, and this fails if one ever does.)
  //   2. Town spacing then moves it no farther than the `farthest move` dial.
  //   3. The capital does not move at all.
  // So Medium ends within the two dials' sum of the capital — and, from the
  // settlement proof above, never nearer than the merge gap. Not guaranteed,
  // and not claimed: that no other town stands between them.
  const before = (/** @type {string} */ id) => /** @type {(typeof towns)[number]} */ (unspaced.find((t) => t.id === id));
  expect(before(CAPITAL).seat, `spacing moved the capital (seed ${seed})`).toEqual(capital.seat);
  expect(dist(before('medium-outlet').seat, capital.seat), `Medium is not seated on the ring beside the capital (seed ${seed})`).toBeCloseTo(TOWN_DEFAULTS.besideDist, 6);
  expect(dist(medium.seat, before('medium-outlet').seat), `spacing moved Medium past the cap (seed ${seed})`).toBeLessThanOrEqual(TOWN_DEFAULTS.townShift + 1e-6);
  expect(dist(medium.seat, capital.seat)).toBeLessThanOrEqual(TOWN_DEFAULTS.besideDist + TOWN_DEFAULTS.townShift + 1e-6);
  const lake = field.water.bodies.find((b) => b.kind === 'lake' && b.outline.length > 0);
  if (lake) {
    let shore = Infinity;
    for (let k = 0; k < lake.mask.length; k++) {
      if (lake.mask[k]) shore = Math.min(shore, dist(capital.seat, { x: (k % hf.cols) * hf.cell, y: Math.floor(k / hf.cols) * hf.cell }));
    }
    expect(shore, `the capital is off the shore (seed ${seed})`).toBeLessThanOrEqual(TOWN_DEFAULTS.shoreStandoff + 2 * hf.cell);
  }

  /** Distance from a point to a segment. @param {{x:number,y:number}} p @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
  const segDist = (p, a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy;
    const f = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
    return Math.hypot(p.x - a.x - dx * f, p.y - a.y - dy * f);
  };

  // The river wins (review F3; the practitioner's direction for the repair).
  // Every settlement whose lead was seated by the river rule ends on the bank
  // of that river AS DRAWN — within the bank dial of `smoothRiver(pts)`,
  // after town spacing. A river essay that is a borough of a river town
  // counts through that town's seat, which is this same assertion. Not
  // claimed: a river essay that merged into a town led by a writing that is
  // not on a river stands where that town stands (ruling 1: a merged town
  // stands on its heaviest member's seat).
  for (const t of towns.filter((x) => x.riverTown)) {
    const lead = town(t.town);
    if (!lead.riverTown) continue;
    const river = /** @type {(typeof field.water.rivers)[number]} */ (field.water.rivers.find((r) => r.kind === 'river' && r.id === lead.id));
    const line = smoothRiver(river.pts);
    let off = Infinity;
    for (let i = 1; i < line.length; i++) off = Math.min(off, segDist(lead.seat, line[i - 1], line[i]));
    expect(off, `${t.id}: its town ${lead.id} stands ${off.toFixed(2)} px from its river (seed ${seed})`).toBeLessThanOrEqual(TOWN_DEFAULTS.riverBank + 0.01);
  }
  // And the rule is in force: at least one town on this plate is a river town leading its own settlement.
  expect(towns.some((x) => x.riverTown && x.town === x.id), `no river town at all (seed ${seed})`).toBe(true);

  // What the building proof below measures against.
  const blockScale = LANDED_TUNERS.townBlockScale;
  const riverInk = Math.max(LANDED_TUNERS.riverSpring, LANDED_TUNERS.riverMouth) / 2;
  const coast = COAST_FRACTION * hf.max;
  const paintedSea = seaMask(hf, coast);
  const standing = field.water.bodies.filter((b) => b.outline.length > 0);
  const channels = field.water.rivers
    .filter((r) => r.pts.length >= 2)
    .map((r) => {
      const line = smoothRiver(r.pts);
      const xs = line.map((p) => p.x);
      const ys = line.map((p) => p.y);
      return { id: r.id, line, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
  // Every final seat: out of every river, and within the farthest-move dial of its unspaced seat.
  proveSeats(towns, unspaced, field, seed);
  // Residents are the capital's boroughs and draw solid; a collected essay
  // (published by a venue, seated outside it) draws open.
  for (const id of ['the-bootstrapper-s-catch-22', 'everybody-is-making-out-with-ai-in-the-back-of-the-bus']) {
    expect(town(id).town).toBe(CAPITAL);
    expect(town(id).open).toBe(false);
  }
  for (const t of towns) {
    expect(t.blocks.length, `${t.id} has no building (seed ${seed})`).toBeGreaterThan(0);
    expect(t.blocks.every((b) => Boolean(b.open) === (t.open || Boolean(b.terra && b.open)))).toBe(true);
    // No building stands in water (review F2) — the building as the plate
    // DRAWS it: a rectangle turned by its angle, at the page's building size,
    // sampled at its corners, its edge midpoints and every pixel of its
    // outline, with its centre. Every building: landmarks and the one a town
    // is given back when all of its own were in the water. This used to look
    // at one point per building, skip the landmarks and know no river.
    t.blocks.forEach((b, k) => {
      const what = `${t.id} building ${k}${b.terra ? ' (landmark)' : ''}`;
      const cx = t.seat.x + b.x;
      const cy = t.seat.y + b.y;
      const rad = ((b.a || 0) * Math.PI) / 180;
      const hw = (b.w * blockScale) / 2;
      const hh = (b.h * blockScale) / 2;
      /** @type {[number, number][]} unit-square positions: centre, corners, edge midpoints, then the outline */
      const uv = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];
      const perSide = Math.ceil(2 * Math.max(hw, hh));
      for (let q = 1; q < perSide; q++) {
        const f = (q / perSide) * 2 - 1;
        uv.push([f, -1], [f, 1], [-1, f], [1, f]);
      }
      const near = channels.filter((c) => cx > c.x0 - 20 && cx < c.x1 + 20 && cy > c.y0 - 20 && cy < c.y1 + 20);
      for (const [u, v] of uv) {
        const p = { x: cx + u * hw * Math.cos(rad) - v * hh * Math.sin(rad), y: cy + u * hw * Math.sin(rad) + v * hh * Math.cos(rad) };
        const at = `at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) (seed ${seed})`;
        // Standing water: the cells a body is painted on, and the grid squares its shore contour runs through.
        const i0 = Math.floor(p.x / hf.cell);
        const j0 = Math.floor(p.y / hf.cell);
        for (const body of standing) {
          for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            if (body.mask[Math.min(hf.rows - 1, j0 + dj) * hf.cols + Math.min(hf.cols - 1, i0 + di)] === 1) expect.fail(`${what} lies in a ${body.kind} ${at}`);
          }
        }
        // The sea: the painted mask at the coast level, and the coastline's own contour.
        if (paintedSea[Math.round(p.y / hf.cell) * hf.cols + Math.round(p.x / hf.cell)] !== 0) expect.fail(`${what} lies in the drawn sea ${at}`);
        if (!(sampleField(hf, p.x, p.y) > coast)) expect.fail(`${what} lies below the drawn coast ${at}`);
        // A river: nearer its drawn centreline than half its heaviest stroke.
        for (const c of near) {
          for (let i = 1; i < c.line.length; i++) {
            if (segDist(p, c.line[i - 1], c.line[i]) <= riverInk) expect.fail(`${what} lies on the river ${c.id} ${at}`);
          }
        }
      }
    });
  }
  expect(capital.blocks.filter((b) => b.terra && !b.open)).toHaveLength(1);
}

/**
 * The water's proofs alone, for a plate whose towns are proven elsewhere or
 * not at all: every river falls, cell by cell and along its whole drawn
 * line, none was left climbing, and every cut is inside its allowance.
 * @param {import('../src/cartographer.js').CartographyField} field the water on
 * @param {import('../src/cartographer.js').CartographyField} dry the same field with `rivers: 0`
 * @param {number} seed
 */
function proveWater(field, dry, seed) {
  const hf = field.heightfield;
  const tol = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0) * FALL_TOLERANCE;
  for (const r of field.water.rivers) {
    for (let i = 1; i < r.cells.length; i++) expect(hf.field[r.cells[i]], `${r.id} rises at step ${i} (seed ${seed})`).toBeLessThanOrEqual(hf.field[r.cells[i - 1]] + tol);
    if (r.pts.length >= 2) expect(drawnClimb(hf, smoothRiver(r.pts)).rise, `${r.id}: the drawn line climbs (seed ${seed})`).toBeLessThanOrEqual(tol);
  }
  expect(field.water.climbs).toEqual([]);
  proveBounds(field, dry, seed);
}

describe.each(CATALOGS)('the water, proven across seeds — $name', ({ indexer }) => {
  // One block a seed, so the proofs that share a terrain run back to back and
  // the terrain is built once for them.
  describe.each(SEEDS)('seed %i', (seed) => {
    it('rivers fall to water, summits and towns stay dry, the lake stands under the range, no two towns coincide', () => {
      const { field, lake } = prove(indexer, NEUTRAL, seed);
      expect(field.peaks.some((p) => p.id === 'reading-instrument')).toBe(false);
      // The lake draws on every seed, in the ring under the anchor summit.
      expect(lake, `no lake on seed ${seed}`).toBeDefined();
      const anchor = field.peaks.find((p) => p.id === LAKE_ANCHOR);
      const site = /** @type {{ x: number, y: number }} */ (field.water.site);
      const d = Math.hypot(site.x - /** @type {any} */ (anchor).x, site.y - /** @type {any} */ (anchor).y);
      expect(d).toBeGreaterThanOrEqual(PROOF_DIALS.lakeRingMin);
      expect(d).toBeLessThanOrEqual(PROOF_DIALS.lakeRingMax);
      expect(lake?.outline.length).toBeGreaterThan(0);

      // With nothing filtered the lake drains to the sea on every seed (prove
      // holds the outlet to the lake and the sea).
      expect(field.water.rivers.some((r) => r.kind === 'outlet'), `the lake does not drain on seed ${seed}`).toBe(true);
      // Bounded, cell by cell, against the same field with the water off.
      proveBounds(field, dryField(indexer, NEUTRAL, seed), seed);
    }, 120000); // the first case of a seed builds its terrain; under the full suite with coverage that ran past 30 s

    // ho-08.45 moves towns off the summits on both views it is proven on; the town proofs
    // (dry ground, boroughs, the capital's shore and Medium's ring, river banks, the farthest
    // move) are run under Craft too, on the same plate the summit proofs use.
    it('under Craft the towns stay dry, on their banks and shore, apart, and inside the farthest move', () => {
      const opts = { ...LANDED, ...PROOF_DIALS };
      const field = wetField(indexer, CRAFT, seed);
      proveTowns(computeTowns(indexer, CRAFT, field, opts), field, seed, computeTowns(indexer, CRAFT, field, { ...opts, townSpacing: 0 }));
      // Two full layouts. Measured alone, the slowest plate (the modelled catalog, seed 42 under Craft) takes
      // 7.4 s for the pair since the summit search weighs every seat it can still rank by its cuts (review
      // pass 3); under coverage and the parallel suite that passed 30 s, so this proof gets 120 s.
    }, 120000);

    // "With every new dial at zero the heightfield is identical, sample for
    // sample, to today's" (Decision 4) — on every seed and both catalogs
    // (review F7; this ran on two seeds of the real catalog).
    //
    // The baseline, stated: "today's" field is the CURRENT field
    // implementation with no water option set at all (`LANDED`: the tester's
    // terrain, reserves and datum, and not one water key). It is not the
    // field of the revision ho-08.1 opened on. The practitioner approved an
    // approximate optimisation inside the field on 2026-12-03 (peaks are
    // skipped where their profile is under 1% of their summit — ho-08.1's
    // Surfacings), which moves the dry field itself by about a ten-thousandth
    // of a unit against that revision; that change is the field's, it is
    // kept, and it is on both sides of this comparison. What is proven here
    // is that the WATER adds no deformation to the dry field: not with its
    // master dial off and every other water dial at its landed value, and
    // not with the master on and every deformation dial at zero.
    it('with the deformation dials at zero the heightfield is identical to today\'s', () => {
      const today = computeField(indexer, NEUTRAL, seed, LANDED);
      const off = dryField(indexer, NEUTRAL, seed);
      const zero = computeField(indexer, NEUTRAL, seed, { ...LANDED, rivers: 1 });
      expect(firstDifference(off.heightfield.field, today.heightfield.field), 'the master off').toBe(-1);
      expect(firstDifference(zero.heightfield.field, today.heightfield.field), 'the master on, every deformation at zero').toBe(-1);
      expect(today.water.rivers).toEqual([]);
      expect(zero.water.rivers).toHaveLength(6);
      expect(zero.water.bodies.every((b) => b.kind === 'tarn')).toBe(true);
    }, 30000);
  });
});

// On the July catalog, where it was proven first, and on the imported catalog (ho-08.55 review F6).
describe.each([CATALOGS[0], CATALOGS[2]])('the water at zero — the towns, $name', ({ indexer }) => {
  // With the master off the towns stand exactly where they stand today. (The
  // ground under them is proven identical on every seed above; the seats are
  // compared on the two seeds they always were.)
  it.each([12345, 99])('seed %i: with the water off every town seat is where it is today', (seed) => {
    const today = computeField(indexer, NEUTRAL, seed, LANDED);
    const off = dryField(indexer, NEUTRAL, seed);
    const seats = (/** @type {typeof today} */ f) => computeTowns(indexer, NEUTRAL, f, LANDED).map((t) => t.seat);
    expect(seats(off)).toEqual(seats(today));
  }, 30000);
});

describe('the lake rim\'s allowance stops at the rim (review F5)', () => {
  const indexer = CATALOGS[0].indexer;

  // With the notch budget at zero a river may cut nothing at all, so the only
  // ground the outlet may lower is its rim. These are the review's two seeds, on
  // which the outlet used to spend the rim's allowance on a later rise downstream
  // (seed 12345: cell 28474 cut from 1.377911 to 1.348880, nine cells past
  // the point where the uncut ground had already fallen below the lake).
  it.each([12345, 7])('seed %i: at a zero notch budget nothing beyond the rim is cut', (seed) => {
    const field = computeField(indexer, NEUTRAL, seed, { ...LANDED, ...PROOF_DIALS, notchBudget: 0 });
    expect(field.water.bodies.some((b) => b.kind === 'lake')).toBe(true);
    proveBounds(field, dryField(indexer, NEUTRAL, seed), seed, { .../** @type {any} — a plain record, see proveBounds */ (PROOF_DIALS), notchBudget: 0 });
    for (const r of field.water.rivers) {
      for (let i = 1; i < r.cells.length; i++) expect(field.heightfield.field[r.cells[i]]).toBeLessThanOrEqual(field.heightfield.field[r.cells[i - 1]]);
    }
    // And the outlet is held to the search here too (review F6, round 2): at
    // a zero budget a lake drains exactly where its water can fall to the sea
    // with no cut at all beyond the rim. Where this file's search finds such
    // a way the lake has its outlet; where the lake has none, it finds none,
    // and what the lake records is a budget above the one it was given.
    const could = /** @type {NonNullable<ReturnType<typeof outletWitness>>} */ (outletWitness(field, dryField(indexer, NEUTRAL, seed), 0));
    const outlet = field.water.rivers.find((r) => r.kind === 'outlet');
    if (could.feasible) expect(outlet).toBeDefined();
    if (!outlet) {
      expect(could.feasible).toBe(false);
      expect(field.water.outletCut).toBe(0);
      expect(field.water.outletBlock).toBeGreaterThan(0);
    }
  }, 30000);
});

describe('the water under a filter and during the emergence', () => {
  const indexer = CATALOGS[0].indexer;

  it.each([12345, 2026])('seed %i: a filter never moves the lake site, and the proofs still hold on the sunk field', (seed) => {
    const state = { themes: ['craft'], media: [], status: [] };
    const open = wetField(indexer, NEUTRAL, seed);
    const { field } = prove(indexer, state, seed);
    expect(field.peaks.some((p) => p.amplitude < p.importance)).toBe(true); // something really sank
    expect(field.water.site).toEqual(open.water.site);
  }, 30000);

  // A lake that survives a filter keeps its outlet (review F6). Seed 99 under
  // Craft is the report's case on the real catalog: the lake stood, 405
  // cells, and the lowest way out ran into ground below the drawn sea level
  // near the coast, so it had no outlet at all. The review's witnesses in this
  // block are particular lakes formed on the filtered ground; they run on the
  // lake as it was generated then (`lakeHold` 0, ho-08.7). The held lake the
  // tester draws is proven on the same plates in the block after this one.
  it('seed 99 under Craft: the lake that stands still drains to the sea, inside the cut limits', () => {
    const state = { themes: ['craft'], media: [], status: [] };
    const { field, lake } = prove(indexer, state, 99, true);
    expect(lake?.outline.length).toBeGreaterThan(0);
    const outlet = field.water.rivers.find((r) => r.kind === 'outlet');
    expect(outlet?.mouth).toBe('sea');
    proveBounds(field, dryField(indexer, state, 99), 99);
  }, 30000);

  // Round 2 of the review, F6. Following one line of drainage, the outlet
  // gave up at the first climb over the budget; three filtered lakes on the
  // modelled catalog had a way to the sea inside the budget from the very
  // rim exit they already used (the report's table: the deepest cut on the
  // reviewer's tail was 0.296443, 0.128006 and 0.312663, against budgets of
  // 0.315, 0.245 and 0.315). Each now drains. The first of them was this
  // file's example of a lake that "cannot drain" — it recorded an
  // obstruction of 0.412 and the proof took its word.
  it.each(/** @type {[number, string, import('../src/gate.js').FilterState][]} */ ([
    [1, 'Craft', { themes: ['craft'], media: [], status: [] }],
    [7, 'Infrastructure', { themes: ['infrastructure'], media: [], status: [] }],
    [314, 'Methodology', { themes: [], media: ['methodology'], status: [] }],
  ]))('seed %i under %s, modelled catalog: a lake with a way to the sea inside the cut budget has its outlet', (seed, _name, state) => {
    const modelledIndexer = PINNED;
    // (Seed 1 under Craft is proven whole, towns and all, as it always was; the other two for their water.)
    const field = seed === 1 ? prove(modelledIndexer, state, seed, true).field : wetField(modelledIndexer, state, seed, true);
    const lake = field.water.bodies.find((b) => b.kind === 'lake');
    const tallest = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0);
    expect(lake?.outline.length).toBeGreaterThan(0);
    const dry = dryField(modelledIndexer, state, seed);
    // The independent search finds a way, inside the budget...
    const could = /** @type {NonNullable<ReturnType<typeof outletWitness>>} */ (outletWitness(field, dry));
    expect(could.feasible).toBe(true);
    expect(could.deepest).toBeLessThanOrEqual(PROOF_DIALS.notchBudget * tallest);
    // ...and the lake drains: an outlet from the lake to the sea, over the
    // same rim, every cut inside its allowance.
    const outlet = /** @type {import('../src/hydrology.js').River} */ (field.water.rivers.find((r) => r.kind === 'outlet'));
    expect(outlet.mouth).toBe('sea');
    expect(lake?.mask[outlet.cells[0]]).toBe(1);
    expect(outlet.cells.slice(1, 1 + could.rim.length)).toEqual(could.rim);
    expect(field.water.outletCut).toBeCloseTo(could.rimCut, 9);
    expect(field.water.outletBlock).toBe(0);
    proveWater(field, dry, seed);
    if (seed === 1) {
      // The reviewer's own tail, cell for cell, on the ground this file
      // rebuilds: rim 18242 → 17990 → 17738 cut 0.038289, deepest cut beyond it 0.296443.
      const tail = [
        17486, 17487, 17488, 17489, 17238, 17239, 16988, 16989, 16738, 16487, 16236, 15985, 15734, 15483, 15232, 14981, 14730, 14479, 14228, 13977,
        13726, 13727, 13476, 13225, 12974, 12723, 12722, 12721, 12720, 12469, 12468, 12217, 11966, 11715, 11464, 11213, 10962, 10711, 10460, 10209,
        10210, 10211, 10212, 10213, 10214, 10215, 10216, 10217, 10218, 10219, 10220, 10221, 10222, 10223, 10224, 10225, 10226, 10227, 10228, 10229, 10230,
      ];
      expect([outlet.cells[0], ...could.rim]).toEqual([18242, 17990, 17738]);
      expect(could.rimCut).toBeCloseTo(0.038289, 6);
      let run = could.ground[tail[0]];
      let deepest = 0;
      for (const c of tail) {
        if (could.ground[c] > run) deepest = Math.max(deepest, could.ground[c] - run);
        else run = could.ground[c];
      }
      expect(deepest).toBeCloseTo(0.296443, 6);
    }
  }, 30000);

  // The filtered lakes whose lowest rim has no way out inside the budget (all
  // on the modelled catalog): seed 7 under `shipped`, and seed 42 under
  // `software`, `published`, `image` and `archived` — the last two are one
  // lake, and `image` stands for both — which had no outlet before the
  // review's repairs; and seed 42 under `relationship` and `near-publication`,
  // which already drained over a higher crossing. RULED by the practitioner,
  // 2026-12-04 (review F6, pass 3): such a lake may take the lowest crossing
  // that has a way out, up to the height it would spill at of its own accord
  // and never above it. With these, none of the 320 single-filter plates (20
  // filters, 8 seeds, 2 catalogs) has a standing lake without an outlet; it
  // was 8. (The towns of these plates are not proven here: the water is.)
  it.each(/** @type {[number, string, import('../src/gate.js').FilterState][]} */ ([
    [7, 'shipped', { themes: [], media: [], status: ['shipped'] }],
    [42, 'software', { themes: [], media: ['software'], status: [] }],
    [42, 'image', { themes: [], media: ['image'], status: [] }],
    [42, 'published', { themes: [], media: [], status: ['published'] }],
    [42, 'relationship', { themes: ['relationship'], media: [], status: [] }],
    [42, 'near-publication', { themes: [], media: [], status: ['near-publication'] }],
  ]))('seed %i under %s, modelled catalog: closed at the lowest rim, the lake drains over a crossing no higher than its spill', (seed, name, state) => {
    const modelledIndexer = PINNED;
    const field = wetField(modelledIndexer, state, seed, true);
    const dry = dryField(modelledIndexer, state, seed);
    const tallest = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0);
    const lake = field.water.bodies.find((b) => b.kind === 'lake');
    expect(lake?.outline.length).toBeGreaterThan(0);
    const could = /** @type {NonNullable<ReturnType<typeof outletWitness>>} */ (outletWitness(field, dry));
    expect(could.feasible).toBe(false);
    const outlet = /** @type {import('../src/hydrology.js').River} */ (field.water.rivers.find((r) => r.kind === 'outlet'));
    expect(outlet.mouth).toBe('sea');
    expect(lake?.mask[outlet.cells[0]]).toBe(1);
    expect(field.water.outletBlock).toBe(0);
    // The rim it crosses is higher than the lowest, and no higher than the
    // lake's own spill — the ceiling the practitioner ruled.
    const spillCut = /** @type {number} */ (field.water.spillCut);
    expect(field.water.outletCut).toBeGreaterThan(could.rimCut);
    expect(field.water.outletCut).toBeLessThanOrEqual(spillCut + 1e-9);
    expect(tallest).toBeGreaterThan(0);
    if (name === 'software') {
      // The reviewer's case: along the grid alone the only way out stood
      // above the spill (a rim cut of 0.494287). Corner to corner there is
      // one AT the spill, 0.489046, and that is the one taken.
      expect(field.water.outletCut).toBeCloseTo(0.489046, 5);
      expect(spillCut).toBeCloseTo(0.489046, 5);
    }
    // Every river on the plate falls — cells and drawn line — and every cut is inside its allowance.
    proveWater(field, dry, seed);
  }, 30000);

  // Review F1, round 2: the plate the reviewer found a seat in river ink on.
  // Under Agency, on the modelled catalog at seed 99, town spacing left
  // `everybody-is-lying` at (47.051, 392.998), 0.112 px from the drawn
  // centreline of `walking-without-google-maps`. `proveSeats` holds every
  // seat on the plate clear of every river; this names the one that was not.
  it('seed 99 under Agency, modelled catalog: town spacing leaves no seat in a river\'s ink', () => {
    const state = { themes: ['agency'], media: [], status: [] };
    const modelledIndexer = PINNED;
    const opts = { ...LANDED, ...PROOF_DIALS };
    const field = wetField(modelledIndexer, state, 99);
    const towns = computeTowns(modelledIndexer, state, field, opts);
    proveSeats(towns, computeTowns(modelledIndexer, state, field, { ...opts, townSpacing: 0 }), field, 99);
    const seat = /** @type {(typeof towns)[number]} */ (towns.find((t) => t.id === 'everybody-is-lying')).seat;
    const river = /** @type {(typeof field.water.rivers)[number]} */ (field.water.rivers.find((r) => r.id === 'walking-without-google-maps'));
    const line = smoothRiver(river.pts);
    let off = Infinity;
    for (let i = 1; i < line.length; i++) {
      const dx = line[i].x - line[i - 1].x;
      const dy = line[i].y - line[i - 1].y;
      const f = Math.max(0, Math.min(1, ((seat.x - line[i - 1].x) * dx + (seat.y - line[i - 1].y) * dy) / (dx * dx + dy * dy || 1)));
      off = Math.min(off, Math.hypot(seat.x - line[i - 1].x - dx * f, seat.y - line[i - 1].y - dy * f));
    }
    expect(off).toBeGreaterThanOrEqual(Math.max(LANDED_TUNERS.riverSpring, LANDED_TUNERS.riverMouth) / 2 + LANDED_TUNERS.riverClear);
  }, 30000);

  // Review F9: the three plates the reviewer measured a move past the dial
  // on. Real seed 12345 under Agency, `the-fourth-boundary`, 113.34 px;
  // modelled seed 5150 under Sovereignty, `judgment-at-scale`, 117.12 px;
  // real seed 7 under Knowledge, Medium, over 117 px (older than the first
  // repair round). Every town on each plate is held to the dial, and to dry
  // ground clear of every water — the two must hold together.
  it.each(/** @type {[number, number, string, string, import('../src/gate.js').FilterState][]} */ ([
    [0, 12345, 'Agency', 'the-fourth-boundary', { themes: ['agency'], media: [], status: [] }],
    [1, 5150, 'Sovereignty', 'judgment-at-scale', { themes: ['sovereignty'], media: [], status: [] }],
    [0, 7, 'Knowledge', 'medium-outlet', { themes: ['knowledge'], media: [], status: [] }],
  ]))('catalog %i, seed %i under %s: %s and every other town end within the farthest-move dial, on dry ground', (which, seed, _name, id, state) => {
    const { indexer: idx } = CATALOGS[which];
    // Found on the towns as they stood before ho-08.45 (BEFORE_SUMMITS): the witness is proven there,
    // where spacing moved the named town, and the same plate is proven again with the towns off the summits.
    for (const opts of [{ ...LANDED, ...PROOF_DIALS, ...BEFORE_SUMMITS }, { ...LANDED, ...PROOF_DIALS }]) provenWithin(idx, state, seed, id, opts, opts.summitClear === 0);
  }, 30000);

  /**
   * @param {ReturnType<typeof createIndexer>} idx @param {import('../src/gate.js').FilterState} state @param {number} seed
   * @param {string} id the town the witness names @param {Record<string, any>} opts @param {boolean} witness spacing must have moved it
   */
  function provenWithin(idx, state, seed, id, opts, witness) {
    const field = wetField(idx, state, seed);
    const hf = field.heightfield;
    const towns = computeTowns(idx, state, field, opts);
    const unspaced = computeTowns(idx, state, field, { ...opts, townSpacing: 0 });
    proveSeats(towns, unspaced, field, seed);
    const coast = COAST_FRACTION * hf.max;
    const paintedSea = seaMask(hf, coast);
    for (const t of towns) {
      expect(paintedSea[Math.round(t.seat.y / hf.cell) * hf.cols + Math.round(t.seat.x / hf.cell)], `${t.id} seat in the drawn sea`).toBe(0);
      expect(sampleField(hf, t.seat.x, t.seat.y), `${t.id} seat below the drawn coast`).toBeGreaterThan(coast);
      expect(isWet(field.water, hf, t.seat.x, t.seat.y), `${t.id} seat in a lake`).toBe(false);
    }
    // The named town really was moved (on the towns the witness was found on), and stopped inside the dial.
    const at = (/** @type {typeof towns} */ list) => /** @type {(typeof towns)[number]} */ (list.find((t) => t.id === id)).seat;
    const moved = Math.hypot(at(towns).x - at(unspaced).x, at(towns).y - at(unspaced).y);
    if (witness) expect(moved).toBeGreaterThan(1);
    expect(moved).toBeLessThanOrEqual(TOWN_DEFAULTS.townShift + 1e-6);
    // Settlements still stand the merge gap apart.
    const leads = towns.filter((t) => t.id === t.town);
    for (let i = 0; i < leads.length; i++) {
      for (let j = i + 1; j < leads.length; j++) {
        expect(Math.hypot(leads[i].seat.x - leads[j].seat.x, leads[i].seat.y - leads[j].seat.y), `${leads[i].id} lands on ${leads[j].id}`).toBeGreaterThanOrEqual(TOWN_DEFAULTS.boroughGap);
      }
    }
  }

  // On the July catalog and on the imported one (ho-08.55 review F6): six essays argue for a peak in each.
  it.each([CATALOGS[0], CATALOGS[2]])('$name: no water while any peak is still rising; the water arrives when the last one stands', ({ indexer: idx }) => {
    const opts = { ...LANDED, ...PROOF_DIALS };
    const rising = computeField(idx, NEUTRAL, 7, { ...opts, emergenceScale: (id) => (id === 'kanyo' ? 0.5 : 1) });
    expect(rising.water.rivers).toEqual([]);
    expect(rising.water.bodies).toEqual([]);
    const risen = computeField(idx, NEUTRAL, 7, { ...opts, emergenceScale: () => 1 });
    expect(risen.water.rivers.filter((r) => r.kind === 'river')).toHaveLength(6);
  }, 30000);
});

/**
 * The held lake (ho-08.7). Under a filter the tester holds the unfiltered lake:
 * its water, its level and the ground round it. The same proofs hold on that
 * terrain as on any other — every river falls, cell by cell and along its drawn
 * line, nothing is left climbing, every cut is inside its allowance (measured
 * from the dry plate with the held ground laid: baselineFor), the lake drains to
 * the sea wherever a way exists inside the budget and otherwise records an
 * honest block, and every town and summit stands dry. Run on the current
 * catalogs under a filter that keeps the lake's anchor (craft) and one that
 * sinks it (agency), and on every plate the review's witnesses above were
 * found on.
 */
describe('the held lake under a filter (ho-08.7)', () => {
  /**
   * @param {ReturnType<typeof createIndexer>} idx @param {import('../src/gate.js').FilterState} state @param {number} seed
   * @param {boolean} towns prove the towns as well (prove), or the water alone
   */
  const proveHeld = (idx, state, seed, towns) => {
    const field = towns ? prove(idx, state, seed).field : wetField(idx, state, seed);
    const base = baselineFor(idx, state, seed, field);
    expect(base.held, `seed ${seed} ${JSON.stringify(state)}: the lake is not held`).toBe(true);
    const lake = field.water.bodies.find((b) => b.kind === 'lake');
    const tallest = field.peaks.reduce((m, p) => Math.max(m, p.amplitude), 0);
    const outlet = field.water.rivers.find((r) => r.kind === 'outlet');
    const could = outletWitness(field, base);
    if (could?.feasible) expect(outlet, `seed ${seed}: a way out inside the budget and no outlet`).toBeDefined();
    if (outlet) {
      expect(outlet.mouth).toBe('sea');
      expect(lake?.mask[outlet.cells[0]]).toBe(1);
      expect(field.water.outletBlock).toBe(0);
    } else {
      expect(field.water.outletCut).toBe(0);
      expect(field.water.outletBlock).toBeGreaterThan(PROOF_DIALS.notchBudget * tallest);
    }
    proveWater(field, base, seed);
    return { field, outlet };
  };

  describe.each(CATALOGS)('$name', ({ indexer }) => {
    // Towns and all under agency, which sinks the lake's anchor; the water alone under craft, which keeps it.
    it.each(SEEDS)('seed %i under craft and under agency (which sinks the anchor)', (seed) => {
      proveHeld(indexer, { themes: ['craft'], media: [], status: [] }, seed, false);
      proveHeld(indexer, { themes: ['agency'], media: [], status: [] }, seed, true);
    }, 300000);
  });

  it.each(/** @type {[number, string, import('../src/gate.js').FilterState][]} */ ([
    [1, 'Craft', { themes: ['craft'], media: [], status: [] }],
    [7, 'Infrastructure', { themes: ['infrastructure'], media: [], status: [] }],
    [314, 'Methodology', { themes: [], media: ['methodology'], status: [] }],
    [7, 'shipped', { themes: [], media: [], status: ['shipped'] }],
    [42, 'software', { themes: [], media: ['software'], status: [] }],
    [42, 'image', { themes: [], media: ['image'], status: [] }],
    [42, 'published', { themes: [], media: [], status: ['published'] }],
    [42, 'relationship', { themes: ['relationship'], media: [], status: [] }],
    [42, 'near-publication', { themes: [], media: [], status: ['near-publication'] }],
  ]))('the witnesses\' plate, modelled catalog, seed %i under %s', (seed, _name, state) => {
    proveHeld(PINNED, state, seed, seed === 1);
  }, 60000);

  it('the witnesses\' plate, real catalog, seed 99 under Craft', () => {
    proveHeld(CATALOGS[0].indexer, { themes: ['craft'], media: [], status: [] }, 99, true);
  }, 60000);

  // The held outlet's drainage ran down into ground continuity sinks below the
  // drawn sea level, out of the sea's reach, and left it by a notch cut to that
  // level: a channel the sea floods on the finished ground — about 90 px of the
  // drawn outlet ran over painted sea — and its last step climbed over the
  // shelf (lake-outlet 7392 → 7140). Such a way is closed; the outlet goes
  // round, above the coast (src/hydrology.js stage; t146's review).
  it('the witness plate, real catalog, seed 314 under Continuity: the held outlet is drawn over land to its mouth', () => {
    const { field, outlet } = proveHeld(CATALOGS[0].indexer, { themes: ['continuity'], media: [], status: [] }, 314, false);
    expect(field.water.climbs).toEqual([]);
    expect(outlet?.mouth).toBe('sea');
    // The line the plate draws, sampled every half pixel: no point before the mouth on or below the drawn coast.
    const hf = field.heightfield;
    const coast = COAST_FRACTION * hf.max;
    const line = smoothRiver(/** @type {NonNullable<typeof outlet>} */ (outlet).pts);
    const mouth = line[line.length - 1];
    /** @type {string[]} */
    const overSea = [];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5));
      for (let t = 0; t < n; t++) {
        const x = a.x + ((b.x - a.x) * t) / n;
        const y = a.y + ((b.y - a.y) * t) / n;
        if (Math.hypot(x - mouth.x, y - mouth.y) < 1e-6) continue; // the mouth itself, on the coastline
        if (!isAbove(hf, x, y, coast)) overSea.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
    }
    expect(overSea).toEqual([]);
  }, 60000);
});

describe('the river bed\'s last resort (BED_STRETCH — ho-08.3, review pass 2, N3)', () => {
  // On these seeds of the real catalog a diagonal step cannot be made to fall
  // inside the notch budget: the code before the stretch left it climbing and
  // reported it (one step on the first two, two on the third). With the
  // stretch as a last resort every drawn line falls. None of the eight
  // standing seeds needs the stretch, so without these nothing would notice
  // it being removed.
  it.each([1406016, 2226560, 5064704])('seed %i, the catalog as it stands: no step is left climbing, and the whole proof holds', (seed) => {
    // Particular plates, found on the ground before ho-08.4 seated peaks side by side: they stay on it
    // (PINNED_REAL). With the peaks seated the ground differs and the step these seeds exist for may
    // not arise; and on 2226560 two towns then stand 25 px apart, under the 30 px gap — a town-spacing
    // fault on new ground, recorded in ho-08.4's Surfacings for ho-08.45, which re-seats the towns.
    const { field } = prove(PINNED_REAL, NEUTRAL, seed);
    expect(field.water.climbs).toEqual([]);
  }, 120000);
});
