/**
 * The line beneath the map while it draws (ho-08.67; Andrew, 16 December
 * 2026): what the opening is doing, told in order, a line at a time.
 *
 * The first line is in the page itself, so it is there as the page loads. The
 * rest are spread evenly over the drawing, by how much of it is done, so each
 * has about the same time however fast the browser draws; they keep near what
 * the map is doing, and need not match it to the beat (Andrew, 16 December). A
 * line always stays long enough to be read. When the map comes to rest the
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
  trails: 'Trails lead from the writing to the work…',
  towns: 'Towns gather around the writing…',
  open: 'The garden is open.',
});

/** @typedef {keyof typeof LINES} Line */

/** The least time a line stands, ms, its fade in included. By eye. */
export const LINE_MS = 2800;

/** How long the last line stands before it fades, ms. By eye. */
export const LAST_MS = 4500;

/** The lines told while the map draws, in order. Each has an equal part of the drawing. */
const TOLD = /** @type {const} */ (['world', 'mountains', 'rivers', 'lake', 'trails', 'towns']);

/**
 * How much of the drawing's time is taken as past when the mountains are all
 * up, and when the first town is begun: near what Chromium and WebKit take,
 * and set by eye so the lines have about the same time each.
 */
export const MOUNTAINS_UP = 0.55;
export const TOWNS_BEGIN = 0.64;

/** @typedef {{ rises: number, arrivals: number }} Beats how many beats the mountains take to rise, and the towns to arrive */

/** The beats of a catalog's opening. @param {Parameters<typeof buildEmergenceTimeline>[0]} indexer @returns {Beats} */
export function beatsIn(indexer) {
  const plan = emergencePlan(buildEmergenceTimeline(indexer));
  const count = (/** @type {string} */ kind) => plan.filter((step) => step.kind === kind).length;
  return { rises: count('rise'), arrivals: count('arrive') };
}

/**
 * The markup that puts one line in another's place: the one before fades out,
 * then the new one fades in (styles.css). With none to follow it, the last
 * line goes slowly.
 * @param {string} before @param {string} now
 */
export const lineHtml = (before, now) => (before ? `<span data-leaving${now ? '' : '="last"'}>${before}</span>` : '') + (now ? `<span>${now}</span>` : '');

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
  /** @type {Beats} */
  let beats = { rises: 0, arrivals: 0 };
  let risen = 0;
  let arrived = 0;
  /** How many of the lines have been asked for. */
  let told = 0;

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

  /** So much of the drawing is done, from 0 to 1: ask for the lines whose part has come. @param {number} done */
  const reach = (done) => {
    while (told < TOLD.length && done >= told / TOLD.length) ask(TOLD[told++]);
  };

  /** The first line, at once. Where the page came with it, it is left as it stands. */
  const first = () => {
    stop();
    waiting = [];
    shown = LINES.world;
    since = clock.now();
    told = 1;
    if (el.innerHTML !== lineHtml('', shown)) el.innerHTML = lineHtml('', shown);
  };

  const clear = () => {
    stop();
    waiting = [];
    shown = '';
    el.innerHTML = '';
  };

  return Object.freeze({
    /** A map begins to draw itself. @param {Beats} its */
    begin(its) {
      beats = its;
      risen = 0;
      arrived = 0;
      first();
    },

    /** The opening has reached a stage. @param {import('./opening-player.js').OpeningPhase} phase */
    phase(phase) {
      if (phase === 'fill') reach(MOUNTAINS_UP);
      if (phase === 'writing') reach(TOWNS_BEGIN);
      if (phase === 'rest' && shown) {
        waiting = [];
        ask('open');
      }
    },

    /** A beat of the opening. @param {{ kind: string }} step */
    beat(step) {
      if (step.kind === 'rise') reach((MOUNTAINS_UP * ++risen) / beats.rises);
      if (step.kind === 'arrive') reach(TOWNS_BEGIN + ((1 - TOWNS_BEGIN) * ++arrived) / beats.arrivals);
    },

    /** A map that will come straight to rest is being worked out: the first line alone, until `clear`. */
    wait: first,

    clear,
  });
}
