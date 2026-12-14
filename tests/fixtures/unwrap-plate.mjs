/**
 * The identity proof's normaliser (ho-08.56 Decision 4, tightened in the
 * ho-08.56–58 review, F07): a plate from src/plate.js, less exactly the markup
 * the move and ho-08.58 introduced, is the markup the tester drew before the
 * move. It removes
 *
 * - the two wrapping groups, `#plate-terrain` and `#plate-furniture`, at the
 *   ends of the plate and at the one seam between them;
 * - the three groups ho-08.58 names inside the ground, each as an element:
 *   `#plate-floor` (the corpus-floor marker, one group or nothing),
 *   `#plate-elevations` (only `<text>` elements) and `#plate-names` (the
 *   last child of the ground);
 * - the `data-work` attribute, from opening tags only.
 *
 * Text is never touched: a name whose letters read `data-work="…"` survives.
 * Anything that is not a plate in this shape answers null.
 */

const OPEN = '<g id="plate-terrain">';
const SEAM = '</g><g id="plate-furniture">';
const CLOSE = '</g>';
const NAMES = '<g id="plate-names">';
const ELEVATIONS = '<g id="plate-elevations">';
const FLOOR = '<g id="plate-floor">';

/** Elevation numerals: text elements and nothing else. */
const ONLY_TEXT = /^(?:<text\b[^<>]*>[^<>]*<\/text>)*$/;
/** The corpus-floor marker: one group of a line and a caption, or nothing. */
const FLOOR_BODY = /^(?:<g\b[^<>]*><line\b[^<>]*\/><text\b[^<>]*>[^<>]*<\/text><\/g>)?$/;

/**
 * Remove one named group, as an element, whose body the test accepts.
 * @param {string} s @param {string} open @param {(body: string) => number | null} end
 *   where the group's own close tag starts in the text after `open`, or null
 * @returns {string | null}
 */
const unwrapGroup = (s, open, end) => {
  const at = s.indexOf(open);
  if (at < 0 || s.indexOf(open, at + 1) >= 0) return null;
  const rest = s.slice(at + open.length);
  const close = end(rest);
  if (close == null) return null;
  return s.slice(0, at) + rest.slice(0, close) + rest.slice(close + CLOSE.length);
};

/**
 * Remove `data-work` from opening tags only.
 * @param {string} s
 */
export const stripWorkAttributes = (s) => s.replace(/<[A-Za-z][^<>]*>/g, (tag) => tag.replace(/ data-work="[^"]*"/g, ''));

/**
 * A plate's markup as the tester drew it before ho-08.56, or null when the
 * markup is not a plate.
 * @param {string} svg
 * @returns {string | null}
 */
export function unwrapPlate(svg) {
  if (!svg.startsWith(OPEN) || !svg.endsWith(CLOSE)) return null;
  const seam = svg.indexOf(SEAM);
  if (seam < 0 || svg.indexOf(SEAM, seam + 1) >= 0) return null;
  let ground = svg.slice(OPEN.length, seam);
  const furniture = svg.slice(seam + SEAM.length, -CLOSE.length);
  // The names close the ground: their group's close is the ground's last tag.
  const names = ground.lastIndexOf(NAMES);
  if (names < 0 || ground.indexOf(NAMES) !== names || !ground.endsWith(CLOSE)) return null;
  ground = ground.slice(0, names) + ground.slice(names + NAMES.length, -CLOSE.length);
  const elevationsEnd = (/** @type {string} */ rest) => {
    const close = rest.indexOf(CLOSE);
    return close >= 0 && ONLY_TEXT.test(rest.slice(0, close)) ? close : null;
  };
  const floorEnd = (/** @type {string} */ rest) => {
    // Empty, or one inner group: its close, then the wrapper's.
    if (rest.startsWith(CLOSE)) return 0;
    const inner = rest.indexOf(CLOSE);
    if (inner < 0) return null;
    const close = inner + CLOSE.length;
    return rest.startsWith(CLOSE, close) && FLOOR_BODY.test(rest.slice(0, close)) ? close : null;
  };
  if (ground.includes(ELEVATIONS)) {
    const next = unwrapGroup(ground, ELEVATIONS, elevationsEnd);
    if (next == null) return null;
    ground = next;
  }
  const floored = unwrapGroup(ground, FLOOR, floorEnd);
  if (floored == null) return null;
  return stripWorkAttributes(floored + furniture);
}
