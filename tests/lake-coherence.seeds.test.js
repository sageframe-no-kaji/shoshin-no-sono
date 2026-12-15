import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField, computeTowns, computeSettlements, CAPITAL, LAKE_NAME, LAKE_ANCHOR } from '../src/cartographer.js';
import { nearStandingWater, standsAbove } from '../src/hydrology.js';
import { footprintPoints } from '../src/settlements.js';
import { familyBeaconColors } from '../src/range-map.js';
import { LANDED_TUNERS, townOptsFor } from '../src/landed.js';
import { lakeNameLayout } from '../src/label-map.js';
import { modelled } from './fixtures/modelled-catalog.js';
import { julyCatalog } from './fixtures/historical-map.js';
import { parseState } from '../src/gate.js';

/**
 * Ho-08.7: Lake Coherence under every filter. The lake is a property of the
 * seed: a filter sinks the works it does not match and the rivers run on the
 * ground as it then stands, but the lake keeps the shoreline the unfiltered map
 * draws, keeps its name, and keeps the capital on that shore. Proven on the
 * eight standard seeds, the real catalog and the modelled one (Interference and
 * the four-member archipelago), at the tester's own settings, under every theme.
 */
vi.setConfig({ testTimeout: 3_300_000 }); // ho-08.635: the file took 811 s on a quiet machine, under coverage; a limit at least four times that

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const THEMES = ['craft', 'agency', 'attention', 'sovereignty', 'continuity', 'infrastructure', 'knowledge', 'relationship'];
const OPTS = townOptsFor(LANDED_TUNERS);
// The July catalog (tests/fixtures/catalog-2026-07.json): the terrain every pinned hash and review
// witness in this file was found on, kept so they go on proving what they were pinned for. The
// properties are proven again on the imported catalog (ho-08.55 Decision 4), added to the loops below.
const data = julyCatalog();
const imported = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const CATALOGS = /** @type {const} */ ([
  ['real', createIndexer(data)],
  ['modelled', createIndexer(modelled(data, { members: 4 }))],
  ['imported', createIndexer(imported)],
]);
const NEUTRAL = { themes: [], media: [], status: [] };
/**
 * Held at ho-08.55: on the imported catalog the capital leaves its unfiltered seat on one plate. Found
 * by this proof on 2026-12-13; not repaired here (Decision 4).
 */
const HELD_CAPITAL = [
  { catalog: 'imported', seed: 12345, theme: 'knowledge', why: 'the capital moves 6.00 px off its unfiltered seat, (554.00, 387.88) to (548.00, 387.95)' },
];
/** @param {string} theme */
const only = (theme) => ({ themes: [theme], media: [], status: [] });
/**
 * The filters a catalog's own theme chips offer. The July catalog and its model keep the raw July themes
 * the proof was written with. The imported catalog is classified: its ten current themes, and the two
 * retired ids a shared URL can still carry, go through the Gate's own alias translation (`parseState`
 * with the portfolio flag) — retired `relationship` becomes `human-ai-collaboration`, retired
 * `infrastructure` filters nothing — so every filter a visitor can reach is proven (ho-08.55 review F6).
 * @param {string} name @returns {{ label: string, state: import('../src/gate.js').FilterState }[]}
 */
const filtersFor = (name) => {
  if (name !== 'imported') return THEMES.map((t) => ({ label: t, state: only(t) }));
  const seen = new Map();
  for (const t of [...Object.keys(imported.theme_labels), 'relationship', 'infrastructure']) {
    const state = parseState(`?theme=${t}`, true);
    if (state.themes.length > 0) seen.set(JSON.stringify(state), { label: state.themes.join(), state });
  }
  return [...seen.values()];
};

/** @param {import('../src/cartographer.js').CartographyField} f */
const lakeOf = (f) => f.water.bodies.find((b) => b.kind === 'lake');

describe('Lake Coherence keeps its unfiltered shoreline under every filter (ho-08.7)', () => {
  for (const [name, indexer] of CATALOGS) {
    it(`${name}: on every seed the lake stands unfiltered, is named, and stands unchanged under each theme`, () => {
      for (const seed of SEEDS) {
        const base = computeField(indexer, NEUTRAL, seed, OPTS);
        const lake = lakeOf(base);
        expect(lake, `${name} seed ${seed}: no lake unfiltered`).toBeDefined();
        if (!lake) continue;
        expect(lakeNameLayout(lake, base.heightfield, LAKE_NAME, 1), `seed ${seed}`).not.toBeNull();
        for (const { label: theme, state } of filtersFor(name)) {
          const f = computeField(indexer, state, seed, OPTS);
          const held = lakeOf(f);
          const where = `${name} seed ${seed} under ${theme}`;
          expect(held, where).toBeDefined();
          if (!held) continue;
          expect(held.cells, where).toBe(lake.cells);
          expect(held.level, where).toBe(lake.level);
          expect(Array.from(held.mask), where).toEqual(Array.from(lake.mask));
          expect(held.outline, where).toEqual(lake.outline);
          expect(f.water.site, where).toEqual(base.water.site);
          // The ground under the water and the exact collar round it is the unfiltered ground.
          for (let k = 0; k < lake.mask.length; k++) {
            if (lake.mask[k]) expect(f.heightfield.field[k], where).toBe(base.heightfield.field[k]);
          }
          // Its name is set where the unfiltered map sets it.
          expect(lakeNameLayout(held, f.heightfield, LAKE_NAME, 1), where).toEqual(
            lakeNameLayout(lake, base.heightfield, LAKE_NAME, 1),
          );
          // No summit stands in it.
          const { cols, cell } = f.heightfield;
          for (const p of f.peaks) {
            expect(held.mask[Math.round(p.y / cell) * cols + Math.round(p.x / cell)], `${where}: ${p.id}`).toBe(0);
          }
        }
      }
    });

    // HELD at ho-08.55 (Decision 4): a property that fails on the imported catalog is recorded, not
    // repaired, and waits for the practitioner's ruling. The case is skipped, by name, with its assertion.
    for (const h of HELD_CAPITAL.filter((x) => x.catalog === name)) {
      it.skip(`HELD at ho-08.55 — ${name} seed ${h.seed} under ${h.theme}: ${h.why}`, () => {
        const base = computeField(indexer, NEUTRAL, h.seed, OPTS);
        const seat = computeTowns(indexer, NEUTRAL, base, OPTS).find((t) => t.id === CAPITAL)?.seat;
        const f = computeField(indexer, only(h.theme), h.seed, OPTS);
        expect(computeTowns(indexer, only(h.theme), f, OPTS).find((t) => t.id === CAPITAL)?.seat).toEqual(seat);
      });
    }

    it(`${name}: the capital keeps its seat on the shore under the themes that sank it before`, () => {
      for (const seed of SEEDS) {
        const base = computeField(indexer, NEUTRAL, seed, OPTS);
        const seat = computeTowns(indexer, NEUTRAL, base, OPTS).find((t) => t.id === CAPITAL)?.seat;
        expect(seat, `${name} seed ${seed}`).toBeDefined();
        for (const theme of ['craft', 'continuity', 'knowledge']) {
          if (HELD_CAPITAL.some((h) => h.catalog === name && h.seed === seed && h.theme === theme)) continue; // held below
          const f = computeField(indexer, only(theme), seed, OPTS);
          const held = computeTowns(indexer, only(theme), f, OPTS).find((t) => t.id === CAPITAL)?.seat;
          expect(held, `${name} seed ${seed} under ${theme}`).toEqual(seat);
        }
      }
    });
  }

  it('under a filter that sinks the lake\'s anchor, no building stands in the held lake or the sea, and the ranges keep their colours', () => {
    // Destructive Interference carries craft and relationship; agency sinks it.
    const state = only('agency');
    for (const [name, indexer] of CATALOGS) {
      expect(indexer.getWork(LAKE_ANCHOR)?.themes.includes('agency')).toBe(false);
      for (const seed of SEEDS) {
        const f = computeField(indexer, state, seed, OPTS);
        const { towns } = computeSettlements(indexer, state, f, OPTS);
        const hf = f.heightfield;
        const scale = OPTS.townBlockScale ?? 1;
        for (const t of towns) {
          t.blocks.forEach((b, k) => {
            const at = { ...b, x: t.seat.x + b.x, y: t.seat.y + b.y };
            for (const p of footprintPoints(at, scale, 1)) {
              const where = `${name} seed ${seed}: ${t.id} #${k}`;
              expect(nearStandingWater(f.water, hf, p.x, p.y), `${where} in standing water`).toBe(false);
              expect(standsAbove(hf, p.x, p.y, 0), `${where} in the sea`).toBe(true);
            }
          });
        }
        const base = computeField(indexer, NEUTRAL, seed, OPTS);
        expect(familyBeaconColors(f.ranges, 1), `${name} seed ${seed}`).toEqual(familyBeaconColors(base.ranges, 1));
      }
    }
  });

  // Joint review of ho-08.7–08.9, F1: with the tester's sink floor at 0, a filter that does not match the
  // lake's anchor sinks Destructive Interference out of the peaks altogether. The held lake stood, but the
  // capital measured its shore from the lake's site instead, and moved: 82.94 px on real seed 7 under
  // Agency, 22.54 px on the four-member model. It keeps the shore nearest the anchor's seat now.
  it('with a sink floor of 0, a filter that sinks the anchor away keeps the lake, the capital\'s seat and every building dry', () => {
    const floor0 = { ...OPTS, relevanceFloor: 0 };
    const state = only('agency');
    for (const [name, indexer] of CATALOGS) {
      for (const seed of SEEDS) {
        const where = `${name} seed ${seed}`;
        const base = computeField(indexer, NEUTRAL, seed, floor0);
        const f = computeField(indexer, state, seed, floor0);
        expect(f.peaks.some((p) => p.id === LAKE_ANCHOR), `${where}: the anchor still stands`).toBe(false);
        const lake = lakeOf(base);
        const held = lakeOf(f);
        expect(held, where).toBeDefined();
        expect(Array.from(held?.mask ?? []), where).toEqual(Array.from(lake?.mask ?? []));
        const capitalOf = (/** @type {typeof f} */ fl, /** @type {typeof state} */ st) =>
          computeTowns(indexer, st, fl, floor0).find((t) => t.id === CAPITAL)?.seat;
        expect(capitalOf(f, state), where).toEqual(capitalOf(base, NEUTRAL));
        const hf = f.heightfield;
        const scale = floor0.townBlockScale ?? 1;
        for (const t of computeSettlements(indexer, state, f, floor0).towns) {
          t.blocks.forEach((b, k) => {
            const at = { ...b, x: t.seat.x + b.x, y: t.seat.y + b.y };
            for (const p of footprintPoints(at, scale, 1)) {
              expect(nearStandingWater(f.water, hf, p.x, p.y), `${where}: ${t.id} #${k} in standing water`).toBe(false);
              expect(standsAbove(hf, p.x, p.y, 0), `${where}: ${t.id} #${k} in the sea`).toBe(true);
            }
          });
        }
      }
    }
  });

  it('F1 witnesses: real seed 7 and the four-member model at seed 7, under Agency at a sink floor of 0', () => {
    const floor0 = { ...OPTS, relevanceFloor: 0 };
    const expected = /** @type {const} */ ([
      ['real', { x: 586.7352414269765, y: 380.50190079733795 }],
      ['modelled', { x: 639.785293674117, y: 426.93157948777394 }],
    ]);
    for (const [name, seat] of expected) {
      const indexer = /** @type {(typeof CATALOGS)[number][1]} */ (CATALOGS.find(([n]) => n === name)?.[1]);
      const f = computeField(indexer, only('agency'), 7, floor0);
      expect(computeTowns(indexer, only('agency'), f, floor0).find((t) => t.id === CAPITAL)?.seat, name).toEqual(seat);
      expect(f.lakeAnchor, name).not.toBeNull();
    }
  });

  it('the filters keep their meaning: the works they do not match still sink, and the rivers re-run', () => {
    const [, indexer] = CATALOGS[0];
    const base = computeField(indexer, NEUTRAL, 7, OPTS);
    const f = computeField(indexer, only('craft'), 7, OPTS);
    const amp = (/** @type {typeof base} */ fl, /** @type {string} */ id) => fl.peaks.find((p) => p.id === id)?.amplitude ?? 0;
    const sunk = base.peaks.filter((p) => amp(f, p.id) < p.amplitude - 1e-9);
    expect(sunk.length).toBeGreaterThan(0);
    let differs = 0;
    for (let k = 0; k < base.heightfield.field.length; k++) if (f.heightfield.field[k] !== base.heightfield.field[k]) differs++;
    expect(differs).toBeGreaterThan(base.heightfield.field.length / 4);
  });

  it('with the hold at 0 the lake forms anew on the filtered ground, as before ho-08.7', () => {
    const [, indexer] = CATALOGS[0];
    const base = lakeOf(computeField(indexer, NEUTRAL, 7, OPTS));
    const loose = lakeOf(computeField(indexer, only('craft'), 7, { ...OPTS, lakeHold: 0 }));
    expect(base && loose).toBeTruthy();
    let differ = 0;
    for (let k = 0; k < (base?.mask.length ?? 0); k++) if (base?.mask[k] !== loose?.mask[k]) differ++;
    expect(differ).toBeGreaterThan(0);
  });

  it('with the water off there is no lake and no name, filtered or not', () => {
    const [, indexer] = CATALOGS[0];
    for (const state of [NEUTRAL, only('craft')]) {
      const f = computeField(indexer, state, 7, { ...OPTS, rivers: 0 });
      expect(f.water.bodies).toEqual([]);
    }
  });
});

describe('the imported catalog\'s theme chips (ho-08.55 review F6)', () => {
  it('are the ten current themes, the retired relationship id landing on human/AI collaboration', () => {
    expect(filtersFor('imported').map((f) => f.label).sort()).toEqual(
      ['agency', 'attention', 'care', 'continuity', 'craft', 'human-ai-collaboration', 'knowledge', 'learning', 'sovereignty', 'tending'],
    );
  });
});
