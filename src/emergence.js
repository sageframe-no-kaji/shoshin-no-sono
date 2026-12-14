/**
 * Emergence (ho-07.2) — the pure timeline core for the world-then-writing
 * populate animation. No DOM, no timers, no URL: it queries the Indexer for
 * `conceived` / `named` (ho-07.1's fields) and produces an ordered beat
 * timeline the player in src/cartography-page.js walks.
 *
 * The map remembers how it was made. Peaks rise in the catalog's ruled order —
 * `ordinal` where supplied, else `conceived` (ho-08.9) — a renamed
 * work pulses a second time at its `named` date, and once the world has finished
 * rising the writing towns arrive over it in their own order. The rhythm is even
 * beats: ordinals and dates are read only to *sort* and to detect *simultaneity*
 * (a tied ordinal, or same-day unranked conceptions, share one beat), never to
 * space by absolute time — so the 2022 outlier and the fuzzy early months never
 * distort the pacing.
 *
 * The pre-history floor is here too (Decision 5): the archived 2022 work is
 * present from the first frame (it never rises — it is the ground the emergence
 * happens above), and the 2025-11-11 corpus floor is injected as a constant, not
 * read from the catalog. Recorded in ho-process/hos/ho-07.2-emergence-animation.md.
 */

import { isPeak, sampled } from './cartographer.js';

/** @typedef {import('./indexer.js').Work} Work */
/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */

/**
 * The corpus floor — the first Claude chat (Musicbrainz Picard, 2025-11-11),
 * where the dense record begins. It is a landmark, not a work, so it lives as an
 * animation constant here rather than a works.json entry (Decision 5, confirmed
 * in ho-07.1). The label is copy the player may render beside a faint horizon
 * marker; its visual weight is a by-feel tuner (Decision 7).
 */
export const CORPUS_FLOOR = Object.freeze({ date: '2025-11-11', label: 'the record begins' });

/**
 * The pre-history floor is the set of `archived` works — present from frame 0,
 * never rising. There is exactly one (aspirational-intelligence, 2022); deriving
 * it from status rather than hardcoding the id keeps it data-driven and matches
 * Decision 5's framing ("the work that predates the practice").
 */
const FLOOR_STATUS = 'archived';

/** @param {Work} work @returns {boolean} */
function isFloor(work) {
  return work.status === FLOOR_STATUS;
}

/**
 * @typedef {Object} EmergenceBeat
 * @property {number} index Global step index — world beats first, then writing.
 * @property {'rise' | 'pulse' | 'arrive'} kind
 * @property {string[]} ids The work ids active on this beat, in catalog order.
 * @property {string} date The ISO date that ordered and grouped the beat. For a
 *   ranked beat it is the earliest `conceived` among its works — the historical
 *   record, carried for reading, not used to place the beat.
 * @property {number | null} ordinal The shared `ordinal` of a ranked beat (ho-08.9);
 *   null for a date-ordered beat and for every pulse.
 */

/**
 * @typedef {Object} EmergenceTimeline
 * @property {string[]} floorIds Peaks present from frame 0 (archived) — never rise.
 * @property {{ date: string, label: string }} corpusFloor The injected landmark.
 * @property {EmergenceBeat[]} world Rise + pulse beats: ranked rises in ordinal
 *   order, then unranked rises by date, pulses at their named-date slot (peaks).
 * @property {EmergenceBeat[]} writing Arrive beats: ranked towns in ordinal order,
 *   then unranked towns by date.
 */

/** @typedef {{ date: string, kind: 'rise' | 'pulse' | 'arrive', id: string }} EmergenceEvent */
/** @typedef {EmergenceEvent & { ord: number }} CatalogEvent An event carrying its catalog position. */

/**
 * Sort one kind's events by date, preserving the input (catalog) order within a
 * date via the carried position. Each stream is a single kind — rises, pulses or
 * arrivals — so kind never needs to break a tie.
 * @param {CatalogEvent[]} events
 * @returns {CatalogEvent[]}
 */
function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.ord - b.ord;
  });
}

/**
 * Collapse a sorted event stream into beats: consecutive events sharing the same
 * (date, kind) become one beat. Same-day conceptions thus share a single rise
 * beat, and a same-day rename shares a pulse beat. Indices are left at 0 here;
 * `numberBeats` assigns them once the partition's final order is known.
 * @param {CatalogEvent[]} sorted
 * @returns {EmergenceBeat[]}
 */
function collapseToBeats(sorted) {
  /** @type {EmergenceBeat[]} */
  const beats = [];
  for (const ev of sorted) {
    const last = beats[beats.length - 1];
    if (last && last.date === ev.date && last.kind === ev.kind) {
      last.ids.push(ev.id);
    } else {
      beats.push({ index: 0, kind: ev.kind, ids: [ev.id], date: ev.date, ordinal: null });
    }
  }
  return beats;
}

/**
 * Order one partition's works (ho-08.9, the July ordinal ruling). Ranked works —
 * those carrying an `ordinal` — come first in ordinal order, and works sharing an
 * ordinal share one beat (ids in catalog order). Unranked works follow, in the
 * date fallback: by `conceived`, same-day works sharing a beat. With nothing
 * ranked this is exactly the ho-07.2 date order.
 * @param {Array<{ work: Work, ord: number }>} entries Catalog-ordered works.
 * @param {'rise' | 'arrive'} kind
 * @returns {EmergenceBeat[]}
 */
function orderPartition(entries, kind) {
  /** @type {Map<number, Array<{ work: Work, ord: number }>>} */
  const ranks = new Map();
  /** @type {CatalogEvent[]} */
  const unranked = [];
  for (const e of entries) {
    const rank = e.work.ordinal;
    if (rank != null) {
      const tier = ranks.get(rank);
      if (tier) tier.push(e);
      else ranks.set(rank, [e]);
    } else {
      // An archived work may carry no `conceived` (the validator allows it); its `created` stands in.
      unranked.push({ date: e.work.conceived ?? e.work.created, kind, id: e.work.id, ord: e.ord });
    }
  }
  /** @type {EmergenceBeat[]} */
  const ranked = [...ranks.keys()]
    .sort((a, b) => a - b)
    .map((rank) => {
      const tier = /** @type {Array<{ work: Work, ord: number }>} */ (ranks.get(rank));
      // The same fallback as the unranked branch: an archived town may carry no `conceived` (ho-08.55 review F5).
      const date = tier.map((e) => e.work.conceived ?? e.work.created).reduce((a, b) => (b < a ? b : a));
      return { index: 0, kind, ids: tier.map((e) => e.work.id), date, ordinal: rank };
    });
  return [...ranked, ...collapseToBeats(sortEvents(unranked))];
}

/**
 * Slot the rename pulses into an ordered rise sequence. Pulses group by `named`
 * date (one beat per date, ids in catalog order). Each pulse beat waits until
 * every one of its works has risen, then sits before the first following rise
 * dated after the naming — so in a date-ordered sequence it lands exactly where
 * the ho-07.2 merge-sort put it, and in a ranked sequence it can never precede
 * its own peaks.
 * @param {EmergenceBeat[]} rises
 * @param {CatalogEvent[]} pulseEvents
 * @returns {EmergenceBeat[]}
 */
function slotPulses(rises, pulseEvents) {
  /** @type {Map<string, number>} */
  const riseAt = new Map();
  rises.forEach((beat, i) => {
    for (const id of beat.ids) riseAt.set(id, i);
  });
  /** @type {EmergenceBeat[][]} */
  const before = rises.map(() => []);
  /** @type {EmergenceBeat[]} */
  const tail = [];
  let floor = 0; // pulses keep their own date order: a later naming never jumps an earlier one
  for (const pulse of collapseToBeats(sortEvents(pulseEvents))) {
    // every pulse id is a peak, so riseAt holds it — the cast records that invariant
    let slot = Math.max(
      floor,
      ...pulse.ids.map((id) => /** @type {number} */ (riseAt.get(id)) + 1),
    );
    while (slot < rises.length && rises[slot].date <= pulse.date) slot += 1;
    floor = slot;
    (slot < rises.length ? before[slot] : tail).push(pulse);
  }
  return [...rises.flatMap((beat, i) => [...before[i], beat]), ...tail];
}

/**
 * Assign contiguous step indices from `startIndex`, so world and writing form
 * one continuous sequence.
 * @param {EmergenceBeat[]} beats
 * @param {number} startIndex
 * @returns {EmergenceBeat[]}
 */
function numberBeats(beats, startIndex) {
  beats.forEach((beat, i) => {
    beat.index = startIndex + i;
  });
  return beats;
}

/**
 * Build the emergence timeline from the catalog (ho-07.2 Decisions 1, 2, 5;
 * ho-08.9 opening order). Pure and deterministic from the Indexer's works.
 * Peaks (non-`writing`, non-floor) each contribute a `rise` — ranked by
 * `ordinal` where the catalog supplies one, else by `conceived` — and, if
 * renamed, a `pulse` at `named`. Writing-door towns contribute an `arrive`,
 * ordered the same way. The archived floor (whatever its ordinal) and the
 * injected corpus floor sit outside both. Dates stay the historical record:
 * an ordinal reorders the opening, it never rewrites a beat's date.
 * @param {Indexer} indexer
 * @returns {EmergenceTimeline}
 */
export function buildEmergenceTimeline(indexer) {
  const works = indexer.works();
  /** @type {string[]} */
  const floorIds = [];
  /** @type {Array<{ work: Work, ord: number }>} */
  const peaks = [];
  /** @type {Array<{ work: Work, ord: number }>} */
  const towns = [];
  /** @type {CatalogEvent[]} */
  const pulseEvents = [];

  works.forEach((w, ord) => {
    // An archived writing Keisaku places on the map (`plot: true`) is a town
    // and arrives like one (ho-08.55 review F5); the archived floor is otherwise unchanged.
    if (isFloor(w) && !(w.plot === true && !isPeak(w))) {
      floorIds.push(w.id);
      return; // the ground — never an event, an ordinal notwithstanding
    }
    if (!sampled(w)) return;
    if (isPeak(w)) {
      peaks.push({ work: w, ord });
      if (w.named) pulseEvents.push({ date: w.named, kind: 'pulse', id: w.id, ord });
    } else {
      towns.push({ work: w, ord });
    }
  });

  const world = numberBeats(slotPulses(orderPartition(peaks, 'rise'), pulseEvents), 0);
  const writing = numberBeats(orderPartition(towns, 'arrive'), world.length);

  return { floorIds, corpusFloor: CORPUS_FLOOR, world, writing };
}

/**
 * @typedef {Object} EmergenceStep
 * @property {number} index Step ordinal across the whole played sequence.
 * @property {'rise' | 'pulse' | 'arrive' | 'hold'} kind
 * @property {string | null} date The beat date, or null for the held seam.
 * @property {string[]} ids The ids activated or flashed this step (empty for hold).
 * @property {Set<string>} peakScale Cumulative risen + floor peak ids (scale 1).
 * @property {Set<string>} towns Cumulative revealed town ids.
 * @property {boolean} [lake] Whether Lake Coherence (and the standing water) has
 *   filled by this step (ho-08.9). False while the world rises; true from the
 *   held seam on, so the lake fills before the first town is founded. Always set
 *   by emergencePlan; an absent flag (a hand-made step) means no lake yet.
 */

/**
 * Expand a timeline into the render-step sequence the player walks (Decision 4).
 * Each step carries the *cumulative* reveal state so the player can render any
 * step statelessly: which peaks stand at full (`peakScale` — floor included from
 * frame 0, then each rise adds its ids; a pulse leaves the set unchanged because
 * the peak already stands), and which towns have arrived (`towns`). A single
 * `hold` step sits between the finished world and the first town — the deliberate
 * seam where the risen terrain rests before the writing arrives, and the beat on
 * which the lake fills (ho-08.9): every step from the hold on carries `lake`.
 * Rivers need no flag of their own — a river shows once its source is in
 * `peakScale`.
 *
 * The final step's `peakScale` is every peak, `towns` every town and `lake` true
 * (a catalog with no writing has no seam, so its last world step fills the lake),
 * so rendering it reproduces the static map exactly — which is what cancellation and
 * `prefers-reduced-motion` snap to (Decision 6).
 * @param {EmergenceTimeline} timeline
 * @returns {EmergenceStep[]}
 */
export function emergencePlan(timeline) {
  /** @type {EmergenceStep[]} */
  const steps = [];
  const peakScale = new Set(timeline.floorIds);
  const towns = new Set();
  let index = 0;

  for (const beat of timeline.world) {
    if (beat.kind === 'rise') for (const id of beat.ids) peakScale.add(id);
    // a pulse re-lights an already-risen peak — peakScale is unchanged
    steps.push({
      index: index++,
      kind: beat.kind,
      date: beat.date,
      ids: [...beat.ids],
      peakScale: new Set(peakScale),
      towns: new Set(towns),
      lake: false,
    });
  }

  // The held seam — only emitted when there is both a world and a writing to
  // bridge. The world rests at full; no town has arrived yet.
  if (timeline.world.length > 0 && timeline.writing.length > 0) {
    steps.push({
      index: index++,
      kind: 'hold',
      date: null,
      ids: [],
      peakScale: new Set(peakScale),
      towns: new Set(towns),
      lake: true,
    });
  }

  for (const beat of timeline.writing) {
    for (const id of beat.ids) towns.add(id);
    steps.push({
      index: index++,
      kind: beat.kind,
      date: beat.date,
      ids: [...beat.ids],
      peakScale: new Set(peakScale),
      towns: new Set(towns),
      lake: true,
    });
  }

  // The final step always stands with the lake. With writing it already does (the
  // seam set it); with none there is no seam, so the last of the world fills it.
  if (steps.length > 0) steps[steps.length - 1].lake = true;

  return steps;
}

/**
 * The emergenceScale bridge for a step: 1 for any peak that has risen (or the
 * floor), 0 for one that has not. Passed straight into computeField's
 * `emergenceScale` hook — a scale-0 peak is absent from the heightfield, so the
 * terrain grows as the set fills.
 * @param {EmergenceStep} step
 * @returns {(id: string) => number}
 */
export function scaleFn(step) {
  return (id) => (step.peakScale.has(id) ? 1 : 0);
}

/**
 * The final, fully-emerged step — every peak risen, every town arrived. The
 * frame cancellation and reduced-motion snap to (Decision 6). Returns null only
 * for an empty catalog (no steps to play).
 * @param {EmergenceStep[]} steps
 * @returns {EmergenceStep | null}
 */
export function finalStep(steps) {
  return steps.length > 0 ? steps[steps.length - 1] : null;
}
