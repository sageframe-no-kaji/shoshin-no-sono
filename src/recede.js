/**
 * The chips on the map (ho-09). With a type, a theme or a door on, what does
 * not match recedes: its mountains stay, their ground, names and beacons gone
 * pale; its towns leave, with their names and the roads and trails that end at
 * them. What matches stands as it was drawn, and a matching work whose name
 * found no room takes one where others have left. The map is never drawn again.
 *
 * `planRecede` decides it all, from what the plate says of itself (its
 * `marks`, src/plate.js) and the works that match: pure, no DOM. `createRecede`
 * sets a plan on the map's own marks. How pale is in styles.css (`--veil`,
 * `--pale`). Nothing here knows the chips or the URL:
 * the page hands over the matching works.
 */
import { boxesMeet, setPlaceNames } from './label-map.js';
import { REGISTER } from './register.js';
import { isBeaconAnimation } from './beacon-map.js';

/** @typedef {import('./plate.js').PlateMarks} PlateMarks */
/** How a mark stands: as drawn, pale, or gone. @typedef {'' | 'pale' | 'gone'} Standing */

/** The veil opens this far round a matching mountain, as a share of how far its ground goes. By eye (Andrew saw it at this). */
export const OPENING = 1.25;
/** The share of an opening that is wholly clear; from there the veil comes in softly. */
export const CLEAR = 0.55;

/**
 * @typedef {Object} RecedePlan
 * @property {(id: string) => Standing} work a work's own marks: beacon, name, monastery, buildings
 * @property {(id: string) => Standing} name a work's name, which also leaves where a newly set name needs its place
 * @property {(ends: string) => Standing} ends what joins two works, by its `data-ends`
 * @property {(id: string) => Standing} range a range's name
 * @property {Standing} heights the height numerals
 * @property {{ x: number, y: number, r: number }[] | null} openings where the veil opens; null lays no veil
 * @property {string} names the markup of the names newly set
 */

/** The map as it was drawn. @type {RecedePlan} */
const AS_DRAWN = Object.freeze({
  work: () => '',
  name: () => '',
  ends: () => '',
  range: () => '',
  heights: '',
  openings: null,
  names: '',
});

/**
 * How every mark stands under a choice of works.
 * @param {PlateMarks} marks
 * @param {ReadonlySet<string> | null} matching the works that match; null when nothing is chosen
 * @returns {RecedePlan}
 */
export function planRecede(marks, matching) {
  if (!matching) return AS_DRAWN;
  const towns = new Set(marks.towns);
  const work = (/** @type {string} */ id) => (matching.has(id) ? '' : towns.has(id) ? 'gone' : 'pale');

  // The names already standing keep their places, and the new ones keep off them.
  const { peaks, towns: townNames, opts } = marks.names;
  const unnamed = (/** @type {{ id?: string }} */ n) => n.id != null && matching.has(n.id) && !(n.id in marks.placed);
  const standing = Object.entries(marks.placed).filter(([id]) => matching.has(id)).map(([, box]) => box);
  const added = setPlaceNames(peaks.filter(unnamed), townNames.filter(unnamed), { ...opts, farther: true, obstacles: [...(opts.obstacles ?? []), ...standing] });
  const crossed = new Set(
    Object.entries(marks.placed)
      .filter(([id, box]) => !matching.has(id) && added.some((a) => boxesMeet(a.box, box)))
      .map(([id]) => id),
  );

  return {
    work,
    name: (id) => (crossed.has(id) ? 'gone' : work(id)),
    ends: (ends) => {
      const each = ends.split(' ').map(work);
      return each.includes('gone') ? 'gone' : each.includes('pale') ? 'pale' : '';
    },
    range: (id) => ((marks.ranges[id] ?? []).some((w) => matching.has(w)) ? '' : 'pale'),
    heights: 'pale',
    openings: marks.mountains.filter((m) => matching.has(m.id)).map((m) => ({ x: m.x, y: m.y, r: m.reach * OPENING })),
    names: added.map((a) => a.svg).join(''),
  };
}

/**
 * The veil: the sheet's paper over the land, open round each matching
 * mountain. `key` keeps its ids its own, since a copy of the map before may still
 * be fading over it, with a veil of its own.
 * @param {{ x: number, y: number, r: number }[]} openings
 * @param {{ width: number, height: number }} sheet @param {number} key
 * @returns {string}
 */
export function veilSvg(openings, { width, height }, key) {
  const whole = `x="0" y="0" width="${width}" height="${height}"`;
  const open = openings
    .map((o) => `<circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${o.r.toFixed(1)}" fill="url(#veil-edge-${key})"/>`)
    .join('');
  return (
    `<defs><radialGradient id="veil-edge-${key}"><stop offset="${CLEAR}" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<mask id="veil-open-${key}" maskUnits="userSpaceOnUse" ${whole}><rect ${whole} fill="#fff"/>${open}</mask></defs>` +
    `<rect ${whole} fill="${REGISTER.paper}" mask="url(#veil-open-${key})"/>`
  );
}

/** How long the map takes to recede, and how. By eye. */
export const RECEDE_MS = 450;
const EASING = 'ease';

/**
 * Sets plans on a map. It keeps no drawing of its own: every time, it finds the
 * marks of whatever map stands in the element.
 *
 * The change is made once, under a copy of the map as it was, and the copy
 * fades. Easing the marks themselves has Safari's engine paint the whole
 * drawing again for every frame, a few to the second; a copy it has painted
 * once it can fade by itself. The beacons hold their breath meanwhile, because
 * each of theirs is a painting too, of both maps (measured in WebKit: 5 frames
 * a second with them breathing, 49 with them held).
 * @param {Element} map the SVG element the plate is drawn in
 * @param {{ painted: (then: () => void) => void }} page `painted` calls back
 *   once what is now in the page has been painted
 */
export function createRecede(map, { painted }) {
  /** The copies still fading, the newest first. @type {Element[]} */
  let copies = [];
  /** Other animations held while a copy fades. CSS holds the beacons. @type {Animation[]} */
  let held = [];
  let key = 0;

  /** @param {Element} copy */
  const drop = (copy) => {
    copy.remove();
    copies = copies.filter((c) => c !== copy);
    if (copies.length > 0) return;
    for (const beat of held) beat.play();
    held = [];
  };

  /** Lay the map as it stands over itself, to fade once the change beneath is painted. */
  const fadeFromHere = () => {
    const copy = /** @type {Element} */ (map.cloneNode(true));
    copy.setAttribute('id', 'map-before');
    copy.setAttribute('aria-hidden', 'true');
    copy.removeAttribute('role');
    copy.removeAttribute('aria-label');
    map.after(copy); // over the map, and under a copy that has not done fading
    const beats = copy.getAnimations({ subtree: true });
    map.getAnimations({ subtree: true }).forEach((beat, i) => {
      if (!isBeaconAnimation(beat) && beat.playState === 'running') {
        beat.pause();
        held.push(beat);
      }
      const twin = beats[i];
      if (!twin) return;
      if (!isBeaconAnimation(twin)) twin.pause();
      twin.currentTime = beat.currentTime; // as bright in the copy
    });
    copies.unshift(copy);
    for (const old of copies.slice(2)) drop(old);
    painted(() => {
      if (!copies.includes(copy)) return; // done with already
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RECEDE_MS, easing: EASING, fill: 'forwards' }).finished.then(
        () => drop(copy),
        () => drop(copy),
      );
    });
  };

  /** What a layer of the plate holds of this module's, replaced. @param {string} where @param {string} kind @param {string} svg */
  const lay = (where, kind, svg) => {
    const layer = map.querySelector(where);
    layer?.querySelector(`.${kind}`)?.remove();
    if (svg) layer?.insertAdjacentHTML('beforeend', `<g class="${kind}">${svg}</g>`);
  };

  return Object.freeze({
    /**
     * @param {PlateMarks} marks the map's own @param {ReadonlySet<string> | null} matching
     * @param {{ width: number, height: number }} sheet
     * @param {boolean} ease whether the change is seen to happen
     */
    set(marks, matching, sheet, ease) {
      const plan = planRecede(marks, matching);
      if (ease) fadeFromHere();
      lay('#plate-names', 'new-names', ''); // before the marks are gone through: these are not the plate's
      /** @param {string} which @param {(el: Element) => Standing} how */
      const stand = (which, how) => {
        for (const el of map.querySelectorAll(which)) {
          const now = how(el);
          el.classList.toggle('pale', now === 'pale');
          el.classList.toggle('gone', now === 'gone');
        }
      };
      const of = (/** @type {Element} */ el, /** @type {string} */ name) => el.getAttribute(name) ?? '';
      stand('[data-work]', (el) => (el.closest('#plate-names') ? plan.name(of(el, 'data-work')) : plan.work(of(el, 'data-work'))));
      stand('[data-ends]', (el) => plan.ends(of(el, 'data-ends')));
      stand('[data-range]', (el) => plan.range(of(el, 'data-range')));
      stand('#plate-elevations', () => plan.heights);
      key += 1;
      lay('#plate-veil', 'veil', plan.openings ? veilSvg(plan.openings, sheet, key) : '');
      lay('#plate-names', 'new-names', plan.names);
    },

    /** Have done with any fading: the ground is about to move, or another map to be drawn. */
    finish() {
      for (const copy of copies) drop(copy);
    },
  });
}
