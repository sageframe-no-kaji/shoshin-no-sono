/**
 * The zoom to a work (ho-08.58 Decision 3, ho-08.65 Decision 3): the ground of
 * the map, the plate's `#plate-terrain`, drawn at `ZOOM` with the work at the
 * centre, as a magnifying glass would show it: the names, the numerals and the
 * strokes grow with the land. The furniture stays where it is. Where centring
 * would show beyond the sheet, the view stops at the sheet's edge. Pure: every
 * function maps a point, the sheet and the factor to a view; src/main.js
 * applies the transform, and styles.css says how long the move takes.
 *
 * A view maps the ground's coordinates to the sheet's: a point (x, y) of the
 * ground stands at (tx + scale·x, ty + scale·y) on the sheet.
 */

/**
 * The zoom factor, landed by Andrew on real renders at 2×, 2.5×, 3× and 4×
 * (14 December 2026). One named tuner.
 */
export const ZOOM = 2;

/**
 * @typedef {{ scale: number, tx: number, ty: number }} TerrainView
 * @typedef {{ width: number, height: number }} Sheet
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

/** How the zoom is named on the map and on the card: "2×". @param {number} [factor] */
export const zoomLabel = (factor = ZOOM) => `${factor}×`;
