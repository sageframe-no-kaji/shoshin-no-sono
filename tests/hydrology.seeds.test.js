import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeTowns, LAKE_ANCHOR, CAPITAL } from '../src/cartographer.js';
import { isWet, seaCells, COAST_FRACTION, FALL_TOLERANCE } from '../src/hydrology.js';
import { smoothRiver } from '../src/river-map.js';
import { seaMask } from '../src/water-map.js';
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

/**
 * Built fields, kept: several proofs look at the same plate, and a field is
 * the costly thing here. Nothing mutates a field once it is returned.
 * @type {Map<string, import('../src/cartographer.js').CartographyField>}
 */
const built = new Map();
/**
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 * @param {'wet' | 'dry'} which
 * @returns {import('../src/cartographer.js').CartographyField}
 */
function builtField(indexer, state, seed, which) {
  const key = `${which}|${CATALOGS.findIndex((c) => c.indexer === indexer)}|${seed}|${JSON.stringify(state)}`;
  let field = built.get(key);
  if (!field) {
    field = computeField(indexer, state, seed, { ...LANDED, ...PROOF_DIALS, ...(which === 'dry' ? { rivers: 0 } : {}) });
    built.set(key, field);
  }
  return field;
}
/**
 * The plate at the tester's settings, water and all.
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 */
const wetField = (indexer, state, seed) => builtField(indexer, state, seed, 'wet');
/**
 * The dry field: the same plate with the water's master dial at 0.
 * @param {ReturnType<typeof createIndexer>} indexer @param {import('../src/gate.js').FilterState} state @param {number} seed
 */
const dryField = (indexer, state, seed) => builtField(indexer, state, seed, 'dry');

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
 * Assert the Decision-4 proofs on one computed field.
 * @param {ReturnType<typeof createIndexer>} indexer
 * @param {import('../src/gate.js').FilterState} state
 * @param {number} seed
 */
function prove(indexer, state, seed) {
  const opts = { ...LANDED, ...PROOF_DIALS };
  const field = wetField(indexer, state, seed);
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
  const nearRim = near(rim);
  // A river that ends in a mountain lake ran on to the hollow's low point,
  // and the lake then covered the last of its course: its notch can lie
  // under and beside that water (seed 314, the tarn two rivers share).
  const under = bodies.filter((b) => b.kind === 'tarn').flatMap((b) => Array.from(b.mask.keys()).filter((k) => b.mask[k] === 1));
  const nearRiver = near([...rivers.flatMap((r) => r.cells), ...under]);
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
    if (nearRiver[k]) allowed += dials.notchBudget * tallest;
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

describe.each(CATALOGS)('the water, proven across seeds — $name', ({ indexer }) => {
  // One block a seed, so the proofs that share a terrain run back to back and
  // the terrain is built once for them.
  describe.each(SEEDS)('seed %i', (seed) => {
    it('rivers fall to water, summits and towns stay dry, the lake stands under the range, no two towns coincide', () => {
      const { field, lake } = prove(indexer, NEUTRAL, seed);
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
    }, 30000);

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

describe('the water at zero — the towns', () => {
  const indexer = CATALOGS[0].indexer;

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
  // near the coast, so it had no outlet at all.
  it('seed 99 under Craft: the lake that stands still drains to the sea, inside the cut limits', () => {
    const state = { themes: ['craft'], media: [], status: [] };
    const { field, lake } = prove(indexer, state, 99);
    expect(lake?.outline.length).toBeGreaterThan(0);
    const outlet = field.water.rivers.find((r) => r.kind === 'outlet');
    expect(outlet?.mouth).toBe('sea');
    proveBounds(field, dryField(indexer, state, 99), 99);
  }, 30000);

  // The report's other case, on the modelled catalog: seed 1 under Craft. A
  // hollow 0.412 deep lies on the lake's way to the sea and the notch budget
  // there is 0.315, so within the cut limits this lake cannot drain. It is
  // held to exactly that: prove accepts a standing lake without an outlet
  // only where the recorded climb is over the budget, and nothing may be cut
  // for an outlet that is not there. Whether such a lake should drain some
  // other way is the practitioner's to rule.
  it('seed 1 under Craft, modelled catalog: a lake with no outlet is one whose way to the sea is over the cut budget', () => {
    const state = { themes: ['craft'], media: [], status: [] };
    const modelledIndexer = CATALOGS[1].indexer;
    const { field, lake } = prove(modelledIndexer, state, 1);
    expect(lake?.outline.length).toBeGreaterThan(0);
    proveBounds(field, dryField(modelledIndexer, state, 1), 1);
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
