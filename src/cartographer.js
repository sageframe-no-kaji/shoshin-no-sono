/**
 * The Cartographer (ho-05 stages) — the pure render component that turns the
 * catalog into terrain. It queries the Indexer for works, decides cartographic
 * role, reads seed + filter state from the Garden Gate, and drives the field
 * math in src/field.js. It never parses raw catalog JSON and never touches the
 * URL — those are the Indexer's and the Gate's jobs (CLAUDE.md boundaries).
 *
 * ho-05 produces positions + heightfield, verified through the transient debug
 * heat map (src/heatmap.js). Contours (ho-06), towns (ho-07), relationship
 * features (ho-08), and interaction (ho-09) layer on top later.
 *
 * Recorded in ho-process/hos/ho-05-positions-and-heightfield.md.
 */

import { matchesFilter } from './filter.js';
import { computePositions, buildHeightfield, hashSeed, applySeaDatum } from './field.js';
import { layoutRanges, saddlePeaks, seatBeside } from './ranges.js';
import { archipelagoRegions, seatIslands, raiseIslands, regionSink, sinkReach, ARCHIPELAGO_DEFAULTS, ARCHIPELAGO_KEYS, ISLAND_FLOOR } from './archipelago.js';
import { computeWater, noWater, nudgeDry, isWet, isAbove, standsAbove, nearStandingWater, WATER_DEFAULTS, COAST_FRACTION } from './hydrology.js';
import { smoothRiver } from './river-map.js';
import { beaconRadii } from './beacon-map.js';
import {
  townSeat,
  seatDownhill,
  sizeBand,
  growSettlement,
  deform,
  blocksExtent,
  clusterSeats,
  partitionBoroughs,
  boroughSeatWhere,
  addOpenLandmarks,
  bodyRadius,
  spreadSeats,
  footprintPoints,
  footprintGap,
  blocksOverlap,
  sampleField,
  mountainTops,
  heightOnMountain,
  drawnGap,
  TOWN_DEFAULTS,
} from './settlements.js';

/** @typedef {import('./gate.js').FilterState} FilterState */
/** @typedef {import('./indexer.js').Work} Work */
/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./field.js').FieldOpts} FieldOpts */

/** Works entered by this door are commentary (towns, ho-07); everything else is a peak (ho-08.55: the door replaced the group). */
export const TOWN_DOOR = 'writing';

/**
 * The summit the lake is sited under (ho-08.1 Decision 1). Destructive
 * Interference is in the catalog today and remains the Interference range's
 * summit after the keisaku cutover, so the rule is the same before and after.
 * A cartographic convention, owned here — the Indexer knows nothing of it.
 */
export const LAKE_ANCHOR = 'destructive-interference';

/**
 * The capital city (session 11 ruling, built in ho-08.2): Constructive
 * Interference — the Substack, a writing, never a mountain — seated on the
 * lake shore under the Interference range and sized by what it publishes.
 * Like LAKE_ANCHOR, a cartographic convention owned here.
 */
export const CAPITAL = 'constructive-interference';

/**
 * The range that stands in the sea as an archipelago, one island per work
 * (ho-08.3): Endeavors — atmarcus.net and the ventures, kindred to the rest
 * of the body of work and coupled to none of it. By name: a later kindred
 * range stays on the main island unless the practitioner rules otherwise.
 * Like LAKE_ANCHOR, a cartographic convention owned here.
 */
export const ARCHIPELAGO = 'endeavors';

/** The archipelago's name on the recto. The verso keeps the range's catalog name. */
export const ARCHIPELAGO_NAME = 'the Endeavor Archipelago';

/** The lake's name (practitioner-ruled 2026-12-03): waves that agree are coherent, and the capital stands on its shore. */
export const LAKE_NAME = 'Lake Coherence';

/**
 * The mountains that carry a monastery (ho-08.4): a cloister on the summit
 * itself, round the mountain's beacon. Pink Teaming is a peak that is also a
 * place writing is published, so it needs no town at its foot — it has a
 * monastery on its top.
 * A monastery is not a work: it has no catalog entry, no name on the map and
 * no door of its own. Like LAKE_ANCHOR, a cartographic convention owned here;
 * a list, since there may come to be more (practitioner, 2026-12-07).
 * @type {readonly string[]}
 */
export const MONASTERIES = Object.freeze(['pink-teaming']);

/** A cloister wing's thickness as a fraction of the cloister's half-width; the rest is the court. */
export const CLOISTER_WING = 0.4;

/**
 * A monastery's mark (ho-08.4; practitioner, 2026-12-08: "it's a monastery",
 * at the very top, tight around the beacon): a cloister — four wings round a
 * square court — centred on the summit, so the mountain's fire burns in the
 * court. One compact mark, not a scatter of town buildings.
 * @param {number} half the cloister's half-width, px
 * @param {number} turn degrees it is turned by
 * @returns {import('./settlements.js').Block[]} settlement-local, centred on the origin
 */
export function cloister(half, turn) {
  const t = half * CLOISTER_WING;
  const off = half - t / 2;
  const a = (turn * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  /** @param {number} x @param {number} y @param {number} w @param {number} h */
  const wing = (x, y, w, h) => ({ x: x * c - y * sn, y: x * sn + y * c, w, h, a: turn });
  return [
    wing(0, -off, 2 * half, t),
    wing(0, off, 2 * half, t),
    wing(-off, 0, t, 2 * half - 2 * t),
    wing(off, 0, t, 2 * half - 2 * t),
  ];
}

/**
 * Default sink depth for works that don't match the active filter (Decision 2/8).
 * Landed at 0.45 in ho-06.5: with the low base radius, non-matching works need a
 * higher floor to recede to legible small hills rather than collapse to dots.
 */
const DEFAULT_RELEVANCE_FLOOR = 0.45;

/**
 * Cartographic role: a work is a peak unless it is commentary-about-works. The
 * rule is work-versus-commentary, operationalized via the work's `door` (the
 * Writing door; ho-08.55, formerly the writing group), not the `media` array —
 * so Pink Teaming (website+writing) stays a peak and The Same Lever (no
 * documents edge) stays a town (Decision 5). The door is read from the
 * catalog through the Indexer's record; the Indexer does not encode the role.
 * @param {Work} work
 * @returns {boolean}
 */
export function isPeak(work) {
  return work.door !== TOWN_DOOR;
}

/** The status buckets the map draws by door when Keisaku leaves `plot` unset (ho-08.55 Decision 3). */
const DRAWN_BUCKETS = Object.freeze({
  [TOWN_DOOR]: ['production-published'],
  other: ['production-published', 'in-development'],
});

/**
 * The completion rule (practitioner-ruled 12 December 2026; ho-08.55
 * Decision 3), written here and nowhere else: every map consumer — the field,
 * the towns, the emergence — asks this.
 * - Keisaku's placement decides first: `plot: true` is drawn, `plot: false`
 *   is not.
 * - With `plot` unset, an archived work is not drawn (the pre-history pieces
 *   stay catalog and verso citizens; practitioner-ruled at the range pass,
 *   2026-07-17).
 * - Otherwise a Writing-door work is drawn when it is production / published,
 *   and a work behind any other door when it is production / published or in
 *   development. A seed is not drawn, nor a work with no bucket.
 * A work that is not drawn stays in the catalog, the Indexer and the grid,
 * with its relationships.
 * @param {Work} work
 * @returns {boolean}
 */
export const sampled = (work) => {
  if (typeof work.plot === 'boolean') return work.plot;
  if (work.status === 'archived' || work.status_bucket == null) return false;
  return DRAWN_BUCKETS[work.door === TOWN_DOOR ? TOWN_DOOR : 'other'].includes(work.status_bucket);
};

/** Statuses of a work not yet published (the validator's list). */
const UNPUBLISHED = new Set(['in-development', 'scaffolded', 'near-publication']);

/**
 * Whether a writing is published: a publication date, and a published status
 * of its own or its producer's (`source_status: published`, as the validator
 * reads it). What a venue counts as its publications (ho-08.2): its size, its
 * residents, its collected essays drawn open and the capital's raised
 * landmarks. Independent of whether the work is drawn (ho-08.55 review F9).
 * @param {Work} work
 * @returns {boolean}
 */
export const isPublished = (work) =>
  (!UNPUBLISHED.has(work.status) || work.source_status === 'published') && work.publication_date != null;

/** Peak works the recto samples (the completion rule's). @param {Indexer} indexer @returns {Work[]} */
export function peakWorks(indexer) {
  return indexer.works().filter((w) => isPeak(w) && sampled(w));
}

/** Works that render as towns — the Writing door's, as far as the completion rule draws them. @param {Indexer} indexer @returns {Work[]} */
export function townWorks(indexer) {
  return indexer.works().filter((w) => !isPeak(w) && sampled(w));
}

/**
 * filter_relevance: 1 for a work matching the active filter, the floor for a
 * non-matching one. One terrain, non-matches sink (Decision 2).
 * @param {Work} work
 * @param {FilterState} state
 * @param {number} floor
 * @returns {number}
 */
export function relevance(work, state, floor) {
  return matchesFilter(work, state) ? 1 : floor;
}

/**
 * @typedef {FieldOpts & import('./ranges.js').RangeLayoutOpts & import('./ranges.js').SaddleOpts & import('./hydrology.js').WaterOpts & import('./archipelago.js').ArchipelagoOpts & {
 *   relevanceFloor?: number,
 *   emergenceScale?: (id: string) => number,
 *   seaFraction?: number,
 *   coastRuggedness?: number,
 *   reserves?: { x: number, y: number, w: number, h: number }[],
 *   lakeHold?: number
 * }} CartographyOpts
 * `lakeHold` (ho-08.7): above 0, a filtered field holds the unfiltered map's
 * lake exactly — its shoreline, its level and the ground round it; 0 (the
 * default) takes only its site, as before, and forms the lake on the filtered
 * ground.
 * `reserves` (ho-08): the furniture footprints in field coordinates — the
 * cartouche, then the face key (furniture is plural now, so the singular
 * `cartoucheReserve` became a list). The terrain generates FREELY beneath
 * them — each piece's cream reserve paints over whatever is there — but the
 * map's CONTENT keeps out: peaks never seat in one, town seats nudge clear,
 * routes route around, labels treat them as collision obstacles. (An earlier
 * same-day approach denied the field elevation under the footprint; the
 * practitioner superseded it — furniture claims no terrain, only content.)
 * `seaFraction` (ho-08's datum): sea level as a fraction of the raw field max.
 * The datum is applied to the heightfield itself — subtract and clamp at zero
 * (src/field.js applySeaDatum) — so the shore is exactly 0, the sea is flat,
 * and every downstream consumer sees a world where negative ground simply
 * does not exist.
 * `emergenceScale` (ho-07.2) is an additive, optional per-peak amplitude factor
 * the emergence player passes to grow the terrain as peaks rise: it folds into a
 * peak's amplitude alongside importance and filter relevance. A peak that scales
 * to 0 is dropped from the heightfield entirely (truly absent, not merely flat),
 * and from the returned peaks (so labels appear only as a peak rises). The
 * default — `() => 1` — leaves every existing caller's field unchanged.
 */

/**
 * Assemble the range layout units from the Indexer's family API (session 10).
 * Top-level families become units; child families nest one level inside. Only
 * peak-role works participate (a town in a family would still seat as a town);
 * a family with no peak members and no children contributes nothing.
 * @param {Indexer} indexer
 * @returns {import('./ranges.js').RangeUnit[]}
 */
export function rangeUnits(indexer) {
  /** @param {import('./indexer.js').Family} f @returns {import('./ranges.js').RangeUnit} */
  const toUnit = (f) => ({
    id: f.id,
    closeness: f.closeness,
    summitId: f.peak_id,
    members: indexer
      .familyMembers(f.id)
      .filter((w) => isPeak(w) && sampled(w))
      .map((w) => ({
        id: w.id,
        importance: w.importance,
        role: w.peak === 'sub-peak' ? /** @type {'sub-peak'} */ ('sub-peak') : /** @type {'peak'} */ ('peak'),
        anchorId: w.peak_of ?? f.peak_id ?? null,
      })),
    children: indexer
      .familyChildren(f.id)
      .map(toUnit)
      .filter((u) => u.members.length > 0 || u.children.length > 0),
  });
  return indexer
    .families()
    .filter((f) => f.parent == null)
    .map(toUnit)
    .filter((u) => u.members.length > 0 || u.children.length > 0);
}

/**
 * @typedef {Object} CartographyRange One family as the render layers consume it
 * — name/color for the label + beacon layers, member ids to resolve positions
 * against the placed peaks. Flat list: child ranges appear alongside top-level
 * ones, carrying `parent`.
 * @property {string} id
 * @property {string} name
 * @property {'bonded' | 'shared-code' | 'suite' | 'kindred'} closeness
 * @property {string | null} parent
 * @property {string | null} color
 * @property {string[]} memberIds peak-role members (session 10 draws these together)
 */

/**
 * The flat range metadata for the render layers — every family with peak
 * members, catalog order, children alongside parents.
 * @param {Indexer} indexer
 * @returns {CartographyRange[]}
 */
export function rangeMeta(indexer) {
  return indexer
    .families()
    .map((f) => ({
      id: f.id,
      name: f.name,
      closeness: f.closeness,
      parent: f.parent,
      color: f.color,
      memberIds: indexer
        .familyMembers(f.id)
        .filter((w) => isPeak(w) && sampled(w))
        .map((w) => w.id),
    }))
    .filter((r) => r.memberIds.length > 0 || indexer.familyChildren(r.id).length > 0);
}

/**
 * @typedef {Object} CartographyCrest A drawn ridge segment between two
 * standing family members — the spine connector resolved to positions, for
 * src/range-map.js to render in the closeness ladder's line grammar.
 * @property {string} aId
 * @property {string} bId
 * @property {import('./ranges.js').RangeConnector['grade']} grade
 * @property {number} ax
 * @property {number} ay
 * @property {number} bx
 * @property {number} by
 */

/**
 * @typedef {Object} CartographyField
 * @property {import('./field.js').PositionedPeak[]} peaks positioned, amplitude-weighted
 * @property {import('./field.js').Heightfield} heightfield
 * @property {number} seed the layout seed used
 * @property {CartographyRange[]} ranges the family metadata (empty pre-v5 catalogs)
 * @property {CartographyCrest[]} crests spine segments between standing members
 * @property {import('./hydrology.js').Water} water the lake, mountain lakes and rivers (ho-08.1; empty when the rivers dial is 0)
 * @property {CartographyArchipelago | null} archipelago the islands' region and seats (ho-08.3); null when the
 *   catalog has no ARCHIPELAGO works, or there is no sea for them to stand in
 * @property {CartographyPair[]} pairs every `paired_with` and `companion_to` edge between main-land peaks, and how it
 *   was seated (ho-08.4)
 * @property {{ x: number, y: number } | null} [lakeAnchor] where LAKE_ANCHOR's summit is seated (ho-08.7). A seat
 *   is a property of the seed, so this is known even when a filter has sunk the summit out of `peaks`: the capital
 *   keeps the shore nearest it. Null when the catalog has no such peak.
 */

/**
 * @typedef {Object} CartographyArchipelago
 * @property {string} name the name drawn among the islands
 * @property {{ x: number, y: number, w: number, h: number }} region the stretch of sea the main land gives up
 * @property {import('./archipelago.js').Island[]} islands every work's island as seated — filter-independent
 * @property {number} shrink below 1 when the islands were shrunk to fit the region
 * @property {boolean} overflow the islands are more than the strip holds, even at their least size and in rows
 */

/**
 * Build the cartography field for a given filter state and seed. Pure and
 * deterministic: positions come from the seed alone (filter-independent), then
 * each peak's amplitude is importance × filter_relevance, then the heightfield
 * is sampled. Same (works, state, seed) → same field.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @param {number} seed
 * @param {CartographyOpts} [opts]
 * @returns {CartographyField}
 */
export function computeField(indexer, state, seed, opts = {}) {
  const floor = opts.relevanceFloor ?? DEFAULT_RELEVANCE_FLOOR;
  const emergenceScale = opts.emergenceScale ?? (() => 1);
  const allWorks = peakWorks(indexer);
  const seaFraction = opts.seaFraction ?? 0;

  // The archipelago (ho-08.3): the works of the ARCHIPELAGO range leave the
  // main scatter and stand in a region of sea the seed chooses. With no such
  // works, or no sea, there is no region and everything below is what it was.
  const islandIds = new Set(indexer.familyMembers(ARCHIPELAGO).map((w) => w.id));
  const islanders = allWorks.filter((w) => islandIds.has(w.id));
  const regions = islanders.length > 0 && seaFraction > 0 ? archipelagoRegions(seed, opts.reserves ?? [], opts) : [];
  const offshore = regions.length > 0;
  const works = offshore ? allWorks.filter((w) => !islandIds.has(w.id)) : allWorks;
  const units = rangeUnits(indexer).filter((u) => !(offshore && u.id === ARCHIPELAGO));
  const feather = sinkReach();
  /** @type {{ x: number, y: number, w: number, h: number } | null} */
  let region = offshore ? regions[0] : null;

  // Positions come from the full peak set so a peak rises in place — its seat is
  // fixed from frame 0 and does not shift as the others emerge (positions are
  // seed-only, filter- and emergence-independent). With families in the catalog
  // (session 10) the placement is range-aware — members lay out adjacent along
  // their spine and the clusters scatter with the singles; a pre-v5 catalog
  // takes the plain ho-05 scatter unchanged. Either way no summit seats in the
  // archipelago's region or within the sinking's reach of it, where the land is
  // rolled down to the sea.
  /** @type {import('./field.js').PositionedPeak[]} */
  let positioned;
  /** @type {import('./ranges.js').RangeConnector[]} */
  let connectors = [];
  /** Every work that stands in a range. @type {Set<string>} */
  const memberIds = new Set();
  // The peaks that belong side by side (ho-08.4): after the scatter, and moving
  // nothing else, the lesser of a rangeless `paired_with` pair, or of two
  // rangeless peaks that are companions, is set down beside its partner. No
  // mark and no injected saddle: two near summits hold a col between them on
  // their own. Like every seat, a property of the seed.
  const importanceOf = new Map(works.map((w) => [w.id, w.importance]));
  const stripPad = feather + KEEP_OUT_STANDOFF;
  /** @param {Map<string, { x: number, y: number }>} pos @param {{ x: number, y: number, w: number, h: number } | null} strip */
  const seated = (pos, strip) => seatPairs(indexer, pos, importanceOf, memberIds, strip, stripPad, opts);
  /** @type {CartographyPair[]} */
  let pairs;
  if (units.length === 0) {
    positioned = computePositions(
      works.map((w) => ({ id: w.id, importance: w.importance, amplitude: w.importance })),
      seed,
      region
        ? {
            ...opts,
            reserves: [
              ...(opts.reserves ?? []),
              { x: region.x - feather, y: region.y - feather, w: region.w + 2 * feather, h: region.h + 2 * feather },
            ],
          }
        : opts,
    );
    const pos = new Map(positioned.map((p) => [p.id, { x: p.x, y: p.y }]));
    pairs = seated(pos, region);
    positioned = positioned.map((p) => ({ ...p, .../** @type {{ x: number, y: number }} */ (pos.get(p.id)) }));
  } else {
    /** @param {import('./ranges.js').RangeUnit} u */
    const collect = (u) => {
      for (const m of u.members) memberIds.add(m.id);
      u.children.forEach(collect);
    };
    units.forEach(collect);
    const singles = works
      .filter((w) => !memberIds.has(w.id))
      .map((w) => ({ id: w.id, importance: w.importance }));
    // Where the chain stands. First choice: where the main land already
    // leaves room — the scatter is run as if there were no archipelago, and
    // of the candidate strips none of its summits comes near, the emptiest
    // is taken; the main land is then exactly what it would have been, and
    // the islands fill water that stood empty (practitioner, 2026-12-05: a
    // plate with the chain squeezed in at the bottom and the upper left
    // bare). Only when no candidate is clear is room made: the first of the
    // seed's candidates the scatter can keep every summit out of (a big
    // range cannot be seated around a strip just anywhere — on seed 5150
    // Kekkai once had no legal seat and Voice DNA was drowned). Should none
    // allow even that, the emptiest strip stands and the main land keeps its
    // natural layout (chooseStrip).
    const natural = layoutRanges(units, singles, seed, opts);
    let layout = natural;
    if (offshore) {
      const chosen = chooseStrip(regions, natural, stripPad, (r) =>
        layoutRanges(units, singles, seed, { ...opts, keepOut: [r], keepOutPad: stripPad }),
      );
      region = chosen.region;
      layout = chosen.layout;
    }
    // The strip is chosen first, on the scatter alone, and the seating then
    // keeps out of it: so the gap dial moves the seated peaks and nothing
    // else — not the islands, not the main land (the ho-08.3 first look: a
    // dial that re-arranged the whole map).
    pairs = seated(layout.pos, region);
    connectors = layout.connectors;
    positioned = works.map((w) => {
      // Every peak work is a range member or a single; the fallback is defensive.
      const p = layout.pos.get(w.id) ?? /* v8 ignore next */ { x: 0, y: 0 };
      return { id: w.id, importance: w.importance, amplitude: w.importance, x: p.x, y: p.y };
    });
  }

  const weighted = positioned.map((p, i) => ({
    ...p,
    amplitude: works[i].importance * relevance(works[i], state, floor) * emergenceScale(works[i].id),
  }));
  // A zero-amplitude (not-yet-risen) peak contributes nothing, so drop it before
  // the heightfield and from the returned peaks — absent, not flat. Under the
  // default scale every real peak has amplitude > 0 (importance ≥ 1, floor > 0),
  // so this is a no-op for existing callers.
  const active = weighted.filter((p) => p.amplitude > 0);
  // The session-10 binding: a low wide saddle bump between each connected pair,
  // heightfield-only — the shared contours pinch at the col and the ridge is
  // emergent, never drawn. Saddles ride the endpoints' weighted amplitudes, so
  // a filtered pair's col sinks with it and a mid-emergence pair has no col
  // until both members stand.
  const standing = new Map(active.map((p) => [p.id, p]));
  const saddles = saddlePeaks(connectors, standing, opts);
  // The drawn crest (the practitioner's post-session-10 ruling): the same
  // connectors the saddles bind along, resolved to positions for the render
  // layer. Like the saddles, a crest exists only while both members stand —
  // it sinks with a filtered pair and grows in with the later riser.
  /** @type {CartographyCrest[]} */
  const crests = [];
  for (const c of connectors) {
    const a = standing.get(c.a);
    const b = standing.get(c.b);
    if (!a || !b) continue;
    crests.push({ aId: c.a, bId: c.b, grade: c.grade, ax: a.x, ay: a.y, bx: b.x, by: b.y });
  }

  // The islands. They are seated against a sea level that does not move with
  // the filter or the emergence — the datum fraction of the tallest main-land
  // work as catalogued — so an island's seat, its disc and its own shoreline
  // are properties of the seed. An island's height is its importance × the
  // island-height dial (a 9 in the archipelago is not a 9 on the main land),
  // sunk by the filter like any peak but never below ISLAND_FLOOR sea levels:
  // an island stays an island under a filter.
  const islandHeight = opts.islandHeight ?? ARCHIPELAGO_DEFAULTS.islandHeight;
  const tallestMain = works.reduce((m, w) => Math.max(m, w.importance), 0);
  const tallest = tallestMain > 0 ? tallestMain : islanders.reduce((m, w) => Math.max(m, w.importance * islandHeight), 0);
  const islandSea = seaFraction * tallest;
  const seating = region
    ? seatIslands(islanders.map((w) => ({ id: w.id, importance: w.importance })), region, seed, islandSea, opts)
    : null;
  const islandsNow = (seating?.islands ?? []).map((isl, i) => ({
    ...isl,
    amplitude:
      Math.max(isl.importance * islandHeight * relevance(islanders[i], state, floor), ISLAND_FLOOR * islandSea) *
      emergenceScale(isl.id),
  }));

  // The datum references the tallest SINGLE summit, not the summed field —
  // range clustering stacks the field max and would otherwise raise the sea
  // over every low-lying single (the drowned-works regression at the range
  // pass). The islands take no part in it: a work joining the archipelago
  // moves no shoreline on the main land.
  const refMax = active.reduce((m, p) => Math.max(m, p.amplitude), 0);
  const raw = rawHeightfield([...active, ...saddles], seed, opts);
  // The main land yields the islands their water: its raw ground is sunk to
  // the sea floor around the chain and out to the plate's edge, before the
  // datum is taken, so the shore facing the islands follows them. Done here,
  // on the Cartographer's own copy of the ground, and not inside the field
  // module: the practitioner's browser ran a cached field.js that knew
  // nothing of the sinking, and the main land stood straight through the
  // islands (2026-12-05).
  if (region && seating) {
    const sink = regionSink(region, seating.islands, seed, opts);
    const { cols, rows, cell } = raw;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) raw.field[j * cols + i] *= sink(i * cell, j * cell);
    }
  }
  const heightfield = applySeaDatum(raw, seaFraction, { ruggedness: opts.coastRuggedness ?? 0, seed, refMax });
  if (region) raiseIslands(heightfield, islandsNow, seed, islandSea, opts);

  // The returned peaks, in catalog order: the main land's and the islands'
  // that stand. An island's amplitude is the height it stands at.
  /** @type {Map<string, import('./field.js').PositionedPeak>} */
  const byId = new Map(active.map((p) => [p.id, p]));
  for (const isl of islandsNow) {
    if (isl.amplitude > 0) {
      byId.set(isl.id, { id: isl.id, importance: isl.importance, amplitude: isl.amplitude, x: isl.x, y: isl.y });
    }
  }
  /** @type {import('./field.js').PositionedPeak[]} */
  const peaks = [];
  for (const w of allWorks) {
    const p = byId.get(w.id);
    if (p) peaks.push(p);
  }

  const water = fieldWater(indexer, state, seed, opts, allWorks, peaks, heightfield, refMax);
  /** @type {CartographyArchipelago | null} */
  const archipelago =
    region && seating
      ? { name: ARCHIPELAGO_NAME, region, islands: seating.islands, shrink: seating.shrink, overflow: seating.overflow }
      : null;
  const anchorSeat = positioned.find((p) => p.id === LAKE_ANCHOR);
  const lakeAnchor = anchorSeat ? { x: anchorSeat.x, y: anchorSeat.y } : null;
  return { peaks, heightfield, seed, ranges: rangeMeta(indexer), crests, water, archipelago, pairs, lakeAnchor };
}

/**
 * @typedef {Object} CartographyPair One `paired_with` or `companion_to` edge between two peaks, and what the
 *   layout did about it.
 * @property {'paired_with' | 'companion_to'} type
 * @property {string} senior the partner that keeps its seat (the higher importance; a tie goes to the earlier id)
 * @property {string} junior the partner that is moved
 * @property {'range' | 'seated' | 'mixed' | 'no-room' | 'off'} how `range` — both stand in a range, which seats them;
 *   `seated` — both rangeless, the junior set beside the senior; `mixed` — one in a range and one outside, left as the
 *   scatter put them; `no-room` — rangeless, and no legal seat beside the senior, or the junior already stands
 *   beside a greater partner; `off` — the `pairGap` dial is zero
 */

/**
 * Seat the peaks that belong side by side (ho-08.4), in place. Two edges say
 * so: `paired_with` (twins) and `companion_to` where both ends are peaks (for
 * example, Audiobook-QC and M4Bookmaker). For each such edge whose two ends both stand outside every
 * range, the junior is moved to the clearest seat beside the senior
 * (src/ranges.js `seatBeside`). Every other peak keeps the seat the scatter
 * gave it. The Indexer answers the edges, twins first, each list in id order,
 * and they are taken in that order. A peak is moved once at most, beside the
 * greatest of its partners, and always before anything is seated beside it.
 * @param {Indexer} indexer
 * @param {Map<string, { x: number, y: number }>} pos the main land's peaks, by id — a junior's seat is replaced
 * @param {Map<string, number>} importanceOf each main-land peak's importance
 * @param {Set<string>} memberIds the works that stand in a range
 * @param {{ x: number, y: number, w: number, h: number } | null} strip the archipelago's strip, if there is one: no
 *   junior is seated in its water
 * @param {number} pad how far a summit keeps from the strip
 * @param {CartographyOpts} opts
 * @returns {CartographyPair[]}
 */
function seatPairs(indexer, pos, importanceOf, memberIds, strip, pad, opts) {
  /** @type {CartographyPair[]} */
  const pairs = [];
  const on = (opts.pairGap ?? 0) > 0;
  /** @param {string} id */
  const peak = (id) => ({ id, importance: /** @type {number} */ (importanceOf.get(id)), .../** @type {{ x: number, y: number }} */ (pos.get(id)) });
  /** @type {{ type: CartographyPair['type'], senior: string, junior: string, si: number, ji: number }[]} */
  const edges = [];
  for (const [type, list] of /** @type {[CartographyPair['type'], [string, string][]][]} */ ([
    ['paired_with', indexer.twins()],
    ['companion_to', indexer.companions()],
  ])) {
    for (const [aId, bId] of list) {
      const ai = importanceOf.get(aId);
      const bi = importanceOf.get(bId);
      if (aId === bId) continue; // a work paired with itself is no pair (review N5)
      if (ai === undefined || bi === undefined || !pos.has(aId) || !pos.has(bId)) continue; // a writing, or an archived or island work: not a main-land peak
      // The higher importance keeps its seat; a tie goes to the earlier id (aId < bId).
      edges.push(bi > ai ? { type, senior: bId, junior: aId, si: bi, ji: ai } : { type, senior: aId, junior: bId, si: ai, ji: bi });
    }
  }
  // Each peak that is to be moved has ONE edge it is seated by: the one to
  // the greatest of its partners outside the ranges — a twin before a
  // companion where they are equal, then the earlier in the Indexer's order.
  /** @type {Map<string, number>} junior → index into `edges` */
  const chosen = new Map();
  edges.forEach((e, k) => {
    if (memberIds.has(e.senior) || memberIds.has(e.junior)) return;
    const held = chosen.get(e.junior);
    if (held === undefined || e.si > edges[held].si) chosen.set(e.junior, k); // (twins precede companions in `edges`)
  });
  /** @type {Map<number, boolean>} edge index → was a seat found (present = tried) */
  const tried = new Map();
  /**
   * Seat one chosen edge's junior. The edges are taken in the Indexer's
   * order, twins first — the order the dials were landed on — with one
   * exception: a senior that is itself to be moved is moved first, so
   * nothing is seated beside a peak that then leaves (review F5, and N1:
   * taking the greatest senior first everywhere moved seats that no chain
   * touched).
   * @param {number} k
   */
  const seat = (k) => {
    if (tried.has(k)) return;
    tried.set(k, false);
    const e = edges[k];
    const above = chosen.get(e.senior);
    if (above !== undefined) seat(above);
    const senior = peak(e.senior);
    const junior = peak(e.junior);
    const others = [...pos.keys()].filter((id) => id !== e.senior && id !== e.junior && importanceOf.has(id)).map(peak);
    // The seat it would take with no archipelago on the plate, first: the
    // main land is to be what it is without the islands wherever it leaves
    // them room (ho-08.3). Only a seat that would stand in the strip's water
    // is looked for again, clear of it.
    let at = seatBeside(senior, junior, others, opts);
    if (
      at && strip &&
      at.x >= strip.x - pad && at.x <= strip.x + strip.w + pad &&
      at.y >= strip.y - pad && at.y <= strip.y + strip.h + pad
    ) {
      at = seatBeside(senior, junior, others, { ...opts, keepOut: [strip], keepOutPad: pad });
    }
    if (at) {
      pos.set(e.junior, at);
      tried.set(k, true);
    }
  };
  if (on) edges.forEach((e, k) => chosen.get(e.junior) === k && seat(k));
  edges.forEach((e) => {
    const inRange = Number(memberIds.has(e.senior)) + Number(memberIds.has(e.junior));
    const by = chosen.get(e.junior);
    /** @type {CartographyPair['how']} */
    let how = inRange === 2 ? 'range' : inRange === 1 ? 'mixed' : on ? 'no-room' : 'off';
    // Seated by this edge — or by another edge between the same two.
    if (inRange === 0 && on && by !== undefined && edges[by].senior === e.senior && tried.get(by)) how = 'seated';
    pairs.push({ type: e.type, senior: e.senior, junior: e.junior, how });
  });
  return pairs;
}

/**
 * Choose the strip the chain stands in, and the main land's layout with it.
 *
 *   1. Where the main land already leaves room: of the candidate strips no
 *      summit of the natural layout comes within `pad` of, the emptiest. The
 *      main land keeps its natural layout.
 *   2. Else room is made: the first candidate, in the seed's order, the
 *      scatter can keep every summit out of (`withKeepOut`).
 *   3. Else — no candidate can be cleared — the emptiest strip and the
 *      natural layout. Nothing is forced to a seat it has no room for (the
 *      keep-out's own fallback would stand an unseated range at the plate's
 *      corner — review F5); a summit may then stand nearer the islands'
 *      water than `pad`, and the sinking around the chain takes what it takes.
 * @template {{ pos: Map<string, { x: number, y: number }>, clear: boolean }} L
 * @param {{ x: number, y: number, w: number, h: number }[]} regions candidates, at least one
 * @param {L} natural the layout with no keep-out
 * @param {number} pad how far a summit must stand from the strip
 * @param {(r: { x: number, y: number, w: number, h: number }) => L} withKeepOut the layout kept out of a strip
 * @returns {{ region: { x: number, y: number, w: number, h: number }, layout: L, how: 'room' | 'made' | 'last' }}
 */
export function chooseStrip(regions, natural, pad, withKeepOut) {
  /** How far the nearest summit stands from a strip. @param {{ x: number, y: number, w: number, h: number }} r */
  const room = (r) => {
    let near = Infinity;
    for (const p of natural.pos.values()) {
      near = Math.min(near, Math.hypot(Math.max(r.x - p.x, 0, p.x - (r.x + r.w)), Math.max(r.y - p.y, 0, p.y - (r.y + r.h))));
    }
    return near;
  };
  let emptiest = regions[0];
  for (const r of regions) if (room(r) > room(emptiest)) emptiest = r;
  if (room(emptiest) >= pad) return { region: emptiest, layout: natural, how: 'room' };
  for (const r of regions) {
    const tried = withKeepOut(r);
    if (tried.clear) return { region: r, layout: tried, how: 'made' };
  }
  return { region: emptiest, layout: natural, how: 'last' };
}

/**
 * Does every island stand apart — from the main land and from the others —
 * on this field? A plain-words report for the tester's readout: null when
 * the field has no archipelago. Land is followed sample to sample (eight
 * ways); the main land is the largest piece.
 * @param {CartographyField} field
 * @returns {string | null}
 */
export function archipelagoReport(field) {
  const a = field.archipelago;
  if (!a) return null;
  const { cols, rows, cell, field: F } = field.heightfield;
  const piece = new Int32Array(cols * rows).fill(-1);
  /** @type {number[]} */
  const sizes = [];
  for (let k = 0; k < F.length; k++) {
    if (F[k] <= 0 || piece[k] >= 0) continue;
    const n = sizes.length;
    const stack = [k];
    piece[k] = n;
    let count = 0;
    while (stack.length > 0) {
      const q = /** @type {number} */ (stack.pop());
      count++;
      const i = q % cols;
      const j = (q - i) / cols;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
          const m = jj * cols + ii;
          if (F[m] > 0 && piece[m] < 0) {
            piece[m] = n;
            stack.push(m);
          }
        }
      }
    }
    sizes.push(count);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  const standing = new Set(field.peaks.map((p) => p.id));
  /** @type {Map<number, string>} */
  const owner = new Map();
  /** @type {string[]} */
  const faults = [];
  for (const isl of a.islands) {
    if (!standing.has(isl.id)) continue; // not yet risen
    const at = piece[Math.round(isl.y / cell) * cols + Math.round(isl.x / cell)];
    if (at < 0) faults.push(`${isl.id} is under water`);
    else if (at === main) faults.push(`${isl.id} is joined to the main land`);
    else if (owner.has(at)) faults.push(`${isl.id} is joined to ${owner.get(at)}`);
    else owner.set(at, isl.id);
  }
  const shrunk = a.shrink < 1 ? `, shrunk to ${Math.round(a.shrink * 100)}% to fit` : '';
  // Islands outside the strip, whatever the reason, are a fault the readout names (review F2).
  const r = a.region;
  const outside = a.islands.filter((i) => i.x - i.reach < r.x || i.x + i.reach > r.x + r.w || i.y - i.reach < r.y || i.y + i.reach > r.y + r.h);
  if (a.overflow || outside.length > 0) faults.push(`${a.islands.length} islands are more than the strip holds`);
  return faults.length === 0
    ? `the archipelago: ${a.islands.length} islands, every one offshore${shrunk}`
    : `THE ARCHIPELAGO IS BROKEN: ${faults.join('; ')}${shrunk}`;
}

/** How far beyond the feather, in px, the main scatter keeps its summits from the archipelago's region. */
const KEEP_OUT_STANDOFF = 12;

/**
 * The most seats a settlement's search off a summit warps its buildings to
 * (ho-08.45) — the true look, after the cheap one has passed a seat. A bound
 * on the work, not a visual constant: past it the best seat seen is taken.
 */
const SUMMIT_TRIES = 6000;

/**
 * How the search off a summit samples the seats in its reach (ho-08.45,
 * review pass 2, F1): rings every `step` px out from the seat, seats every
 * `arc` px round each ring — first coarsely, then, where that finds no clear
 * seat, finely (the coarse grid alone missed clear seats between its
 * samples). A sample, not every point: a clear seat can lie between
 * samples, and the readout says "sampled", never "every seat".
 */
const SEAT_GRIDS = Object.freeze([
  { step: 2, arc: 4 },
  { step: 1, arc: 2 },
]);

/** The most places town spacing tries for a settlement the summit rule turns down (ho-08.45) — a bound on the work. */
const SPACED_TRIES = 12;

/**
 * The paper kept between two towns' buildings as drawn, px (ho-08.45: towns
 * apart — about a plate pixel, enough to read as two). Not a dial: the
 * requirement that towns do not run into each other.
 */
const TOWNS_APART = 1;

/** The ring spacing of the seats a clashing town tries, px — a bound on the work. */
const APART_STEP = 2;

/** How many seats under the ceiling an island town whose summit is waived tries for its one house before keeping its own (ho-08.45) — a bound on the work. */
const HOUSE_SEATS = 24;

/**
 * The last few raw heightfields built, by what they were built from. Sampling
 * the field is by far the costliest step (tens of thousands of points, every
 * peak at each), and most of what the tester's dials change — the sea level,
 * the water, the marks, the labels — changes nothing it depends on. So a
 * field is rebuilt only when the peaks, the seed or one of the field's own
 * dials changes; otherwise a copy of the remembered one is handed back (a
 * copy, because the sea datum and the water deform it in place).
 * @type {{ key: string, hf: import('./field.js').Heightfield }[]}
 */
const fieldMemo = [];
const FIELD_MEMO_SIZE = 4;

/**
 * buildHeightfield, remembered.
 * @param {import('./field.js').Peak[]} peaks positioned peaks and saddles
 * @param {number} seed @param {CartographyOpts} opts
 * @returns {import('./field.js').Heightfield}
 */
function rawHeightfield(peaks, seed, opts) {
  const key = JSON.stringify([
    seed,
    opts.width, opts.height, opts.margin, opts.cell, opts.summitExp, opts.blendExp,
    opts.noiseWeight, opts.radiusBase, opts.radiusScale,
    peaks,
  ]);
  let hit = fieldMemo.find((m) => m.key === key);
  if (!hit) {
    hit = { key, hf: buildHeightfield(/** @type {import('./field.js').PositionedPeak[]} */ (peaks), seed, opts) };
    fieldMemo.push(hit);
    if (fieldMemo.length > FIELD_MEMO_SIZE) fieldMemo.shift();
  }
  return { ...hit.hf, field: Float64Array.from(hit.hf.field) };
}

/**
 * What a filtered field takes from the reference field: the lake site, and the
 * lake itself when one stands there (ho-08.7).
 * @typedef {{ site: { x: number, y: number } | null, lake: import('./hydrology.js').FixedLake | null }} ReferenceWater
 */

/** @type {WeakMap<object, Map<string, ReferenceWater>>} */
const siteMemo = new WeakMap();

/** How many reference sites are remembered per catalog; the least recently used goes first. */
export const REFERENCE_SITES_KEPT = 8;

/**
 * The options that decide the reference field's lake site, and no others:
 * the field's own dials (the ones `rawHeightfield` keys on), the range layout
 * and its saddles, the furniture reserves the peaks keep out of, the datum,
 * and the water's dials. Everything else a caller passes — ink, labels, the
 * town dials, the relevance floor (nothing is filtered on the reference
 * field) — changes nothing the site depends on.
 * @type {readonly string[]}
 */
const SITE_KEYS = [
  'width', 'height', 'margin', 'cell', 'summitExp', 'blendExp', 'noiseWeight', 'radiusBase', 'radiusScale',
  'candidates', 'reserves', 'rangePeerGap', 'rangeSubNest', 'rangeChildGap', 'pairGap',
  'saddleSub', 'saddleBonded', 'saddleShared', 'saddleSuite', 'saddleWidth',
  'seaFraction', 'coastRuggedness',
  ...Object.keys(WATER_DEFAULTS),
  ...ARCHIPELAGO_KEYS,
];

/**
 * The lake of the reference field — the same seed and dials with no filter
 * active: its site, and, where a lake stands there, the lake and the finished
 * ground it lies in, so a filtered field holds it exactly (ho-08.7: Lake
 * Coherence keeps its unfiltered shoreline under every filter). Building that field is as costly as building the visible
 * one, and a filter toggle would otherwise pay for it every time, so the
 * answer is remembered per catalog, seed and the dials that decide it
 * (SITE_KEYS). It used to be remembered against the whole options object, so
 * moving an ink-only dial under a filter rebuilt the reference terrain, and
 * every setting ever seen was kept for the life of the catalog (joint review,
 * finding F8); now a display dial is a hit, and only the last
 * REFERENCE_SITES_KEPT settings are kept.
 * @param {Indexer} indexer @param {number} seed @param {CartographyOpts} opts
 * @returns {ReferenceWater}
 */
function referenceWater(indexer, seed, opts) {
  const dials = /** @type {Record<string, unknown>} — read by name: the keys are spelled out in SITE_KEYS */ (opts);
  const key = JSON.stringify([seed, ...SITE_KEYS.map((k) => dials[k] ?? null)]);
  /** @type {Map<string, ReferenceWater>} */
  const memo = siteMemo.get(indexer) ?? new Map();
  siteMemo.set(indexer, memo);
  const kept = memo.get(key);
  if (kept) {
    // Used again: move it to the young end.
    memo.delete(key);
    memo.set(key, kept);
    return kept;
  }
  const ref = computeField(indexer, { themes: [], media: [], status: [] }, seed, opts);
  const { water } = ref;
  const body = water.bodies.find((b) => b.kind === 'lake') ?? null;
  /** @type {ReferenceWater} */
  const found = {
    site: water.site,
    lake:
      body && water.site
        ? {
            body,
            ground: Float64Array.from(ref.heightfield.field),
            site: water.site,
            depth: water.basinDepth ?? 0,
            basinRadius: water.basinRadius ?? 0,
          }
        : null,
  };
  memo.set(key, found);
  if (memo.size > REFERENCE_SITES_KEPT) memo.delete(/** @type {string} */ (memo.keys().next().value));
  return found;
}

/**
 * The inland water for a built field (ho-08.1): the lake under LAKE_ANCHOR
 * and one river per `argues_for` edge, rising on the argued-for peak. Deforms
 * `heightfield` in place (src/hydrology.js) and returns the water.
 *
 * Off — returning the empty water and leaving the field untouched — when the
 * `rivers` dial is 0, and while the world is still rising (any peak short of
 * full emergence): the water arrives when the last peak stands.
 *
 * The lake site is a property of the seed, not of the filter: with a filter
 * active the site is taken from the reference field (the same seed, nothing
 * sunk), so toggling a filter never moves the lake. The rivers are re-routed
 * on the field as it stands, since a filter changes the ground they run on.
 * @param {Indexer} indexer @param {FilterState} state @param {number} seed
 * @param {CartographyOpts} opts @param {Work[]} works
 * @param {import('./field.js').PositionedPeak[]} active
 * @param {import('./field.js').Heightfield} heightfield @param {number} refMax
 * @returns {import('./hydrology.js').Water}
 */
function fieldWater(indexer, state, seed, opts, works, active, heightfield, refMax) {
  if ((opts.rivers ?? 0) <= 0) return noWater();
  const emergenceScale = opts.emergenceScale ?? (() => 1);
  if (works.some((w) => emergenceScale(w.id) !== 1)) return noWater();
  const standing = new Map(active.map((p) => [p.id, p]));
  const anchor = standing.get(LAKE_ANCHOR) ?? null;
  const radiusBase = opts.radiusBase ?? 12;
  const radiusScale = opts.radiusScale ?? 8;
  /** @type {import('./hydrology.js').Spring[]} */
  const springs = [];
  for (const w of indexer.works()) {
    for (const e of indexer.getOutgoing(w.id, 'argues_for')) {
      const peak = standing.get(e.target);
      if (peak) {
        springs.push({ id: w.id, peakId: peak.id, x: peak.x, y: peak.y, radius: radiusBase + peak.importance * radiusScale });
      }
    }
  }
  const filtered = works.some((w) => !matchesFilter(w, state));
  // Under a filter the lake is the reference field's lake, held exactly: its
  // shoreline, its name and the capital on it stand where the unfiltered map
  // has them (ho-08.7). The rivers still run on the ground as it stands.
  const ref = filtered ? referenceWater(indexer, seed, opts) : null;
  const hold = (opts.lakeHold ?? 0) > 0;
  return computeWater(
    heightfield,
    {
      anchor: anchor ? { x: anchor.x, y: anchor.y } : null,
      peaks: active.map((p) => ({ x: p.x, y: p.y })),
      springs,
      seed,
      refMax,
      ...(ref ? { site: ref.site, lake: hold ? ref.lake : null } : {}),
    },
    opts,
  ).water;
}

/**
 * @typedef {Object} CartographyTown One writing's settlement. Where towns
 * merged (ho-08.2) each member writing is still one of these — a borough,
 * holding its share of the merged town's buildings around a seat of its own.
 * @property {string} id
 * @property {string} name label text (typography variant B)
 * @property {{ x: number, y: number }} seat placed position in field space
 * @property {number} level size band — 0 hamlet, 1 village, 2 town, 3 city
 * @property {number} weight the weight that drove the band — documents strengths, or for a venue what it publishes
 * @property {import('./settlements.js').Block[]} blocks deformed, settlement-local
 * @property {number} extent measured max corner radius (post-deform, for the label)
 * @property {boolean} match whether the town matches the active filter
 * @property {string} town the settlement this writing belongs to — its own id, or the lead member's id when it is a borough
 * @property {boolean} riverTown seated by the river rule — on the bank of the river its essay argues into being. Where
 *   it leads its settlement, the settlement's seat keeps to that bank through town spacing; as a borough of another
 *   town it stands where that town does
 * @property {boolean} capital the capital city — its name is set in italic capitals under a ringed dot, on the city
 * @property {boolean} open drawn in outline: a collected essay — published through a venue, with a town of its own outside it
 */

/**
 * @typedef {CartographyOpts & {
 *   anchorBias?: number, strengthFull?: number, secondaryStrength?: number,
 *   footOffset?: number, elongK?: number, elongCap?: number, contourFollow?: number,
 *   density?: number, extentScale?: number, thresholds?: number[],
 *   boroughGap?: number, boroughLane?: number, boroughWeight?: number,
 *   townSpacing?: number, townShift?: number, besideDist?: number,
 *   shoreStandoff?: number, riverSeat?: number, riverBank?: number,
 *   monasterySize?: number, summitClear?: number, townCeiling?: number, summitShift?: number, cityRows?: number,
 *   beaconOpacity?: number, beaconImportance?: number,
 *   townBlockScale?: number, riverSpring?: number, riverMouth?: number,
 *   riverClear?: number, riverDelta?: number, lakeWeight?: number, townClear?: number
 * }} TownOpts
 * With a `seaFraction` datum in force the heightfield's sea is flat zero, and
 * town seats stop just above the shore (negative ground prohibits settlement).
 *
 * The last six are DISPLAY dials, owned by the page and read here by the names
 * the page gives them, so that no building is placed where the page will draw
 * water (joint review, finding F2). `townBlockScale` is the building-size dial
 * — each block is drawn scaled about its own centre (default 1, the full
 * block). `riverSpring`, `riverMouth` and `riverClear` are the river's stroke
 * widths and its cream casing, `riverDelta` the length of the fan at a sea
 * mouth, `lakeWeight` the shoreline's stroke; their defaults are the river
 * and lake marks' own (0.5, 1.6, 1.2, 0, 0.7). `townClear` (ho-08.4) is the
 * cream clearing round each building, read to say whether a town's building
 * reaches a monastery (default 0) and how far a building's reach comes
 * toward a summit (ho-08.45). `beaconOpacity` and `beaconImportance` (ho-08.45)
 * are the beacon's two dials, read for the size of a summit's beacon glow,
 * which an island's one-building town keeps off (defaults 1 and 0).
 */

/**
 * The mean peak position — the field centroid an unanchored town seats at.
 * @param {import('./field.js').PositionedPeak[]} peaks
 * @param {import('./field.js').Heightfield} hf
 * @returns {{ x: number, y: number }}
 */
function fieldCentroid(peaks, hf) {
  if (peaks.length === 0) return { x: hf.width / 2, y: hf.height / 2 };
  let sx = 0;
  let sy = 0;
  for (const p of peaks) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / peaks.length, y: sy / peaks.length };
}

/** @typedef {{ x: number, y: number }} Pt */

/**
 * The capital's seat (ho-08.1 Decision 1): the lake-shore point nearest the
 * anchor summit — between the range and the water — stood back a little from
 * the edge. Where the site is known but no lake formed on it (the basin dial
 * at zero, or a filter that sank the ground) the capital seats at the site.
 * Null when there is no water at all; the caller falls back to the old rule.
 * @param {CartographyField} field
 * @param {(p: Pt) => boolean} dry is this point buildable ground
 * @param {number} standoff px back from the water's edge
 * @returns {Pt | null}
 */
function shoreSeat(field, dry, standoff) {
  const { heightfield: hf, water } = field;
  const site = water.site;
  if (!site) return null;
  const lake = water.bodies.find((b) => b.kind === 'lake' && b.outline.length > 0);
  if (!lake) return site;
  // The shore nearest the anchor summit's seat — where it stands or not. A filter that sinks the summit
  // altogether (a relevance floor of 0) drops it from `peaks`, but the held lake is the same lake, and the
  // capital keeps the same shore (joint review of ho-08.7–08.9, F1: real seed 7 under Agency had moved it 83 px).
  const anchor = field.peaks.find((p) => p.id === LAKE_ANCHOR) ?? field.lakeAnchor ?? site;
  const { cols, rows, cell } = hf;
  /** @type {Pt | null} */
  let best = null;
  let bestD = Infinity;
  for (let j = 1; j < rows - 1; j++) {
    for (let i = 1; i < cols - 1; i++) {
      const k = j * cols + i;
      if (lake.mask[k]) continue;
      const onShore =
        lake.mask[k - 1] || lake.mask[k + 1] || lake.mask[k - cols] || lake.mask[k + cols] ||
        lake.mask[k - cols - 1] || lake.mask[k - cols + 1] || lake.mask[k + cols - 1] || lake.mask[k + cols + 1];
      if (!onShore) continue;
      const pt = { x: i * cell, y: j * cell };
      const d = Math.hypot(pt.x - anchor.x, pt.y - anchor.y);
      if (d < bestD && dry(pt)) {
        best = pt;
        bestD = d;
      }
    }
  }
  if (!best) return site;
  // Stand back from the edge, toward the range, as far as the ground allows.
  const ux = bestD > 0 ? (anchor.x - best.x) / bestD : 0;
  const uy = bestD > 0 ? (anchor.y - best.y) / bestD : 0;
  for (let back = Math.min(standoff, bestD); back > 0; back -= cell / 2) {
    const pt = { x: best.x + ux * back, y: best.y + uy * back };
    if (dry(pt)) return pt;
  }
  return best;
}

/**
 * A place on a river's bank: the point `s` px along the drawn line (spring →
 * mouth, clamped to its ends), stepped `bank` px off the channel to one side.
 * @param {Pt[]} line the river's drawn centreline @param {number} s
 * @param {number} bank px off the channel @param {number} side +1 or −1
 * @returns {Pt}
 */
function bankPoint(line, s, bank, side) {
  let left = Math.max(0, s);
  let i = 1;
  while (i < line.length - 1) {
    const seg = Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y);
    if (left <= seg) break;
    left -= seg;
    i++;
  }
  const a = line[i - 1];
  const b = line[i];
  const seg = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const t = Math.min(1, left / seg);
  const nx = -(b.y - a.y) / seg;
  const ny = (b.x - a.x) / seg;
  return { x: a.x + (b.x - a.x) * t + nx * bank * side, y: a.y + (b.y - a.y) * t + ny * bank * side };
}

/** The length of a drawn line, px. @param {Pt[]} line @returns {number} */
function lineLength(line) {
  let total = 0;
  for (let i = 1; i < line.length; i++) total += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y);
  return total;
}

/**
 * A river town's seat (session 11): on the bank, part-way down the river its
 * essay argues into being. The point `frac` of the way along the drawn line,
 * stepped `bank` px off the channel to whichever side is buildable — the side
 * tried first is seeded from the essay, so towns on one river take both banks.
 * Where neither bank is buildable there, the nearest place along the river
 * where one is: the town keeps its bank and gives up its exact place on the
 * river (joint review, finding F3). Null when the river has no buildable bank
 * at all.
 * @param {Pt[]} line the river's drawn centreline, spring → mouth
 * @param {number} frac 0–1 along it @param {number} bank px off the channel
 * @param {number} side +1 or −1, the bank tried first
 * @param {(p: Pt) => boolean} ok buildable ground
 * @returns {Pt | null}
 */
function riverSeat(line, frac, bank, side, ok) {
  const total = lineLength(line);
  const s0 = Math.max(0, Math.min(1, frac)) * total;
  for (let d = 0; d <= total; d += 2) {
    for (const s of d === 0 ? [s0] : [s0 + d, s0 - d]) {
      if (s < 0 || s > total) continue;
      for (const sgn of [side, -side]) {
        const pt = bankPoint(line, s, bank, sgn);
        if (ok(pt)) return pt;
      }
    }
  }
  return null;
}

/**
 * The bank beside a point: the place on the river's bank nearest to `p`, on
 * p's own side of the channel where that is buildable, else across it. This
 * is how a river town gives way to a neighbour — whatever pushes it, it is
 * set back on its bank, so it slides along its river. Null where neither
 * bank is buildable there.
 * @param {Pt[]} line the river's drawn centreline @param {Pt} p
 * @param {number} bank px off the channel @param {(p: Pt) => boolean} ok
 * @returns {Pt | null}
 */
function bankBeside(line, p, bank, ok) {
  let best = Infinity;
  let s = 0;
  let side = 1;
  let walked = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const dx = line[i].x - a.x;
    const dy = line[i].y - a.y;
    const len2 = dx * dx + dy * dy;
    const seg = Math.sqrt(len2);
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    const d = Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
    if (d < best) {
      best = d;
      s = walked + seg * t;
      side = dx * (p.y - a.y) - dy * (p.x - a.x) >= 0 ? 1 : -1;
    }
    walked += seg;
  }
  for (const sgn of [side, -side]) {
    const pt = bankPoint(line, s, bank, sgn);
    if (ok(pt)) return pt;
  }
  return null;
}

/**
 * Seats beside the capital (ho-08.2): for a venue town that is not the
 * capital (Medium) and for an essay with no venue and nothing it writes about
 * (a small hamlet). Candidates stand on a ring around the capital; buildable
 * ones are taken farthest-from-the-lake first, each at least `minSep` from
 * the ones already taken, and the ring widens until all are seated. A town
 * for which no ground turns up seats at the capital itself and so joins it.
 * @param {Pt} center the capital's seat @param {number} n how many seats
 * @param {number} dist ring radius @param {number} minSep spacing between seats
 * @param {Pt | null} away the lake — candidates farther from it are preferred
 * @param {number} phase seeded rotation of the ring, radians
 * @param {(p: Pt) => boolean} ok buildable and clear of the furniture
 * @returns {Pt[]}
 */
function besideSeats(center, n, dist, minSep, away, phase, ok) {
  /** @type {Pt[]} */
  const out = [];
  for (let r = dist, tries = 0; out.length < n && tries < 4; r *= 1.4, tries++) {
    const ring = [];
    for (let s = 0; s < 16; s++) {
      const a = phase + (s / 16) * 2 * Math.PI;
      const pt = { x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r };
      if (ok(pt)) ring.push({ pt, far: away ? Math.hypot(pt.x - away.x, pt.y - away.y) : 0 });
    }
    ring.sort((p, q) => q.far - p.far);
    for (const c of ring) {
      if (out.length >= n) break;
      if (out.every((o) => Math.hypot(o.x - c.pt.x, o.y - c.pt.y) >= minSep)) out.push(c.pt);
    }
  }
  while (out.length < n) out.push({ x: center.x, y: center.y });
  return out;
}

/**
 * Place the Writing-door towns on a computed field. ho-07 seats a town from
 * the peaks it documents (blended barycenter, biased to strength-3, pulled off
 * the summit toward the foot), sizes it from its settlementWeight, grows it in
 * the abstract and deforms it to the slope. ho-08.2 adds, in this order:
 *
 * 1. The capital (CAPITAL) seats on the lake shore under LAKE_ANCHOR and is
 *    sized — like any venue — by what it publishes: ln(1 + the essays it has
 *    published). A draft carried by the venue is not a publication; whether a
 *    work is drawn is `sampled`'s and plays no part (ho-08.55 review F9).
 * 2. An essay that argues for a peak and documents nothing seats on the bank
 *    of its own river.
 * 3. A venue that is not the capital, and an essay with no venue and no
 *    anchor, seat beside the capital. An essay with a venue and no anchor
 *    seats AT its venue: it lives there.
 * 4. Everything else seats by the ho-07 rule; a town that documents other
 *    towns is anchored on their seats, after they are placed.
 * 5. No two towns land on one another (ho-08.1 Decision 3): seats closer than
 *    `boroughGap` become ONE settlement, grown once and divided among its
 *    member writings as boroughs. Each member is still returned as its own
 *    town, with its own buildings and a seat among them.
 * 6. No building stands in water. A collected essay — published through a
 *    venue, seated outside it — draws open; the capital raises one open
 *    landmark for each city it publishes.
 *
 * Non-matching towns are flagged for recession; they keep their seats. Pure
 * and seed-deterministic.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @param {CartographyField} field
 * @param {TownOpts} [opts]
 * @returns {CartographyTown[]}
 */
export function computeTowns(indexer, state, field, opts = {}) {
  return computeSettlements(indexer, state, field, opts).towns;
}

/**
 * @typedef {Object} CartographyMonastery A cloister on a mountain's summit (ho-08.4, MONASTERIES).
 * @property {string} id the mountain's work id
 * @property {{ x: number, y: number }} seat the summit
 * @property {import('./settlements.js').Block[]} blocks the cloister's four wings, settlement-local
 * @property {number} extent measured max corner radius
 * @property {boolean} match whether its mountain matches the active filter — it recedes with it
 * @property {boolean} crowded a town's building stands within the cloister's reach — a town built up onto the summit
 */

/**
 * @typedef {Object} CartographySummitException Where the summit rule gave way for one settlement (ho-08.45).
 * @property {string} town the settlement's lead
 * @property {string[]} members every writing in it
 * @property {'one-building' | 'waived' | 'unplaced' | 'trimmed' | 'crowded' | 'over-ceiling'} kind `crowded`: `count`
 *   houses not built because no seat in reach keeps them a paper's width off another town's buildings as drawn,
 *   or because they were drawn on top of another building of their own settlement; `moved` houses, each its
 *   writing's last, moved off another of their own settlement's instead (ho-08.45: towns apart).
 *   `one-building`: an island's
 *   town, with no clear seat on its island, stands as one building on a dry flank, off the beacon glow, as far off
 *   its island's own `summit` as reach allows (PROVISIONAL); `waived`: no such seat in reach — one house stands on
 *   the nearest dry ground of its island to its seat, and the summit is not kept clear of it (PROVISIONAL). Both
 *   carry, measured on the building as drawn, `clear` (the rule's measure, px), `gap` (the footprint's distance to
 *   the summit) and `glow` (whether it keeps off the beacon glow). `unplaced`: the search sampled no place on its
 *   island where even the 6 × 6 house stands dry, and it has no building — not a proof that none exists;
 *   `trimmed`: in the settlement as drawn, `count` houses that stood dry were not built because they stood on a
 *   summit, `moved` houses rejected there were built elsewhere instead, and `landmarks` landmarks were moved off one
 *   (review F5: counted where it happens); `over-ceiling`: its seat stands at `height` of its mountain
 * @property {'capital' | 'island' | 'river' | 'beside' | 'free'} hold what kept the settlement where it is — its
 *   shore, its island, its river's bank, its ring beside the capital, or nothing
 * @property {'fixed' | 'no-room' | 'no-seat' | 'budget' | 'spacing'} stage `fixed`: the capital, never moved; `no-room`:
 *   an island too small for any building wholly on it to keep the clearance off its summit — shown, not searched;
 *   `no-seat`: every
 *   seat the search sampled within the `summitShift` dial was judged and none answers (a seat between the samples
 *   is not ruled out — review pass 2, F1); `budget`: the bounded search ran out of warps first; `spacing`: town
 *   spacing moved it from the seat the search gave it
 * @property {string} [summit] @property {number} [count] @property {number} [landmarks] @property {number} [moved]
 * @property {number} [height] @property {number} [clear] @property {number} [gap] @property {boolean} [glow]
 */

/**
 * Every settlement on a computed field: the Writing-door towns (see
 * `computeTowns`, which returns these alone) and the monasteries.
 *
 * A monastery (ho-08.4) is a cloister on its mountain's summit, its
 * half-width the `monasterySize` dial (0 = none). It takes no part in the
 * town seating — no town's seat depends on it — and stands only once the
 * whole world has risen: after the geography, before the first town.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @param {CartographyField} field
 * @param {TownOpts} [opts]
 * @returns {{ towns: CartographyTown[], monasteries: CartographyMonastery[], exceptions: CartographySummitException[] }}
 */
export function computeSettlements(indexer, state, field, opts = {}) {
  const { peaks, heightfield: hf, seed, water } = field;
  const o = { ...TOWN_DEFAULTS, ...opts };
  /** @type {Map<string, Pt>} */
  const peakPos = new Map(peaks.map((p) => [p.id, { x: p.x, y: p.y }]));
  // The islands take no part in the centroid an unanchored town drifts to:
  // it is the main land's middle, and a work joining the archipelago moves no town.
  const islandIds = new Set((field.archipelago?.islands ?? []).map((i) => i.id));
  const centroid = fieldCentroid(peaks.filter((p) => !islandIds.has(p.id)), hf);
  const reserves = opts.reserves ?? [];
  const works = townWorks(indexer);
  const isTown = new Set(works.map((w) => w.id));

  // The datum floor (ho-08): the heightfield is already datumed (sea = flat
  // 0) and the plate draws the sea out to the coastline, which stands above
  // zero — at COAST_FRACTION of the field's height. Ground is buildable above
  // that line, never merely above zero (joint review, finding F1).
  const floor = (opts.seaFraction ?? 0) > 0 ? COAST_FRACTION * hf.max : -Infinity;
  // The rivers as they are drawn: the centreline that ships, with the room
  // its ink takes — half its heaviest stroke and its casing — and the fan at
  // a sea mouth. Nothing of a town stands in that: no building's footprint
  // (review F2), and no seat (review F1, round 2 — ho-08.1 Decision 3: no
  // town seat lands in lake or river water).
  const channel = Math.max(opts.riverSpring ?? 0.5, opts.riverMouth ?? 1.6) / 2 + (opts.riverClear ?? 1.2);
  const fan = opts.riverDelta ?? 0;
  const channels = water.rivers
    .filter((r) => r.pts.length >= 2)
    .map((r) => {
      const line = smoothRiver(r.pts);
      const xs = line.map((p) => p.x);
      const ys = line.map((p) => p.y);
      return {
        line,
        box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
        // The fan spreads no wider than its own length around the mouth (river-map.js deltaPath).
        mouth: r.mouth === 'sea' && fan > 0 ? [line[line.length - 1]] : null,
      };
    });
  /** How near a seat may come to a river's centreline: the channel, and a hair for the arithmetic. */
  const bankClear = channel + 0.01;
  /** Is a point in a river as drawn — its channel, or the fan at its mouth? @param {Pt} p */
  const inRiver = (p) => {
    const reach = bankClear + fan + 2;
    for (const c of channels) {
      if (p.x < c.box.x0 - reach || p.x > c.box.x1 + reach || p.y < c.box.y0 - reach || p.y > c.box.y1 + reach) continue;
      if (pointNear(p, c.line, bankClear)) return true;
      if (c.mouth && pointNear(p, c.mouth, fan + 2 + bankClear)) return true;
    }
    return false;
  };
  // The islands are not the main land's to build on (ho-08.3): a main-land
  // town whose seat falls in the water the islands were given must find dry
  // ground on its own shore, never across the channel on an island.
  const islands = field.archipelago?.islands ?? [];
  /** Is a point on an island, or in the water close about it? @param {Pt} p */
  const offshore = (p) => islands.some((i) => Math.hypot(p.x - i.x, p.y - i.y) < i.reach + 8);
  /**
   * A seat on one island: the nearest ground to its summit that stands above
   * the drawn coast, searched outward and never past the island's own disc.
   * @param {import('./archipelago.js').Island} isl @returns {Pt}
   */
  const islandSeat = (isl) => {
    for (let r = 0; r < isl.reach; r += 2) {
      const steps = Math.max(1, Math.round(Math.PI * r));
      for (let q = 0; q < steps; q++) {
        const a = (q / steps) * 2 * Math.PI + (hashSeed(isl.id, seed) % 360) * (Math.PI / 180);
        const pt = { x: isl.x + Math.cos(a) * r, y: isl.y + Math.sin(a) * r };
        if (r >= Math.min(6, isl.reach / 3) && isAbove(hf, pt.x, pt.y, floor)) return pt;
      }
    }
    return { x: isl.x, y: isl.y };
  };
  /** Buildable ground: on the sheet, above the drawn coast, out of every lake and every river. @param {Pt} p */
  const dry = (p) =>
    p.x >= 0 && p.y >= 0 && p.x <= hf.width && p.y <= hf.height &&
    isAbove(hf, p.x, p.y, floor) && !isWet(water, hf, p.x, p.y) && !inRiver(p);
  /**
   * Clear of the furniture, and out of the water (ho-08.1's floor): the sea
   * and the standing water first (nudgeDry), then — where that leaves the
   * point in a river — the nearest ground out of the furniture and out of
   * all three. A point for which none turns up is returned as nudgeDry left it.
   * @param {Pt} p
   */
  const settle = (p) => {
    const out = nudgeDry(nudgeOutOfReserves(p, reserves, 24), water, hf, Number.isFinite(floor) ? floor : 0);
    // With an archipelago on the plate the main land has been sunk around
    // it, and a seat that was dry ground may now be open water farther out
    // than nudgeDry looks: such a seat walks back to the main land's shore.
    const adrift = islands.length > 0 && (offshore(out) || !dry(out));
    if (!inRiver(out) && !adrift) return out;
    for (let r = 1; r <= (adrift ? 220 : 60); r += 1) {
      const steps = Math.max(8, Math.round(Math.PI * r));
      for (let q = 0; q < steps; q++) {
        const a = (q / steps) * 2 * Math.PI;
        const pt = { x: out.x + Math.cos(a) * r, y: out.y + Math.sin(a) * r };
        if (dry(pt) && !offshore(pt) && nudgeOutOfReserves(pt, reserves, 24) === pt) return pt;
      }
    }
    return out;
  };
  /** The ho-07 rule. @param {import('./settlements.js').Anchor[]} anchors */
  const anchored = (anchors) => settle(seatDownhill(townSeat(anchors, centroid, opts), hf, o.footOffset, floor));

  /** The essays a venue has published (ho-08.2), drafts excluded (ho-08.55 review F9). @param {string} id */
  const publishedBy = (id) => indexer.venueWorks(id).filter(isPublished);
  /** @param {Work} w what the town is sized by */
  const weightOf = (w) => {
    const published = publishedBy(w.id).length;
    return published > 0 ? Math.log(1 + published) : indexer.settlementWeight(w.id);
  };

  // ---- seats ----
  /** @type {Map<string, Pt>} */
  const seats = new Map();
  /** The towns seated on an island (ho-08.3): town spacing never moves one off it. @type {Set<string>} */
  const islandTowns = new Set();
  /** The island each of those stands on: the summit rule moves one only about its own island (ho-08.45). @type {Map<string, import('./archipelago.js').Island>} */
  const islandOf = new Map();
  /** The towns seated by the river rule, and the drawn line each stands beside. @type {Map<string, Pt[]>} */
  const riverOf = new Map();
  /** Buildable, and clear of the furniture. @param {Pt} p */
  const buildable = (p) => dry(p) && !offshore(p) && nudgeOutOfReserves(p, reserves, 24) === p;
  /** @type {Work[]} */
  const beside = [];
  /** The writings seated beside the capital, on the ring round it. @type {Set<string>} */
  const besideIds = new Set();
  /** @type {Work[]} */
  const residents = [];
  /** @type {Work[]} */
  const later = [];
  const capital = works.find((w) => w.id === CAPITAL);
  if (capital) {
    const shore = shoreSeat(field, dry, o.shoreStandoff);
    seats.set(CAPITAL, shore ? settle(shore) : anchored([]));
  }
  for (const w of works) {
    if (w.id === CAPITAL) continue;
    const documents = indexer.getOutgoing(w.id, 'documents');
    if (documents.some((e) => peakPos.has(e.target) || isTown.has(e.target))) {
      later.push(w);
      continue;
    }
    const river = water.rivers.find((r) => r.kind === 'river' && r.id === w.id && r.pts.length >= 2);
    if (river) {
      // On the bank of the river as it is drawn, clear of the furniture.
      const line = smoothRiver(river.pts);
      const side = hashSeed(w.id, seed) % 2 === 0 ? 1 : -1;
      const onBank = riverSeat(line, o.riverSeat, o.riverBank, side, buildable);
      if (onBank) riverOf.set(w.id, line);
      // A river with no buildable bank anywhere: the nearest dry ground to its middle.
      seats.set(w.id, onBank ?? settle(bankPoint(line, o.riverSeat * lineLength(line), 0, 1)));
    } else if (indexer.getOutgoing(w.id).some((e) => peakPos.has(e.target))) {
      later.push(w); // leans on any edge to a peak (the ho-07 fallback)
    } else if (capital && isPublished(w) && publishedBy(w.id).length === 0 && isTown.has(indexer.venue(w.id) ?? '')) {
      // Only an essay the venue published lives in it; a draft placed on the map is a town of its own.
      residents.push(w);
    } else if (capital) {
      beside.push(w);
    } else {
      later.push(w);
    }
  }
  // Anchored towns. One that documents (or is published by) a town not yet
  // seated waits; a ring of towns waiting on each other is broken, at the
  // end, by seating them on what is known.
  let pending = later;
  /** @param {Work} w the towns this one must be seated after */
  const needs = (w) =>
    [
      ...indexer.getOutgoing(w.id, 'documents').map((e) => e.target),
      ...(residents.includes(w) ? [/** @type {string} */ (indexer.venue(w.id))] : []),
    ].filter((id) => isTown.has(id) && !seats.has(id));
  /** @param {boolean} breakRings seat even the towns still waiting on one another */
  const seatAnchored = (breakRings) => {
    while (pending.length > 0) {
      let ready = pending.filter((w) => needs(w).length === 0);
      if (ready.length === 0) {
        if (!breakRings) return;
        ready = pending;
      }
      for (const w of ready) {
        const venueSeat = residents.includes(w) ? seats.get(/** @type {string} */ (indexer.venue(w.id))) : undefined;
        if (venueSeat) {
          seats.set(w.id, { x: venueSeat.x, y: venueSeat.y });
          continue;
        }
        /** @param {string} id */
        const posOf = (id) => peakPos.get(id) ?? seats.get(id);
        /** @type {import('./settlements.js').Anchor[]} */
        let anchors = indexer
          .getOutgoing(w.id, 'documents')
          .filter((e) => posOf(e.target))
          .map((e) => ({ pos: /** @type {Pt} */ (posOf(e.target)), strength: e.strength ?? 0 }));
        // A town on an island (ho-08.3): an essay that documents only works of
        // the archipelago seats on ONE island — the work it documents most
        // strongly — close by its summit, on that island's own ground. The
        // islands are small: the ordinary walk downhill would leave one.
        const documented = indexer.getOutgoing(w.id, 'documents').filter((e) => posOf(e.target));
        if (documented.length > 0 && documented.every((e) => islandIds.has(e.target))) {
          const strongest = documented.reduce((best, e) => ((e.strength ?? 0) > (best.strength ?? 0) ? e : best));
          const isl = islands.find((i) => i.id === strongest.target);
          if (isl) {
            seats.set(w.id, islandSeat(isl));
            islandTowns.add(w.id);
            islandOf.set(w.id, isl);
            continue;
          }
        }
        // Fallback: a town that documents nothing leans on any edge to a peak.
        if (anchors.length === 0) {
          anchors = indexer
            .getOutgoing(w.id)
            .filter((e) => peakPos.has(e.target))
            .map((e) => ({ pos: /** @type {Pt} */ (peakPos.get(e.target)), strength: o.secondaryStrength }));
        }
        seats.set(w.id, anchored(anchors));
      }
      pending = pending.filter((w) => !ready.includes(w));
    }
  };
  seatAnchored(false);
  // Beside the capital — on ground no town seated so far is standing on.
  if (capital && beside.length > 0) {
    const center = /** @type {Pt} */ (seats.get(CAPITAL));
    const lake = water.bodies.find((b) => b.kind === 'lake' && b.outline.length > 0) ?? null;
    const phase = ((hashSeed('beside', seed) % 360) * Math.PI) / 180;
    const minSep = Math.max(o.boroughGap, 20) * 1.5;
    const taken = [...seats.values()];
    const spots = besideSeats(center, beside.length, o.besideDist, minSep, lake, phase, (p) =>
      dry(p) && nudgeOutOfReserves(p, reserves, 24) === p && taken.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= minSep));
    beside.forEach((w, i) => {
      seats.set(w.id, spots[i]);
      besideIds.add(w.id);
    });
  }
  // An essay with a venue and nothing it writes about lives at its venue.
  for (const w of residents) {
    const at = seats.get(/** @type {string} */ (indexer.venue(w.id)));
    if (at) seats.set(w.id, { x: at.x, y: at.y });
    else pending.push(w);
  }
  seatAnchored(true);

  // ---- settlements ----
  const seatList = works.map((w) => /** @type {Pt} */ (seats.get(w.id)));
  const weights = works.map(weightOf);
  const levels = weights.map((wt) => sizeBand(wt, o.thresholds));
  /** Lead first: the capital where it is a member, else the heaviest writing. @param {number} a @param {number} b */
  const byLead = (a, b) => Number(works[b].id === CAPITAL) - Number(works[a].id === CAPITAL) || weights[b] - weights[a] || a - b;

  // No building stands in water (practitioner, 2026-12-04) — as it is DRAWN
  // (review F2): the whole footprint, at the page's building size, stays
  // clear of the sea out to the coastline, of every lake, mountain lake and
  // pond with its shoreline stroke, and of every river's channel — the
  // centreline that ships, half its heaviest stroke and its casing — with
  // the fan at a sea mouth (`channels`, above).
  const blockScale = opts.townBlockScale ?? 1;
  const shorePad = (opts.lakeWeight ?? 0.7) / 2;
  /** @typedef {import('./settlements.js').Block} Block */
  const step = hf.cell / 2;
  const slack = step * Math.SQRT1_2;
  /** Is a building's drawn footprint on dry ground? @param {Block} b town-local @param {Pt} seat */
  const standsDry = (b, seat) => {
    const at = { ...b, x: seat.x + b.x, y: seat.y + b.y };
    // Samples no more than `step` apart leave no point of the footprint
    // farther than `slack` from one, so the padded tests cover all of it.
    for (const p of footprintPoints(at, blockScale, step)) {
      if (p.x < 0 || p.y < 0 || p.x > hf.width || p.y > hf.height) return false; // off the sheet
      if (!standsAbove(hf, p.x, p.y, floor, slack) || nearStandingWater(water, hf, p.x, p.y, slack + shorePad)) return false;
    }
    const reach = (Math.hypot(b.w, b.h) * blockScale) / 2 + channel + fan + 2;
    for (const c of channels) {
      if (at.x < c.box.x0 - reach || at.x > c.box.x1 + reach || at.y < c.box.y0 - reach || at.y > c.box.y1 + reach) continue;
      if (footprintGap(at, blockScale, c.line) < channel) return false;
      if (c.mouth && footprintGap(at, blockScale, c.mouth) < fan + 2 + channel) return false;
    }
    return true;
  };

  // ---- the summits (ho-08.45) ----
  // Towns off the summits (practitioner, 2026-12-07): every summit is left
  // legible. No building's drawn reach — the circle round its footprint at
  // the page's building size, with its cream clearing — comes within
  // `summitClear` of any summit. It is the measure ho-08.4 reports a crowded
  // cloister by, so with the dial past the cloister's corner (half-width × √2)
  // no town can crowd one, whatever the monastery's own dials say.
  const summits = peaks.map((p) => ({ x: p.x, y: p.y }));
  const clearing = opts.townClear ?? 0;
  /** A building's drawn reach from its centre. @param {Block} b */
  const reachOf = (b) => (Math.hypot(b.w, b.h) * blockScale) / 2 + clearing;
  /**
   * A relief from the rule for one settlement and one summit: that summit is
   * kept `clear` px off instead of `summitClear` (an island's town, where its
   * island has no room — see offTheSummit).
   * @typedef {{ summit: Pt, clear: number }} Relief
   */
  /** The clearance a summit is kept. @param {Pt} s @param {Relief | null} relief */
  const clearOf = (s, relief) => (relief && s === relief.summit ? relief.clear : o.summitClear);
  /**
   * Does a building keep clear of every summit?
   * @param {Block} b town-local @param {Pt} seat @param {Relief | null} [relief]
   */
  const offSummits = (b, seat, relief = null) => {
    if (!(o.summitClear > 0)) return true;
    const x = seat.x + b.x;
    const y = seat.y + b.y;
    const r = reachOf(b);
    for (const s of summits) {
      const need = r + clearOf(s, relief);
      if (need > 0 && (s.x - x) ** 2 + (s.y - y) ** 2 < need * need) return false;
    }
    return true;
  };
  /**
   * How many of a settlement's buildings come too near a summit. (Only the
   * summits its farthest reach can come near are looked at.)
   * @param {Block[]} blocks @param {Pt} seat @param {Relief | null} [relief]
   */
  const onSummits = (blocks, seat, relief = null) => {
    if (!(o.summitClear > 0) || blocks.length === 0) return 0;
    let far = 0;
    for (const b of blocks) far = Math.max(far, Math.hypot(b.x, b.y) + reachOf(b));
    const near = summits.filter((s) => far + clearOf(s, relief) > 0 && (s.x - seat.x) ** 2 + (s.y - seat.y) ** 2 < (far + clearOf(s, relief)) ** 2);
    if (near.length === 0) return 0;
    let n = 0;
    for (const b of blocks) {
      const x = seat.x + b.x;
      const y = seat.y + b.y;
      const r = reachOf(b);
      if (near.some((s) => {
        const need = r + clearOf(s, relief);
        return need > 0 && (s.x - x) ** 2 + (s.y - y) ** 2 < need * need;
      })) n++;
    }
    return n;
  };
  /** @typedef {(b: Block, seat: Pt) => boolean} Stands */
  /** A building may stand here: dry, and off the summits. @type {Stands} */
  const stands = (b, seat) => standsDry(b, seat) && offSummits(b, seat);
  // The ceiling: how high up its own mountain a settlement's seat may stand —
  // its height above the drawn coast against that mountain's summit's.
  const coastLine = Number.isFinite(floor) ? floor : 0;
  /** @type {Float64Array | null} */
  let tops = null;
  /** Is a seat at or under the ceiling? @param {Pt} p */
  const underCeiling = (p) => {
    if (!(o.townCeiling < 1)) return true;
    tops ??= mountainTops(hf, summits);
    return heightOnMountain(hf, tops, p, coastLine) <= o.townCeiling;
  };

  /**
   * Move a building to the nearest ground it may stand on — dry, and off the
   * summits (`may`) — clear of the buildings in `clear`. Null where none
   * turns up (ho-08.45 review F4: it used to hand back the building where it
   * stood, in the water or not).
   * `far` bounds the search (160 px; less where nothing farther could be allowed).
   * @param {Block} b town-local @param {Pt} seat @param {Block[]} [clear] @param {Stands} [may] @param {number} [far]
   * @returns {Block | null}
   */
  const moveDry = (b, seat, clear = [], may = stands, far = 160) => {
    for (let r = 0; r <= far; r += 2) {
      const steps = r === 0 ? 1 : Math.max(8, Math.round(Math.PI * r));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * 2 * Math.PI;
        const to = { ...b, x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r };
        if (may(to, seat) && !clear.some((c) => blocksOverlap(c, to))) return to;
      }
    }
    return null;
  };
  /**
   * What the summits cost one laying-out of a settlement (ho-08.45 review F5):
   * houses that stood dry and were not built because they stood on a summit,
   * and landmarks moved off one — counted where it happens, not guessed
   * from a shape on the way.
   * A house rejected at its own place and then given back elsewhere — the
   * one a settlement keeps when it would lose them all — is a house moved,
   * not one not built (review pass 2, F5).
   * @typedef {{ houses: number, landmarks: number, moved: number }} Tally
   */
  /**
   * A settlement's buildings with none in the water and none on a summit
   * (ho-08.45): a house that would stand there is not built; a landmark is
   * moved to ground it may stand on instead — the capital keeps its landmark
   * — and takes the place of any house it lands on. A settlement never
   * vanishes: one that lost every building is given one back, on the nearest
   * such ground to its seat. `may` is what a building must satisfy (by
   * default dry and off the summits).
   * A landmark or a given-back building for which no such ground turns up
   * is not drawn: nothing is ever drawn in water (review F4).
   * @param {Block[]} blocks town-local @param {Pt} seat @param {Stands} [may] @param {Tally} [tally] what the summits cost, added to
   * @param {number} [far] how far a building is moved to ground it may stand on (see moveDry)
   * @returns {Block[]}
   */
  const keepDry = (blocks, seat, may = stands, tally, far = 160) => {
    /** @type {Block[]} */
    let out = [];
    for (const b of blocks) {
      if (may(b, seat)) {
        out.push(b);
        continue;
      }
      const summitOnly = tally && standsDry(b, seat);
      if (b.terra) {
        const moved = moveDry(b, seat, out.filter((x) => x.terra), may, far);
        if (!moved) continue;
        if (summitOnly) tally.landmarks++;
        out = out.filter((x) => x.terra || !blocksOverlap(x, moved));
        out.push(moved);
      } else if (summitOnly) {
        tally.houses++;
      }
    }
    // (A landmark moved onto houses later in the list clears those too.)
    const landmarks = out.filter((x) => x.terra && !blocks.includes(x));
    out = out.filter((x) => x.terra || !landmarks.some((m) => blocksOverlap(x, m)));
    if (out.length > 0 || blocks.length === 0) return out;
    const given = moveDry({ ...blocks[0], x: 0, y: 0 }, seat, [], may, far);
    if (given && tally && !blocks[0].terra && standsDry(blocks[0], seat)) {
      // It was counted not built where it stood; it is built here instead.
      tally.houses--;
      tally.moved++;
    }
    return given ? [given] : [];
  };

  const group = clusterSeats(seatList, o.boroughGap);
  /** @param {string} id the settlement a town id ended up in, or -1 */
  const groupOf = (id) => {
    const i = works.findIndex((w) => w.id === id);
    return i < 0 ? -1 : group[i];
  };
  // Plan each settlement: its members (lead first), what it is sized by, and
  // its buildings grown in the abstract.
  /** @type {{ members: number[], lead: number, hasCapital: boolean, weight: number, level: number, grown: ReturnType<typeof growSettlement>, home: Pt }[]} */
  const plans = [];
  for (let g = 0; g <= Math.max(-1, ...group); g++) {
    const members = works.map((_, i) => i).filter((i) => group[i] === g).sort(byLead);
    const lead = members[0];
    const hasCapital = works[lead].id === CAPITAL;
    // One settlement for all of them: a venue is sized by what it publishes
    // (its residents are among that), any other town by everything its
    // members document together.
    const weight =
      members.length === 1 || hasCapital
        ? weights[lead]
        : Math.log(1 + members.reduce((sum, i) => sum + Math.exp(weights[i]) - 1, 0));
    const level = Math.max(sizeBand(weight, o.thresholds), ...members.map((i) => levels[i]));
    let density = o.density + weight * o.extentScale;
    // A city's flanking rows are the `cityRows` dial (ho-08.45; the spike's close has two a side).
    const grammar = { rows: o.cityRows };
    let grown = growSettlement(level, hashSeed(works[lead].id, seed), { density, grammar });
    for (let tries = 0; tries < 4 && grown.blocks.length < members.length * 2; tries++) {
      density *= 1.6; // every member writing gets at least a couple of buildings
      grown = growSettlement(level, hashSeed(works[lead].id, seed), { density, grammar });
    }
    plans.push({ members, lead, hasCapital, weight, level, grown, home: seatList[lead] });
  }
  // Where each settlement sits before any town is moved for a neighbour: its
  // lead's seat — and that seat is held to the plate's water boundary like
  // any final seat (review F1), since with town spacing off it IS the final
  // seat: one that was never on land, or stands in a channel, goes ashore.
  const ashore = plans.map((p) => (dry(p.home) ? p.home : settle(p.home)));
  const reach = (/** @type {Pt} */ a, /** @type {Pt} */ b) => Math.hypot(a.x - b.x, a.y - b.y);
  /** The river a settlement's lead was seated on, if it was. @param {number} g */
  const riverLineOf = (g) => riverOf.get(works[plans[g].lead].id);
  /** Its buildings warped to the ground at a seat — not yet kept out of the water or off the summits. @param {number} g @param {Pt} at */
  const warpedAt = (g, at) => deform(plans[g].grown.blocks, hf, at, opts);
  /** Its buildings warped to the ground at a seat, kept out of the water — the summits not yet asked. @param {number} g @param {Pt} at */
  const shapeAt = (g, at) => keepDry(warpedAt(g, at), at, standsDry);
  /**
   * How many of its buildings, warped to the ground at a seat, would stand
   * on a summit: every landmark that does (it would be moved) and every house
   * that does and stands dry (one in the water is not built anyway). The
   * water is asked only of the buildings on a summit.
   * @param {number} g @param {Pt} at @param {Relief | null} [relief]
   */
  const summitCost = (g, at, relief = null) => {
    let n = 0;
    for (const b of warpedAt(g, at)) if (!offSummits(b, at, relief) && (b.terra || standsDry(b, at))) n++;
    return n;
  };

  /**
   * Off the summits and down the mountain (ho-08.45). A settlement whose
   * buildings, grown and warped to the ground at its seat, come too near a
   * summit — or whose seat stands over the ceiling on its own mountain — is
   * moved to the nearest seat that is neither, within `summitShift` of its
   * seat, on ground it may be seated on, lower ground first. It keeps to what
   * holds it: the capital never moves (its shore); a river town slides along
   * its bank; a town beside the capital keeps to its ring round it; an
   * island's town keeps to its island. No seat it moves to stands nearer
   * another settlement's seat than the merge gap (`others`: ho-08.2 —
   * settlements are never seated on one another; which writings are
   * boroughs of which is settled before this).
   *
   * The seats in reach are sampled (`SEAT_GRIDS`: coarsely, then finely
   * where that finds no clear seat) and every sample is judged by its
   * buildings warped to the ground there; a city
   * whose cathedral — which stands on its seat, unmoved by the warp — would
   * stand on a summit is turned down without the warp. The search is bounded
   * (`SUMMIT_TRIES` warps); `searched` records whether every sample was
   * judged (`all`) or the bound came first (`budget`). A clear seat between
   * samples is not ruled out by either (review pass 2, F1).
   *
   * Two decisions, kept apart (review pass 2, F3). The summits come first:
   *   1. a clear seat under the ceiling, lower ground first, then nearest;
   *   2. else the clear seat standing lowest — its seat over the ceiling is
   *      named, and nothing else is given up for the height alone;
   *   3. else, on the main land, the seat with the fewest buildings on a
   *      summit (those houses are not built — keepDry), under the ceiling
   *      where any is; the seat it had where none is better.
   * An island too small for any building on it to keep the clearance off its
   * own summit is known to be so without a search. Where its town has no
   * clear seat, it stays on its island as one building (`islandHamlet`): on
   * a dry flank, off the summit's beacon glow, as far from the summit as the
   * island allows within reach, under the ceiling where it can be; that one
   * summit is kept only the clearance reached (`relieved`). Where there is
   * no such seat, the summit is waived: the town takes the nearest seat in
   * reach under the ceiling (its own first) where one house stands on the
   * nearest dry ground of its island (`islandHouse` — its smallest house,
   * else the 6 × 6 house a settlement is given back), and keeps its seat
   * over the ceiling only where none does. PROVISIONAL (ho-08.45): one
   * building against a full waiver is the practitioner's ruling, still open.
   * @param {number} g @param {Pt} home @param {Pt[]} others every other settlement's seat as it now stands
   * @returns {Pt}
   */
  const offTheSummit = (g, home, others) => {
    const lead = works[plans[g].lead].id;
    if (plans[g].hasCapital) return home;
    const isl = islandOf.get(lead);
    const rail = railFor(g, home);
    const own = isl ? summits[peaks.findIndex((pk) => pk.id === isl.id)] : null;
    // An island on which no building, wholly on it and on dry ground, can keep the clearance off its own
    // summit: every building's centre is on dry ground (it is one of its footprint's samples), so none can
    // stand farther from the summit than the island's dry ground reaches.
    const smallest = Math.min(...plans[g].grown.blocks.map(reachOf));
    // (The dry reach is sampled every 0.25 px on 360 bearings; a margin of 1 px keeps this a proof.)
    const noRoom = Boolean(isl && own && o.summitClear > 0 && dryReach(isl, own) + 1 < o.summitClear + smallest);
    const far = isl ? islandFar(isl, home) : 160;
    /**
     * What the summits cost the settlement at a seat: 0 is clear. An island's
     * town is judged as it will be built — kept dry and on its island, a
     * building given back where none is left — and every house the summit
     * rule took away or moved counts (review pass 3: the survivors alone were
     * asked, after the summit houses had been pruned). One with no building
     * left is never clear.
     * @param {Pt} at @returns {number}
     */
    const costAt = (at) => {
      if (!isl) return summitCost(g, at);
      if (noRoom) return Infinity;
      /** @type {Tally} */
      const tally = { houses: 0, landmarks: 0, moved: 0 };
      const built = keepDry(warpedAt(g, at), at, mayFor(g), tally, far);
      return built.length === 0 ? Infinity : tally.houses + tally.landmarks + tally.moved;
    };
    /** @param {Pt} at */
    const clearAt = (at) => costAt(at) === 0;
    const homeCeiled = underCeiling(home);
    const homeClear = clearAt(home);
    if (homeCeiled && homeClear) return home;

    // The seats in reach, sampled on a grid, nearest first.
    const low = sampleField(hf, home.x, home.y);
    /** @type {{ at: Pt, lower: boolean, ceiled: boolean }[]} */
    const cands = [];
    const seen = new Set();
    /** @param {{ step: number, arc: number }} grid @returns {{ at: Pt, lower: boolean, ceiled: boolean }[]} the seats new to this grid */
    const sample = (grid) => {
      /** @type {{ at: Pt, lower: boolean, ceiled: boolean }[]} */
      const found = [];
      for (let r = grid.step; r <= o.summitShift; r += grid.step) {
        const steps = Math.max(8, Math.round((2 * Math.PI * r) / grid.arc));
        for (let q = 0; q < steps; q++) {
          const a = (q / steps) * 2 * Math.PI;
          const at = rail({ x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r });
          if (!at || reach(at, home) > o.summitShift || others.some((p) => reach(at, p) < o.boroughGap)) continue;
          const key = `${Math.round(at.x * 4)},${Math.round(at.y * 4)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          found.push({ at, lower: sampleField(hf, at.x, at.y) <= low, ceiled: underCeiling(at) });
        }
      }
      cands.push(...found);
      return found;
    };
    let tries = 0;
    let spent = false;
    // A city's cathedral stands on its seat whatever the ground (deform leaves it there): where it would
    // stand on a summit, the seat cannot be clear — at least one building is cut there.
    const mark = plans[g].grown.blocks.find((b) => b.terra && b.x === 0 && b.y === 0);
    /** @param {Pt} at */
    const cathedralCut = (at) => Boolean(mark && !isl && !offSummits(mark, at));
    /** Warp to a seat, within the bound. @param {Pt} at @returns {number | null} buildings on a summit, or null with the bound spent */
    const cost = (at) => {
      if (tries >= SUMMIT_TRIES) {
        spent = true;
        return null;
      }
      tries++;
      return costAt(at);
    };
    // 1. Clear and under the ceiling: on each grid in turn, lower ground first, then nearest. A seat that
    // cannot be clear is still weighed against the others by what it really cuts (review pass 3): it is
    // passed over only where it could not cut fewer than the best seat so far (it cuts at least its cathedral).
    const homeCost = costAt(home);
    let best = { at: home, n: homeCost, ceiled: homeCeiled };
    for (const grid of SEAT_GRIDS) {
      const found = sample(grid);
      if (noRoom || spent) continue;
      const firstLower = isl ? [] : found.filter((c) => c.ceiled && c.lower);
      const thenHigher = found.filter((c) => c.ceiled && (isl || !c.lower));
      for (const c of [...firstLower, ...thenHigher]) {
        if (cathedralCut(c.at) && best.ceiled && best.n <= 1) continue;
        const n = cost(c.at);
        if (n === null) break;
        if (n === 0) {
          searched.set(g, spent ? 'budget' : 'all');
          return c.at;
        }
        if (Number.isFinite(n) && (!best.ceiled || n < best.n)) best = { at: c.at, n, ceiled: true };
      }
    }
    // 2. Clear, over the ceiling: the lowest such seat on its own mountain — the dial's own measure
    // (review pass 3: raw ground height ranked seats across two mountains the wrong way) — its own among them.
    if (!noRoom) {
      const tall = (/** @type {Pt} */ p) => heightOnMountain(hf, (tops ??= mountainTops(hf, summits)), p, coastLine);
      const pool = [...cands.filter((c) => !c.ceiled).map((c) => c.at), ...(homeCeiled ? [] : [home])].sort((p, q) => tall(p) - tall(q));
      for (const at of pool) {
        const clear = at === home ? homeClear : !cathedralCut(at) && cost(at) === 0;
        if (spent) break;
        if (clear) {
          searched.set(g, 'all');
          return at;
        }
      }
    }
    searched.set(g, noRoom ? 'no-room' : spent ? 'budget' : 'all');
    if (!isl || !own) return best.at;

    // 3. An island town with no clear seat: one building.
    const hamlet = islandHamlet(g, isl, own, home);
    if (hamlet) {
      plans[g].grown = { blocks: [hamlet.block], extent: blocksExtent([hamlet.block]) };
      // (A hair under what was reached, so the building it was reached with stands.)
      relieved.set(g, { summit: own, clear: hamlet.clear - 1e-6 });
      return hamlet.at;
    }
    relieved.set(g, { summit: own, clear: -Infinity });
    const seatsTried = [
      ...(homeCeiled ? [home] : []),
      // The nearest seats in reach under the ceiling, by how far they move it (review pass 3: the grids
      // were taken in turn, so a fine seat 1 px off came after coarse seats 2 px off).
      ...cands
        .filter((c) => c.ceiled)
        .map((c) => c.at)
        .sort((p, q) => reach(p, home) - reach(q, home))
        .slice(0, HOUSE_SEATS),
      ...(homeCeiled ? [] : [home]),
    ];
    for (const at of seatsTried) {
      const house = islandHouse(g, isl, own, at);
      if (house) {
        plans[g].grown = { blocks: [house], extent: blocksExtent([house]) };
        return at;
      }
    }
    return home;
  };
  /**
   * Where a settlement may be seated near `p`, held as it is held (see
   * offTheSummit): an island's town on its island, a river town on its bank,
   * a town beside the capital on its ring round it (the ring through `home`),
   * any other on buildable ground. Null where there is no such place.
   * @param {number} g @param {Pt} home @returns {(p: Pt) => Pt | null}
   */
  const railFor = (g, home) => {
    const lead = works[plans[g].lead].id;
    const isl = islandOf.get(lead);
    const line = riverLineOf(g);
    const capitalSeat = seats.get(CAPITAL);
    const ring = besideIds.has(lead) && capitalSeat ? reach(home, capitalSeat) : 0;
    return (p) => {
      if (isl) return reach(p, isl) < isl.reach && dry(p) ? p : null;
      if (line) return bankBeside(line, p, o.riverBank, buildable);
      if (ring > 0 && capitalSeat) {
        const d = reach(p, capitalSeat);
        if (d < 1e-9) return null;
        const on = { x: capitalSeat.x + ((p.x - capitalSeat.x) * ring) / d, y: capitalSeat.y + ((p.y - capitalSeat.y) * ring) / d };
        return buildable(on) ? on : null;
      }
      return buildable(p) ? p : null;
    };
  };
  /**
   * Whether each settlement's search judged every sampled seat in reach
   * (`all`), ran out of warps (`budget`), or needed none: an island too small
   * for any building on it to keep the clearance (`no-room`).
   * @type {Map<number, 'all' | 'budget' | 'no-room'>}
   */
  const searched = new Map();
  /**
   * How far from its summit an island's dry ground reaches: the farthest
   * point, on 360 bearings every 0.25 px out to the island's reach, standing
   * above the drawn coast.
   * @param {import('./archipelago.js').Island} isl @param {Pt} summit
   */
  const dryReach = (isl, summit) => {
    let most = 0;
    for (let q = 0; q < 360; q++) {
      const a = (q / 360) * 2 * Math.PI;
      for (let r = isl.reach + reach(summit, isl); r > most; r -= 0.25) {
        const p = { x: summit.x + Math.cos(a) * r, y: summit.y + Math.sin(a) * r };
        if (reach(p, isl) < isl.reach && isAbove(hf, p.x, p.y, floor)) {
          most = r;
          break;
        }
      }
    }
    return most;
  };
  /**
   * How far a building of an island's town could be moved and still stand on
   * the island: from anywhere within the island's reach of its seat, across it.
   * @param {import('./archipelago.js').Island} isl @param {Pt} seat
   */
  const islandFar = (isl, seat) => Math.min(160, reach(seat, isl) + 2 * isl.reach + 40);
  /**
   * The beacon glow of a summit, by the beacon dials the page draws it with.
   * @param {Pt} summit
   */
  const glowOf = (summit) =>
    beaconRadii(peaks[summits.indexOf(summit)].importance, {
      beaconOpacity: opts.beaconOpacity ?? 1,
      beaconImportance: opts.beaconImportance ?? 0,
    }).glow;
  /** Its smallest house: the one that stands farthest out on a small island. @param {number} g */
  const smallestHouse = (g) => plans[g].grown.blocks.reduce((s, b) => (b.w * b.h < s.w * s.h ? b : s));
  /**
   * An island town as one building, seated on it (see offTheSummit): the
   * seat within `summitShift` of its own that stands it farthest from the
   * summit — under the ceiling where any is — its smallest house there,
   * turned whichever way of twelve lets it stand, with its whole footprint
   * dry, off the summit's beacon glow (the bright middle disc: ho-08.4's
   * measure, review N4), and the full clearance off every other summit. The
   * clearance reached is the distance from the summit to the building's
   * drawn reach, the rule's own measure. Null where the island has no such
   * seat in reach.
   * @param {number} g @param {import('./archipelago.js').Island} isl @param {Pt} summit @param {Pt} home
   * @returns {{ at: Pt, block: Block, clear: number, ceiled: boolean } | null}
   */
  const islandHamlet = (g, isl, summit, home) => {
    const glow = glowOf(summit);
    const first = smallestHouse(g);
    const others = { summit, clear: -Infinity };
    /** @type {{ at: Pt, block: Block, clear: number, ceiled: boolean } | null} */
    let over = null;
    for (let r = isl.reach; r >= 0; r -= 0.25) {
      const steps = Math.max(8, Math.round(4 * Math.PI * r));
      for (let q = 0; q < steps; q++) {
        const a = (q / steps) * 2 * Math.PI;
        const at = { x: summit.x + Math.cos(a) * r, y: summit.y + Math.sin(a) * r };
        if (reach(at, home) > o.summitShift || reach(at, isl) >= isl.reach || !dry(at)) continue;
        const ceiled = underCeiling(at);
        if (!ceiled && over) continue;
        // The slope turns a building to its contour (deform) by the same angle whatever its own, and
        // leaves one at the seat where it is: it is set so it stands turned `turn`.
        const along = deform([{ ...first, x: 0, y: 0, a: 0 }], hf, at, opts)[0].a;
        for (let turn = 0; turn < 180; turn += 15) {
          const one = { ...first, x: 0, y: 0, a: turn - along };
          const b = { ...first, x: 0, y: 0, a: turn };
          if (!standsDry(b, at)) continue;
          if (footprintGap({ ...b, x: at.x + b.x, y: at.y + b.y }, blockScale, [summit]) < glow) continue;
          if (!offSummits(b, at, others)) continue;
          const found = { at, block: one, clear: Math.hypot(at.x + b.x - summit.x, at.y + b.y - summit.y) - reachOf(b), ceiled };
          if (ceiled) return found;
          over = found;
          break;
        }
      }
    }
    return over;
  };
  /**
   * An island town's one house at a seat, its summit waived (see
   * offTheSummit): on the nearest ground of its island to the seat where the
   * whole footprint stands dry, off the beacon glow where any such ground
   * allows, the full clearance off every other summit, turned whichever way
   * of twelve lets it stand. Its smallest house; where that fits nowhere, the
   * 6 × 6 house a settlement is given back (review pass 2, F4). Null where
   * neither fits anywhere the search samples (every 0.25 px out to twice the
   * island's reach, 12 turns) — not a proof that no ground could hold one.
   * @param {number} g @param {import('./archipelago.js').Island} isl @param {Pt} summit @param {Pt} home the seat
   * @returns {Block | null} settlement-local, set so that deform at the seat leaves it where it was found
   */
  const islandHouse = (g, isl, summit, home) => {
    const glow = glowOf(summit);
    const others = { summit, clear: -Infinity };
    for (const first of [smallestHouse(g), { x: 0, y: 0, w: 6, h: 6, a: 0 }]) {
      /** @type {Block | null} */
      let onGlow = null;
      for (let r = 0; r <= 2 * isl.reach; r += 0.25) {
        const steps = r === 0 ? 1 : Math.max(8, Math.round(4 * Math.PI * r));
        for (let q = 0; q < steps; q++) {
          const a = (q / steps) * 2 * Math.PI;
          const spot = { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r };
          if (reach(spot, isl) >= isl.reach) continue;
          // Where the slope at the seat carries a building set here (deform): its place does not depend
          // on its angle, and its angle is turned by the same amount whatever it was.
          const probe = { ...first, x: spot.x - home.x, y: spot.y - home.y, a: 0 };
          const [warped] = deform([probe], hf, home, opts);
          const at = { x: home.x + warped.x, y: home.y + warped.y };
          if (reach(at, isl) >= isl.reach || !dry(at)) continue;
          for (let turn = 0; turn < 180; turn += 15) {
            const b = { ...warped, a: turn };
            if (!standsDry(b, home) || !offSummits(b, home, others)) continue;
            const block = { ...probe, a: turn - warped.a };
            if (footprintGap({ ...b, ...at }, blockScale, [summit]) >= glow) return block;
            onGlow ??= block;
          }
        }
      }
      if (onGlow) return onGlow;
    }
    return null;
  };
  /** The one summit an island's town is kept a lesser clearance off, where its island has no room (see offTheSummit). @type {Map<number, Relief>} */
  const relieved = new Map();
  /**
   * What a settlement's buildings must satisfy: dry, and off the summits —
   * and an island's town's, on its island (ho-08.45: no building of one is
   * ever given back across the water).
   * @param {number} g @returns {Stands}
   */
  const mayFor = (g) => {
    const w = relieved.get(g) ?? null;
    const isl = islandOf.get(works[plans[g].lead].id);
    if (!isl) return w ? (b, seat) => standsDry(b, seat) && offSummits(b, seat, w) : stands;
    return (b, seat) => reach({ x: seat.x + b.x, y: seat.y + b.y }, isl) < isl.reach && standsDry(b, seat) && offSummits(b, seat, w);
  };
  const summitRule = o.summitClear > 0 || o.townCeiling < 1;
  /** @type {Pt[]} */
  const homes = ashore.slice();
  if (summitRule) {
    // In settlement order; each sees the others where they now stand.
    for (let g = 0; g < homes.length; g++) homes[g] = offTheSummit(g, homes[g], homes.filter((_, k) => k !== g));
  }
  /** Each settlement's buildings as they stand at its home, for the cheap look town spacing takes. */
  const atHome = summitRule ? homes.map((p, g) => ({ blocks: shapeAt(g, p), n: 0, ceiled: underCeiling(p) })) : [];
  atHome.forEach((h, g) => (h.n = summitCost(g, homes[g], relieved.get(g))));
  /** @type {Map<string, boolean>} */
  const spacedSeen = new Map();
  /**
   * May town spacing put a settlement here? Never onto more of a summit, nor
   * over the ceiling, than it stood at home (ho-08.45): the cheap look first
   * — its buildings as they stood there, carried over — then its buildings
   * warped to the ground here.
   * @param {number} g @param {Pt} p
   */
  const spacedOk = (g, p) => {
    if (!summitRule) return true;
    const h = atHome[g];
    if (!(underCeiling(p) || !h.ceiled)) return false;
    const w = relieved.get(g) ?? null;
    if (onSummits(h.blocks, p, w) > h.n) return false;
    const key = `${g}|${p.x}|${p.y}`;
    let ok = spacedSeen.get(key);
    if (ok === undefined) {
      ok = summitCost(g, p, w) <= h.n;
      spacedSeen.set(key, ok);
    }
    return ok;
  };
  /**
   * The nearest buildable ground to `p` that lies within `far` of `from` —
   * `from` itself where there is none (review F9: the dry-ground adjustment
   * is made inside the farthest-move dial, not after it) — and that `ok`
   * allows. Where `ok` has turned down `SPACED_TRIES` buildable places,
   * `from` (ho-08.45: spacing is not a search for a seat off the summits).
   * @param {Pt} p @param {Pt} from @param {number} far @param {(p: Pt) => boolean} [ok] @returns {Pt}
   */
  const seatWithin = (p, from, far, ok = () => true) => {
    const on = settle(p);
    let refused = 0;
    if (dry(on) && reach(on, from) <= far) {
      if (ok(on)) return on;
      refused++;
    }
    for (let r = 2; r <= 2 * far; r += 2) {
      const steps = Math.max(8, Math.round(Math.PI * r));
      for (let q = 0; q < steps; q++) {
        const a = (q / steps) * 2 * Math.PI;
        const pt = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
        if (reach(pt, from) <= far && buildable(pt)) {
          if (ok(pt)) return pt;
          if (++refused >= SPACED_TRIES) return { x: from.x, y: from.y };
        }
      }
    }
    // A copy: town spacing moves the places it is handed, and this one is the settlement's home.
    return { x: from.x, y: from.y };
  };
  // No town runs into another (practitioner, 2026-12-04): settlements are
  // moved apart until each pair stands clear by the sum of their sizes. The
  // capital stays on its shore; the lighter town gives way. And the river
  // wins (practitioner, on review F3): a settlement whose lead was seated on
  // a river's bank keeps that bank — it may slide along its river to clear a
  // neighbour, and a neighbour that is not on a river gives way to it. No
  // town ends farther than the `townShift` dial from its home, whatever
  // adjustment comes after the push (review F9); a town with no buildable
  // ground to go to inside that reach stays, and stays crowded.
  const radii = plans.map((p) => bodyRadius(p.grown.blocks));
  const stand =
    o.townSpacing > 0
      ? spreadSeats(
          homes,
          (i, j) => Math.max(o.boroughGap, (radii[i] + radii[j]) * o.townSpacing),
          plans.map((p) => 1 + p.weight),
          // The capital stays on its shore, and an island's town on its island.
          plans.map((p) => p.hasCapital || islandTowns.has(works[p.lead].id)),
          o.townShift,
          (p, i) => seatWithin(p, homes[i], o.townShift, (q) => spacedOk(i, q)),
          plans.map((_, g) => {
            const line = riverLineOf(g);
            return line ? (/** @type {Pt} */ at) => bankBeside(line, at, o.riverBank, (q) => buildable(q) && spacedOk(g, q)) : null;
          }),
          o.boroughGap,
        )
      : homes;

  /** What the summits cost each settlement where it was last laid out (review F5). @type {Map<number, Tally>} */
  const tallies = new Map();
  /**
   * One settlement laid out on a seat: its buildings warped to the ground
   * there and kept out of the water, divided among its member writings, each
   * member returned as a town with a seat of its own. Null where `within`
   * is given and some borough has no building to be seated on inside it.
   * @param {number} g @param {Pt} seat
   * @param {Pt[]} taken the seats already spoken for (every settlement's, and the towns placed so far)
   * @param {((id: string, p: Pt) => boolean) | null} within may the town `id` be seated at `p`?
   * @returns {CartographyTown[] | null}
   */
  const settlementAt = (g, seat, taken, within) => {
    const { members, lead, hasCapital, level, grown, home } = plans[g];
    const may = mayFor(g);
    /** @type {Tally} */
    const tally = { houses: 0, landmarks: 0, moved: 0 };
    let blocks = keepDry(deform(grown.blocks, hf, seat, opts), seat, may, tally);
    if (hasCapital) {
      // A landmark for each city the capital published (a draft is not its publication).
      const cities = works.filter((w, i) => indexer.venue(w.id) === CAPITAL && isPublished(w) && group[i] !== g && levels[i] >= 3);
      // A raised landmark is larger than the house it replaces: check again.
      blocks = keepDry(addOpenLandmarks(blocks, cities.length), seat, may, tally);
    }
    // The settlement's last laying-out is the one drawn: what the summits cost it is read from there.
    tallies.set(g, tally);
    // One point per member: the lead at the centre, the others out toward
    // where they would have sat, so a borough faces what it writes about.
    const span = blocksExtent(blocks) * 0.55;
    const points = members.map((i, k) => {
      if (k === 0) return { x: 0, y: 0 };
      const dx = seatList[i].x - home.x;
      const dy = seatList[i].y - home.y;
      const h = hashSeed(works[i].id, seed);
      const bearing = Math.hypot(dx, dy) < 1 ? ((h % 360) * Math.PI) / 180 : Math.atan2(dy, dx) + ((h % 100) / 100 - 0.5);
      return { x: Math.cos(bearing) * span, y: Math.sin(bearing) * span };
    });
    // A heavier writing holds more of the town (the `boroughWeight` dial; 0 =
    // equal shares). A member's mass is what it documents or publishes.
    const masses = members.map((i) => Math.exp(weights[i]));
    const mean = masses.reduce((sum, m) => sum + m, 0) / masses.length;
    const sizes = masses.map((m) => Math.pow(m / mean, o.boroughWeight / 2));
    const parts = members.length === 1 ? [blocks] : partitionBoroughs(blocks, points, o.boroughLane, sizes);
    /** @type {CartographyTown[]} */
    const out = [];
    for (let k = 0; k < members.length; k++) {
      const i = members[k];
      const w = works[i];
      const venue = indexer.venue(w.id);
      // Drawn open: an essay its venue published, seated outside the venue. A draft is not collected.
      const open = venue != null && isPublished(w) && isTown.has(venue) && groupOf(venue) !== g;
      const given = parts[k].length > 0 ? null : moveDry({ x: points[k].x, y: points[k].y, w: 6, h: 6, a: 0 }, seat, [], may);
      const own = parts[k].length > 0 ? parts[k] : given ? [given] : [];
      // The lead keeps the settlement's seat; a borough is seated on one of
      // its own buildings, clear of every other seat where it can be.
      const avoid = [...taken, ...out.map((t) => t.seat)];
      const placed =
        k === 0
          ? { seat, blocks: own }
          : boroughSeatWhere(own, seat, avoid, o.boroughGap, within ? (p) => within(w.id, p) : undefined);
      if (!placed) return null;
      const drawn = open ? placed.blocks.map((b) => ({ ...b, open: true })) : placed.blocks;
      out.push({
        id: w.id,
        name: w.name,
        seat: placed.seat,
        level: members.length === 1 ? level : k === 0 && hasCapital ? level : levels[i],
        weight: weights[i],
        blocks: drawn,
        extent: blocksExtent(drawn),
        match: matchesFilter(w, state),
        town: works[lead].id,
        capital: w.id === CAPITAL,
        riverTown: riverOf.has(w.id),
        open,
      });
    }
    return out;
  };
  /**
   * Every settlement laid out on its seat. Each stands where its lead sits;
   * those seats are kept a gap apart by the grouping and the spacing, and
   * every borough's seat is chosen clear of them.
   *
   * `unmoved` is each town's seat with no town moved for a neighbour (the
   * same layout on `homes`). Given it, no town — a borough either — is
   * seated farther than the `townShift` dial from that seat (review F9). A
   * borough is seated on one of its own buildings, and its settlement's
   * buildings are warped to the ground they stand on, so a settlement moved
   * the whole reach can leave a borough with no building inside its own:
   * then the settlement is drawn back toward its home, a quarter of its move
   * at a time (a river town along its bank), until every borough has one. At
   * home each borough has the building it is seated on with nothing moved.
   * @param {Pt[]} seatsOf one per settlement @param {Map<string, Pt> | null} unmoved
   * @returns {CartographyTown[]}
   */
  const layOut = (seatsOf, unmoved) => {
    const leadSeats = seatsOf.map((p) => ({ x: p.x, y: p.y }));
    const within = unmoved
      ? (/** @type {string} */ id, /** @type {Pt} */ p) => reach(p, /** @type {Pt} */ (unmoved.get(id))) <= o.townShift
      : null;
    /** @type {CartographyTown[]} */
    const laid = [];
    for (let g = 0; g < plans.length; g++) {
      const taken = () => [...leadSeats, ...laid.map((t) => t.seat)];
      let here = settlementAt(g, leadSeats[g], taken(), within);
      const line = riverLineOf(g);
      for (let part = 3; !here && part >= 0; part--) {
        /** @type {Pt | null} */
        let back = { x: homes[g].x + ((seatsOf[g].x - homes[g].x) * part) / 4, y: homes[g].y + ((seatsOf[g].y - homes[g].y) * part) / 4 };
        if (part === 0) back = homes[g];
        else if (line) back = bankBeside(line, back, o.riverBank, buildable);
        if (!back || (part > 0 && (!dry(back) || reach(back, homes[g]) > o.townShift))) continue;
        leadSeats[g] = back;
        here = settlementAt(g, back, taken(), within);
      }
      // (At home the layout is the unmoved one, so every borough's own building is in reach: never null.)
      laid.push(.../** @type {CartographyTown[]} */ (here ?? settlementAt(g, leadSeats[g], taken(), null)));
    }
    return laid;
  };
  const unmoved = layOut(homes, null);
  let towns = stand.every((p, g) => p.x === homes[g].x && p.y === homes[g].y)
    ? unmoved
    : layOut(stand, new Map(unmoved.map((t) => [t.id, t.seat])));

  // ---- towns apart, as drawn (ho-08.45) ----
  // Town spacing keeps seats apart; with the summit rule it may not move a
  // town onto a summit or over the ceiling, and a town it cannot move stays
  // where the summit search left it — two towns' buildings were drawn on top
  // of one another (the practitioner's look, 2026-12-10). Every building is
  // kept `TOWNS_APART` px of paper off every other town's, as drawn: the
  // rectangle at the page's building size, turned. A town that clashes is
  // moved — the lighter of the two that may move (never the capital, never
  // an island's town), on its own rail, no farther than town spacing may take
  // it from its unmoved seat, onto no more of a summit and not over the
  // ceiling — and laid out again as any town is. Where no seat in reach does,
  // its clashing houses are not built (`crowded`, named), then the other
  // town's; never a landmark, never a writing's last building.
  /** @type {Map<number, number>} houses each settlement does not build for another town's sake */
  const crowded = new Map();
  /** @type {Map<number, number>} houses moved off another building of their own settlement */
  let shiftedHouses = new Map();
  if (summitRule && o.townSpacing > 0) {
    const leadOf = (/** @type {number} */ g) => works[plans[g].lead].id;
    /** @type {CartographyTown[][]} */
    const byG = plans.map((_, g) => towns.filter((t) => t.town === leadOf(g)));
    const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
    const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;
    /**
     * Its buildings as the page writes them: the seat to 0.1 px, each
     * building's place, size at the page's building size and angle to 0.01
     * (settlement-map.js) — so the paper kept is there in the drawing, not
     * only in the arithmetic. Sizes come back already scaled.
     * @param {CartographyTown[]} list @returns {Block[]}
     */
    const placed = (list) =>
      list.flatMap((t) =>
        t.blocks.map((b) => ({ ...b, x: r1(t.seat.x) + r2(b.x), y: r1(t.seat.y) + r2(b.y), w: r2(b.w * blockScale), h: r2(b.h * blockScale), a: r2(b.a || 0) })),
      );
    /** At the page's size, for a building not yet so: a warped one, placed at a seat. @param {Block} b @param {Pt} at @returns {Block} */
    const sized = (b, at) => ({ ...b, x: at.x + b.x, y: at.y + b.y, w: b.w * blockScale, h: b.h * blockScale });
    /** @param {Block} b already at the page's size */
    const half = (b) => Math.hypot(b.w, b.h) / 2;
    /** @param {Block} a @param {Block} b both at the page's size */
    const tooNear = (a, b) => reach(a, b) < half(a) + half(b) + TOWNS_APART && drawnGap(a, b, 1) < TOWNS_APART;
    /** @param {Block[]} A @param {Block[]} B */
    const clash = (A, B) => A.some((a) => B.some((b) => tooNear(a, b)));
    const unmovedSeat = new Map(unmoved.map((t) => [t.id, t.seat]));
    /** @param {string} id @param {Pt} p */
    const within = (id, p) => reach(p, /** @type {Pt} */ (unmovedSeat.get(id))) <= o.townShift;
    /** @param {number} g */
    const movable = (g) => !plans[g].hasCapital && !islandOf.has(leadOf(g));
    /**
     * A seat near its own where settlement `g` clashes with no other town, laid out; or null.
     * @param {number} g @returns {CartographyTown[] | null}
     */
    const reseat = (g) => {
      const cur = /** @type {CartographyTown} */ (byG[g].find((t) => t.id === t.town)).seat;
      const rail = railFor(g, cur);
      const relief = relieved.get(g) ?? null;
      const before = summitCost(g, cur, relief);
      const ceiled = underCeiling(cur);
      const others = byG.flatMap((list, k) => (k === g ? [] : placed(list)));
      const otherLeads = byG.flatMap((list, k) => (k === g ? [] : list.filter((t) => t.id === t.town).map((t) => t.seat)));
      const taken = byG.flatMap((list, k) => (k === g ? [] : list.map((t) => t.seat)));
      const saved = tallies.get(g);
      const seen = new Set();
      for (let r = APART_STEP; r <= o.townShift; r += APART_STEP) {
        const steps = Math.max(8, Math.round((2 * Math.PI * r) / (2 * APART_STEP)));
        for (let q = 0; q < steps; q++) {
          const a = (q / steps) * 2 * Math.PI;
          const at = rail({ x: cur.x + Math.cos(a) * r, y: cur.y + Math.sin(a) * r });
          if (!at || !within(leadOf(g), at) || otherLeads.some((p) => reach(at, p) < o.boroughGap)) continue;
          const key = `${Math.round(at.x * 2)},${Math.round(at.y * 2)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (ceiled && !underCeiling(at)) continue;
          const warped = warpedAt(g, at);
          // No more of a summit than where it stood (summitCost's count, on this one warp).
          let cut = 0;
          for (const b of warped) if (!offSummits(b, at, relief) && (b.terra || standsDry(b, at))) cut++;
          if (cut > before) continue;
          const reachOut = blocksExtent(warped) + 12;
          const near = others.filter((b) => reach(b, at) < reachOut + half(b) + TOWNS_APART);
          // A first look: a warped building that clashes and will stand (dry, or a landmark); then the settlement as laid out.
          if (warped.some((b) => { const w = sized(b, at); return near.some((x) => tooNear(w, x)) && (b.terra || standsDry(b, at)); })) continue;
          const laid = settlementAt(g, at, taken, within);
          if (laid && !clash(placed(laid), near)) return laid;
        }
      }
      if (saved) tallies.set(g, saved);
      return null;
    };
    /**
     * Not built for another town's sake: the houses of settlement `g` that
     * come too near `h`'s — never a landmark, never a writing's last.
     * @param {number} g @param {number} h
     */
    const prune = (g, h) => {
      const theirs = placed(byG[h]);
      let n = 0;
      byG[g] = byG[g].map((t) => {
        let keep = t.blocks;
        for (const b of t.blocks) {
          if (b.terra || keep.length <= 1) continue;
          const [mine] = placed([{ ...t, blocks: [b] }]);
          if (theirs.some((x) => tooNear(mine, x))) {
            keep = keep.filter((k) => k !== b);
            n++;
          }
        }
        return keep === t.blocks ? t : { ...t, blocks: keep, extent: blocksExtent(keep) };
      });
      if (n > 0) crowded.set(g, (crowded.get(g) ?? 0) + n);
    };
    /** Pairs left touching: their clash is all landmarks and last buildings. @type {Set<string>} */
    const touching = new Set();
    for (let round = 0; round < 4 * plans.length; round++) {
      /** @type {[number, number] | null} */
      let pair = null;
      for (let g = 0; g < plans.length && !pair; g++) {
        const A = placed(byG[g]);
        for (let h = g + 1; h < plans.length && !pair; h++) {
          if (!touching.has(`${g}|${h}`) && clash(A, placed(byG[h]))) pair = [g, h];
        }
      }
      if (!pair) break;
      const [g, h] = pair;
      const movers = pair.filter(movable).sort((p, q) => plans[p].weight - plans[q].weight);
      let moved = false;
      for (const m of movers) {
        const laid = reseat(m);
        if (laid) {
          byG[m] = laid;
          moved = true;
          break;
        }
      }
      if (moved) continue;
      const [light, heavy] = plans[g].weight <= plans[h].weight ? [g, h] : [h, g];
      prune(light, heavy);
      if (clash(placed(byG[light]), placed(byG[heavy]))) prune(heavy, light);
      if (clash(placed(byG[g]), placed(byG[h]))) touching.add(`${g}|${h}`);
    }
    /** @type {Map<number, number>} houses moved off another of their own settlement's buildings */
    const shifted = new Map();
    /**
     * Move the `m`th drawn building of settlement `g` (see the loop below) to
     * the nearest ground it may stand on clear of every other building of the
     * settlement at full size — kept only where it then keeps its paper off
     * every other town's. The drawn copy `all[m]` follows it.
     * @param {number} g @param {Block[]} all @param {number} m
     */
    const moveApart = (g, all, m) => {
      let k = 0;
      for (const [ti, t] of byG[g].entries()) {
        for (const [bi, b] of t.blocks.entries()) {
          if (k++ !== m) continue;
          const clear = byG[g].flatMap((u) => u.blocks.filter((x) => x !== b).map((x) => ({ ...x, x: u.seat.x + x.x - t.seat.x, y: u.seat.y + x.y - t.seat.y })));
          const moved = moveDry(b, t.seat, clear, mayFor(g));
          if (!moved) return;
          const next = { ...t, blocks: t.blocks.map((x, n) => (n === bi ? moved : x)) };
          const [drawn] = placed([{ ...next, blocks: [moved] }]);
          if (byG.some((list, h) => h !== g && placed(list).some((x) => tooNear(drawn, x)))) return;
          byG[g] = byG[g].map((u, n) => (n === ti ? { ...next, extent: blocksExtent(next.blocks) } : u));
          all[m] = drawn;
          shifted.set(g, (shifted.get(g) ?? 0) + 1);
          return;
        }
      }
    };
    // Inside a settlement its streets abut and are left as laid out; but no
    // building is drawn on top of another of its own: where two overlap as
    // drawn, the later house is not built (`crowded`) — never a landmark,
    // never a writing's last building.
    for (let g = 0; g < plans.length; g++) {
      const all = placed(byG[g]);
      /** Which writing each drawn building belongs to, and how many each has left. */
      const owner = byG[g].flatMap((t) => t.blocks.map(() => t.id));
      const left = new Map(byG[g].map((t) => [t.id, t.blocks.length]));
      /** @type {Set<Block>} the drawn copies left out */
      const out = new Set();
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          if (out.has(all[i]) || out.has(all[j]) || reach(all[i], all[j]) >= half(all[i]) + half(all[j]) || drawnGap(all[i], all[j], 1) > 0) continue;
          // The later of the two, unless it is a landmark or its writing's last building; then the earlier.
          const may = (/** @type {number} */ k) => !all[k].terra && /** @type {number} */ (left.get(owner[k])) > 1;
          const k = may(j) ? j : may(i) ? i : -1;
          if (k >= 0) {
            out.add(all[k]);
            left.set(owner[k], /** @type {number} */ (left.get(owner[k])) - 1);
          } else {
            // Both are what keeps a writing on the map: one of them is moved instead — the later house, else the
            // earlier — to the nearest ground it may stand on, clear of its settlement's other buildings.
            const m = !all[j].terra ? j : !all[i].terra ? i : -1;
            if (m >= 0) moveApart(g, all, m);
          }
        }
      }
      if (out.size === 0) continue;
      let k = 0;
      let n = 0;
      byG[g] = byG[g].map((t) => {
        const keep = t.blocks.filter(() => {
          const drop = out.has(all[k++]);
          return !drop;
        });
        const kept = keep.length > 0 ? keep : t.blocks.slice(0, 1);
        n += t.blocks.length - kept.length;
        return kept.length === t.blocks.length ? t : { ...t, blocks: kept, extent: blocksExtent(kept) };
      });
      if (n > 0) crowded.set(g, (crowded.get(g) ?? 0) + n);
    }
    shiftedHouses = shifted;
    towns = byG.flat();
  }
  // Catalog order, as before — callers index and find by id.
  const order = new Map(works.map((w, i) => [w.id, i]));
  towns.sort((a, b) => /** @type {number} */ (order.get(a.id)) - /** @type {number} */ (order.get(b.id)));

  // ---- what the summit rule could not do (ho-08.45) ----
  // Every settlement where the rule gave way, named: an island's town kept
  // a lesser clearance (one building) or none, houses not built because they
  // would stand on a summit, a seat over the ceiling. Nothing here is silent.
  /** @type {CartographySummitException[]} */
  const exceptions = [];
  if (summitRule) {
    for (let g = 0; g < plans.length; g++) {
      const leadId = works[plans[g].lead].id;
      const lead = /** @type {CartographyTown} */ (towns.find((t) => t.id === leadId));
      const members = towns.filter((t) => t.town === leadId).map((t) => t.id);
      const isl = islandOf.get(leadId);
      /** @type {CartographySummitException['hold']} */
      const hold = plans[g].hasCapital ? 'capital' : isl ? 'island' : riverLineOf(g) ? 'river' : besideIds.has(leadId) ? 'beside' : 'free';
      const moved = lead.seat.x !== homes[g].x || lead.seat.y !== homes[g].y;
      const how = searched.get(g);
      /** Why it is where it is, unless town spacing moved it off a seat that was clear of what is reported. @type {CartographySummitException['stage']} */
      const stage = plans[g].hasCapital ? 'fixed' : how === 'budget' ? 'budget' : how === 'no-room' ? 'no-room' : 'no-seat';
      const w = relieved.get(g);
      if (w) {
        const summit = peaks[summits.indexOf(w.summit)].id;
        // Measured on what is drawn (review pass 2, F4): the rule's clearance, the footprint's gap, the glow.
        const drawn = towns.filter((t) => t.town === leadId).flatMap((t) => t.blocks.map((b) => ({ ...b, x: t.seat.x + b.x, y: t.seat.y + b.y })));
        if (drawn.length === 0) {
          exceptions.push({ town: leadId, members, kind: 'unplaced', hold, summit, stage });
        } else {
          const clear = Math.min(...drawn.map((b) => reach(b, w.summit) - reachOf(b)));
          const gap = Math.min(...drawn.map((b) => footprintGap(b, blockScale, [w.summit])));
          const kind = Number.isFinite(w.clear) ? 'one-building' : 'waived';
          exceptions.push({ town: leadId, members, kind, hold, summit, clear, gap, glow: gap >= glowOf(w.summit), stage });
        }
      }
      const tally = tallies.get(g) ?? { houses: 0, landmarks: 0, moved: 0 };
      if (tally.houses > 0 || tally.landmarks > 0 || tally.moved > 0) {
        exceptions.push({
          town: leadId,
          members,
          kind: 'trimmed',
          hold,
          count: tally.houses,
          landmarks: tally.landmarks,
          moved: tally.moved,
          stage: moved && atHome[g].n === 0 ? 'spacing' : stage,
        });
      }
      if (crowded.has(g) || shiftedHouses.has(g)) {
        exceptions.push({ town: leadId, members, kind: 'crowded', hold, count: crowded.get(g) ?? 0, moved: shiftedHouses.get(g) ?? 0, stage: 'spacing' });
      }
      if (!underCeiling(lead.seat)) {
        tops ??= mountainTops(hf, summits);
        exceptions.push({ town: leadId, members, kind: 'over-ceiling', hold, height: heightOnMountain(hf, tops, lead.seat, coastLine), stage: moved && atHome[g].ceiled ? 'spacing' : stage });
      }
    }
  }

  // ---- the monasteries (ho-08.4) ----
  /** @type {CartographyMonastery[]} */
  const monasteries = [];
  const emergenceScale = opts.emergenceScale ?? (() => 1);
  const worldStands = peakWorks(indexer).every((w) => emergenceScale(w.id) === 1);
  const half = o.monasterySize;
  if (half > 0 && worldStands) {
    const blockScale = opts.townBlockScale ?? 1;
    const clearing = opts.townClear ?? 0;
    for (const id of MONASTERIES) {
      const peak = peaks.find((p) => p.id === id);
      const work = indexer.getWork(id);
      if (!peak || !work) continue;
      const seat = { x: peak.x, y: peak.y };
      const blocks = cloister(half, hashSeed(`monastery:${id}`, seed) % 90);
      // It stands where it stands — the summit — and yields to no town. A town
      // built up onto the summit (ho-07's seat, 20 px below it, whatever the
      // town's size) can run into it; that is reported, and ho-08.45, which
      // takes the towns off the summits, is where it ends.
      const crowded = towns.some((t) =>
        t.blocks.some((b) => {
          const r = (Math.hypot(b.w, b.h) * blockScale) / 2 + clearing;
          return reach({ x: t.seat.x + b.x, y: t.seat.y + b.y }, seat) < r + half * Math.SQRT2;
        }),
      );
      monasteries.push({ id, seat, blocks, extent: blocksExtent(blocks), match: matchesFilter(work, state), crowded });
    }
  }
  return { towns, monasteries, exceptions };
}

/**
 * Is a point nearer a polyline than `limit`? The arithmetic `footprintGap`
 * uses for a building of no size (ho-08.45: the river test runs for every
 * seat the summit search samples, and this is the same answer without the
 * rectangle's frame and clipping): each segment taken in the point's frame,
 * the distance to its nearest point; a one-point line is that point.
 * @param {Pt} p @param {Pt[]} line @param {number} limit @returns {boolean}
 */
function pointNear(p, line, limit) {
  if (line.length === 0) return false;
  let s = { x: line[0].x - p.x, y: line[0].y - p.y };
  if (Math.hypot(Math.abs(s.x), Math.abs(s.y)) < limit) return true;
  for (let i = 1; i < line.length; i++) {
    const e = { x: line[i].x - p.x, y: line[i].y - p.y };
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const len = dx * dx + dy * dy;
    const t = len > 0 ? Math.max(0, Math.min(1, ((0 - s.x) * dx + (0 - s.y) * dy) / len)) : 0;
    if (Math.hypot(0 - s.x - dx * t, 0 - s.y - dy * t) < limit) return true;
    s = e;
  }
  return false;
}

/**
 * Push a point out of every furniture reserve (ho-08: the cartouche, the face
 * key), exiting through each nearest expanded edge; points already clear are
 * untouched. The footprints sit at opposite margins, so the sequential pass
 * never nudges a point from one into another.
 * @param {{ x: number, y: number }} pt
 * @param {{ x: number, y: number, w: number, h: number }[]} rects
 * @param {number} pad
 * @returns {{ x: number, y: number }}
 */
function nudgeOutOfReserves(pt, rects, pad) {
  let out = pt;
  for (const r of rects) out = nudgeOutOfReserve(out, r, pad);
  return out;
}

/**
 * Push a point out of one furniture reserve, exiting through the nearest
 * expanded edge; points already clear are untouched. Content never sits
 * under the map's furniture.
 * @param {{ x: number, y: number }} pt
 * @param {{ x: number, y: number, w: number, h: number }} r
 * @param {number} pad
 * @returns {{ x: number, y: number }}
 */
function nudgeOutOfReserve(pt, r, pad) {
  if (
    pt.x < r.x - pad ||
    pt.x > r.x + r.w + pad ||
    pt.y < r.y - pad ||
    pt.y > r.y + r.h + pad
  ) {
    return pt;
  }
  const left = pt.x - (r.x - pad);
  const right = r.x + r.w + pad - pt.x;
  const top = pt.y - (r.y - pad);
  const bottom = r.y + r.h + pad - pt.y;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: r.x - pad, y: pt.y };
  if (m === right) return { x: r.x + r.w + pad, y: pt.y };
  if (m === top) return { x: pt.x, y: r.y - pad };
  return { x: pt.x, y: r.y + r.h + pad };
}

/**
 * Road edges for a set of placed towns (ho-08): `companion_to` edges where BOTH
 * endpoints are settlements — town-to-town connections sit flat in the valleys.
 * Symmetric edges answer from both endpoints, so each road is deduplicated by
 * its sorted id pair. Querying the Indexer for the edges is the Cartographer's
 * job (CLAUDE.md boundary); src/feature-map.js renders the returned shapes.
 * @param {Indexer} indexer
 * @param {CartographyTown[]} towns
 * @returns {import('./feature-map.js').RoadEdge[]}
 */
export function computeRoadEdges(indexer, towns) {
  const townSet = new Set(towns.map((t) => t.id));
  /** @type {Map<string, { x: number, y: number }>} */
  const townSeat = new Map(towns.map((t) => [t.id, t.seat]));
  /** @type {import('./feature-map.js').RoadEdge[]} */
  const roadEdges = [];
  const seenRoads = new Set();
  for (const t of towns) {
    for (const e of indexer.getOutgoing(t.id, 'companion_to')) {
      if (!townSet.has(e.target)) continue;
      const key = [t.id, e.target].sort().join('|');
      if (seenRoads.has(key)) continue;
      seenRoads.add(key);
      const dest = townSeat.get(e.target);
      if (!dest) continue;
      roadEdges.push({ from: t.seat, to: dest, id: key, strength: 2 });
    }
  }
  return roadEdges;
}

/**
 * Trail edges (ho-08), two kinds. Climbs: `documents` edges from settlements
 * to their documented peaks — no footRadius, the town seat is already placed
 * at the peak foot by the seating algorithm. Hiking trails: `validates` edges
 * where BOTH endpoints are peaks — a path walked between summits; both
 * endpoints pull back to their peak's foot (radius from importance, the
 * field's radius convention) so the trail doesn't cut into summit marks.
 * Deduplicated by sorted id pair.
 * @param {Indexer} indexer
 * @param {CartographyTown[]} towns
 * @param {import('./field.js').PositionedPeak[]} peaks
 * @param {{ radiusBase?: number, radiusScale?: number, footFrac?: number }} [opts]
 * @returns {import('./feature-map.js').TrailEdge[]}
 */
export function computeTrailEdges(indexer, towns, peaks, opts = {}) {
  const radiusBase = opts.radiusBase ?? 12;
  const radiusScale = opts.radiusScale ?? 8;
  const footFrac = opts.footFrac ?? 0.75;
  /** @type {Map<string, import('./field.js').PositionedPeak>} */
  const peakMap = new Map(peaks.map((p) => [p.id, p]));
  /** @type {import('./feature-map.js').TrailEdge[]} */
  const trailEdges = [];
  for (const t of towns) {
    for (const e of indexer.getOutgoing(t.id, 'documents')) {
      const peak = peakMap.get(e.target);
      if (!peak) continue;
      trailEdges.push({
        from: t.seat,
        to: { x: peak.x, y: peak.y },
        id: `${t.id}→${e.target}`,
      });
    }
  }
  const footR = (/** @type {import('./field.js').PositionedPeak} */ p) =>
    (radiusBase + p.importance * radiusScale) * footFrac;
  const seenHikes = new Set();
  for (const p of peaks) {
    for (const e of indexer.getOutgoing(p.id, 'validates')) {
      const target = peakMap.get(e.target);
      if (!target) continue;
      const key = [p.id, e.target].sort().join('|');
      if (seenHikes.has(key)) continue;
      seenHikes.add(key);
      trailEdges.push({
        from: { x: p.x, y: p.y },
        to: { x: target.x, y: target.y },
        id: key,
        footRadius: footR(target),
        startRadius: footR(p),
      });
    }
  }
  return trailEdges;
}

/**
 * Live component over an Indexer + Gate. Holds the ephemeral seed used when the
 * URL carries none, so a plain reload produces a novel layout while `?seed=N`
 * reproduces a fixed one. `randomSeed` is injectable for tests.
 * @param {Indexer} indexer
 * @param {{ currentState: () => FilterState, currentSeed: () => number | null }} gate
 * @param {CartographyOpts & { randomSeed?: () => number }} [opts]
 */
export function createCartographer(indexer, gate, opts = {}) {
  const randomSeed = opts.randomSeed ?? (() => Math.floor(Math.random() * 0x7fffffff));
  let ephemeral = randomSeed();

  /** The seed in force: the URL's if present, else the current ephemeral one. */
  const activeSeed = () => gate.currentSeed() ?? ephemeral;

  /** Roll a fresh ephemeral seed (used only when the URL carries none). */
  const reseed = () => {
    ephemeral = randomSeed();
    return activeSeed();
  };

  /** Compute the field for the current Gate state at the active seed. */
  const field = () => computeField(indexer, gate.currentState(), activeSeed(), opts);

  return Object.freeze({ activeSeed, reseed, field });
}
