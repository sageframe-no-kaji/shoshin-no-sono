/**
 * Hit geometry for the resting plate. Invisible SVG shares the terrain's
 * transform, so mouse, touch and the glass all use the same draw order.
 */

/** @typedef {{ kind: 'work', id: string } | { kind: 'ends', key: string, ridge: boolean }} MapTarget */
/** @typedef {Pick<import('./kept-drawing.js').RestingMap, 'marks' | 'workPosition'>} HitPlate */
const SVG = 'http://www.w3.org/2000/svg';
const HIT_PX = 12;
const RIDGE_MIDDLE_PX = 6;
const RIDGE_END_GAP = 12;
const PAD = 1.5;

/** @param {string} a @param {string} b */
export const pairKey = (a, b) => [a, b].sort().join(' ');

/** @param {Element} mark */
const hasGone = (mark) => mark.classList.contains('gone');

/** A chip removes towns at their buildings. Names can also leave on their own.
 * @param {Element} terrain @param {ReadonlySet<string>} towns
 */
export function goneTowns(terrain, towns) {
  return new Set([...terrain.querySelectorAll('[data-work].gone:not(#plate-names *)')]
    .map((mark) => mark.getAttribute('data-work') ?? '')
    .filter((id) => towns.has(id)));
}

/**
 * The tagged parts of each line, in plate order. A crest's spine is one path
 * with optional line ticks. Roads and trails have multiple paths, and decks
 * and their edges have a dedicated bridge layer.
 * @param {Element} terrain
 */
export function mapJoins(terrain) {
  return [...terrain.querySelectorAll('[data-ends]')].flatMap((mark) => {
    const [a, b] = (mark.getAttribute('data-ends') ?? '').split(' ');
    if (!a || !b) return [];
    const paths = [...mark.querySelectorAll('path, line')];
    const ridge = !mark.closest('.bridges') && paths.filter((part) => part.localName === 'path').length === 1;
    return [{ key: pairKey(a, b), ridge, mark, paths }];
  });
}

/** @param {SVGSVGElement} map @param {string} tag @param {Record<string, string | number>} attrs */
const svg = (map, tag, attrs) => {
  const el = map.ownerDocument.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  return el;
};

/**
 * Follow the drawn curve between the summits. The gaps leave the endpoint
 * hits alone. On a short ridge, leave the middle third available.
 * @param {SVGPathElement} path
 */
function ridgeMiddle(path) {
  const length = path.getTotalLength();
  if (!(length > 0)) return '';
  const gap = Math.min(RIDGE_END_GAP, length / 3);
  const span = length - 2 * gap;
  // Crests are shallow curves. A sample every four terrain units follows the ink.
  const steps = Math.ceil(span / 4);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const point = path.getPointAtLength(gap + span * i / steps);
    return `${i === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  }).join('');
}

/**
 * Bounding rectangle in terrain units, even under a local translate/scale or
 * the live zoom. Measure what Safari and Chromium actually set in their fonts.
 * @param {SVGGraphicsElement} part @param {DOMMatrix} ground
 */
function bounds(part, ground) {
  const matrix = part.getScreenCTM();
  if (!matrix) return null;
  const relative = ground.multiply(matrix);
  const { x, y, width, height } = part.getBBox();
  if (!(width > 0 && height > 0)) return null;
  const points = [{ x, y }, { x: x + width, y }, { x, y: y + height }, { x: x + width, y: y + height }]
    .map((point) => new DOMPoint(point.x, point.y).matrixTransform(relative));
  const left = Math.min(...points.map((p) => p.x));
  const top = Math.min(...points.map((p) => p.y));
  return {
    x: left - PAD, y: top - PAD,
    width: Math.max(...points.map((p) => p.x)) - left + 2 * PAD,
    height: Math.max(...points.map((p) => p.y)) - top + 2 * PAD,
  };
}

/**
 * Some SVG intersections only establish that the point is inside the
 * element's bounds. Confirm the paint in that element's own coordinates.
 * @param {SVGGeometryElement} shape
 * @param {CSSStyleDeclaration} style
 * @param {DOMPoint} clientPoint
 * @returns {boolean | undefined}
 */
function paintedAt(shape, style, clientPoint) {
  const events = style.pointerEvents.toLowerCase();
  // The work targets explicitly take their entire geometry, including
  // the half-stroke at the edge of a slope even with no stroke paint.
  const fill = events === 'all' || (style.fill !== 'none' && events !== 'stroke' && events !== 'visiblestroke');
  const stroke = events === 'all' || (style.stroke !== 'none' && events !== 'fill' && events !== 'visiblefill');
  if (!fill && !stroke) return false;
  const matrix = shape.getScreenCTM();
  if (!matrix) return undefined;
  const local = clientPoint.matrixTransform(matrix.inverse());
  if (!Number.isFinite(local.x) || !Number.isFinite(local.y)) return undefined;
  return (fill && shape.isPointInFill(local)) || (stroke && shape.isPointInStroke(local));
}

/** @param {SVGSVGElement} map @param {HitPlate} plate */
export function createMapHits(map, plate) {
  const marks = plate.marks;
  const towns = new Set(marks?.towns);
  const slopes = svg(map, 'g', { 'data-map-hits': 'slopes', 'aria-hidden': 'true' });
  const places = svg(map, 'g', { 'data-map-hits': 'places', 'aria-hidden': 'true' });
  const names = svg(map, 'g', { 'data-map-hits': 'names', 'aria-hidden': 'true' });

  /** @param {string} tag @param {string} id @param {Record<string, string | number>} geometry */
  const workHit = (tag, id, geometry) =>
    svg(map, tag, { ...geometry, 'data-hit-work': id, fill: 'transparent', 'pointer-events': 'all' });

  /** @param {string} tag @param {string} key @param {boolean} ridge @param {number} width @param {string} cap */
  const lineHit = (tag, key, ridge, width, cap) => svg(map, tag, {
    'data-hit-ends': key, 'data-hit-ridge': String(ridge),
    fill: 'none', stroke: 'transparent', 'stroke-width': width,
    'stroke-linecap': cap, 'stroke-linejoin': 'round',
    'vector-effect': 'non-scaling-stroke', 'pointer-events': 'stroke',
  });

  function render() {
    const terrain = /** @type {SVGGElement | null} */ (map.querySelector('#plate-terrain'));
    const veil = terrain?.querySelector('#plate-veil');
    const labels = terrain?.querySelector('#plate-names');
    const screen = terrain?.getScreenCTM();
    if (!marks || !terrain || !veil || !labels || !screen) return;
    const gone = goneTowns(terrain, towns);
    const ground = screen.inverse();
    const joins = mapJoins(terrain);

    slopes.replaceChildren(...[...marks.mountains].sort((a, b) => b.reach - a.reach)
      .map(({ id, x, y, reach }) => workHit('circle', id, { cx: x, cy: y, r: reach })));
    places.replaceChildren();
    names.replaceChildren();

    // Broad hits follow the routes' paint order beneath the works and names.
    const middles = [];
    for (const { key, ridge, mark, paths } of joins) {
      if (hasGone(mark) || key.split(' ').some((id) => gone.has(id))) continue;
      for (const path of paths) {
        const hit = lineHit(path.localName, key, ridge, HIT_PX, 'round');
        for (const name of ['d', 'x1', 'x2', 'y1', 'y2']) {
          const value = path.getAttribute(name);
          if (value !== null) hit.setAttribute(name, value);
        }
        places.append(hit);
        if (ridge && path.localName === 'path') {
          const d = ridgeMiddle(/** @type {SVGPathElement} */ (path));
          if (d) {
            const middle = lineHit('path', key, true, RIDGE_MIDDLE_PX, 'butt');
            middle.setAttribute('d', d);
            middles.push(middle);
          }
        }
      }
    }

    for (const mark of terrain.querySelectorAll('[data-work]')) {
      const id = mark.getAttribute('data-work') ?? '';
      if (hasGone(mark) || gone.has(id) || !plate.workPosition(id)) continue;
      const label = labels.contains(mark);
      // Town blocks sit apart, with roads between them.
      const parts = towns.has(id) && !label ? [...mark.children] : [mark];
      for (const part of parts) {
        const box = bounds(/** @type {SVGGraphicsElement} */ (part), ground);
        if (box) (label ? names : places).append(workHit('rect', id, box));
      }
    }
    for (const id of [...marks.towns, ...marks.mountains.map((m) => m.id)]) {
      const point = plate.workPosition(id);
      if (point && !gone.has(id)) places.append(workHit('circle', id, { cx: point.x, cy: point.y, r: towns.has(id) ? 7 : 9 }));
    }
    // A padded label can cover the whole broad ridge hit. Give only the
    // visible middle its own narrow target above that padding.
    names.append(...middles);
    veil.after(slopes); // Water can still take an empty press.
    labels.before(places);
    labels.after(names);
  }

  /** @param {EventTarget | null} target @returns {MapTarget | null} */
  function atTarget(target) {
    if (!(target instanceof Element) || !map.contains(target)) return null;
    const mark = target.closest('[data-hit-work], [data-hit-ends], [data-map-paper-name]');
    const id = mark?.getAttribute('data-hit-work') ?? mark?.getAttribute('data-map-paper-name');
    if (id) return { kind: 'work', id };
    const key = mark?.getAttribute('data-hit-ends');
    return key ? { kind: 'ends', key, ridge: mark?.getAttribute('data-hit-ridge') === 'true' } : null;
  }

  /**
   * SVG intersections also work beyond the viewport. The engines take this
   * rectangle in CSS pixels relative to the SVG, in the plate's paint order.
   * @param {number} clientX @param {number} clientY
   * @returns {MapTarget | null | undefined}
   */
  function offscreenTarget(clientX, clientY) {
    const view = map.ownerDocument.defaultView;
    if (!view || !map.contains(slopes) || !map.getIntersectionList || !map.createSVGRect) return undefined;
    const box = map.getBoundingClientRect();
    if (!box.width || !box.height) return undefined;
    const x = clientX - box.left;
    const y = clientY - box.top;
    if (x < 0 || y < 0 || x >= box.width || y >= box.height) return null;

    let hits;
    try {
      const rect = map.createSVGRect();
      rect.x = x - 0.01;
      rect.y = y - 0.01;
      rect.width = rect.height = 0.02;
      hits = map.getIntersectionList(rect, null);
    } catch {
      return undefined;
    }

    const clientPoint = new DOMPoint(clientX, clientY);
    for (let i = hits.length - 1; i >= 0; i--) {
      const hit = hits[i];
      // WebKit can return resource geometry, including the bridge mask's
      // sheet-sized rectangle, even though it cannot take a pointer hit.
      if (!map.contains(hit) || hit.closest('defs, mask, clipPath, pattern, marker, symbol, .gone, [hidden], [data-leaving]')) continue;
      const style = view.getComputedStyle(hit);
      if (style.pointerEvents === 'none' || style.visibility !== 'visible' || style.display === 'none' || style.opacity === '0') continue;
      const target = atTarget(hit);
      if (hit instanceof SVGGeometryElement) {
        const painted = paintedAt(hit, style, clientPoint);
        if (painted === undefined) return undefined;
        if (painted) return target;
      } else if (target || hit.closest('#plate-furniture, .lake-name')) {
        // Keep active name text and the furniture's text. Discard ordinary
        // decorative text that WebKit can include above the real hits.
        return target;
      }
    }
    return null;
  }

  return Object.freeze({
    render,
    atTarget,
    /**
     * @param {number} clientX @param {number} clientY
     * @returns {MapTarget | null | undefined} Undefined when the lookup is unavailable.
     */
    atPoint(clientX, clientY) {
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return undefined;
      const { clientWidth, clientHeight } = map.ownerDocument.documentElement;
      if (clientX < 0 || clientY < 0 || clientX >= clientWidth || clientY >= clientHeight) {
        return offscreenTarget(clientX, clientY);
      }
      // Glass chrome may be above the map. Once we reach its paint, preserve
      // the same hit/empty result as a pointer on the ordinary map.
      const target = map.ownerDocument.elementsFromPoint(clientX, clientY).find((el) => map.contains(el));
      return atTarget(target ?? null);
    },
    remove() {
      slopes.remove();
      places.remove();
      names.remove();
    },
  });
}
