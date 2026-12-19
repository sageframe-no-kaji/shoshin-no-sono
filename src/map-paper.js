/**
 * Treatment C: a paper veil with soft openings around connected places, and
 * their ink over it. All new paint follows the terrain, inside the furniture.
 */
import { goneTowns, mapJoins, pairKey } from './map-hits.js';
import { CLEAR, OPENING, planRecede, RECEDE_MS, veilSvg } from './recede.js';
import { PIN_ID } from './pin.js';
import { REGISTER } from './register.js';

/** @typedef {import('./map-hits.js').MapTarget} MapTarget */
/** @typedef {Pick<import('./kept-drawing.js').RestingMap, 'marks' | 'workPosition' | 'width' | 'height'>} PaperPlate */
/** @typedef {{ x: number, y: number, r: number }} Opening */
/** @typedef {{ layers: SVGGElement[], animations: Animation[], ringOnly: boolean }} Paper */

const SVG = 'http://www.w3.org/2000/svg';
const TOWN_OPENING = 18;
let sequence = 0;

/** @param {Element} source */
function copyMark(source) {
  const copy = /** @type {Element} */ (source.cloneNode(true));
  for (const el of [copy, ...copy.querySelectorAll('*')]) {
    el.classList.remove('pale', 'gone');
    for (const attr of ['id', 'data-work', 'data-ends']) el.removeAttribute(attr);
    if (el instanceof SVGElement && el.style.animation) el.style.animation = 'none';
  }
  return copy;
}

/**
 * The marks that draw the water, in a luminance mask. Solid black reserves
 * the ink and its casing, including the coast ink redrawn over the towns.
 * @param {Element} terrain @param {Element} veil
 */
function waterSilhouette(terrain, veil) {
  const wet = [];
  for (let mark = veil.nextElementSibling; mark && mark.id !== 'plate-floor'; mark = mark.nextElementSibling) {
    if (!['defs', 'filter'].includes(mark.localName) && !mark.matches('[data-map-hits], [data-map-paper]')) wet.push(mark);
  }
  wet.push(...terrain.querySelectorAll(':scope > #plate-floor ~ path, #plate-names > .lake-name'));
  return wet.map((mark) => {
    const copy = copyMark(mark);
    for (const el of [copy, ...copy.querySelectorAll('*')]) {
      el.removeAttribute('opacity');
      for (const attr of ['fill', 'stroke']) {
        const color = el.getAttribute(attr);
        if (color && color !== 'none') el.setAttribute(attr, '#000');
      }
    }
    return copy;
  });
}

/** @param {SVGSVGElement} map @param {PaperPlate} plate @param {Pick<ReturnType<typeof import('./indexer.js').createIndexer>, 'related'>} indexer */
export function createMapPaper(map, plate, indexer) {
  const terrain = map.querySelector('#plate-terrain');
  const veil = terrain?.querySelector('#plate-veil');
  const names = terrain?.querySelector('#plate-names');
  const marks = plate.marks;
  const mountains = new Map(marks?.mountains.map((m) => [m.id, m]));
  const towns = new Set(marks?.towns);
  const joins = terrain ? mapJoins(terrain) : [];

  const prefix = `map-paper-${++sequence}`;
  const support = map.ownerDocument.createElementNS(SVG, 'defs');
  support.setAttribute('data-map-paper-support', '');
  const wet = map.ownerDocument.createElementNS(SVG, 'g');
  wet.setAttribute('id', `${prefix}-water`);
  if (terrain && veil) wet.append(...waterSilhouette(terrain, veil));
  support.append(wet);
  const bare = map.ownerDocument.createElementNS(SVG, 'g');
  bare.setAttribute('id', `${prefix}-bare`);
  // Only needed when a chip has its own paper over a connected slope.
  const prepareBare = () => {
    if (bare.parentNode || !veil) return;
    for (let mark = veil.previousElementSibling; mark; mark = mark.previousElementSibling) {
      if (!['defs', 'filter'].includes(mark.localName) && !mark.hasAttribute('data-map-hits')) bare.prepend(copyMark(mark));
    }
    support.append(bare);
  };

  /** @type {Paper | null} */
  let current = null;
  /** @type {Paper | null} */
  let leaving = null;
  /** @type {Animation[]} */
  let held = [];
  let version = 0;

  function release() {
    for (const beat of held) beat.play();
    held = [];
  }

  function hold() {
    for (const beat of terrain?.getAnimations({ subtree: true }) ?? []) {
      if ('animationName' in beat && beat.animationName === 'emgBeacon' && beat.playState === 'running') {
        beat.pause();
        held.push(beat);
      }
    }
  }

  /** @param {Paper | null} paper */
  function discard(paper) {
    if (!paper) return;
    for (const layer of paper.layers) layer.remove();
    for (const animation of paper.animations) animation.cancel();
  }

  function finish() {
    version += 1;
    discard(leaving);
    leaving = null;
    for (const animation of current?.animations ?? []) animation.cancel();
    if (current) current.animations = [];
    release();
  }

  /** @param {Paper | null} next @param {boolean} ease */
  function change(next, ease) {
    const revision = ++version;
    discard(leaving);
    leaving = null;
    if (!ease) {
      discard(current);
      current = next;
      release();
      return;
    }

    /** @param {Paper} paper @param {number} to */
    const play = (paper, to) => {
      const opacity = paper.layers.map((el) => map.ownerDocument.defaultView?.getComputedStyle(el).opacity ?? '1');
      for (const animation of paper.animations) animation.cancel();
      paper.animations = paper.layers.map((el, i) => el.animate(
        [{ opacity: to === 1 ? 0 : opacity[i] }, { opacity: to }],
        { duration: RECEDE_MS, easing: 'ease', fill: 'both' },
      ));
    };

    if (current || next) hold();
    if (current) {
      leaving = current;
      for (const label of leaving.layers.flatMap((layer) => [...layer.querySelectorAll('[data-map-paper-name]')])) {
        label.setAttribute('pointer-events', 'none');
      }
      play(leaving, 0);
    }
    current = next;
    if (current) play(current, 1);
    const fades = [...(leaving?.animations ?? []), ...(current?.animations ?? [])];
    void Promise.allSettled(fades.map((animation) => animation.finished)).then(() => {
      if (revision === version) finish();
    });
  }

  /** @param {string} kind */
  const layer = (kind) => {
    const g = map.ownerDocument.createElementNS(SVG, 'g');
    g.setAttribute('data-map-paper', kind);
    g.setAttribute('aria-hidden', 'true');
    g.setAttribute('pointer-events', 'none');
    return g;
  };

  /**
   * Decide what stands in ink using the Indexer's two-way relationships and
   * the chip standing already applied to the plate.
   * @param {MapTarget} thing @param {ReadonlySet<string>} gone
   */
  function connected(thing, gone) {
    const works = thing.kind === 'work' ? [thing.id] : thing.key.split(' ');
    if (works.some((id) => gone.has(id) || !plate.workPosition(id))) return null;
    const related = thing.kind === 'work' ? indexer.related(thing.id) : [];
    const neighbours = related.map(({ work }) => work.id).filter((id) => !gone.has(id) && plate.workPosition(id));
    const keep = new Set([...works, ...neighbours]);
    const keys = new Set(thing.kind === 'work' ? neighbours.map((id) => pairKey(id, thing.id)) : [thing.key]);
    const lines = joins.filter(({ key, ridge, mark }) =>
      keys.has(key) && !mark.classList.contains('gone') && (thing.kind === 'work' || thing.ridge === ridge));
    return { keep, lines, isolated: thing.kind === 'work' && related.length === 0 };
  }

  /** @param {string} id @returns {Opening} */
  function opening(id) {
    const mountain = mountains.get(id);
    if (mountain) return { x: mountain.x, y: mountain.y, r: mountain.reach * OPENING };
    const point = /** @type {{x: number, y: number}} */ (plate.workPosition(id));
    return { ...point, r: TOWN_OPENING };
  }

  /** @param {Element} ground @param {SVGGElement} ink @param {SVGGElement[]} layers @param {boolean} ease */
  function show(ground, ink, layers, ease, ringOnly = false) {
    const pin = ground.querySelector(`#${PIN_ID}`);
    if (pin) pin.before(ink);
    else ground.append(ink);
    change({ layers, animations: [], ringOnly }, ease);
  }

  /** @param {SVGGElement} ink @param {string} id */
  function ring(ink, id) {
    const { x, y } = /** @type {{x: number, y: number}} */ (plate.workPosition(id));
    for (const [color, width] of [[REGISTER.paper, 3.6], [REGISTER.ink, 1.6]]) {
      const circle = map.ownerDocument.createElementNS(SVG, 'circle');
      const attrs = {
        cx: x, cy: y, r: towns.has(id) ? 8 : 10, fill: 'none',
        stroke: color, 'stroke-width': width, 'vector-effect': 'non-scaling-stroke',
      };
      for (const [attr, value] of Object.entries(attrs)) circle.setAttribute(attr, String(value));
      ink.append(circle);
    }
  }

  /** @param {Element} names @param {SVGGElement} ink @param {import('./plate.js').PlateMarks} marks @param {ReadonlySet<string>} keep */
  function inkNames(names, ink, marks, keep) {
    const placed = { ...marks.placed };
    /** @type {Map<string, Element>} */
    const live = new Map();
    // Recede appends the chip's new names to this layer. Keep their exact
    // positions and reserve their space when setting any still-unnamed works.
    for (const name of names.querySelectorAll('[data-work]')) {
      const id = name.getAttribute('data-work') ?? '';
      if (keep.has(id)) live.set(id, name);
    }

    /** @param {Element} label @param {string} id */
    const linkName = (label, id) => {
      label.setAttribute('data-map-paper-name', id);
      label.setAttribute('pointer-events', 'all');
    };
    const opts = marks.names.opts;
    const pad = 3 + (opts.hachure ? 3 * opts.labelGlow : 0);
    for (const [id, name] of live) {
      const copy = copyMark(name);
      linkName(copy, id);
      ink.append(copy);
      if (!Object.hasOwn(placed, id)) {
        const { x, y, width, height } = (/** @type {SVGGraphicsElement} */ (name)).getBBox();
        placed[id] = { x1: x - pad, y1: y - pad, x2: x + width + pad, y2: y + height + pad };
      }
    }

    const added = map.ownerDocument.createElementNS(SVG, 'g');
    added.innerHTML = planRecede({ ...marks, placed }, keep).names;
    for (const label of added.querySelectorAll('[data-work]')) {
      linkName(label, label.getAttribute('data-work') ?? '');
      label.removeAttribute('data-work');
    }
    ink.append(added);
  }

  return Object.freeze({
    get ringOnly() { return current?.ringOnly ?? false; },
    /** @param {MapTarget} thing */
    render(thing, { ease = true, held = false } = {}) {
      if (!terrain || !veil || !names || !marks) return;
      const selection = connected(thing, goneTowns(terrain, towns));
      if (!selection) {
        change(null, ease);
        return;
      }
      const { keep, lines, isolated } = selection;
      const ink = layer('ink');
      if (isolated && !held && thing.kind === 'work') {
        ring(ink, thing.id);
        show(terrain, ink, [ink], ease, true);
        return;
      }
      const opens = [...keep].map(opening);
      const key = -(++sequence); // veilSvg shares the document with the chips' positive keys
      ink.innerHTML = `<g class="veil">${veilSvg(opens, plate, key)}</g>`;
      ink.querySelector('mask')?.insertAdjacentHTML('beforeend', `<use href="#${prefix}-water"/>`);

      for (const { mark } of lines) {
        const copy = copyMark(mark);
        const parent = mark.parentElement;
        const mask = parent?.getAttribute('mask');
        const opacity = parent?.getAttribute('opacity');
        if (mask || opacity) {
          const wrapper = map.ownerDocument.createElementNS(SVG, 'g');
          if (mask) wrapper.setAttribute('mask', mask);
          if (opacity) wrapper.setAttribute('opacity', opacity);
          wrapper.append(copy);
          ink.append(wrapper);
        } else ink.append(copy);
      }
      const selected = (/** @type {Element} */ el) => keep.has(el.getAttribute('data-work') ?? '');
      for (const mark of terrain.querySelectorAll('[data-work]:not(#plate-names *)')) {
        if (selected(mark)) ink.append(copyMark(mark));
      }
      inkNames(names, ink, marks, keep);

      const layers = [ink];
      // Re-expose connected terrain under a chip's veil. This copy sits under
      // the original water. Only the opened portions of its bare land paint.
      if (veil.querySelector('.veil')) {
        prepareBare();
        const restore = layer('slopes');
        const id = `${prefix}-slopes-${key}`;
        const box = `x="0" y="0" width="${plate.width}" height="${plate.height}"`;
        const circles = [...keep].filter((id) => mountains.has(id)).map(opening)
          .map(({ x, y, r }) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-edge)"/>`);
        restore.innerHTML =
          `<defs><radialGradient id="${id}-edge"><stop offset="${CLEAR}" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>` +
          `<mask id="${id}" maskUnits="userSpaceOnUse" ${box}>${circles.join('')}</mask></defs><use href="#${prefix}-bare" mask="url(#${id})"/>`;
        veil.after(restore);
        layers.push(restore);
      }

      if (!support.parentNode) terrain.append(support);
      show(terrain, ink, layers, ease);
    },
    fade({ ease = true } = {}) { change(null, ease); },
    finish,
    remove() {
      finish();
      discard(current);
      current = null;
      support.remove();
    },
  });
}
