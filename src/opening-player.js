/**
 * The opening player (ho-08.56 Decision 3a) — the map's emergence, played
 * into whatever page draws the map: the tester and the front page both run
 * it. It walks the pure plan (src/emergence.js): the world rises beat by
 * beat, each beat's terrain cross-fading over the last while each newly risen
 * peak's name fades in on its own schedule; on the held beat the lake fills;
 * then the writing builds town by town, house by house, over the frozen
 * terrain; and the map comes to rest on the plate (src/plate.js). Under
 * reduced motion, or with nothing to play, it goes straight to the plate.
 *
 * Moved here from src/cartography-page.js without change to its beats, its
 * timings or its frames. The frames are built by the pure functions exported
 * below; `playOpening` is the thin stateful part. It writes only into the
 * element it is handed, and keeps time only by the clock it is handed — it
 * names no browser global, so a page passes its own and a test passes a
 * virtual one.
 */
import { computeField, computeSettlements, ARCHIPELAGO } from './cartographer.js';
import { buildEmergenceTimeline, emergencePlan, scaleFn } from './emergence.js';
import { risingWater, fillPlan, fillProgress } from './opening-water.js';
import { labelGlowFilter, peakLabel, peakNameScale, elevationLabelsSvg } from './label-map.js';
import { corpusFloorSvg } from './beacon-map.js';
import { fieldOptsFor, townOptsFor } from './landed.js';
import {
  composePlate,
  NO_SETTLEMENTS,
  labelOpts,
  terrainSvg,
  riversLayerSvg,
  lakesLayerSvg,
  seaLayerSvg,
  lakeNameLayerSvg,
  crestsSvg,
  beaconColors,
  beaconsSvg,
  featuresSvg,
  oneTownSvg,
  monasteriesSvg,
  monasteryClearingsSvg,
  rangeNamesSvg,
  furnitureSvg,
} from './plate.js';

/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./gate.js').FilterState} FilterState */
/** @typedef {import('./gate.js').TerrainLayers} TerrainLayers */
/** @typedef {import('./plate.js').Dials} Dials */
/** @typedef {import('./plate.js').Plate} Plate */
/** @typedef {import('./cartographer.js').CartographyField} CartographyField */
/** @typedef {import('./cartographer.js').CartographyTown} CartographyTown */
/** @typedef {import('./cartographer.js').CartographyMonastery} CartographyMonastery */
/** @typedef {import('./emergence.js').EmergenceStep} EmergenceStep */
/** @typedef {import('./emergence.js').EmergenceTimeline} EmergenceTimeline */
/** @typedef {import('./field.js').PositionedPeak} PositionedPeak */
/** @typedef {'rise' | 'fill' | 'writing' | 'rest'} OpeningPhase */

/** Gap between consecutive town builds in the writing phase (not a by-feel dial). */
export const TOWN_GAP_MS = 140;

// ── The frames (pure) ───────────────────────────────────────────────────────

/**
 * The pre-rise baseline: the floor present, nothing risen yet.
 * @param {EmergenceTimeline} timeline
 * @returns {EmergenceStep}
 */
export const floorStep = (timeline) => ({
  index: -1,
  kind: 'hold',
  date: null,
  ids: [],
  peakScale: new Set(timeline.floorIds),
  towns: new Set(),
});

/**
 * The plan split into what is played: the world's beats (rise and hold — the
 * rename pulse is retired, ho-07.6 Decision 2) and the writing's (arrive),
 * which are none with the writing off.
 * @param {EmergenceStep[]} plan @param {boolean} writing
 * @returns {{ worldSteps: EmergenceStep[], writeSteps: EmergenceStep[] }}
 */
export const openingSteps = (plan, writing) => ({
  worldSteps: plan.filter((s) => s.kind === 'rise' || s.kind === 'hold'),
  writeSteps: writing ? plan.filter((s) => s.kind === 'arrive') : [],
});

/**
 * The markup the opening starts from: the glow filter when the hachure layer
 * is on, and its three layers — the terrain, cross-faded per world beat; the
 * towns, built house by house; the names, appended once each so a name's
 * fade plays out across as many beats as it needs.
 * @param {Dials} t @param {TerrainLayers} layers
 * @returns {string}
 */
export const openingLayersSvg = (t, layers) =>
  (layers.hachure ? labelGlowFilter(t.labelGlow) : '') + '<g id="emgTerr"></g><g id="emgTowns"></g><g id="emgNames"></g>';

/**
 * The terrain for one world beat — the corpus floor, the terrain, the
 * finished map's water as far as it has risen, the crests and the steady
 * beacons. No names and no towns. Each river appears as its source rises,
 * drawn where it runs on the finished map; the lake, its outlet and the
 * ponds wait for the fill (ho-08.9).
 * @param {Indexer} indexer @param {FilterState} state @param {number} seed
 * @param {EmergenceStep} step @param {CartographyField} final
 * @param {Dials} t @param {TerrainLayers} layers
 * @param {(peaks: PositionedPeak[]) => string} [overlay] the caller's marks over each frame
 * @returns {{ svg: string, peaks: PositionedPeak[] }}
 */
export const stepFrameSvg = (indexer, state, seed, step, final, t, layers, overlay) => {
  const field = computeField(indexer, state, seed, { ...fieldOptsFor(t), emergenceScale: scaleFn(step) });
  let svg = corpusFloorSvg({ floorMarkerOpacity: t.floorMarkerOpacity });
  svg += terrainSvg(field.heightfield, t, layers, seed);
  const rising = risingWater(final.water, step.peakScale);
  svg += riversLayerSvg(final, t, rising.rivers) + lakesLayerSvg(final, t, rising.tarns);
  svg += crestsSvg(field, t); // a crest appears with the later of its two risers
  svg += beaconsSvg(field.peaks, t, { colors: beaconColors(field, t) }); // steady during the cross-fade
  if (overlay) svg += overlay(field.peaks);
  return { svg, peaks: field.peaks };
};

/**
 * One peak's name, to append to the names layer, with its own delayed fade.
 * An island work's name is set small here too (ho-08.3).
 * @param {Indexer} indexer @param {PositionedPeak} p @param {Dials} t @param {TerrainLayers} layers
 * @param {ReadonlySet<string>} islands the works that stand as islands
 * @returns {string}
 */
export const peakNameSvg = (indexer, p, t, layers, islands) => {
  const w = indexer.getWork(p.id);
  if (!w) return '';
  const scale =
    peakNameScale(p.importance, { peakLabelScale: t.peakLabelScale, importanceScale: t.importanceScale }) *
    (islands.has(p.id) ? t.islandLabel : 1);
  const label = peakLabel(p.x, p.y - 12, w.name, w.native_script, scale, labelOpts(t, layers));
  // ease-in-out for a smooth swell rather than a quick pop (ho-07.6).
  return `<g style="opacity:0;animation:emgIn ${t.nameFadeMs}ms ease-in-out ${t.nameDelayMs}ms forwards;">${label}</g>`;
};

/**
 * A new terrain frame cross-faded in over the last one, or set plain.
 * @param {string} prev @param {string} svg @param {boolean} animate @param {Dials} t
 * @returns {string}
 */
export const crossFadeSvg = (prev, svg, animate, t) =>
  animate ? `<g>${prev}</g><g style="animation:emgIn ${t.fadeMs}ms ease-out;">${svg}</g>` : svg;

/**
 * The fill beat's frame (ho-08.9): the finished world meets its sea, and the
 * lake, its outlet and the ponds each sit inside a clip circle, radius 0,
 * that the player grows from the water's deepest point.
 * @param {CartographyField} final @param {EmergenceStep} step @param {string} clipPrefix
 * @param {Dials} t @param {TerrainLayers} layers @param {number} seed
 * @param {(peaks: PositionedPeak[]) => string} [overlay]
 * @returns {{ svg: string, fills: ReturnType<typeof fillPlan>, clipIds: string[] }}
 */
export const fillFrameSvg = (final, step, clipPrefix, t, layers, seed, overlay) => {
  const fills = fillPlan(final.water, final.heightfield);
  const rising = risingWater(final.water, step.peakScale);
  const clipIds = fills.map((_, k) => `${clipPrefix}-${k}`);
  const clipped = (/** @type {number} */ k, /** @type {string} */ inner) => (inner ? `<g clip-path="url(#${clipIds[k]})">${inner}</g>` : '');
  const svg =
    `<defs>${fills.map((f, k) => `<clipPath id="${clipIds[k]}"><circle cx="${f.cx.toFixed(1)}" cy="${f.cy.toFixed(1)}" r="0"/></clipPath>`).join('')}</defs>` +
    terrainSvg(final.heightfield, t, layers, seed) +
    riversLayerSvg(final, t, rising.rivers) +
    fills.map((f, k) => clipped(k, f.outlet ? riversLayerSvg(final, t, [f.outlet]) : '')).join('') + // under the sea, as on the plate
    seaLayerSvg(final.heightfield, t, seed) +
    lakesLayerSvg(final, t, rising.tarns) +
    fills.map((f, k) => clipped(k, lakesLayerSvg(final, t, [f.body]))).join('') +
    corpusFloorSvg({ floorMarkerOpacity: t.floorMarkerOpacity }) +
    crestsSvg(final, t) +
    beaconsSvg(final.peaks, t, { colors: beaconColors(final, t) }) +
    (overlay ? overlay(final.peaks) : '');
  return { svg, fills, clipIds };
};

/**
 * Lake Coherence's name, fading in over the breath once the water stands.
 * Empty when there is no name to set.
 * @param {CartographyField} final @param {Dials} t
 * @returns {string}
 */
export const lakeNameFadeSvg = (final, t) => {
  const name = lakeNameLayerSvg(final, t);
  return name ? `<g style="opacity:0;animation:emgIn ${Math.max(1, t.holdMs)}ms ease-in-out forwards;">${name}</g>` : '';
};

/**
 * The frozen terrain of the writing phase: the whole world, computed once —
 * everything on the plate but the towns and the place names, with the
 * monasteries standing from the moment the world does (ho-08.4).
 * @param {Indexer} indexer @param {CartographyField} field @param {CartographyTown[]} towns
 * @param {CartographyMonastery[]} monasteries @param {Dials} t @param {TerrainLayers} layers @param {number} seed
 * @param {(peaks: PositionedPeak[]) => string} [overlay]
 * @returns {{ svg: string, bridges: import('./bridges.js').Bridge[] }}
 */
export const writingTerrainSvg = (indexer, field, towns, monasteries, t, layers, seed, overlay) => {
  let svg =
    terrainSvg(field.heightfield, t, layers, seed) +
    riversLayerSvg(field, t) +
    seaLayerSvg(field.heightfield, t, seed) +
    lakesLayerSvg(field, t) +
    corpusFloorSvg({ floorMarkerOpacity: t.floorMarkerOpacity }) +
    (layers.iso ? elevationLabelsSvg(field.heightfield, { elevationScale: t.elevationScale }) : '');
  const features = featuresSvg(indexer, field, towns, t);
  svg +=
    features.svg +
    monasteryClearingsSvg(monasteries, t) +
    monasteriesSvg(monasteries, t) +
    crestsSvg(field, t) +
    beaconsSvg(field.peaks, t, { pulse: true, colors: beaconColors(field, t) }) +
    lakeNameLayerSvg(field, t) +
    rangeNamesSvg(indexer, field, t, layers) +
    (overlay ? overlay(field.peaks) : '') +
    furnitureSvg(field, t);
  return { svg, bridges: features.bridges };
};

/**
 * How long a writing beat builds: its house count times the per-house dial,
 * so hamlets are quick and cities slower; never under 1 ms.
 * @param {string[]} ids @param {ReadonlyMap<string, CartographyTown>} byId @param {number} perHouseMs
 * @returns {number}
 */
export const buildMs = (ids, byId, perHouseMs) => {
  const houses = ids.reduce((n, id) => n + (byId.get(id)?.blocks.length ?? 0), 0);
  return Math.max(1, perHouseMs * Math.max(1, houses));
};

/**
 * The towns layer at one moment of a writing beat: the towns built so far,
 * whole, and the beat's towns at `fraction`.
 * @param {CartographyTown[]} built @param {string[]} buildingIds @param {ReadonlyMap<string, CartographyTown>} byId
 * @param {number} fraction @param {Dials} t @param {TerrainLayers} layers
 * @returns {string}
 */
export const townsFrameSvg = (built, buildingIds, byId, fraction, t, layers) => {
  let layer = built.map((town) => oneTownSvg(town, 1, t, layers)).join('');
  for (const id of buildingIds) {
    const town = byId.get(id);
    if (town) layer += oneTownSvg(town, fraction, t, layers);
  }
  return layer;
};

// ── The player ──────────────────────────────────────────────────────────────

/**
 * The clock the player keeps time by — the page's timers, or a test's.
 * @typedef {Object} OpeningClock
 * @property {() => number} now milliseconds
 * @property {(fn: () => void, ms: number) => unknown} later run `fn` after `ms`
 * @property {(handle: unknown) => void} clear cancel a `later`
 * @property {(fn: () => void) => unknown} frame run `fn` on the next frame
 */

/**
 * @typedef {Object} OpeningOpts
 * @property {Indexer} indexer
 * @property {FilterState} state
 * @property {number} seed
 * @property {Dials} dials
 * @property {TerrainLayers} layers
 * @property {boolean} writing the writing layer
 * @property {boolean} reducedMotion go straight to the resting plate
 * @property {OpeningClock} clock
 * @property {EmergenceTimeline} [timeline] built from the Indexer when absent
 * @property {number} [run] this play's number, which names its clip paths;
 *   counted here when absent
 * @property {(peaks: PositionedPeak[]) => string} [overlay] the caller's marks over each opening frame
 * @property {(phase: OpeningPhase) => void} [onPhase] where the opening stands
 * @property {(step: EmergenceStep) => void} [onBeat] each beat of the plan as it plays
 * @property {(frozen: { field: CartographyField, towns: CartographyTown[], monasteries: CartographyMonastery[], bridges: import('./bridges.js').Bridge[] }) => void} [onFrozen]
 *   the world frozen for the writing phase
 * @property {(plate: Plate) => void} [onRest] the opening done, the resting plate drawn
 */

/**
 * The surface the opening draws into: the map's `<svg>`.
 * @typedef {Pick<Element, 'innerHTML' | 'querySelector'>} OpeningSurface
 */

/** Plays counted here, for a caller that does not number its own. */
let runs = 0;

/**
 * Play the opening into `surface`, from the floor to the resting plate.
 * Returns a handle whose `cancel` stops it where it stands: no later beat,
 * frame or callback runs. The caller draws whatever comes next.
 * @param {OpeningSurface} surface @param {OpeningOpts} opts
 * @returns {{ cancel: () => void }}
 */
export function playOpening(surface, opts) {
  const { indexer, state, seed, dials: t, layers, writing, clock } = opts;
  const run = opts.run ?? ++runs;
  let live = true;
  /** @type {unknown} */
  let beatTimer = null;
  const handle = {
    cancel: () => {
      live = false;
      if (beatTimer !== null) clock.clear(beatTimer);
      beatTimer = null;
    },
  };
  /** @param {OpeningPhase} p */
  const phase = (p) => opts.onPhase?.(p);
  const rest = () => {
    const plate = composePlate(indexer, state, seed, { dials: t, layers, writing });
    surface.innerHTML = plate.svg;
    phase('rest');
    opts.onRest?.(plate);
  };

  const timeline = opts.timeline ?? buildEmergenceTimeline(indexer);
  const plan = emergencePlan(timeline);
  if (opts.reducedMotion || plan.length === 0) {
    rest();
    return handle;
  }
  surface.innerHTML = openingLayersSvg(t, layers);
  const terr = surface.querySelector('#emgTerr');
  const townsEl = surface.querySelector('#emgTowns');
  const namesEl = surface.querySelector('#emgNames');
  // A surface that drops the markup it was given: nothing to animate.
  if (!terr || !townsEl || !namesEl) {
    rest();
    return handle;
  }
  phase('rise');
  // The finished map, once (ho-08.9): its water is what the opening reveals —
  // never water routed on partly risen ground — and the writing phase reuses it.
  const final = computeField(indexer, state, seed, fieldOptsFor(t));
  const { worldSteps, writeSteps } = openingSteps(plan, writing);
  const islands = new Set(indexer.familyMembers(ARCHIPELAGO).map((w) => w.id));
  const placed = new Set();

  /** Append names for any not-yet-placed risen peaks; existing names are untouched. @param {PositionedPeak[]} peaks */
  const placeNames = (peaks) => {
    let add = '';
    for (const p of peaks) {
      if (placed.has(p.id)) continue;
      placed.add(p.id);
      add += peakNameSvg(indexer, p, t, layers, islands);
    }
    if (add) namesEl.insertAdjacentHTML('beforeend', add);
  };

  let prevTerr = '';
  /** @param {string} svg @param {boolean} animate */
  const showFrame = (svg, animate) => {
    terr.innerHTML = crossFadeSvg(prevTerr, svg, animate, t);
    prevTerr = svg;
  };
  /** @param {EmergenceStep} step @param {boolean} animate */
  const showTerrain = (step, animate) => {
    const { svg, peaks } = stepFrameSvg(indexer, state, seed, step, final, t, layers, opts.overlay);
    showFrame(svg, animate);
    placeNames(peaks);
  };

  /**
   * The fill beat: the water spreads over `fillMs` inside its growing clip
   * circles; when it stands, the lake's name fades in, then `done`.
   * @param {EmergenceStep} step @param {() => void} done
   */
  const fillLake = (step, done) => {
    phase('fill');
    const frame = fillFrameSvg(final, step, `emgFill${run}`, t, layers, seed, opts.overlay);
    showFrame(frame.svg, true);
    placeNames(final.peaks); // a last riser that carries the lake (no writing) still gets its name
    const circles = frame.clipIds.map((id) => terr.querySelector(`#${id} circle`));
    const duration = frame.fills.length > 0 ? t.fillMs : 0;
    const start = clock.now();
    const spread = () => {
      if (!live) return;
      const p = fillProgress(clock.now() - start, duration);
      frame.fills.forEach((f, k) => circles[k]?.setAttribute('r', (f.radius * p).toFixed(1)));
      if (p < 1) {
        clock.frame(spread);
        return;
      }
      const name = lakeNameFadeSvg(final, t);
      if (name) terr.insertAdjacentHTML('beforeend', name);
      done();
    };
    clock.frame(spread);
  };

  /** The writing phase: the world frozen once, the towns built beat by beat. */
  const playWriting = () => {
    phase('writing');
    const { towns, monasteries } = writing ? computeSettlements(indexer, state, final, townOptsFor(t)) : NO_SETTLEMENTS;
    const byId = new Map(towns.map((town) => [town.id, town]));
    const frozen = writingTerrainSvg(indexer, final, towns, monasteries, t, layers, seed, opts.overlay);
    terr.innerHTML = frozen.svg;
    opts.onFrozen?.({ field: final, towns, monasteries, bridges: frozen.bridges });

    /** @type {CartographyTown[]} */
    const built = [];
    let si = 0;
    const buildStep = () => {
      if (!live) return;
      if (si >= writeSteps.length) {
        beatTimer = clock.later(() => {
          if (live) rest();
        }, t.fadeMs);
        return;
      }
      opts.onBeat?.(writeSteps[si]);
      const ids = writeSteps[si].ids;
      const dur = buildMs(ids, byId, t.perHouseMs);
      const start = clock.now();
      const frame = () => {
        if (!live) return;
        const f = Math.min(1, (clock.now() - start) / dur);
        townsEl.innerHTML = townsFrameSvg(built, ids, byId, f, t, layers);
        if (f < 1) {
          clock.frame(frame);
        } else {
          for (const id of ids) {
            const town = byId.get(id);
            if (town) built.push(town);
          }
          si += 1;
          beatTimer = clock.later(buildStep, TOWN_GAP_MS);
        }
      };
      clock.frame(frame);
    };
    buildStep();
  };

  // Baseline: the floor terrain and the floor names, present from frame 0.
  showTerrain(floorStep(timeline), false);

  let i = 0;
  let filled = false;
  /** Advance past the current world beat after `dwell`: the next beat, or the writing. @param {number} dwell */
  const advance = (dwell) => {
    i += 1;
    if (i < worldSteps.length) {
      beatTimer = clock.later(worldTick, dwell);
    } else {
      // The world is up; after the breath, build the writing.
      beatTimer = clock.later(() => {
        if (live) playWriting();
      }, dwell);
    }
  };
  const worldTick = () => {
    if (!live) return;
    const step = worldSteps[i];
    opts.onBeat?.(step);
    // The first beat standing with the lake is the fill beat — the hold, or the
    // last riser when there is no writing. Water off: no fill.
    if (step.lake && !filled && t.rivers > 0) {
      filled = true;
      fillLake(step, () => advance(t.holdMs));
      return;
    }
    showTerrain(step, true);
    advance(step.kind === 'hold' ? t.holdMs : t.beatMs);
  };
  if (worldSteps.length === 0) playWriting();
  else worldTick();
  return handle;
}
