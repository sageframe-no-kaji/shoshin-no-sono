/**
 * The zoom to a work (ho-08.58 Decision 3): the ground of the map, the plate's
 * `#plate-terrain`, drawn at `ZOOM` with the work at the centre; the furniture
 * stays where it is. Where centring would show beyond the sheet, the view
 * stops at the sheet's edge. Pure: every function maps a point, the sheet and
 * the factor to a view or a box; src/main.js applies the transform.
 *
 * A view maps the ground's coordinates to the sheet's: a point (x, y) of the
 * ground stands at (tx + scale·x, ty + scale·y) on the sheet.
 */

/**
 * The zoom factor, landed by Andrew on real renders at 2×, 2.5×, 3× and 4×
 * (14 December 2026). One named tuner.
 */
export const ZOOM = 2;

/** How long the move takes, in ms; immediate under reduced motion. */
export const ZOOM_MS = 500;

/**
 * The box the "← Whole map" bar covers at the map's top left while zoomed, in
 * sheet units: no name is set beneath it. Measured at 1280 × 800, where the
 * bar for Shodō stands 281 × 57 units; the width allows a long name.
 */
export const ZOOM_BAR = Object.freeze({ x: 0, y: 0, w: 440, h: 60 });

/**
 * @typedef {{ scale: number, tx: number, ty: number }} TerrainView
 * @typedef {{ width: number, height: number }} Sheet
 * @typedef {{ x: number, y: number, w: number, h: number }} Box
 */

/** The whole map: the ground as drawn. @type {Readonly<TerrainView>} */
export const WHOLE = Object.freeze({ scale: 1, tx: 0, ty: 0 });

/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * The view that draws the ground at `factor` with `point` at the sheet's
 * centre, stopped at the sheet's edge so no paper beyond the drawing shows.
 * A factor under 1 is taken as 1.
 * @param {{ x: number, y: number }} point the work's point, in sheet coordinates
 * @param {Sheet} sheet @param {number} [factor]
 * @returns {TerrainView}
 */
export function zoomView(point, sheet, factor = ZOOM) {
  const scale = Math.max(1, factor);
  return {
    scale,
    tx: clamp(sheet.width / 2 - scale * point.x, sheet.width - scale * sheet.width, 0),
    ty: clamp(sheet.height / 2 - scale * point.y, sheet.height - scale * sheet.height, 0),
  };
}

/**
 * Where a ground point stands on the sheet under a view.
 * @param {{ x: number, y: number }} point @param {TerrainView} view
 * @returns {{ x: number, y: number }}
 */
export const onSheet = (point, view) => ({ x: view.tx + view.scale * point.x, y: view.ty + view.scale * point.y });

/**
 * The ground point at the sheet's centre under a view: the work itself, unless
 * the view stopped at an edge.
 * @param {TerrainView} view @param {Sheet} sheet
 * @returns {{ x: number, y: number }}
 */
export const viewCentre = (view, sheet) => ({
  x: (sheet.width / 2 - view.tx) / view.scale,
  y: (sheet.height / 2 - view.ty) / view.scale,
});

/**
 * A box on the sheet, in the ground's coordinates under a view: where the
 * furniture stands over the zoomed ground, so the names set there avoid it.
 * @param {Box} box @param {TerrainView} view
 * @returns {Box}
 */
export const toGround = (box, view) => ({
  x: (box.x - view.tx) / view.scale,
  y: (box.y - view.ty) / view.scale,
  w: box.w / view.scale,
  h: box.h / view.scale,
});

/**
 * The boxes no name enters on a zoomed ground: the furniture and the
 * "← Whole map" bar, each as it stands over the ground under the view.
 * @param {Box[]} furniture the furniture's boxes on the sheet
 * @param {TerrainView} view
 * @returns {Box[]}
 */
export const zoomedReserves = (furniture, view) => [...furniture, ZOOM_BAR].map((b) => toGround(b, view));

/**
 * The view as a CSS transform for the ground's group. In SVG, a CSS length's
 * px is a user unit, and the group's transform origin is the sheet's corner,
 * so this is the view exactly; CSS can ease it.
 * @param {TerrainView} view @returns {string}
 */
export const viewTransform = (view) =>
  view.scale === 1 && view.tx === 0 && view.ty === 0
    ? 'none'
    : `translate(${round(view.tx)}px, ${round(view.ty)}px) scale(${round(view.scale)})`;

/** @param {number} v */
const round = (v) => String(Math.round(v * 1000) / 1000);

/**
 * The type scale that keeps a name at its whole-map size inside a ground drawn
 * at the view's scale.
 * @param {TerrainView} view @returns {number}
 */
export const typeScaleFor = (view) => 1 / view.scale;

/** How the zoom is named on the map and on the card: "2×". @param {number} [factor] */
export const zoomLabel = (factor = ZOOM) => `${factor}×`;
