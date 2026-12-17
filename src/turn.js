/**
 * The turn of a sheet (ho-08.58, ho-08.64), and the rule its faces keep
 * (ho-08.66): **while no turn is running, a face turned away cannot be seen,
 * by its opacity.**
 *
 * On the page a face turned away is hidden by its back. But when the visitor
 * goes to the essay, or comes from it, Safari takes one flat picture of each
 * sheet, and there it paints the faces turned away over the one showing,
 * mirrored. So both faces are given their opacity as a turn begins, and the
 * one that has left loses it as the turn ends.
 *
 * It is opacity and nothing else because opacity is not inherited: `inert` or
 * `visibility` on a map's sheet has WebKit work through the 17,000 parts of
 * the drawing before the turn's first frame (ho-08.65 Decision 2). And it is
 * a hair above nothing, because at nothing WebKit lets go of the face's layer
 * and must paint the whole map again as the next turn begins: measured, the
 * turn's first 260 to 430 ms were not seen. At a thousandth they are, and no
 * ink on the page is dark enough to show.
 *
 * How long a turn takes, how it moves and its reduced-motion rule are in
 * styles.css (`--turn`).
 */

/** The opacity of a face turned away. `.table-sheet` in styles.css begins with it. Never 0: see above. */
export const TURNED_AWAY = '0.001';

/** When a turn is over even if the browser never says so, in ms: well past the turn's own 900. */
export const TURN_LIMIT = 2700;

/**
 * @param {HTMLElement} sheet the frame that turns
 * @param {HTMLElement[]} faces every face it carries
 * @param {(fn: () => void, ms: number) => unknown} later the page's timer
 */
export const createTurn = (sheet, faces, later) => {
  /** Counts the turns, so the end of one that another has overtaken changes nothing. */
  let turns = 0;
  /** @type {HTMLElement | null} */
  let showing = null;

  const rest = () => {
    for (const face of faces) face.style.opacity = face === showing ? '1' : TURNED_AWAY;
  };

  return {
    /**
     * Turn the sheet to a face. `immediate` plays no turn, for arrival.
     * @param {HTMLElement} face @param {number} to degrees @param {boolean} immediate
     */
    to(face, to, immediate) {
      const turn = ++turns;
      showing = face;
      for (const each of faces) each.style.opacity = '1';
      if (immediate) sheet.style.transition = 'none';
      sheet.style.transform = `rotateY(${to}deg)`;
      if (immediate) {
        void sheet.offsetWidth;
        sheet.style.transition = '';
      }
      const moving = sheet.getAnimations().map((a) => a.finished);
      if (moving.length === 0) {
        rest(); // arrival, or motion reduced
        return;
      }
      const end = () => {
        if (turn === turns) rest();
      };
      void Promise.allSettled(moving).then(end);
      later(end, TURN_LIMIT);
    },

    /** End a turn that is running, at once: the page is being left in the middle of it. */
    finish() {
      if (!showing) return;
      for (const a of sheet.getAnimations()) a.finish();
      rest();
    },
  };
};

/**
 * When these elements are still: null if none of them is moving now, or else
 * a promise that settles once everything moving on them has finished or been
 * cancelled. What waits on it looks again when it settles, since another
 * movement may have begun meanwhile (ho-09: the map recedes once the column
 * and the map's sheet have turned).
 * @param {Array<{ getAnimations: () => Animation[] } | null | undefined>} elements
 * @returns {Promise<unknown> | null}
 */
export const stilled = (elements) => {
  const moving = elements.flatMap((el) => el?.getAnimations() ?? []);
  return moving.length === 0 ? null : Promise.allSettled(moving.map((a) => a.finished));
};
