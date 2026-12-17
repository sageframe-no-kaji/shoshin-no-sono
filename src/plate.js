/**
 * The plate (ho-08.56) — the resting map, composed once for every page that
 * draws it. `composePlate` takes the Indexer, a filter state, a seed and the
 * dials, and returns the plate as SVG text with the field it was drawn from.
 * The tester (src/cartography-page.js) draws through it with its live dials;
 * the public page draws it at the landed ones.
 *
 * The layer functions are exported for the tester's emergence player, which
 * assembles its beats from the same layers in its own order. Every one takes
 * its dials as an argument: nothing here holds state.
 *
 * Two groups, stable ids: `#plate-terrain` holds everything that belongs to
 * the ground, `#plate-furniture` the face key, the wind rose and the
 * cartouche. Inside the ground, `#plate-floor` holds the corpus-floor marker,
 * `#plate-elevations` the iso numerals and `#plate-names` the lake's, ranges'
 * and places' names. The public page's zoom draws the whole ground larger,
 * its letters with it (ho-08.65). Each drawn work's marks — a peak's label and
 * beacon, its monastery, a town's buildings and label — carry
 * `data-work="<id>"`. What joins two works — a road, a trail, a bridge, a ridge
 * line — carries `data-ends="<id> <id>"`, and a range's name
 * `data-range="<id>"`. `#plate-veil` is empty: the chips fill it (ho-09).
 *
 * Pure: no DOM, no URL, no storage, no timers.
 */
import {
  computeField,
  computeSettlements,
  computeRoadEdges,
  computeTrailEdges,
  ARCHIPELAGO,
  LAKE_NAME,
} from './cartographer.js';
import { contourMapSvg } from './contour-map.js';
import { hachureMapSvg } from './hachure-map.js';
import { settlementSvg, settlementClearingSvg, townInkColor, monasteryInkColor } from './settlement-map.js';
import { revealedBlocks } from './settlements.js';
import { computeRoadRoutes, computeTrailRoutes, roadsSvgFromRoutes, roadDrawnPts, trailsSvg } from './feature-map.js';
import { findBridges, bridgesLayers, deckBare, drawnRivers, drawnWet, casingFor, casingMask } from './bridges.js';
import { waterSvg, coastlineOverlaySvg, lakesSvg } from './water-map.js';
import { riversSvg } from './river-map.js';
import {
  labelGlowFilter,
  townLabelSvg,
  placeNameLayer,
  setPlaceNames,
  elevationLabelsSvg,
  rangeNameLayer,
  archipelagoNameSvg,
  archipelagoNameBox,
  lakeNameLayout,
  lakeNameSvg,
  lakeNameBox,
  tagWork,
} from './label-map.js';
import { beaconSvg, corpusFloorSvg } from './beacon-map.js';
import { rangeCrestSvg, familyBeaconColors } from './range-map.js';
import { cartoucheSvg } from './cartouche-map.js';
import { faceKeySvg, KEY_RESERVE } from './key-map.js';
import { roseSvg } from './rose-map.js';
import { LANDED_TUNERS, fieldOptsFor, townOptsFor, furnitureReserves, keyRect, roseRect } from './landed.js';

/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./gate.js').FilterState} FilterState */
/** @typedef {import('./gate.js').TerrainLayers} TerrainLayers */
/** @typedef {import('./cartographer.js').CartographyField} CartographyField */
/** @typedef {import('./cartographer.js').CartographyTown} CartographyTown */
/** @typedef {import('./cartographer.js').CartographyMonastery} CartographyMonastery */
/** @typedef {import('./cartographer.js').CartographySummitException} CartographySummitException */
/** @typedef {import('./field.js').Heightfield} Heightfield */
/** @typedef {import('./field.js').PositionedPeak} PositionedPeak */
/**
 * The dials, by name — the keys of LANDED_TUNERS (src/landed.js).
 * @typedef {Record<string, number>} Dials
 */

/**
 * The terrain layers the plate is drawn with at the landed settings: iso and
 * hachure both on, the tester's boot state and the state the reference plates
 * were captured in (ho-08.56 Decision 4).
 * @type {Readonly<TerrainLayers>}
 */
export const LANDED_LAYERS = Object.freeze({ iso: true, hachure: true });

/** No settlements at all — the writing layer off. @type {ReturnType<typeof computeSettlements>} */
export const NO_SETTLEMENTS = Object.freeze({ towns: [], monasteries: [], exceptions: [] });

// ── Labels ──────────────────────────────────────────────────────────────────

/**
 * The label opts every label renderer reads (src/label-map.js): the label
 * dials and the hachure-layer flag.
 * @param {Dials} t @param {TerrainLayers} layers
 * @returns {import('./label-map.js').LabelOpts}
 */
export const labelOpts = (t, layers) => ({
  labelRed: t.labelRed,
  labelGlow: t.labelGlow,
  hachure: layers.hachure,
});

/** The opts for the place-name layer and town labels. @param {Dials} t @param {TerrainLayers} layers @returns {import('./label-map.js').PlaceNameOpts} */
export const nameLayerOpts = (t, layers) => ({
  ...labelOpts(t, layers),
  peakLabelScale: t.peakLabelScale,
  importanceScale: t.importanceScale,
  townLabelScale: t.townLabelScale,
  townLabelGap: t.townLabelGap,
});

/** The range-name opts. @param {Dials} t @param {TerrainLayers} layers */
const rangeNameOpts = (t, layers) => ({ ...labelOpts(t, layers), rangeNameScale: t.rangeNameScale, rangeNameInk: t.rangeNameInk });

// ── Ground ──────────────────────────────────────────────────────────────────

/**
 * The terrain for the active layers (ho-A-6.0): hachures first (under), then
 * the iso rings on top. When only hachures are on, the hachure renderer
 * emits its own cream paper; when only isos are on, the iso renderer does;
 * when both are on, the iso paper is transparent so the hachure ground shows
 * through. Neither on leaves bare paper.
 * @param {Heightfield} heightfield @param {Dials} t @param {TerrainLayers} layers @param {number} seed
 * @returns {string}
 */
export const terrainSvg = (heightfield, t, layers, seed) => {
  let svg = '';
  if (layers.hachure) {
    svg += hachureMapSvg(heightfield, {
      sampleStep: t.hachureSampleStep,
      slopeFloor: t.hachureSlopeFloor,
      slopeRef: t.hachureSlopeRef,
      lenBase: t.hachureLenBase,
      lenScale: t.hachureLenScale,
      wBase: t.hachureWBase,
      wScale: t.hachureWScale,
      posJitter: t.hachurePosJitter,
      angleJitter: t.hachureAngleJitter,
      importance: t.hachureImportance,
      shoreFade: t.hachureShoreFade,
      seed,
    });
  }
  if (layers.iso) {
    svg += contourMapSvg(heightfield, {
      interval: t.interval,
      weightRegular: t.weightRegular,
      weightIndex: t.weightIndex,
      // Coastal plain (ho-08): the first land contour starts a clearance above
      // the datum so the lowest ring doesn't double the coastline.
      base: t.isoShoreGap * heightfield.max,
      paper: layers.hachure ? 'transparent' : undefined,
    });
  }
  return svg;
};

/**
 * The rivers (ho-08.1). Drawn BEFORE the sea, so the sea's wash and the
 * coastline close over a river's mouth, and before the lakes, so a river
 * stops at a lake's shore. The opening (ho-08.9) passes a subset: the rivers
 * whose source has risen.
 * @param {CartographyField} field @param {Dials} t
 * @param {import('./hydrology.js').River[]} [rivers]
 * @returns {string}
 */
export const riversLayerSvg = (field, t, rivers = field.water.rivers) =>
  riversSvg(rivers, {
    ink: t.rivers,
    springWeight: t.riverSpring,
    mouthWeight: t.riverMouth,
    clear: t.riverClear,
    delta: t.riverDelta,
    sheet: { width: field.heightfield.width, height: field.heightfield.height },
  });

/**
 * The lakes and mountain lakes (ho-08.1), over the rivers. The opening passes
 * a subset: a mountain lake with its river, the lake and ponds on their fill.
 * @param {CartographyField} field @param {Dials} t
 * @param {import('./hydrology.js').WaterBody[]} [bodies]
 * @returns {string}
 */
export const lakesLayerSvg = (field, t, bodies = field.water.bodies) =>
  lakesSvg(field.heightfield, bodies, { weight: t.lakeWeight, rings: t.lakeRings, ink: t.rivers });

/**
 * The sea (session 11): the wash below the waterline, the coast and the
 * waves.
 * @param {Heightfield} hf @param {Dials} t @param {number} seed
 * @returns {string}
 */
export const seaLayerSvg = (hf, t, seed) =>
  waterSvg(hf, {
    coastWeight: t.coastWeight,
    waterlines: t.waterlineCount,
    opacity: t.waveOpacity,
    seed,
    waveWl: t.waveWl,
    waveAmp: t.waveAmp,
    waveBand: t.waveBand,
    waveComb: t.waveComb,
    waveCombLen: t.waveCombLen,
    waveWeight: t.waveWeight,
    waveInk: t.waveInk,
    waveWild: t.waveWild,
    seaTint: t.seaBlue,
  });

/**
 * Where Lake Coherence's name is set (ho-08.7): on the lake, whenever the
 * water is on and a lake stands. Null otherwise.
 * @param {CartographyField} field @param {Dials} t
 */
export const lakeNameAt = (field, t) => {
  if (t.rivers <= 0) return null;
  const lake = field.water.bodies.find((b) => b.kind === 'lake');
  return lake ? lakeNameLayout(lake, field.heightfield, LAKE_NAME, t.lakeName) : null;
};

/** Lake Coherence's name, set on its water. @param {CartographyField} field @param {Dials} t @returns {string} */
export const lakeNameLayerSvg = (field, t) => lakeNameSvg(lakeNameAt(field, t), LAKE_NAME, t.rivers);

/** The drawn ridge crests (session 10). `works` names each one's two mountains on it. @param {CartographyField} field @param {Dials} t @param {{ works?: boolean }} [opts] @returns {string} */
export const crestsSvg = (field, t, opts = {}) => rangeCrestSvg(field.crests, { weight: t.crestWeight, ticks: t.crestTicks, seed: field.seed, ...opts });

/**
 * Per-peak beacon colors — the range color channel (src/range-map.js), mixed
 * toward amber by the `rangeBeaconColor` dial.
 * @param {CartographyField} field @param {Dials} t
 * @returns {Record<string, string>}
 */
export const beaconColors = (field, t) => familyBeaconColors(field.ranges, t.rangeBeaconColor);

/**
 * The signal-fire beacons at the beacon dials. `works` tags each peak's
 * beacon with its work id; the beacons are drawn one peak at a time, which is
 * what `beaconSvg` does over the list.
 * @param {PositionedPeak[]} peaks @param {Dials} t
 * @param {{ pulse?: boolean, colors?: Record<string, string>, works?: boolean }} [opts]
 * @returns {string}
 */
export const beaconsSvg = (peaks, t, opts = {}) => {
  const bo = {
    beaconOpacity: t.beaconOpacity,
    beaconImportance: t.beaconImportance,
    ...(opts.pulse ? { pulse: true } : {}),
    ...(opts.colors ? { colors: opts.colors } : {}),
  };
  if (!opts.works) return beaconSvg(peaks, bo);
  return peaks.map((p) => tagWork(beaconSvg([p], bo), p.id)).join('');
};

// ── Roads, trails and bridges ───────────────────────────────────────────────

/**
 * Roads and trails for the field and its towns, and their bridges (ho-08.8).
 * The Cartographer assembles the edges; src/feature-map.js renders them. The
 * bridges are found on the routes as drawn over the water as drawn. Layers,
 * bottom to top: the bridges' paper decks, the trails — bare of rungs on a
 * deck — the roads, then the supports, deck edges and wings. Writing off
 * leaves no towns, so no roads or climbs; hiking trails keep their bridges.
 * `works` names on each the two works it joins (ho-09).
 * @param {Indexer} indexer @param {CartographyField} field @param {CartographyTown[]} towns @param {Dials} t
 * @param {{ works?: boolean }} [opts]
 * @returns {{ svg: string, bridges: import('./bridges.js').Bridge[] }}
 */
export const featuresSvg = (indexer, field, towns, t, opts = {}) => {
  const { works } = opts;
  const hf = field.heightfield;
  const floor = t.waveThreshold > 0 ? 0.02 * hf.max : undefined;
  const keepOuts = furnitureReserves(t);
  const roadRoutes = computeRoadRoutes(computeRoadEdges(indexer, towns), hf, { follow: t.roadFollow, floor, keepOuts });
  // Trails draw first and roads paint over them; the trail router keeps a
  // minimal separation from the road corridors.
  const trailEdges = computeTrailEdges(indexer, towns, field.peaks);
  const trailOpts = {
    follow: t.trailFollow,
    switchback: t.trailSwitchback,
    switchbackTight: t.trailSwitchTight,
    weight: t.trailWeight,
    tickHalf: t.trailTick,
    clear: t.trailClear,
    avoid: roadRoutes.map((r) => r.pts),
    floor,
    keepOuts,
  };
  const marks = { weight: t.bridgeWeight, offset: t.bridgeOffset, pierReach: t.pierReach, pierWidth: t.pierWidth, works };
  const casing = casingFor({ roadClear: t.roadClear, trailClear: t.trailClear, trailWeight: t.trailWeight });
  const bridges =
    t.bridges > 0
      ? findBridges(
          [
            ...roadRoutes.map((r) => ({ id: r.id, kind: /** @type {const} */ ('road'), pts: roadDrawnPts(r) })),
            ...computeTrailRoutes(trailEdges, hf, trailOpts).map((r) => ({ id: r.id, kind: /** @type {const} */ ('trail'), pts: r.pts })),
          ],
          {
            // The delta's painted side channels count as river (joint review, F4).
            rivers: drawnRivers(field.water.rivers, {
              ink: t.rivers,
              spring: t.riverSpring,
              mouth: t.riverMouth,
              delta: t.riverDelta,
              sheet: { width: hf.width, height: hf.height },
            }),
            wet: drawnWet(field.water, hf, { lakes: t.rivers > 0, sea: t.waveThreshold > 0 }),
          },
          { pierSpacing: t.pierSpacing, minSpan: t.minSpan, bank: t.bank, riverDeck: t.riverDeck, casing },
        )
      : [];
  const { under, over } = bridgesLayers(bridges, marks);
  const bare = bridges.length > 0 ? deckBare(bridges, marks) : undefined;
  // Over a deck the routes' casings give way to the deck, so the bridge — not
  // the road's paper — sets its width (Andrew's ruling, 2026-12-10).
  const mask = casingMask(bridges, { ...marks, id: 'bridge-casing', casing });
  const masked = (/** @type {string} */ svg) => (mask ? `<defs>${mask}</defs><g mask="url(#bridge-casing)">${svg}</g>` : svg);
  const svg =
    under +
    masked(trailsSvg(trailEdges, hf, { ...trailOpts, works, ...(bare ? { bare } : {}) }) + roadsSvgFromRoutes(roadRoutes, { clear: t.roadClear, works })) +
    over;
  return { svg, bridges };
};

// ── Settlements ─────────────────────────────────────────────────────────────

/**
 * One town at a build fraction (ho-07.6 Decision 1), for the opening's
 * writing phase. Houses appear in build order, cathedral last; the house
 * going up draws at the fractional opacity between houses. Non-matching
 * towns dim; the label appears once the town stands, unless `drawLabel` is
 * false.
 * @param {CartographyTown} town @param {number} fraction @param {Dials} t @param {TerrainLayers} layers
 * @param {boolean} [drawLabel]
 * @returns {string}
 */
export const oneTownSvg = (town, fraction, t, layers, drawLabel = true) => {
  const ordered = revealedBlocks(town.blocks, 1); // all blocks, build order (houses → cathedral)
  const n = ordered.length;
  const pos = Math.max(0, Math.min(1, fraction)) * n;
  const fullCount = Math.floor(pos);
  const fade = pos - fullCount; // the in-progress house's opacity
  const ink = townInkColor(t.townInk);
  const scale = t.townBlockScale;
  const visible = ordered.slice(0, fullCount);
  let inner = settlementClearingSvg(visible, t.townClear, undefined, scale) + settlementSvg(visible, { ink, scale, openShade: t.openShade });
  if (fullCount < n && fade > 0.001) {
    inner += `<g opacity="${fade.toFixed(2)}">${settlementSvg([ordered[fullCount]], { ink, scale, openShade: t.openShade })}</g>`;
  }
  const g = `<g transform="translate(${town.seat.x.toFixed(1)},${town.seat.y.toFixed(1)})">${inner}</g>`;
  if (!town.match) return `<g opacity="0.1">${g}</g>`;
  return drawLabel && fraction >= 0.999 ? g + townLabelSvg(town, nameLayerOpts(t, layers)) : g;
};

/**
 * Every town's buildings at full, no labels (the name layer sets them). Two
 * passes: every town's cream clearing first, then every town's buildings, so
 * no clearing paints over a neighbour's buildings (practitioner, 2026-12-04).
 * `works` tags each town's groups with its work id.
 * @param {CartographyTown[]} towns @param {Dials} t @param {{ works?: boolean }} [opts]
 * @returns {string}
 */
export const townsSvg = (towns, t, opts = {}) => {
  const scale = t.townBlockScale;
  const ink = townInkColor(t.townInk);
  /** @param {CartographyTown} town @param {string} inner */
  const at = (town, inner) => {
    const g = `<g transform="translate(${town.seat.x.toFixed(1)},${town.seat.y.toFixed(1)})">${inner}</g>`;
    const tagged = opts.works ? tagWork(g, town.id) : g;
    return town.match ? tagged : `<g opacity="0.1">${tagged}</g>`;
  };
  return (
    towns.map((town) => (town.match ? at(town, settlementClearingSvg(town.blocks, t.townClear, undefined, scale)) : '')).join('') +
    towns.map((town) => at(town, settlementSvg(revealedBlocks(town.blocks, 1), { ink, scale, openShade: t.openShade }))).join('')
  );
};

/**
 * The monasteries (ho-08.4): small towns on their mountains, in the towns'
 * ink tinted pink, receding with a filtered mountain. The cloister's wings
 * are drawn at their own size. `works` tags each with its mountain's work id.
 * @param {CartographyMonastery[]} monasteries @param {Dials} t @param {{ works?: boolean }} [opts]
 * @returns {string}
 */
export const monasteriesSvg = (monasteries, t, opts = {}) => {
  const ink = monasteryInkColor(t.townInk, t.monasteryPink);
  return monasteries
    .map((m) => {
      const g = `<g transform="translate(${m.seat.x.toFixed(1)},${m.seat.y.toFixed(1)})">${settlementSvg(m.blocks, { ink, scale: 1, sep: 0 })}</g>`;
      const tagged = opts.works ? tagWork(g, m.id) : g;
      return m.match ? tagged : `<g opacity="0.1">${tagged}</g>`;
    })
    .join('');
};

/**
 * The monasteries' cream clearings, drawn before every town's buildings so a
 * clearing never paints over a neighbour's building (review F1).
 * @param {CartographyMonastery[]} monasteries @param {Dials} t @param {{ works?: boolean }} [opts]
 * @returns {string}
 */
export const monasteryClearingsSvg = (monasteries, t, opts = {}) =>
  monasteries
    .filter((m) => m.match)
    .map((m) => {
      const g = `<g transform="translate(${m.seat.x.toFixed(1)},${m.seat.y.toFixed(1)})">${settlementClearingSvg(m.blocks, t.townClear, undefined, 1)}</g>`;
      return opts.works ? tagWork(g, m.id) : g;
    })
    .join('');

// ── Names ───────────────────────────────────────────────────────────────────

/**
 * The range names (session 10): each family with its placed members, plus
 * its children's members so a parent can span its territory. The archipelago
 * is named once, straight, in its own water (ho-08.3). `works` tags each name
 * with its range (ho-09).
 * @param {Indexer} indexer @param {CartographyField} field @param {Dials} t @param {TerrainLayers} layers
 * @param {{ works?: boolean }} [opts]
 * @returns {string}
 */
export const rangeNamesSvg = (indexer, field, t, layers, opts = {}) => {
  if (field.ranges.length === 0) return '';
  /** @type {Map<string, { x: number, y: number }>} */
  const pos = new Map(field.peaks.map((p) => [p.id, { x: p.x, y: p.y }]));
  /** @param {string[]} ids @returns {{ x: number, y: number }[]} */
  const ptsOf = (ids) => {
    /** @type {{ x: number, y: number }[]} */
    const pts = [];
    for (const id of ids) {
      const p = pos.get(id);
      if (p) pts.push(p);
    }
    return pts;
  };
  /** @type {Map<string, string[]>} */
  const childMembers = new Map();
  for (const r of field.ranges) {
    if (r.parent == null) continue;
    childMembers.set(r.parent, [...(childMembers.get(r.parent) ?? []), ...r.memberIds]);
  }
  const inputs = field.ranges
    .map((r) => ({
      id: r.id,
      name: r.name,
      parent: r.parent,
      pts: ptsOf(r.memberIds),
      childPts: ptsOf(childMembers.get(r.id) ?? []),
      // Work names, so an eponymous range defers to its summit's label.
      memberNames: r.memberIds.map((id) => indexer.getWork(id)?.name ?? ''),
    }))
    .filter((r) => r.pts.length > 0 || r.childPts.length > 0);
  const nameOpts = { ...rangeNameOpts(t, layers), works: opts.works };
  return (
    rangeNameLayer(field.archipelago ? inputs.filter((r) => r.id !== ARCHIPELAGO) : inputs, nameOpts) +
    archipelagoNameSvg(field.archipelago, { ...nameOpts, ...(opts.works ? { range: ARCHIPELAGO } : {}) })
  );
};

/**
 * What the place-name layer is set from, the same for one name as for all of
 * them, so a name that found no room can be tried again (ho-09).
 * @typedef {Object} PlaceNames
 * @property {import('./label-map.js').PeakLabelInput[]} peaks
 * @property {import('./label-map.js').TownLabelInput[]} towns
 * @property {import('./label-map.js').PlaceNameOpts} opts with the obstacles no name enters
 */

/**
 * The inputs of the collision-checked place-name layer (src/label-map.js): every peak's and
 * town's name, resolved through the Indexer. The furniture, the
 * archipelago's name and the lake's name are obstacles no place name enters.
 * `works` tags each label with its work id.
 * @param {Indexer} indexer @param {CartographyField} field @param {CartographyTown[]} towns
 * @param {Dials} t @param {TerrainLayers} layers @param {{ works?: boolean }} [opts]
 * @returns {PlaceNames}
 */
export const placeNameInputs = (indexer, field, towns, t, layers, opts = {}) => {
  /** @type {import('./label-map.js').PeakLabelInput[]} */
  const peakInputs = [];
  const islandIds = new Set((field.archipelago?.islands ?? []).map((i) => i.id));
  for (const p of field.peaks) {
    const w = indexer.getWork(p.id);
    if (!w) continue;
    peakInputs.push({
      x: p.x,
      y: p.y,
      name: w.name,
      native: w.native_script,
      importance: p.importance,
      // An island work's name is set small — the islands are small (ho-08.3).
      ...(islandIds.has(p.id) ? { scale: t.islandLabel } : {}),
      ...(opts.works ? { id: p.id } : {}),
    });
  }
  /** @type {import('./label-map.js').TownLabelInput[]} */
  const townInputs = towns.map((town) => ({
    seat: town.seat,
    extent: town.extent,
    name: town.name,
    capital: town.capital,
    match: town.match,
    importance: indexer.getWork(town.id)?.importance ?? 0,
    ...(opts.works ? { id: town.id } : {}),
  }));
  const obstacles = furnitureReserves(t).map((r) => ({ x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y + r.h }));
  const nameBox = archipelagoNameBox(field.archipelago, rangeNameOpts(t, layers));
  if (nameBox) obstacles.push(nameBox);
  const lakeBox = lakeNameBox(lakeNameAt(field, t));
  if (lakeBox) obstacles.push(lakeBox);
  return { peaks: peakInputs, towns: townInputs, opts: { ...nameLayerOpts(t, layers), obstacles } };
};

/**
 * The place-name layer itself.
 * @param {Indexer} indexer @param {CartographyField} field @param {CartographyTown[]} towns
 * @param {Dials} t @param {TerrainLayers} layers @param {{ works?: boolean }} [opts]
 * @returns {string}
 */
export const placeNamesSvg = (indexer, field, towns, t, layers, opts = {}) => {
  const names = placeNameInputs(indexer, field, towns, t, layers, opts);
  return placeNameLayer(names.peaks, names.towns, names.opts);
};

/**
 * The plate's name layer (`#plate-names`): Lake Coherence's name, the range
 * names under the work labels, and every place name on top, collision-checked.
 * @param {Indexer} indexer @param {CartographyField} field @param {CartographyTown[]} towns
 * @param {Dials} t @param {TerrainLayers} layers
 * @returns {string}
 */
export const namesLayerSvg = (indexer, field, towns, t, layers) =>
  lakeNameLayerSvg(field, t) +
  rangeNamesSvg(indexer, field, t, layers, { works: true }) + // read second, under the work labels
  placeNamesSvg(indexer, field, towns, t, layers, { works: true });

// ── Furniture ───────────────────────────────────────────────────────────────

/**
 * The face key (session 9), bottom-left: the group shifts so the module's
 * local reserve lands exactly on the key's box (src/landed.js).
 * @param {CartographyField} field @param {Dials} t @returns {string}
 */
export const keySvg = (field, t) => {
  const ks = t.keyScale;
  if (ks <= 0) return '';
  const r = keyRect(t);
  const x = r.x - KEY_RESERVE.x * ks;
  const y = r.y - KEY_RESERVE.y * ks;
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${ks})">${faceKeySvg({ seed: field.seed, border: t.keyBorder })}</g>`;
};

/**
 * The wind rose (session 13c), bottom-right, drawn at final size with no
 * transform so its ink keeps a screen-constant weight.
 * @param {CartographyField} field @param {Dials} t @returns {string}
 */
export const roseLayerSvg = (field, t) => {
  if (t.roseScale <= 0) return '';
  const r = roseRect(t);
  return roseSvg({ cx: r.x + r.w / 2, cy: r.y + r.h / 2, radius: r.w / 2, seed: field.seed, border: t.roseBorder });
};

/**
 * The cartouche (session 8), top-right: the title block signs last.
 * @param {CartographyField} field @param {Dials} t @returns {string}
 */
export const cartoucheLayerSvg = (field, t) => {
  const cs = t.cartoucheScale;
  if (cs <= 0) return '';
  const x = field.heightfield.width - 320 * cs - 16;
  return `<g transform="translate(${x.toFixed(1)},16) scale(${cs})">${cartoucheSvg({ seed: field.seed, border: t.cartoucheBorder, chopSize: t.cartoucheChop })}</g>`;
};

/** The furniture, in its order: key, rose, then the cartouche on top. @param {CartographyField} field @param {Dials} t @returns {string} */
export const furnitureSvg = (field, t) => keySvg(field, t) + roseLayerSvg(field, t) + cartoucheLayerSvg(field, t);

// ── The plate ───────────────────────────────────────────────────────────────

/**
 * @typedef {Object} PlateOpts
 * @property {Dials} [dials] the dials; default LANDED_TUNERS
 * @property {TerrainLayers} [layers] the terrain layers; default LANDED_LAYERS
 * @property {boolean} [writing] the writing layer — towns, their labels,
 *   roads and climbs; default true
 */

/**
 * What the chips act on (ho-09, src/recede.js): the drawn works by kind, and
 * the names as they were set. Plain data, so a kept map carries it too.
 * @typedef {Object} PlateMarks
 * @property {{ id: string, x: number, y: number, reach: number }[]} mountains the peaks and islands, each with how far its ground goes
 * @property {string[]} towns
 * @property {Record<string, string[]>} ranges each range's works on the map, its child ranges' among them
 * @property {Record<string, import('./label-map.js').Box>} placed the box of each work's name that found room
 * @property {PlaceNames} names
 */

/**
 * @param {Indexer} indexer @param {CartographyField} field @param {CartographyTown[]} towns
 * @param {Dials} t @param {TerrainLayers} layers
 * @returns {PlateMarks}
 */
const plateMarks = (indexer, field, towns, t, layers) => {
  const islands = new Map((field.archipelago?.islands ?? []).map((i) => [i.id, i.reach]));
  const names = placeNameInputs(indexer, field, towns, t, layers, { works: true });
  /** @type {Record<string, import('./label-map.js').Box>} */
  const placed = {};
  for (const { id, box } of setPlaceNames(names.peaks, names.towns, names.opts)) if (id) placed[id] = box;
  /** A range's works, and those of every range within it. @param {string} id @returns {string[]} */
  const within = (id) => field.ranges.flatMap((r) => (r.id === id ? r.memberIds : r.parent === id ? within(r.id) : []));
  return {
    mountains: field.peaks.map((p) => ({ id: p.id, x: p.x, y: p.y, reach: islands.get(p.id) ?? t.radiusBase + p.importance * t.radiusScale })),
    towns: towns.map((town) => town.id),
    ranges: Object.fromEntries(field.ranges.map((r) => [r.id, within(r.id)])),
    placed,
    names,
  };
};

/**
 * @typedef {Object} Plate
 * @property {string} svg the plate: `<g id="plate-terrain">…</g><g id="plate-furniture">…</g>`
 * @property {number} width the sheet's width, in sheet coordinates
 * @property {number} height the sheet's height
 * @property {CartographyField} field the field the plate was drawn from
 * @property {CartographyTown[]} towns
 * @property {CartographyMonastery[]} monasteries
 * @property {CartographySummitException[]} exceptions where the summit rule gave way (ho-08.45)
 * @property {import('./bridges.js').Bridge[]} bridges the bridges drawn
 * @property {PlateMarks} marks what a chip needs to act on the map (ho-09)
 * @property {(id: string) => { x: number, y: number } | null} workPosition a drawn
 *   work's point in sheet coordinates — a peak's or island's summit, a town's
 *   seat — or null for a work not drawn
 */

/**
 * Compose the resting plate: the field and the settlements through the
 * Cartographer, then every layer in order — terrain, rivers, sea, lakes, the
 * corpus floor, the iso elevations, roads and trails, the settlements, the
 * coast re-stroked, the crests, the beacons, the lake's, ranges' and places'
 * names — and the furniture apart, on top.
 * @param {Indexer} indexer @param {FilterState} state @param {number} seed
 * @param {PlateOpts} [opts]
 * @returns {Plate}
 */
export function composePlate(indexer, state, seed, opts = {}) {
  const t = opts.dials ?? LANDED_TUNERS;
  const layers = opts.layers ?? LANDED_LAYERS;
  const writing = opts.writing ?? true;
  const field = computeField(indexer, state, seed, fieldOptsFor(t));
  // Writing off → no towns anywhere downstream: no buildings, no town labels,
  // no roads, no town-to-peak climbs (hiking trails between peaks remain).
  const { towns, monasteries, exceptions } = writing ? computeSettlements(indexer, state, field, townOptsFor(t)) : NO_SETTLEMENTS;
  const hf = field.heightfield;
  // Built in draw order, one layer after the next, as the tester always drew it.
  let ground = layers.hachure ? labelGlowFilter(t.labelGlow) : '';
  ground += terrainSvg(hf, t, layers, seed);
  ground += '<g id="plate-veil"></g>'; // where the chips lay their veil (ho-09): over the land's ink, under all the water
  ground += riversLayerSvg(field, t); // rivers under the sea, so they stop at the coast
  ground += seaLayerSvg(hf, t, seed);
  ground += lakesLayerSvg(field, t); // lakes over the rivers, under the roads and towns
  ground += `<g id="plate-floor">${corpusFloorSvg({ floorMarkerOpacity: t.floorMarkerOpacity })}</g>`;
  // Iso elevation labels sit on iso lines — they read only with the iso layer.
  if (layers.iso) ground += `<g id="plate-elevations">${elevationLabelsSvg(hf, { elevationScale: t.elevationScale })}</g>`;
  const features = featuresSvg(indexer, field, towns, t, { works: true });
  ground += features.svg;
  ground += monasteryClearingsSvg(monasteries, t, { works: true }); // under every building
  ground += townsSvg(towns, t, { works: true });
  ground += monasteriesSvg(monasteries, t, { works: true });
  // The shore always reads: the coast ink re-stroked above the towns.
  ground += coastlineOverlaySvg(hf, { coastWeight: t.coastWeight });
  ground += crestsSvg(field, t, { works: true });
  ground += beaconsSvg(field.peaks, t, { pulse: true, colors: beaconColors(field, t), works: true });
  ground += `<g id="plate-names">${namesLayerSvg(indexer, field, towns, t, layers)}</g>`; // the lake's, ranges' and places' names, on top
  const svg = `<g id="plate-terrain">${ground}</g><g id="plate-furniture">${furnitureSvg(field, t)}</g>`;

  /** @type {Map<string, { x: number, y: number }>} */
  const points = new Map();
  for (const town of towns) points.set(town.id, { x: town.seat.x, y: town.seat.y });
  for (const p of field.peaks) points.set(p.id, { x: p.x, y: p.y });
  const workPosition = (/** @type {string} */ id) => {
    const at = points.get(id);
    return at ? { ...at } : null;
  };

  return { svg, width: hf.width, height: hf.height, field, towns, monasteries, exceptions, bridges: features.bridges, marks: plateMarks(indexer, field, towns, t, layers), workPosition };
}
