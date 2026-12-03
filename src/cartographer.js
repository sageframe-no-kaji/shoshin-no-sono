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
import { layoutRanges, saddlePeaks } from './ranges.js';
import { computeWater, noWater, nudgeDry } from './hydrology.js';
import {
  townSeat,
  seatDownhill,
  sizeBand,
  growSettlement,
  deform,
  blocksExtent,
  TOWN_DEFAULTS,
} from './settlements.js';

/** @typedef {import('./gate.js').FilterState} FilterState */
/** @typedef {import('./indexer.js').Work} Work */
/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./field.js').FieldOpts} FieldOpts */

/** Works in this group are commentary (towns, ho-07); everything else is a peak. */
export const TOWN_GROUP = 'writing';

/**
 * The summit the lake is sited under (ho-08.1 Decision 1). Destructive
 * Interference is in the catalog today and remains the Interference range's
 * summit after the keisaku cutover, so the rule is the same before and after.
 * A cartographic convention, owned here — the Indexer knows nothing of it.
 */
export const LAKE_ANCHOR = 'destructive-interference';

/**
 * Default sink depth for works that don't match the active filter (Decision 2/8).
 * Landed at 0.45 in ho-06.5: with the low base radius, non-matching works need a
 * higher floor to recede to legible small hills rather than collapse to dots.
 */
const DEFAULT_RELEVANCE_FLOOR = 0.45;

/**
 * Cartographic role: a work is a peak unless it is commentary-about-works. The
 * rule is work-versus-commentary, operationalized via `group`, not the `media`
 * array — so Pink Teaming (website+writing) stays a peak and The Same Lever
 * (no documents edge) stays a town (Decision 5).
 * @param {Work} work
 * @returns {boolean}
 */
export function isPeak(work) {
  return work.group !== TOWN_GROUP;
}

/**
 * Archived works are OFF the recto entirely (practitioner-ruled at the range
 * pass, 2026-07-17): the pre-history pieces stay catalog and verso citizens,
 * but they do not enter the sampling — no massif, no town, no beacon, no
 * label, no weight in the sea datum or the thresholds. The corpus-floor
 * horizon marker still names where the record begins; the floor works
 * themselves speak from the verso.
 * @param {Work} work
 */
const sampled = (work) => work.status !== 'archived';

/** Peak works the recto samples (archived excluded). @param {Indexer} indexer @returns {Work[]} */
export function peakWorks(indexer) {
  return indexer.works().filter((w) => isPeak(w) && sampled(w));
}

/** Works that render as towns — the writing group, archived excluded. @param {Indexer} indexer @returns {Work[]} */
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
 * @typedef {FieldOpts & import('./ranges.js').RangeLayoutOpts & import('./ranges.js').SaddleOpts & import('./hydrology.js').WaterOpts & {
 *   relevanceFloor?: number,
 *   emergenceScale?: (id: string) => number,
 *   seaFraction?: number,
 *   coastRuggedness?: number,
 *   reserves?: { x: number, y: number, w: number, h: number }[]
 * }} CartographyOpts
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
      .filter(isPeak)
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
        .filter(isPeak)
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
  const works = peakWorks(indexer);
  const units = rangeUnits(indexer);

  // Positions come from the full peak set so a peak rises in place — its seat is
  // fixed from frame 0 and does not shift as the others emerge (positions are
  // seed-only, filter- and emergence-independent). With families in the catalog
  // (session 10) the placement is range-aware — members lay out adjacent along
  // their spine and the clusters scatter with the singles; a pre-v5 catalog
  // takes the plain ho-05 scatter unchanged.
  /** @type {import('./field.js').PositionedPeak[]} */
  let positioned;
  /** @type {import('./ranges.js').RangeConnector[]} */
  let connectors = [];
  if (units.length === 0) {
    positioned = computePositions(
      works.map((w) => ({ id: w.id, importance: w.importance, amplitude: w.importance })),
      seed,
      opts,
    );
  } else {
    /** @type {Set<string>} */
    const memberIds = new Set();
    /** @param {import('./ranges.js').RangeUnit} u */
    const collect = (u) => {
      for (const m of u.members) memberIds.add(m.id);
      u.children.forEach(collect);
    };
    units.forEach(collect);
    const singles = works
      .filter((w) => !memberIds.has(w.id))
      .map((w) => ({ id: w.id, importance: w.importance }));
    const layout = layoutRanges(units, singles, seed, opts);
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
  // The datum references the tallest SINGLE summit, not the summed field —
  // range clustering stacks the field max and would otherwise raise the sea
  // over every low-lying single (the drowned-works regression at the range
  // pass).
  const refMax = active.reduce((m, p) => Math.max(m, p.amplitude), 0);
  const heightfield = applySeaDatum(
    rawHeightfield([...active, ...saddles], seed, opts),
    opts.seaFraction ?? 0,
    {
      ruggedness: opts.coastRuggedness ?? 0,
      seed,
      refMax,
    },
  );
  const water = fieldWater(indexer, state, seed, opts, works, active, heightfield, refMax);
  return { peaks: active, heightfield, seed, ranges: rangeMeta(indexer), crests, water };
}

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

/** @type {WeakMap<object, Map<string, { x: number, y: number } | null>>} */
const siteMemo = new WeakMap();

/**
 * The lake site of the reference field — the same seed and dials with no
 * filter active. Building that field is as costly as building the visible
 * one, and a filter toggle would otherwise pay for it every time, so the
 * answer is remembered per catalog, seed and dial setting.
 * @param {Indexer} indexer @param {number} seed @param {CartographyOpts} opts
 * @returns {{ x: number, y: number } | null}
 */
function referenceSite(indexer, seed, opts) {
  const key = `${seed}|${JSON.stringify(opts, (_k, v) => (typeof v === 'function' ? undefined : v))}`;
  const memo = siteMemo.get(indexer) ?? new Map();
  siteMemo.set(indexer, memo);
  if (!memo.has(key)) {
    memo.set(key, computeField(indexer, { themes: [], media: [], status: [] }, seed, opts).water.site);
  }
  return memo.get(key) ?? null;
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
  const site = filtered ? referenceSite(indexer, seed, opts) : undefined;
  return computeWater(
    heightfield,
    {
      anchor: anchor ? { x: anchor.x, y: anchor.y } : null,
      peaks: active.map((p) => ({ x: p.x, y: p.y })),
      springs,
      seed,
      refMax,
      ...(filtered ? { site } : {}),
    },
    opts,
  ).water;
}

/**
 * @typedef {Object} CartographyTown
 * @property {string} id
 * @property {string} name label text (typography variant B)
 * @property {{ x: number, y: number }} seat placed position in field space
 * @property {number} level size band — 0 hamlet, 1 village, 2 town, 3 city
 * @property {number} weight settlementWeight that drove the band
 * @property {import('./settlements.js').Block[]} blocks deformed, settlement-local
 * @property {number} extent measured max corner radius (post-deform, for the label)
 * @property {boolean} match whether the town matches the active filter
 */

/**
 * @typedef {CartographyOpts & {
 *   anchorBias?: number, strengthFull?: number, secondaryStrength?: number,
 *   footOffset?: number, elongK?: number, elongCap?: number, contourFollow?: number,
 *   density?: number, extentScale?: number, thresholds?: number[]
 * }} TownOpts
 * With a `seaFraction` datum in force the heightfield's sea is flat zero, and
 * town seats stop just above the shore (negative ground prohibits settlement).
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

/**
 * Place the writing-group towns on a computed field (Decisions 2–6). Each town
 * is seated from the peaks it documents (blended barycenter, biased to
 * strength-3, pulled off the summit toward the foot), sized from its
 * settlementWeight (band + within-band density), grown in the abstract, then
 * deformed to the slope it lands on. A town with no documents edge falls back to
 * any outgoing edge to a peak (the-same-lever's argues_for → Glassroom) at a low
 * synthetic strength, so it seats central but leaning that anchor. Non-matching
 * towns are flagged for recession (Decision 6); they keep their seats. Pure and
 * seed-deterministic.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @param {CartographyField} field
 * @param {TownOpts} [opts]
 * @returns {CartographyTown[]}
 */
export function computeTowns(indexer, state, field, opts = {}) {
  const { peaks, heightfield: hf, seed } = field;
  /** @type {Map<string, { x: number, y: number }>} */
  const peakPos = new Map(peaks.map((p) => [p.id, { x: p.x, y: p.y }]));
  const centroid = fieldCentroid(peaks, hf);
  const secondaryStrength = opts.secondaryStrength ?? TOWN_DEFAULTS.secondaryStrength;
  const footOffset = opts.footOffset ?? TOWN_DEFAULTS.footOffset;
  const baseDensity = opts.density ?? TOWN_DEFAULTS.density;
  const extentScale = opts.extentScale ?? TOWN_DEFAULTS.extentScale;
  const thresholds = opts.thresholds ?? TOWN_DEFAULTS.thresholds;

  return townWorks(indexer).map((town) => {
    // Primary anchors: the peaks this writing documents, by edge strength.
    /** @type {import('./settlements.js').Anchor[]} */
    let anchors = indexer
      .getOutgoing(town.id, 'documents')
      .filter((e) => peakPos.has(e.target))
      .map((e) => ({ pos: /** @type {{x:number,y:number}} */ (peakPos.get(e.target)), strength: e.strength ?? 0 }));
    // Fallback: a town that documents nothing leans on any edge to a peak.
    if (anchors.length === 0) {
      anchors = indexer
        .getOutgoing(town.id)
        .filter((e) => peakPos.has(e.target))
        .map((e) => ({ pos: /** @type {{x:number,y:number}} */ (peakPos.get(e.target)), strength: secondaryStrength }));
    }

    // The datum floor (ho-08): the heightfield is already datumed (sea = flat
    // 0), so seats stop a small standoff above the shore, never in the sea.
    const floor = (opts.seaFraction ?? 0) > 0 ? 0.02 * hf.max : -Infinity;
    // The water floor (ho-08.1): no seat stands in a lake or a mountain lake.
    const seat = nudgeDry(
      nudgeOutOfReserves(
        seatDownhill(townSeat(anchors, centroid, opts), hf, footOffset, floor),
        opts.reserves ?? [],
        24,
      ),
      field.water,
      hf,
      Number.isFinite(floor) ? floor : 0,
    );
    const weight = indexer.settlementWeight(town.id);
    const level = sizeBand(weight, thresholds);
    const density = baseDensity + weight * extentScale;
    const grown = growSettlement(level, hashSeed(town.id, seed), { density });
    const blocks = deform(grown.blocks, hf, seat, opts);

    return {
      id: town.id,
      name: town.name,
      seat,
      level,
      weight,
      blocks,
      extent: blocksExtent(blocks),
      match: matchesFilter(town, state),
    };
  });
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
