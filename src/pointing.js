/** @typedef {import('./map-hits.js').MapTarget} Target */

/** Let a hand cross a mark without asking the paper to follow it. */
export const REST_MS = 120;

/** @param {Target | null} target */
export const targetKey = (target) => target === null ? '' :
  target.kind === 'work' ? target.id : lineKey(target);

/** @param {Extract<Target, {kind: 'ends'}>} line */
export const lineKey = (line) => (line.ridge ? 'ridge ' : 'line ') + line.key;

/**
 * Rest on the way in and the way out. A held selection takes precedence
 * over the pointer, including any change already waiting to be shown.
 * @param {(target: Target | null) => void} show
 */
export function createPointing(show) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let requested = '';
  let shown = '';
  let held = false;

  /** @param {Target | null} target @param {boolean} [force] */
  function display(target, force = false) {
    const key = targetKey(target);
    if (force || key !== shown) show(target);
    shown = key;
  }

  return {
    pause() {
      clearTimeout(timer);
      requested = shown;
    },
    /** @param {Target | null} target */
    point(target) {
      if (held || requested === targetKey(target)) return;
      requested = targetKey(target);
      clearTimeout(timer);
      timer = setTimeout(() => display(target), REST_MS);
    },
    /** @param {Target | null} target @param {boolean} [force] the drawing changed */
    hold(target, force = false) {
      clearTimeout(timer);
      held = target !== null;
      requested = targetKey(target);
      display(target, force);
    },
  };
}

/** @param {import('./indexer.js').Work | null} work @param {string | undefined} category @param {string | undefined} value */
export function marksChip(work, category, value) {
  if (!work || !value) return false;
  const tags = category === 'types' ? work.type : category === 'themes' ? work.themes : null;
  return tags?.includes(value) ?? false;
}
