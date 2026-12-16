/**
 * The Cartographer's Table (ho-08.64) — the instrument ho-08.62 built as a
 * page of its own, now the backs of the front page's two sheets: the small
 * island behind the map, its dials behind the column. The instrument itself
 * (its island, its dials, their sentences, its worker) is unchanged; what is
 * here is its markup and its life. `createTable` returns a controller with a
 * beginning and an end: `mount` sets the dials and listens, `prepare` draws
 * the island ahead of the first turn, `show` sets the dials to the URL's
 * values, `start` draws what is not drawn, `stop` ends every timer, worker job
 * and opening it has under way. The page shows it as the sheets begin to turn to
 * it, starts it once they have turned, so the drawing never holds up the turn
 * (ho-08.65 Decision 2), and stops it as they turn back.
 *
 * The sheet never stands empty (ho-08.67; Andrew, 16 December 2026). The
 * island is the same until a dial moves, so it is drawn once, quietly, before
 * anyone turns to it, and kept for the visit. Turned to before it is ready, it
 * builds in front of the visitor, with its opening.
 *
 * Two maps now stand in one document, so every id in the Table's drawing is
 * prefixed on its way in (`scopeIds`), and its drawing refers to its own
 * masks, filters and paths, never to the front map's.
 *
 * It names no browser global: the page hands it the Gate, a worker, a clock
 * and the elements to draw into, and a test hands it stand-ins.
 */
import { DIALS, clampDial, dialValues, plateOptions } from './playground.js';
import { playOpening } from './opening-player.js';

/** @typedef {import('./playground.js').Values} Values */
/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */

/** The Table's name, as the header's button and the Table's heading say it. */
export const TABLE_TITLE = 'The Cartographer’s Table';

/** The Table's heading id: focus moves to it when the sheets turn to the Table. */
export const TABLE_HEADING = 'table-heading';

/** What every id in the Table's drawing begins with. */
export const SCOPE = 'table-';

/** How long the dials rest before the island is drawn again. */
const SETTLE_MS = 150;

/**
 * Prefix every id in a drawing, and every reference to one, so it can stand
 * in the same document as the front map.
 * @param {string} svg @returns {string}
 */
export const scopeIds = (svg) =>
  svg.replace(/(\sid=")/g, `$1${SCOPE}`).replace(/(url\(#|href="#)/g, `$1${SCOPE}`);

/**
 * The Table's map as a surface the opening can play into: markup is prefixed
 * on its way in, and a lookup by id finds the prefixed element.
 * @param {Element} el
 * @returns {Element} as much of one as the opening player uses
 */
export function scopedSurface(el) {
  const surface = {
    get innerHTML() {
      return el.innerHTML;
    },
    set innerHTML(svg) {
      el.innerHTML = scopeIds(svg);
    },
    insertAdjacentHTML: (/** @type {InsertPosition} */ where, /** @type {string} */ svg) => el.insertAdjacentHTML(where, scopeIds(svg)),
    querySelector: (/** @type {string} */ selector) => {
      const found = el.querySelector(selector.replace(/#/g, `#${SCOPE}`));
      return found ? scopedSurface(found) : null;
    },
    setAttribute: (/** @type {string} */ name, /** @type {string} */ value) => el.setAttribute(name, value),
  };
  return /** @type {any} */ (surface); // a stand-in with the five members the player calls, not a whole Element
}

/** A dial that is on or off. @param {import('./playground.js').Dial} d */
const isToggle = (d) => d.min === 0 && d.max === 1 && d.step === 1;

/** The dials in their five groups, as ho-08.62 set them. @returns {string} */
export function dialsHtml() {
  return [...new Set(DIALS.map((d) => d.group))]
    .map((group) => {
      const rows = DIALS.filter((d) => d.group === group).map((d) => {
        const type = isToggle(d) ? 'checkbox' : d.key === 'seed' ? 'number' : 'range';
        const another = d.key === 'seed' ? '<button type="button" class="link" data-action="another">Draw another</button>' : '';
        return `<div class="dial"><label for="t-${d.key}">${d.label}</label>
<span class="dial-value" data-value="${d.key}"></span>
<p id="t-note-${d.key}">${d.sentence}</p>
<input id="t-${d.key}" data-dial="${d.key}" aria-describedby="t-note-${d.key}" type="${type}" min="${d.min}" max="${d.max}" step="${d.step}">${another}</div>`;
      });
      return `<section><h3>${group}</h3>${rows.join('')}</section>`;
    })
    .join('');
}

/**
 * The column's back, whole: the instrument, which scrolls in the column as it
 * stands. The way back to the garden is in the header.
 * @returns {string}
 */
export function tableSideHtml() {
  return `<div class="table-body">
<div class="dial-heading"><h2 id="${TABLE_HEADING}" tabindex="-1">${TABLE_TITLE}</h2><button type="button" class="link" data-action="reset">Reset</button></div>
<p>Turn a dial to redraw the garden. Copy the address to share your map.</p>
<p class="dial-note">This island is drawn from a small selection of works from the catalog. The sliders change the drawing. Each work’s importance and relationships come from the catalog.</p>
<div class="dials">${dialsHtml()}</div>
<button type="button" class="link" data-action="opening">Play the opening</button>
</div>`;
}

/**
 * The worker that composes the island, as far as the Table uses one.
 * @typedef {Object} TableWorker
 * @property {(values: Values) => void} postMessage
 * @property {() => void} terminate
 * @property {((event: MessageEvent<string>) => void) | null} onmessage
 * @property {((event: ErrorEvent) => void) | null} onerror
 */

/**
 * @typedef {Object} TableOpts
 * @property {Pick<ReturnType<typeof import('./gate.js').createGate>, 'currentDials' | 'setDials' | 'onChange'>} gate
 * @property {Indexer} indexer the instrument's small selection of works, for the opening
 * @property {() => TableWorker} worker makes the worker; called when there is something to draw
 * @property {import('./opening-player.js').OpeningClock} clock
 * @property {() => boolean} reducedMotion
 * @property {() => number} [random] for "Draw another"
 * @property {Pick<ReturnType<typeof import('./kept-drawing.js').createKeptDrawing>, 'find' | 'keep'>} [kept] where the island is kept for the visit
 */

/**
 * The elements the Table draws into: its map, its side of the column and the
 * line beneath its map.
 * @typedef {{ map: Element, side: HTMLElement, status: HTMLElement }} TableElements
 */

/** @param {TableOpts} opts */
export function createTable({ gate, indexer, worker: makeWorker, clock, reducedMotion, random = Math.random, kept }) {
  /** @type {TableElements | null} */
  let els = null;
  let running = false;
  /** Are the dials in sight, from the moment the sheets begin to turn to them? */
  let shown = false;
  let values = dialValues();
  /** The values the dials show, and those the map was last drawn at. */
  let shownKey = '';
  let drawnKey = '';
  /** Counts the starts, stops and openings, so what waited for one is dropped by the next. */
  let revision = 0;
  /** The values the job under way was given. */
  let jobKey = '';
  let pending = false;
  /** @type {unknown} */
  let timer = null;
  /** @type {TableWorker | null} */
  let worker = null;
  /** @type {{ cancel: () => void } | null} */
  let player = null;

  const clearTimer = () => {
    if (timer !== null) clock.clear(timer);
    timer = null;
  };
  const cancelOpening = () => {
    player?.cancel();
    player = null;
  };
  const dropWorker = () => {
    worker?.terminate();
    worker = null;
    pending = false;
  };
  /**
   * The beacons breathe only while the Table is up. Each is held by itself: a
   * mark on the map that a style rule carries to all of it would have WebKit
   * work through the whole drawing as the sheets begin to turn (ho-08.65).
   */
  const beacons = () => els?.map.getAnimations({ subtree: true }) ?? [];
  const say = (/** @type {string} */ text) => {
    if (els) els.status.textContent = text;
  };

  /** Keep the island for the visit. Nothing on it is looked up, so no place is kept with it. @param {string} svg @param {string} key */
  const keepIsland = (svg, key) => void kept?.keep(key, { svg, width: 500, height: 310, workPosition: () => null }, []);

  /** Set an island on the sheet. Out of sight its beacons are held, as `stop` holds them. @param {string} svg @param {string} key the values it stands at */
  function lay(svg, key) {
    if (!els) return;
    els.map.innerHTML = scopeIds(svg);
    drawnKey = key;
    if (!running) for (const b of beacons()) b.pause();
  }

  /** Ask for the island at the dials' values: at most one job under way, and one latest request. */
  function draw() {
    if (pending) return;
    if (!worker) {
      worker = makeWorker();
      worker.onmessage = ({ data }) => {
        pending = false;
        if (player) return;
        if (jobKey === shownKey) {
          lay(data, jobKey);
          say(`Seed ${values.seed}`);
          keepIsland(data, jobKey);
        } else if (timer === null) draw();
      };
      worker.onerror = () => {
        dropWorker();
        say('The garden could not be drawn. Reload to try again.');
      };
    }
    pending = true;
    jobKey = JSON.stringify(values);
    worker.postMessage(values);
  }

  /** Set one dial to its value, and say where it has been moved. @param {import('./playground.js').Dial} d @param {HTMLElement} side */
  function showDial(d, side) {
    const input = /** @type {HTMLInputElement} */ (side.querySelector(`[data-dial="${d.key}"]`));
    const v = values[d.key];
    const moved = v !== d.landed;
    input.closest('.dial')?.toggleAttribute('data-moved', moved);
    input.value = String(v);
    input.checked = Boolean(v);
    input.disabled = d.group === 'The water' && d.key !== 'sea' && d.key !== 'water' && values.water === 0;
    const value = isToggle(d) ? (v ? 'On' : 'Off') : d.key === 'seed' ? '' : String(v);
    const text = /** @type {HTMLElement} */ (side.querySelector(`[data-value="${d.key}"]`));
    text.textContent = [value, moved ? 'Changed' : ''].filter(Boolean).join(' · ');
  }

  /** Set every dial to the URL's value, and draw nothing. */
  function showDials() {
    if (!els) return;
    values = gate.currentDials();
    for (const d of DIALS) showDial(d, els.side);
    say(JSON.stringify(values) === drawnKey ? `Seed ${values.seed}` : 'Drawing the garden…');
  }

  /** Show the URL's dials, and draw the island again if it does not stand at them. @param {number} [wait] how long the dials rest first */
  function refresh(wait = SETTLE_MS) {
    if (!els) return;
    values = gate.currentDials();
    const key = JSON.stringify(values);
    // Nothing asked for has changed, unless an opening is playing over it: a reset ends that.
    if (key === shownKey && !(player && drawnKey !== key)) return;
    shownKey = key;
    for (const d of DIALS) showDial(d, els.side);
    cancelOpening();
    clearTimer();
    ++revision;
    if (key === drawnKey) {
      say(`Seed ${values.seed}`);
      return;
    }
    say('Drawing the garden…');
    timer = clock.later(() => {
      timer = null;
      draw();
    }, wait);
  }

  /** Set the island kept for this visit, if it stands at these values and nothing stands yet. */
  async function layKept() {
    if (drawnKey || !kept) return;
    const key = JSON.stringify(gate.currentDials());
    const found = await kept.find(key);
    if (found && !drawnKey && !player && key === JSON.stringify(gate.currentDials())) lay(found.svg, key);
  }

  /** Draw what is not drawn. With nothing on the sheet yet, the island builds in front of the visitor. */
  function begin() {
    shownKey = '';
    if (drawnKey || reducedMotion()) {
      refresh(0);
      return;
    }
    showDials();
    shownKey = JSON.stringify(values);
    dropWorker();
    playFromTheStart();
  }

  /** A dial moved: a range or a switch as it moves, the seed once it is typed. @param {Event} event */
  function change(event) {
    const input = /** @type {HTMLInputElement} */ (event.target);
    const d = DIALS.find((x) => x.key === input.dataset?.dial);
    if (!d || (input.type === 'number') !== (event.type === 'change')) return;
    const value = input.type === 'checkbox' ? Number(input.checked) : clampDial(d, input.valueAsNumber);
    gate.setDials({ ...values, [d.key]: value });
    // A value put back on its own stop leaves the URL as it was: the field still has to say so.
    input.value = String(values[d.key]);
  }

  function playFromTheStart() {
    if (!els) return;
    clearTimer();
    cancelOpening();
    drawnKey = '';
    const key = shownKey;
    say('Playing the opening…');
    player = playOpening(scopedSurface(els.map), {
      indexer,
      state: { themes: [], media: [], status: [] },
      seed: values.seed,
      ...plateOptions(values),
      run: ++revision,
      reducedMotion: reducedMotion(),
      clock,
      onRest: (plate) => {
        drawnKey = key;
        say(`Seed ${values.seed}`);
        keepIsland(plate.svg, key);
      },
    });
  }

  /** @param {Event} event */
  function press(event) {
    if (!running) return;
    const button = /** @type {HTMLElement | null} */ (/** @type {Element} */ (event.target).closest('[data-action]'));
    const action = button?.dataset.action;
    if (action === 'reset') gate.setDials(dialValues());
    else if (action === 'another') gate.setDials({ ...values, seed: Math.floor(random() * 0x80000000) });
    else if (action === 'opening') playFromTheStart();
  }

  return Object.freeze({
    /** Set the Table into its elements, once, and listen. Nothing is drawn until `start`. @param {TableElements} elements */
    mount(elements) {
      if (els) return;
      els = elements;
      els.side.innerHTML = tableSideHtml();
      els.side.addEventListener('input', change);
      els.side.addEventListener('change', change);
      els.side.addEventListener('click', press);
      gate.onChange(() => {
        if (running) refresh();
        else if (shown) showDials();
      });
    },

    /** Ahead of the first turn: lay the island kept, or draw it out of sight, in the worker. */
    async prepare() {
      await layKept();
      if (!els || running || drawnKey || pending) return;
      values = gate.currentDials();
      shownKey = JSON.stringify(values);
      draw();
    },

    /** The sheets begin to turn to the Table: its dials stand at the URL's values. Nothing is drawn. */
    show() {
      if (running || !els) return;
      shown = true;
      showDials();
    },

    /** Begin: show the URL's dials, and draw the island unless it already stands at them. */
    start() {
      if (running || !els) return;
      running = true;
      const mine = ++revision;
      for (const b of beacons()) b.play();
      if (drawnKey || !kept) begin();
      else void layKept().then(() => running && mine === revision && begin());
    },

    /**
     * End: no timer, worker job, opening or animation of the Table's is left
     * running. A worker mid-drawing is ended with its job; an idle one is
     * kept, so the next turn draws at once. The island stays on the sheet.
     */
    stop() {
      shown = false;
      if (!running || !els) return;
      running = false;
      clearTimer();
      cancelOpening();
      if (pending) dropWorker();
      ++revision;
      for (const b of beacons()) b.pause();
    },

    /** The seed and dials the Table was last showing. @returns {Values} */
    values: () => values,
  });
}
