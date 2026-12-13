/**
 * Settlement measurements over the standing plates (ho-08.45) — repo tooling,
 * not shipped. For each plate (eight seeds × the catalog as it stands and the
 * modelled catalog with its four Endeavors members — the reference map — ×
 * no filter and Craft, at the landed dials): the buildings by size band, the
 * summits a town building's drawn footprint comes near, how high on its own
 * mountain each settlement stands, whether the cloister is crowded, and every
 * exception the summit rule reports.
 *
 *   node scripts/measure-settlements.mjs                 # the summary table
 *   node scripts/measure-settlements.mjs --detail        # every near summit and every exception, by plate
 *   node scripts/measure-settlements.mjs --members 3     # the modelled catalog with three members
 *   node scripts/measure-settlements.mjs --set density=1 --set summitClear=0
 *   node scripts/measure-settlements.mjs --before        # the towns as they stood before ho-08.45 (BEFORE_SUMMITS)
 *   node scripts/measure-settlements.mjs --capital       # the capital, plate by plate: buildings drawn with the summit
 *                                                        # rule off and on, houses not built and landmarks moved
 *   node scripts/measure-settlements.mjs --island        # the island town, plate by plate: the island's dry ground,
 *                                                        # the most clearance one building could have, and what is built
 *   node scripts/measure-settlements.mjs --seed 2226560 --pinned   # one seed; real catalog unseated (pair gap 0)
 *
 * The numbers are read from the Cartographer's own output — no reimplemented
 * placement — so a before/after comparison is the same code at two settings.
 */

import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeSettlements, MONASTERIES } from '../src/cartographer.js';
import { footprintGap, footprintPoints, sampleField, sizeBand, mountainTops, heightOnMountain } from '../src/settlements.js';
import { COAST_FRACTION, standsAbove, nearStandingWater } from '../src/hydrology.js';
import { beaconRadii } from '../src/beacon-map.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';
import { modelled } from '../tests/fixtures/modelled-catalog.js';
import { BEFORE_SUMMITS } from '../tests/fixtures/historical-map.js';

const args = process.argv.slice(2);
/** @type {Record<string, number>} */
const overrides = {};
/** @type {number[]} */
let seeds = [12345, 7, 2026, 1, 42, 99, 314, 5150];
let members = 4;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--set') {
    const [k, v] = args[++i].split('=');
    overrides[k] = Number(v);
  } else if (args[i] === '--seed') {
    seeds = [Number(args[++i])];
  } else if (args[i] === '--members') {
    members = Number(args[++i]);
  }
}
if (args.includes('--before')) Object.assign(overrides, BEFORE_SUMMITS);
const detail = args.includes('--detail');
const pinned = args.includes('--pinned');
/** How near a building may come to a summit before the summit is counted (px, from the drawn footprint). */
const NEAR = overrides.near ?? 14;
delete overrides.near;

const tuners = { ...LANDED_TUNERS, ...overrides };
const OPTS = { ...townOptsFor(tuners), ...(pinned ? { pairGap: 0 } : {}) };
const BANDS = ['hamlet', 'village', 'town', 'city'];

const real = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
// The modelled plates model the cutover over the July catalog it was modelled against
// (ho-08.55): on the imported catalog the model has nothing left to add.
const july = JSON.parse(readFileSync(new URL('../tests/fixtures/catalog-2026-07.json', import.meta.url), 'utf8'));
const catalogs = pinned
  ? [{ name: 'real', indexer: createIndexer(real) }]
  : [
      { name: 'real', indexer: createIndexer(real) },
      { name: `model${members}`, indexer: createIndexer(modelled(july, { members })) },
    ];
const states = [
  { name: 'neutral', state: { themes: [], media: [], status: [] } },
  { name: 'craft', state: { themes: ['craft'], media: [], status: [] } },
];


if (args.includes('--island')) {
  island();
  process.exit(0);
}

/**
 * The island town (the modelled catalog's essay on atmarcus-net), plate by
 * plate: how far the island's dry ground reaches from its summit; the most
 * clearance (the rule's measure: the summit to the circle round the drawn
 * building with its clearing) one of the town's houses could have with its
 * whole footprint dry by the test every building is held to (half a cell of
 * slack, standing water with its shoreline), any of twelve turns, off the
 * beacon's glow and off its whole halo; and what the Cartographer builds,
 * with its footprint's gap to the summit against the beacon's three circles.
 */
function island() {
  const indexer = createIndexer(modelled(july, { members }));
  const scale = tuners.townBlockScale;
  const beacon = { beaconOpacity: tuners.beaconOpacity, beaconImportance: tuners.beaconImportance };
  console.log(`island town, model${members}: plate | dry to | most clearance, glow clear / halo clear | built | footprint gap vs core/glow/halo`);
  for (const seed of seeds) {
    for (const { name: sname, state } of states) {
      const field = computeField(indexer, state, seed, OPTS);
      const hf = field.heightfield;
      const coast = COAST_FRACTION * hf.max;
      const slack = (hf.cell / 2) * Math.SQRT1_2;
      const { towns, exceptions = [] } = computeSettlements(indexer, state, field, OPTS);
      const isl = field.archipelago?.islands.find((i) => i.id === 'atmarcus-net');
      const peak = field.peaks.find((p) => p.id === 'atmarcus-net');
      const town = towns.find((t) => t.id === 'an-essay-on-the-practice');
      if (!isl || !peak || !town) continue;
      const { core, glow, halo } = beaconRadii(peak.importance, beacon);
      // The house it draws; where it draws none (review pass 2, R1), the 6 × 6 house a settlement is given back.
      const house = town.blocks.length > 0 ? town.blocks.reduce((a, b) => (b.w * b.h < a.w * a.h ? b : a)) : { x: 0, y: 0, w: 6, h: 6, a: 0 };
      const reach = (Math.hypot(house.w, house.h) * scale) / 2 + tuners.townClear;
      let dryTo = 0;
      let bestGlow = -Infinity;
      let bestHalo = -Infinity;
      for (let r = 0; r <= isl.reach; r += 0.25) {
        for (let q = 0; q < 360; q++) {
          const a = (q / 360) * 2 * Math.PI;
          const at = { x: peak.x + Math.cos(a) * r, y: peak.y + Math.sin(a) * r };
          if (!(sampleField(hf, at.x, at.y) > coast)) continue;
          dryTo = Math.max(dryTo, r);
          if (r - reach <= bestGlow && r - reach <= bestHalo) continue;
          for (let turn = 0; turn < 180; turn += 15) {
            const b = { ...house, x: at.x, y: at.y, a: turn };
            const dry = footprintPoints(b, scale, hf.cell / 2).every(
              (p) => standsAbove(hf, p.x, p.y, coast, slack) && !nearStandingWater(field.water, hf, p.x, p.y, slack + (tuners.lakeWeight ?? 0.7) / 2),
            );
            if (!dry) continue;
            const gap = footprintGap(b, scale, [peak]);
            if (gap >= glow) bestGlow = Math.max(bestGlow, r - reach);
            if (gap >= halo) bestHalo = Math.max(bestHalo, r - reach);
          }
        }
      }
      const e = exceptions.find((x) => x.members.includes(town.id) && (x.kind === 'one-building' || x.kind === 'waived' || x.kind === 'unplaced'));
      const built = e ? `${e.kind}${e.clear != null ? ` ${e.clear.toFixed(2)}px` : ''}` : 'full clearance';
      const fmt = (/** @type {number} */ v) => (Number.isFinite(v) ? `${v.toFixed(2)}px` : 'none');
      const head = `model${members} ${seed} ${sname.padEnd(7)} | ${dryTo.toFixed(2)}px | ${fmt(bestGlow)} / ${fmt(bestHalo)} | ${built}, ${town.blocks.length} building`;
      if (town.blocks.length === 0) {
        console.log(`${head} | nothing drawn`);
        continue;
      }
      const gap = Math.min(...town.blocks.map((b) => footprintGap({ ...b, x: town.seat.x + b.x, y: town.seat.y + b.y }, scale, [peak])));
      const against = gap >= halo ? 'clear of the halo' : gap >= glow ? 'outer halo overlapped' : gap >= core ? 'GLOW overlapped' : 'ON THE CORE';
      console.log(`${head} | ${gap.toFixed(2)}px vs ${core.toFixed(2)}/${glow.toFixed(2)}/${halo.toFixed(2)}: ${against}`);
    }
  }
}

/** @type {{ buildings: number[], settlements: number[], nearSummits: number, crowded: number, plates: number, worstGap: number, exceptions: Record<string, number>, trimmedHouses: number, movedLandmarks: number, byHold: Record<string, number> }} */
const totals = { buildings: [0, 0, 0, 0], settlements: [0, 0, 0, 0], nearSummits: 0, crowded: 0, plates: 0, worstGap: Infinity, exceptions: {}, trimmedHouses: 0, movedLandmarks: 0, byHold: {} };
/** @type {string[]} */
const rows = [];
for (const { name, indexer } of catalogs) {
  for (const seed of seeds) {
    for (const { name: sname, state } of states) {
      const field = computeField(indexer, state, seed, OPTS);
      const { towns, monasteries, exceptions = [] } = computeSettlements(indexer, state, field, OPTS);
      const hf = field.heightfield;
      const floor = COAST_FRACTION * hf.max;
      // Settlements: the towns grouped by their lead, sized as the Cartographer sizes them.
      /** @type {Map<string, typeof towns>} */
      const groups = new Map();
      for (const t of towns) groups.set(t.town, [...(groups.get(t.town) ?? []), t]);
      const buildings = [0, 0, 0, 0];
      const settlements = [0, 0, 0, 0];
      /** @type {Float64Array | undefined} */
      let tops;
      /** @type {string[]} */
      const high = [];
      for (const [lead, members] of groups) {
        const leadTown = /** @type {(typeof towns)[number]} */ (members.find((m) => m.id === lead));
        const combined = Math.log(1 + members.reduce((s, m) => s + Math.exp(m.weight) - 1, 0));
        const band =
          leadTown.capital || members.length === 1
            ? leadTown.level
            : Math.max(sizeBand(combined, OPTS.thresholds), ...members.map((m) => m.level));
        settlements[band]++;
        buildings[band] += members.reduce((s, m) => s + m.blocks.length, 0);
        // The product's own measure and the dial's ceiling (review pass 2: a separate climb and a fixed 0.6 disagreed).
        // Against the product's own base: the drawn coast, or 0 with the sea off (review pass 3); no ceiling at 1.
        tops ??= mountainTops(hf, field.peaks);
        const base = (OPTS.seaFraction ?? 0) > 0 ? floor : 0;
        const frac = heightOnMountain(hf, tops, leadTown.seat, base);
        if (tuners.townCeiling < 1 && frac > tuners.townCeiling) high.push(`${lead}@${frac.toFixed(2)}`);
      }
      // Summits a building comes near, by the drawn footprint.
      /** @type {string[]} */
      const near = [];
      let worst = Infinity;
      for (const p of field.peaks) {
        let gap = Infinity;
        let who = '';
        for (const t of towns) {
          for (const b of t.blocks) {
            const g = footprintGap({ ...b, x: t.seat.x + b.x, y: t.seat.y + b.y }, tuners.townBlockScale, [{ x: p.x, y: p.y }]);
            if (g < gap) {
              gap = g;
              who = t.id;
            }
          }
        }
        worst = Math.min(worst, gap);
        if (gap < NEAR) near.push(`${p.id} ${gap.toFixed(1)}px (${who})`);
      }
      const crowded = monasteries.filter((m) => m.crowded).map((m) => m.id);
      for (const e of exceptions) totals.exceptions[e.kind] = (totals.exceptions[e.kind] ?? 0) + 1;
      totals.trimmedHouses += exceptions.filter((e) => e.kind === 'trimmed').reduce((n, e) => n + (e.count ?? 0), 0);
      totals.movedLandmarks += exceptions.filter((e) => e.kind === 'trimmed').reduce((n, e) => n + (e.landmarks ?? 0), 0);
      for (const e of exceptions.filter((x) => x.kind === 'trimmed')) {
        const k = e.hold === 'capital' ? 'capital' : 'others';
        totals.byHold[k] = (totals.byHold[k] ?? 0) + (e.count ?? 0);
      }
      if (args.includes('--capital')) {
        const off = computeSettlements(indexer, state, field, { ...OPTS, summitClear: 0, townCeiling: 1 }).towns;
        const drawn = (/** @type {typeof towns} */ ts) => ts.filter((t) => t.town === 'constructive-interference').flatMap((t) => t.blocks);
        const e = exceptions.find((x) => x.kind === 'trimmed' && x.town === 'constructive-interference');
        rows.push(
          `    capital: ${drawn(off).length} buildings drawn with the summit rule off, ${drawn(towns).length} with it on ` +
            `(${drawn(towns).filter((b) => b.terra).length} landmarks); ${e?.count ?? 0} houses not built, ${e?.landmarks ?? 0} landmarks moved off a summit`,
        );
      }
      totals.plates++;
      totals.nearSummits += near.length;
      totals.crowded += crowded.length;
      totals.worstGap = Math.min(totals.worstGap, worst);
      buildings.forEach((n, i) => (totals.buildings[i] += n));
      settlements.forEach((n, i) => (totals.settlements[i] += n));
      const tag = `${name} ${seed} ${sname}`.padEnd(20);
      rows.push(
        `${tag} buildings ${buildings.join('/').padEnd(14)} settlements ${settlements.join('/').padEnd(10)} ` +
          `near summits ${String(near.length).padStart(2)}  closest ${worst.toFixed(1).padStart(5)}px  ` +
          `cloister ${crowded.length ? 'CROWDED' : 'clear'}${MONASTERIES.length && !monasteries.length ? ' (none)' : ''}`,
      );
      if (detail) {
        for (const n of near) rows.push(`    near: ${n}`);
        for (const h of high) rows.push(`    high: ${h}`);
        for (const e of exceptions) {
          const what =
            e.kind === 'trimmed'
              ? `${e.count} houses not built, ${e.moved ?? 0} houses moved, ${e.landmarks ?? 0} landmarks moved`
              : e.kind === 'crowded'
                ? `${e.count ?? 0} houses not built, ${e.moved ?? 0} houses moved, for another building's room`
                : e.kind === 'over-ceiling'
                ? `at ${e.height?.toFixed(2)}`
                : `${e.summit}${e.clear != null ? ` ${e.clear.toFixed(2)}px` : ''}`;
          rows.push(`    exception: ${e.kind} ${e.town} (${e.hold}, ${e.stage}) ${what}`);
        }
      }
    }
  }
}
console.log(`settings: ${Object.keys(overrides).length ? JSON.stringify(overrides) : 'landed'}${pinned ? ', pair gap 0' : ''}; near = within ${NEAR}px of a summit`);
console.log(`bands: ${BANDS.join('/')}`);
for (const r of rows) console.log(r);
console.log(
  `TOTAL ${totals.plates} plates: buildings ${totals.buildings.join('/')} (= ${totals.buildings.reduce((a, b) => a + b, 0)}), ` +
    `settlements ${totals.settlements.join('/')}, near summits ${totals.nearSummits}, closest ${totals.worstGap.toFixed(1)}px, crowded cloisters ${totals.crowded}`,
);
console.log(
  `EXCEPTIONS ${JSON.stringify(totals.exceptions)}; houses not built on a summit ${totals.trimmedHouses} ` +
    `(capital ${totals.byHold.capital ?? 0}, others ${totals.byHold.others ?? 0}); landmarks moved off a summit ${totals.movedLandmarks}`,
);
