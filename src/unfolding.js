/**
 * The line beneath the map while it draws (ho-08.67; Andrew, 16 December
 * 2026): what the opening is doing, told in order, a line at a time.
 *
 * The opening says where it stands (src/opening-player.js), and a line is
 * asked for at each stage. A line stays long enough to be read, however quick
 * its stage was, so the next one waits for it. When the map comes to rest the
 * lines still waiting are let go, and the last one has its turn and fades.
 *
 * The lines are for the eye, as the opening is: the element is hidden from a
 * reader, who would otherwise be interrupted seven times.
 */
import { buildEmergenceTimeline, emergencePlan } from './emergence.js';

/** The lines, by what the map is doing. */
export const LINES = Object.freeze({
  world: 'The world is unfolding…',
  mountains: 'Mountains rise for each body of work…',
  rivers: 'Rivers find their way to the sea…',
  lake: 'Lake Coherence fills…',
  roads: 'Roads are laid between them…',
  towns: 'Towns gather around the writing…',
  open: 'The garden is open.',
});

/** @typedef {keyof typeof LINES} Line */

/** The least time a line stands, ms, its fade in included. By eye. */
export const LINE_MS = 2800;

/** How long the last line stands before it fades, ms. By eye. */
export const LAST_MS = 4500;

/** How many beats the mountains take to rise. @param {Parameters<typeof buildEmergenceTimeline>[0]} indexer */
export const risesIn = (indexer) => emergencePlan(buildEmergenceTimeline(indexer)).filter((step) => step.kind === 'rise').length;

/**
 * The markup that puts one line in another's place: the one before fades out,
 * then the new one fades in (styles.css).
 * @param {string} before @param {string} now
 */
export const lineHtml = (before, now) => (before ? `<span data-leaving>${before}</span>` : '') + (now ? `<span>${now}</span>` : '');

/**
 * @param {{ innerHTML: string }} el the element the lines stand in
 * @param {Pick<import('./opening-player.js').OpeningClock, 'now' | 'later' | 'clear'>} clock
 */
export function createUnfolding(el, clock) {
  let shown = '';
  let since = 0;
  /** @type {Line[]} */
  let waiting = [];
  /** @type {unknown} */
  let timer = null;
  let rises = 0;
  let risen = 0;

  const stop = () => {
    if (timer !== null) clock.clear(timer);
    timer = null;
  };

  /** @param {string} text */
  const show = (text) => {
    el.innerHTML = lineHtml(shown, text);
    shown = text;
    since = clock.now();
  };

  /** Show the next line once the one standing has had its time. */
  const next = () => {
    stop();
    if (waiting.length === 0) return;
    const left = since + LINE_MS - clock.now();
    if (left > 0) {
      timer = clock.later(next, left);
      return;
    }
    const line = /** @type {Line} */ (waiting.shift());
    show(LINES[line]);
    if (line === 'open') timer = clock.later(() => show(''), LAST_MS);
    else next();
  };

  /** @param {Line} line */
  const ask = (line) => {
    waiting.push(line);
    next();
  };

  const clear = () => {
    stop();
    waiting = [];
    shown = '';
    el.innerHTML = '';
  };

  return Object.freeze({
    /** A map begins to draw itself. @param {number} beats how many beats its mountains take to rise */
    begin(beats) {
      clear();
      rises = beats;
      risen = 0;
      show(LINES.world);
      ask('mountains');
    },

    /** The opening has reached a stage. @param {import('./opening-player.js').OpeningPhase} phase */
    phase(phase) {
      if (phase === 'fill') ask('lake');
      if (phase === 'writing') {
        ask('roads');
        ask('towns');
      }
      if (phase === 'rest' && shown) {
        waiting = [];
        ask('open');
      }
    },

    /** A beat of the opening: the rivers have their line once half the mountains stand. @param {{ kind: string }} step */
    beat(step) {
      if (step.kind !== 'rise') return;
      risen += 1;
      if (risen === Math.ceil(rises / 2)) ask('rivers');
    },

    /** A map that will come straight to rest is being worked out: the first line alone, until `clear`. */
    wait() {
      clear();
      show(LINES.world);
    },

    clear,
  });
}
