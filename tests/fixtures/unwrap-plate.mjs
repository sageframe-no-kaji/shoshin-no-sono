/**
 * The identity proof's normaliser (ho-08.56 Decision 4, rebuilt in the
 * ho-08.56–58 review: F07, passes 1 and 2). A plate from src/plate.js, less
 * exactly the markup the move and ho-08.58 introduced, is the markup the
 * tester drew before the move. The markup is read as structure, not text:
 * a small tokenizer finds the tags, reads each start tag's attributes with
 * their quoting, and matches every start tag to its own end tag by nesting.
 * It then removes
 *
 * - the two wrapping groups, `<g id="plate-terrain">` and
 *   `<g id="plate-furniture">`, which must be the plate's only two top-level
 *   elements, in that order;
 * - the three groups ho-08.58 names inside the ground — `#plate-floor`,
 *   `#plate-elevations` and `#plate-names` — each only as a direct child of
 *   the terrain group, matched to its own end tag; the names group must be
 *   the terrain's last child, and the elevations group may hold only `<text>`;
 * - what ho-09 adds: the empty `<g id="plate-veil">`, a direct child of the
 *   terrain; every `<g data-ends="…">`, whose only attribute that is, with its
 *   end tag; and the `data-range` attribute;
 * - the `data-work` attribute, only as an attribute of a start tag — never
 *   from text, and never from inside another attribute's quoted value.
 *
 * Every other byte is kept, in order. Anything that is not a plate in this
 * shape answers null.
 */

/**
 * @typedef {{ kind: 'start', start: number, end: number, name: string, attrs: Attr[], selfClosing: boolean }
 *   | { kind: 'end', start: number, end: number, name: string }
 *   | { kind: 'text', start: number, end: number }} Token
 * @typedef {{ name: string, value: string, start: number, end: number }} Attr
 *   `start` is where the whitespace before the attribute begins, so removing
 *   [start, end) removes the attribute and nothing else.
 */

/**
 * Tokenize markup into start tags (with attributes), end tags and text.
 * Comments and declarations count as text: the plate holds none.
 * @param {string} s @returns {Token[] | null} null where a tag does not close
 */
export function tokenize(s) {
  /** @type {Token[]} */
  const tokens = [];
  let i = 0;
  const n = s.length;
  while (i < n) {
    if (s[i] !== '<' || !/[A-Za-z/]/.test(s[i + 1] ?? '')) {
      const next = s.indexOf('<', i + 1);
      const end = next < 0 ? n : next;
      tokens.push({ kind: 'text', start: i, end });
      i = end;
      continue;
    }
    if (s[i + 1] === '/') {
      const close = s.indexOf('>', i);
      if (close < 0) return null;
      tokens.push({ kind: 'end', start: i, end: close + 1, name: s.slice(i + 2, close).trim() });
      i = close + 1;
      continue;
    }
    let j = i + 1;
    while (j < n && !/[\s/>]/.test(s[j])) j++;
    const name = s.slice(i + 1, j);
    /** @type {Attr[]} */
    const attrs = [];
    let selfClosing = false;
    for (;;) {
      const ws = j;
      while (j < n && /\s/.test(s[j])) j++;
      if (j >= n) return null;
      if (s[j] === '>') { j++; break; }
      if (s[j] === '/' && s[j + 1] === '>') { selfClosing = true; j += 2; break; }
      const nameStart = j;
      while (j < n && !/[\s=/>]/.test(s[j])) j++;
      const attrName = s.slice(nameStart, j);
      let value = '';
      if (s[j] === '=') {
        j++;
        const q = s[j];
        if (q === '"' || q === "'") {
          const close = s.indexOf(q, j + 1);
          if (close < 0) return null;
          value = s.slice(j + 1, close);
          j = close + 1;
        } else {
          const from = j;
          while (j < n && !/[\s>]/.test(s[j])) j++;
          value = s.slice(from, j);
        }
      }
      if (attrName === '') return null;
      attrs.push({ name: attrName, value, start: ws, end: j });
    }
    tokens.push({ kind: 'start', start: i, end: j, name, attrs, selfClosing });
    i = j;
  }
  return tokens;
}

/**
 * Each start tag's matching end token, by nesting; null where tags do not
 * nest.
 * @param {Token[]} tokens @returns {Map<number, number> | null} start index → end index
 */
const matchTags = (tokens) => {
  /** @type {Map<number, number>} */
  const match = new Map();
  /** @type {number[]} */
  const stack = [];
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.kind === 'start' && !t.selfClosing) stack.push(k);
    else if (t.kind === 'end') {
      const open = stack.pop();
      if (open == null) return null;
      const o = tokens[open];
      if (o.kind !== 'start' || o.name !== t.name) return null;
      match.set(open, k);
    }
  }
  return stack.length === 0 ? match : null;
};

/** Is this token a `<g>` start tag whose only attribute is the given id? @param {Token} t @param {string} id */
const isWrapper = (t, id) => t.kind === 'start' && t.name === 'g' && !t.selfClosing && t.attrs.length === 1 && t.attrs[0].name === 'id' && t.attrs[0].value === id;

/** The attributes a plate adds to marks that were there before. */
const ADDED = ['data-work', 'data-range'];

/**
 * The markup with the given tokens dropped and the added attributes removed from every
 * remaining start tag; every other byte kept.
 * @param {string} s @param {Token[]} tokens @param {Set<number>} drop
 */
const rebuild = (s, tokens, drop) => {
  let out = '';
  for (let k = 0; k < tokens.length; k++) {
    if (drop.has(k)) continue;
    const t = tokens[k];
    if (t.kind !== 'start' || !t.attrs.some((a) => ADDED.includes(a.name))) {
      out += s.slice(t.start, t.end);
      continue;
    }
    let at = t.start;
    for (const a of t.attrs) {
      if (!ADDED.includes(a.name)) continue;
      out += s.slice(at, a.start);
      at = a.end;
    }
    out += s.slice(at, t.end);
  }
  return out;
};

/**
 * Remove `data-work` from start tags only, by structure.
 * @param {string} s @returns {string | null}
 */
export const stripWorkAttributes = (s) => {
  const tokens = tokenize(s);
  return tokens ? rebuild(s, tokens, new Set()) : null;
};

/**
 * A plate's markup as the tester drew it before ho-08.56, or null when the
 * markup is not a plate in the plate's shape.
 * @param {string} svg
 * @returns {string | null}
 */
export function unwrapPlate(svg) {
  if (!svg.startsWith('<g id="plate-terrain">')) return null;
  const tokens = tokenize(svg);
  if (!tokens) return null;
  const match = matchTags(tokens);
  if (!match) return null;
  // The two wrappers are the only top-level elements: terrain, then furniture.
  const terrainEnd = match.get(0);
  const furniture = terrainEnd == null ? -1 : terrainEnd + 1;
  const furnitureEnd = match.get(furniture);
  if (!isWrapper(tokens[0], 'plate-terrain') || furnitureEnd == null || !isWrapper(tokens[furniture], 'plate-furniture') || furnitureEnd !== tokens.length - 1) {
    return null;
  }
  /** @type {Set<number>} */
  const drop = new Set([0, /** @type {number} */ (terrainEnd), furniture, furnitureEnd]);
  // The terrain's direct children, by nesting.
  /** @type {number[]} */
  const children = [];
  for (let k = 1; k < /** @type {number} */ (terrainEnd); k++) {
    children.push(k);
    const t = tokens[k];
    if (t.kind === 'start' && !t.selfClosing) k = /** @type {number} */ (match.get(k));
  }
  /** @type {Record<string, number>} */
  const named = {};
  for (let k = 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.kind !== 'start') continue;
    const id = t.attrs.find((a) => a.name === 'id')?.value;
    if (id !== 'plate-names' && id !== 'plate-elevations' && id !== 'plate-floor' && id !== 'plate-veil') continue;
    // Named once, as a bare wrapper, a direct child of the terrain.
    if (id in named || !isWrapper(t, id) || !children.includes(k)) return null;
    named[id] = k;
  }
  const names = named['plate-names'];
  if (names == null || children[children.length - 1] !== names) return null;
  const elevations = named['plate-elevations'];
  if (elevations != null) {
    for (let k = elevations + 1; k < /** @type {number} */ (match.get(elevations)); k++) {
      const t = tokens[k];
      if ((t.kind === 'start' || t.kind === 'end') && t.name !== 'text') return null;
    }
  }
  const veil = named['plate-veil'];
  if (veil != null && match.get(veil) !== veil + 1) return null; // it is drawn empty
  for (let k = 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.kind !== 'start' || !t.attrs.some((a) => a.name === 'data-ends')) continue;
    if (t.name !== 'g' || t.selfClosing || t.attrs.length !== 1) return null;
    drop.add(k);
    drop.add(/** @type {number} */ (match.get(k)));
  }
  for (const k of Object.values(named)) {
    drop.add(k);
    drop.add(/** @type {number} */ (match.get(k)));
  }
  return rebuild(svg, tokens, drop);
}
