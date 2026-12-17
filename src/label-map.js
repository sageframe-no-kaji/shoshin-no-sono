/**
 * Label map — the cartography's type layer: peak names (wide-tracked roman caps
 * with the native script beside), town names (the authorial italic), USGS-style
 * elevation labels, the textured cream glow filter, and the greedy
 * collision-checked placement pass. This logic accrued on the cartography page
 * through ho-07.6 and ho-A-6.0; extracted here so it is tested. Everything is
 * parameterized on explicit opts — this module never reads the Gate or the
 * page's tuner panel (CLAUDE.md boundary: pure render components read state
 * passed to them; only the page talks to the Gate).
 *
 * Pure: values in, SVG strings out. No DOM, no Indexer, no Gate, no URL.
 */

import { extractContour } from './contours.js';
import { REGISTER } from './register.js';

/** @typedef {import('./field.js').Heightfield} Heightfield */

/** Annotation grey for the small cartographic numerals — deliberately NOT a
 * register color; it sits between ink and paper so annotations read secondary. */
const ANNOTATION_GREY = '#6B6B6B';

/** The native-script serif stack set beside a peak's roman name. */
export const NATIVE_STACK = "'Hiragino Mincho ProN','Yu Mincho','Songti SC','Noto Serif JP',serif";

export const LABEL_MAX_CHARS = 20; // wrap long titles to a carriage return at word boundaries
export const LABEL_LINE_HEIGHT = 14;

/**
 * Options every label renderer reads. The page resolves these once per render
 * — `labelRed` / `labelGlow` from its tuner panel, `hachure` from the Gate's
 * layer state — and passes them in explicitly.
 * @typedef {Object} LabelOpts
 * @property {number} labelRed label color dial 0..1.5 (ho-A-6.0)
 * @property {number} labelGlow halo weight — stroke width, or filter dilation when `hachure`
 * @property {boolean} hachure hachure layer on → labels halo via the textured glow filter
 * @property {string} [glowId] the glow filter's id, default `lblglow`: a
 *   drawing that shares a page with the plate brings its own filter
 */

/** @typedef {LabelOpts & { townLabelScale: number, townLabelGap: number }} TownLabelOpts */
/** @typedef {TownLabelOpts & { peakLabelScale: number, importanceScale: number, obstacles?: {x1:number,y1:number,x2:number,y2:number}[], farther?: boolean }} PlaceNameOpts `farther` tries more places round each mark (ho-09). */

/** The glow filter's id, as the resting plate defines it. */
export const GLOW_ID = 'lblglow';

/**
 * Textured cream glow filter (ho-A-6.0). Dilates the text alpha (feMorphology)
 * to grow a halo around the EXTERIOR silhouette of the letterforms, then
 * displaces that edge by fractal turbulence so the boundary reads as inked-
 * by-hand rather than geometric. The result composites cream-only outside the
 * text and leaves the original colored letters untouched.
 * @param {number} glow `labelGlow` value — scales dilation + roughness.
 * @param {string} [id] the filter's id, default `lblglow`
 */
export const labelGlowFilter = (glow, id = GLOW_ID) => {
  const radius = Math.max(0.5, 4 * glow);
  const displace = Math.max(0.5, 2 * glow);
  return (
    `<defs><filter id="${id}" x="-40%" y="-40%" width="180%" height="180%">` +
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${radius.toFixed(2)}" result="halo"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="7" result="noise"/>` +
    `<feDisplacementMap in="halo" in2="noise" scale="${displace.toFixed(2)}" result="rough"/>` +
    `<feFlood flood-color="${REGISTER.paper}" result="flood"/>` +
    `<feComposite in="flood" in2="rough" operator="in" result="glow"/>` +
    `<feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge>` +
    `</filter></defs>`
  );
};

/**
 * Label color dial (ho-A-6.0). Three-stop gradient so the slider's 1.0
 * default lands exactly on terracotta — linear between 0..1 (warm dark →
 * terracotta) and 1..1.5 (terracotta → vivid red). Native script tracks the
 * primary color but in a slightly lighter parallel gradient so the visual
 * hierarchy survives the dial. The stops are dial waypoints, not register
 * values — the 0 and 1 stops happen to pass through the register ink and
 * terracotta, but the gradient is its own by-feel commitment.
 */
export const LABEL_PRIMARY_STOPS = [
  [0x2b, 0x2b, 0x2b],
  [0x9a, 0x5b, 0x3c],
  [0xc5, 0x3d, 0x24],
];
export const LABEL_NATIVE_STOPS = [
  [0x5c, 0x5c, 0x5c],
  [0xb5, 0x72, 0x55],
  [0xd8, 0x6a, 0x52],
];

/** @param {number[][]} stops 3 RGB stops at 0 / 1 / 1.5 @param {number} t */
export const labelColor = (stops, t) => {
  const clamped = Math.max(0, Math.min(1.5, t));
  const [a, b] = clamped <= 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
  const u = clamped <= 1 ? clamped : (clamped - 1) / 0.5;
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * u));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

/**
 * Peak label — typography variant B (peak): wide-tracked roman caps with the
 * native script set beside at near-equal optical size, a cream halo so it reads
 * over the rings. A minimal static render pulled forward so the assembled map
 * is legible during the by-feel pass; ho-09 owns the interactive label layer
 * (cards, hover-dim, collision/leadering).
 * @param {number} x @param {number} y @param {string} name @param {string|null} native
 * @param {number} scale @param {LabelOpts} opts
 */
export const peakLabel = (x, y, name, native, scale, opts) => {
  const primary = labelColor(LABEL_PRIMARY_STOPS, opts.labelRed);
  const natFill = labelColor(LABEL_NATIVE_STOPS, opts.labelRed);
  const fs = 16.5 * scale;
  const nat = native
    ? `<tspan dx="${(8 * scale).toFixed(1)}" font-family="${NATIVE_STACK}" font-size="${(14 * scale).toFixed(1)}" fill="${natFill}" style="letter-spacing:0.10em;">${native}</tspan>`
    : '';
  // When the hachure layer is on, labels read over a busy ground; use the
  // textured cream glow via SVG filter — feMorphology dilates the OUTER
  // letter silhouette (not per-letter strokes), feDisplacementMap roughs
  // the edge so it reads inked. Otherwise the ho-07.6 paint-order stroke
  // halo works clean over contours-or-empty.
  if (opts.hachure) {
    return (
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Spectral, Georgia, serif" ` +
      `font-size="${fs.toFixed(1)}" fill="${primary}" style="letter-spacing:0.16em;" ` +
      `filter="url(#${opts.glowId ?? GLOW_ID})">${(name || '').toUpperCase()}${nat}</text>`
    );
  }
  return (
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Spectral, Georgia, serif" ` +
    `font-size="${fs.toFixed(1)}" fill="${primary}" style="letter-spacing:0.16em;" ` +
    `paint-order="stroke" stroke="${REGISTER.paper}" stroke-width="${(5 * scale * opts.labelGlow).toFixed(1)}" stroke-linejoin="round">${(name || '').toUpperCase()}${nat}</text>`
  );
};

/**
 * A peak's label scale: the base size dialed up or down by its importance, like a
 * real map where the big places carry the big type (ho-07.6). `importanceScale` 0
 * makes every peak the same; higher spreads them — importance 10 reaches
 * (1 + importanceScale)× an importance-2 peak. Floored so the smallest stays legible.
 * @param {number} importance
 * @param {{ peakLabelScale: number, importanceScale: number }} opts
 */
export const peakNameScale = (importance, opts) =>
  opts.peakLabelScale * Math.max(0.4, 1 + opts.importanceScale * ((importance - 2) / 8));

/** Word-wrap a label (case preserved) to lines of at most LABEL_MAX_CHARS. @param {string} name @returns {string[]} */
export const wrapLabel = (name) => {
  const words = (name || '').split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > LABEL_MAX_CHARS) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cur ? `${cur} ${w}` : w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
};

/**
 * Town label — the *authorial voice* (ho-07.6 Decision 4, brand-grounded): italic,
 * mixed-case, muted ink, tightly tracked — distinct from the peak's monumental
 * upright caps. Writing about the work speaks in italic; terracotta stays reserved
 * for the cathedral landmark and ho-09 interaction. Cream halo so it reads clear of
 * the contours.
 * @param {number} x @param {number} y @param {string} name @param {number} scale
 * @param {LabelOpts} opts
 * @param {boolean} [capital] the capital city: tracked italic capitals, larger, under a ringed dot (ho-08.2)
 */
export const townLabel = (x, y, name, scale, opts, capital = false) => {
  const lines = wrapLabel(capital ? name.toUpperCase() : name);
  const size = capital ? scale * CAPITAL_LABEL_SCALE : scale;
  const tspans = lines
    .map((ln, i) => `<tspan x="${x.toFixed(1)}" dy="${i === 0 ? 0 : (LABEL_LINE_HEIGHT * size).toFixed(1)}">${ln}</tspan>`)
    .join('');
  const fs = 12.5 * size;
  // The capital speaks in tracked ITALIC capitals under a ringed dot — the
  // atlas convention for a seat of government. Italic, because it is still
  // writing: upright capitals are the peaks' voice and read as a mountain
  // (practitioner's first look, 2026-12-04). Every other town is mixed case.
  const face = capital ? 'font-style="italic" font-weight="500" style="letter-spacing:0.14em;"' : 'font-style="italic" style="letter-spacing:0.04em;"';
  const ink = labelColor(LABEL_PRIMARY_STOPS, opts.labelRed);
  const mark = capital
    ? `<circle cx="${x.toFixed(1)}" cy="${(y - fs - 3.2 * size).toFixed(1)}" r="${(3.1 * size).toFixed(2)}" fill="${REGISTER.paper}" stroke="${ink}" stroke-width="${(0.8 * size).toFixed(2)}"/>` +
      `<circle cx="${x.toFixed(1)}" cy="${(y - fs - 3.2 * size).toFixed(1)}" r="${(1.2 * size).toFixed(2)}" fill="${ink}"/>`
    : '';
  // Hachure layer on: textured glow filter around the text silhouette
  // — exterior boundary only, no per-letter stroke widening.
  if (opts.hachure) {
    return (
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Spectral, Georgia, serif" ` +
      `${face} font-size="${fs.toFixed(1)}" fill="${ink}" ` +
      `filter="url(#${opts.glowId ?? GLOW_ID})">${tspans}</text>` +
      mark
    );
  }
  return (
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Spectral, Georgia, serif" ` +
    `${face} font-size="${fs.toFixed(1)}" fill="${ink}" ` +
    `paint-order="stroke" stroke="${REGISTER.paper}" stroke-width="${(4.5 * size * opts.labelGlow).toFixed(1)}" stroke-linejoin="round">${tspans}</text>` +
    mark
  );
};

/** How much larger the capital's name is set than a town's (ho-08.2). */
export const CAPITAL_LABEL_SCALE = 1.3;

/**
 * The geometric slice of a town a label needs: where it sits and how far its
 * buildings reach. `CartographyTown` satisfies this structurally.
 * `capital` marks the capital city, whose name is set differently (ho-08.2).
 * @typedef {{ seat: { x: number, y: number }, extent: number, name: string, capital?: boolean }} TownLabelGeom
 */

/**
 * A town as the place-name layer consumes it — the geometry plus the filter
 * match flag and the underlying work's importance (label priority). The page
 * resolves `importance` via the Indexer before calling in.
 * `id`, when given, tags the label with its work (ho-08.56).
 * @typedef {TownLabelGeom & { match: boolean, importance: number, id?: string }} TownLabelInput
 */

/**
 * The y of a town's label — below the settlement's outer edge plus the gap
 * (ho-07.6). The capital's name sits ON the city instead, just under its
 * landmark at the seat: a city is wide, and a name below its farthest
 * building landed a hundred px from it and read as some other place.
 * @param {TownLabelGeom} t @param {number} gap @param {number} [scale] the town label scale
 */
export const townLabelY = (t, gap, scale = 1) =>
  t.capital ? t.seat.y + CAPITAL_LABEL_DROP * scale * CAPITAL_LABEL_SCALE : t.seat.y + t.extent + gap;

/** How far under its seat the capital's name is set, in px at label scale 1 —
 * room for the landmark and the ringed dot. */
export const CAPITAL_LABEL_DROP = 30;

/** A town's label markup. @param {TownLabelGeom} t @param {TownLabelOpts} opts */
export const townLabelSvg = (t, opts) =>
  `<g>${townLabel(t.seat.x, townLabelY(t, opts.townLabelGap, opts.townLabelScale), t.name, opts.townLabelScale, opts, t.capital)}</g>`;

/**
 * @typedef {Object} LabelItem
 * @property {number} cx center x @property {number} top box top y
 * @property {number} w box width @property {number} h box height
 * @property {number} priority higher wins a collision @property {string} svg
 * @property {string} [id] the work it names
 * @property {{ cx: number, top: number, svg: string }[]} [alts] fallback
 *   placements (same box size) tried in order when the primary collides —
 *   range clustering (session 10) packs members so tightly that above-the-
 *   summit labels systematically collide; a nudged label beats a dropped one.
 */

/** @typedef {{ x1: number, y1: number, x2: number, y2: number }} Box */

/** Do two boxes meet, an edge shared counting? @param {Box} a @param {Box} b */
export const boxesMeet = (a, b) => !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);

/**
 * Greedy label placement (ho-07.6): place labels by priority; a label whose
 * box overlaps one already placed tries its `alts` in order and is dropped
 * only when every candidate collides — so text never lands on text. A
 * pragmatic stand-in for ho-09's full collision/leadering layer. `obstacles`
 * are pre-placed boxes no label may enter — map furniture like the
 * cartouche's reserve (ho-08).
 * @param {LabelItem[]} items
 * @param {{x1:number,y1:number,x2:number,y2:number}[]} [obstacles]
 * @returns {string}
 */
export const placeLabels = (items, obstacles = []) => setLabels(items, obstacles).map((l) => l.svg).join('');

/**
 * The same, label by label (ho-09): each one set, in the order it was placed,
 * with the box it took. `id` is the item's own.
 * @param {LabelItem[]} items @param {Box[]} [obstacles]
 * @returns {{ id?: string, svg: string, box: Box }[]}
 */
const setLabels = (items, obstacles = []) => {
  const ranked = [...items].sort((a, b) => b.priority - a.priority);
  /** @type {{x1:number,y1:number,x2:number,y2:number}[]} */
  const placed = [...obstacles];
  /** @type {{ id?: string, svg: string, box: Box }[]} */
  const out = [];
  for (const it of ranked) {
    const candidates = [{ cx: it.cx, top: it.top, svg: it.svg }, ...(it.alts ?? [])];
    for (const c of candidates) {
      const box = { x1: c.cx - it.w / 2, y1: c.top, x2: c.cx + it.w / 2, y2: c.top + it.h };
      if (placed.some((p) => boxesMeet(box, p))) continue;
      placed.push(box);
      out.push({ id: it.id, svg: c.svg, box });
      break;
    }
  }
  return out;
};

/**
 * Tag a mark with the work it draws (ho-08.56): `data-work="<id>"` set on the
 * markup's first element. No id leaves the markup as it was.
 * @param {string} svg @param {string} [id]
 * @returns {string}
 */
export const tagWork = (svg, id) => {
  if (!id) return svg;
  const safe = id.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return svg.replace(/^<([a-zA-Z]+)/, `<$1 data-work="${safe}"`);
};

/**
 * Name the works a mark joins (ho-09): a road, a trail, a bridge or a ridge
 * line goes in a group whose `data-ends` holds its works' ids, a space
 * between. They come from the mark's own id, where a bar or an arrow parts them.
 * @param {string} svg @param {string} id @returns {string}
 */
export const tagEnds = (svg, id) => (svg ? `<g data-ends="${id.split(/[|→]/).join(' ')}">${svg}</g>` : '');

/** The attribute that names the range a name belongs to, when asked for (ho-09). @param {string | undefined} id */
const rangeAttr = (id) => (id ? ` data-range="${id}"` : '');

/**
 * A peak as the place-name layer consumes it — position, name, native script,
 * and importance. The page resolves the work via the Indexer (skipping peaks
 * with no catalog entry) before calling in.
 * @typedef {{ x: number, y: number, name: string, native: string | null, importance: number, scale?: number, id?: string }} PeakLabelInput
 * `scale` multiplies the size the importance gives (ho-08.3: an island work's name is set small).
 * `id`, when given, tags the label with its work (ho-08.56).
 */

/**
 * More places round a mark for a name set late (ho-09): its four corners, then
 * beyond them above and below. Near enough that the name still reads as its own.
 * @param {number} x @param {number} y @param {number} dx @param {number} dy @param {number} drop
 * @returns {[number, number][]}
 */
const around = (x, y, dx, dy, drop) => [
  [x + dx, y - dy + drop], [x - dx, y - dy + drop], [x + dx, y + dy + drop], [x - dx, y + dy + drop],
  [x, y - 1.5 * dy + drop], [x, y + 1.5 * dy + drop],
];

/**
 * The collision-checked place-name layer for the resting map: peaks and towns,
 * sized by importance, biggest first.
 * @param {PeakLabelInput[]} peaks @param {TownLabelInput[]} towns @param {PlaceNameOpts} opts
 * @returns {string}
 */
export const placeNameLayer = (peaks, towns, opts) => setPlaceNames(peaks, towns, opts).map((l) => l.svg).join('');

/**
 * The same, name by name (ho-09): each one set, with its work and its box. What
 * is not here found no room.
 * @param {PeakLabelInput[]} peaks @param {TownLabelInput[]} towns @param {PlaceNameOpts} opts
 */
export const setPlaceNames = (peaks, towns, opts) => {
  /** @type {LabelItem[]} */
  const items = [];
  // Hachure layer on: SVG filter dilates the text alpha by ~4*glow px;
  // collision boxes grow modestly to match the visible glow footprint.
  // Hachure layer off: tighter stroke-halo box.
  const peakCardPad = opts.hachure ? 3 * opts.labelGlow : 0;
  const townCardPad = opts.hachure ? 3 * opts.labelGlow : 0;
  for (const p of peaks) {
    const sc = peakNameScale(p.importance, opts) * (p.scale ?? 1);
    const fs = 16.5 * sc;
    const chars = (p.name || '').length;
    const wide = chars * fs * 0.78 + (p.native ? fs * 2.6 : 0); // caps + tracking + native
    const w = wide + 6 + 2 * peakCardPad;
    // Fallback placements for the clustered field (session 10): below the
    // summit, then flanking it. Nested members' above-labels always collide
    // with their summit's; before ranges every peak stood alone and the
    // single position never lost.
    const at = (/** @type {number} */ x, /** @type {number} */ y) => ({
      cx: x,
      top: y - fs,
      svg: tagWork(peakLabel(x, y, p.name, p.native, sc, opts), p.id),
    });
    const main = at(p.x, p.y - 12);
    items.push({
      id: p.id,
      ...main,
      w,
      h: fs + 6 + 2 * peakCardPad,
      priority: p.importance + 0.5, // a work edges out an equal-importance town
      alts: [
        at(p.x, p.y + 14 + fs), // below the beacon
        at(p.x + w / 2 + 14, p.y + fs * 0.35), // off the right flank
        at(p.x - w / 2 - 14, p.y + fs * 0.35), // off the left flank
        ...(opts.farther ? around(p.x, p.y, w / 2 + 10, fs + 10, fs * 0.35).map(([x, y]) => at(x, y)) : []),
      ],
    });
  }
  for (const t of towns) {
    if (!t.match) continue;
    const size = opts.townLabelScale * (t.capital ? CAPITAL_LABEL_SCALE : 1);
    const fs = 12.5 * size;
    const lines = wrapLabel(t.capital ? t.name.toUpperCase() : t.name);
    const maxc = Math.max(1, ...lines.map((l) => l.length));
    const h = (lines.length - 1) * LABEL_LINE_HEIGHT * size + fs;
    // Tracked capitals run wider than italic lower case.
    const w = maxc * fs * (t.capital ? 0.78 : 0.5) + 6 + 2 * townCardPad;
    // Fallbacks, like the peaks': the writing phase draws every town's label
    // uncollided while it builds, and the resting pass used to silently drop
    // the losers on settle — the "appeared then disappeared" defect. A town
    // label now slides further down or off a flank before giving up.
    const at = (/** @type {number} */ x, /** @type {number} */ y) => ({
      cx: x,
      top: y - fs,
      svg: tagWork(`<g>${townLabel(x, y, t.name, opts.townLabelScale, opts, t.capital)}</g>`, t.id),
    });
    const mainY = townLabelY(t, opts.townLabelGap, opts.townLabelScale);
    const boxH = h + 6 + 2 * townCardPad;
    // The capital's name holds its place on the city: it outranks an equal
    // peak, and its fallbacks stay close under the seat, not off the flanks.
    items.push({
      id: t.id,
      ...at(t.seat.x, mainY),
      w,
      h: boxH,
      priority: t.capital ? t.importance + 0.6 : t.importance,
      alts: t.capital
        ? [at(t.seat.x, mainY + boxH * 0.5), at(t.seat.x, mainY - boxH)]
        : [
            at(t.seat.x, mainY + boxH + 2), // one full label-box lower
            at(t.seat.x - (w / 2 + t.extent + 12), t.seat.y + fs * 0.35),
            at(t.seat.x + (w / 2 + t.extent + 12), t.seat.y + fs * 0.35),
            ...(opts.farther ? around(t.seat.x, t.seat.y, w / 2 + t.extent * 0.6, t.extent * 0.6 + boxH, fs * 0.35).map(([x, y]) => at(x, y)) : []),
          ],
    });
  }
  return setLabels(items, opts.obstacles);
};

// ── Range names (session 10) ────────────────────────────────────────────────

/** Range-name ink — the atlas's second-read register: lighter than work labels,
 * so a range name is read second, never first. NOT a register color — an
 * annotation tone like the horizon grey. */
const RANGE_FAINT = '#8A857C';
/** Parent-range and native-script ink — quieter still (the ghost tone). */
const RANGE_GHOST = '#9A958B';

/**
 * Split a family display name into roman + native script: "Shōjiki (正直)" →
 * { roman: "Shōjiki", native: "正直" }; a name without a parenthetical keeps
 * native null.
 * @param {string} name
 * @returns {{ roman: string, native: string | null }}
 */
export const splitRangeName = (name) => {
  const m = /^(.*?)\s*\((.+)\)\s*$/.exec(name || '');
  return m ? { roman: m[1], native: m[2] } : { roman: name || '', native: null };
};

/**
 * A range as the name layer consumes it — the family metadata plus its placed
 * member positions. `childPts` carries the descendant members' positions so a
 * parent's name can span its whole territory (Kṣetra-Ops has no direct
 * members; its name spans Shōjiki + Nen).
 * @typedef {Object} RangeNameInput
 * @property {string} id
 * @property {string} name
 * @property {string | null} parent
 * @property {{ x: number, y: number }[]} pts own peak-role member positions
 * @property {{ x: number, y: number }[]} childPts descendant members' positions
 * @property {string[]} [memberNames] member WORK names — an eponymous range
 *   (family named for its summit: Sageframe, Kanyō) suppresses its own label,
 *   because the summit's work label already names the massif (Mont Blanc
 *   names both the peak and the range).
 */

/** @typedef {LabelOpts & { rangeNameScale: number, rangeNameInk: number, works?: boolean }} RangeNameOpts `works` tags each name with its range (ho-09). */

/** Bounding box of a point set. @param {{x:number,y:number}[]} pts */
const bbox = (pts) => {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const p of pts) {
    if (p.x < x1) x1 = p.x;
    if (p.y < y1) y1 = p.y;
    if (p.x > x2) x2 = p.x;
    if (p.y > y2) y2 = p.y;
  }
  return { x1, y1, x2, y2 };
};

/** The cream halo attributes labels use to read over ink. @param {LabelOpts} opts @param {number} w */
const haloAttrs = (opts, w) =>
  opts.hachure
    ? ` filter="url(#${opts.glowId ?? GLOW_ID})"`
    : ` paint-order="stroke" stroke="${REGISTER.paper}" stroke-width="${w.toFixed(1)}" stroke-linejoin="round"`;

/**
 * The range-name layer (session 10's naming axis, the A-variant lock): a
 * top-level range's name runs ARCED along its spine — letterspaced Spectral
 * caps in the faint second-read ink, the native script set after it in the
 * ghost tone; a child range's name sits straight beneath its group, tighter;
 * a parent's name spans its whole territory above, widest-tracked and
 * quietest. Never enclosure — the name and the shared landform do all the
 * binding. Subordinate to work labels by construction (lighter ink, drawn
 * beneath the collision-checked place-name layer).
 * @param {RangeNameInput[]} ranges
 * @param {RangeNameOpts} opts
 * @returns {string}
 */
export const rangeNameLayer = (ranges, opts) => {
  const sc = opts.rangeNameScale;
  const ink = opts.rangeNameInk;
  if (sc <= 0 || ink <= 0) return '';
  let defs = '';
  let out = '';
  for (const r of ranges) {
    const { roman, native } = splitRangeName(r.name);
    const label = roman.toUpperCase();
    const hasChildren = r.childPts.length > 0;
    // Eponymous suppression: when a member work already carries the range's
    // name, the range says nothing — one name on the map, carried by the work.
    const key = roman.trim().toLowerCase();
    if ((r.memberNames ?? []).some((n) => (n || '').trim().toLowerCase() === key)) continue;
    if (hasChildren) {
      // Parent — one name spanning the union of its territory, widest-tracked
      // and quietest. It replaces the arc: a parent is named once, above the
      // whole holding. Name hierarchy only; never an enclosure line.
      const u = bbox([...r.pts, ...r.childPts]);
      const fs = 11.5 * sc;
      out +=
        `<text${rangeAttr(opts.works ? r.id : undefined)} x="${((u.x1 + u.x2) / 2).toFixed(1)}" y="${(u.y1 - 44 * sc).toFixed(1)}" text-anchor="middle" ` +
        `font-family="Spectral, Georgia, serif" font-size="${fs.toFixed(1)}" fill="${RANGE_GHOST}" ` +
        `opacity="${ink.toFixed(2)}" style="letter-spacing:0.5em;"${haloAttrs(opts, 3 * sc)}>${label}</text>`;
    } else if (r.pts.length > 0 && r.parent != null) {
      // Child range — straight beneath its group, tighter tracked, the name
      // hierarchy that lets a parent read as territory containing named groups.
      const b = bbox(r.pts);
      const fs = 9.5 * sc;
      const x = (b.x1 + b.x2) / 2;
      const y = b.y2 + 34;
      const nat = native
        ? `<tspan dx="${(5 * sc).toFixed(1)}" font-family="${NATIVE_STACK}" font-size="${(fs * 1.1).toFixed(1)}" fill="${RANGE_GHOST}" style="letter-spacing:0.14em;">${native}</tspan>`
        : '';
      out +=
        `<text${rangeAttr(opts.works ? r.id : undefined)} x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Spectral, Georgia, serif" ` +
        `font-size="${fs.toFixed(1)}" fill="${RANGE_FAINT}" opacity="${ink.toFixed(2)}" style="letter-spacing:0.22em;"` +
        `${haloAttrs(opts, 3 * sc)}>${label}${nat}</text>`;
    } else if (r.pts.length > 0) {
      // Top-level range — arced along the spine, the classical atlas practice:
      // the name follows the landform it names.
      const b = bbox(r.pts);
      const cx = (b.x1 + b.x2) / 2;
      const half = Math.max((b.x2 - b.x1) / 2 + 24, 52);
      const span = half * 2;
      const topY = b.y1 - 30 * sc;
      const sag = Math.min(26, Math.max(8, span * 0.1));
      const fs = Math.min(15, 10 + span * 0.015) * sc;
      defs += `<path id="rgn-${r.id}" d="M${(cx - half).toFixed(1)} ${topY.toFixed(1)} Q${cx.toFixed(1)} ${(topY - sag).toFixed(1)} ${(cx + half).toFixed(1)} ${topY.toFixed(1)}"/>`;
      const nat = native
        ? `<tspan font-family="${NATIVE_STACK}" font-size="${(fs * 1.1).toFixed(1)}" fill="${RANGE_GHOST}" style="letter-spacing:0.18em;"> ${native}</tspan>`
        : '';
      out +=
        `<text${rangeAttr(opts.works ? r.id : undefined)} font-family="Spectral, Georgia, serif" font-size="${fs.toFixed(1)}" fill="${RANGE_FAINT}" ` +
        `opacity="${ink.toFixed(2)}" style="letter-spacing:0.32em;"${haloAttrs(opts, 3 * sc)}>` +
        `<textPath href="#rgn-${r.id}" startOffset="50%" text-anchor="middle">${label}${nat}</textPath></text>`;
    }
  }
  return defs ? `<defs>${defs}</defs>${out}` : out;
};

/** The archipelago's name is set at this size (× the range-name scale) and tracking — the top-level range register. */
const ARCHIPELAGO_FONT = 9.5;
const ARCHIPELAGO_TRACK = 0.32;
/** Water between the islands' discs and the ends of the name's baseline, px (practitioner, 2026-12-05: closer than the first 9). */
const NAME_GAP = 4;

/**
 * The archipelago's name (ho-08.3): the range-name register — letterspaced
 * upright capitals in the faint second-read ink — set on an ARC beside the
 * island chain, on its landward side, bowing over the islands the way a
 * range's name bows over its spine. (It was first set straight in the widest
 * water; in the strip there is none, and it ran under the main land's
 * labels — practitioner, 2026-12-05: an arc next to the islands.)
 * @param {{ name: string, region: { x: number, y: number, w: number, h: number },
 *   islands: { x: number, y: number, reach: number }[] } | null} archipelago
 * @param {RangeNameOpts & { width?: number, height?: number, range?: string }} opts the plate's size defaults to
 *   1000 × 620; `range` tags the name with its range (ho-09)
 * @returns {string}
 */
export const archipelagoNameSvg = (archipelago, opts) => /** @type {string} */ (archipelagoName(archipelago, opts, false));

/**
 * The box the archipelago's name occupies — an obstacle for the place-name
 * layer, so no town's or peak's label is set across it. Null where the name
 * is not drawn.
 * @param {Parameters<typeof archipelagoNameSvg>[0]} archipelago
 * @param {Parameters<typeof archipelagoNameSvg>[1]} opts
 * @returns {{ x1: number, y1: number, x2: number, y2: number } | null}
 */
export const archipelagoNameBox = (archipelago, opts) => {
  const box = archipelagoName(archipelago, opts, true);
  return typeof box === 'string' ? null : box;
};

/**
 * @param {Parameters<typeof archipelagoNameSvg>[0]} archipelago
 * @param {Parameters<typeof archipelagoNameSvg>[1]} opts
 * @param {boolean} box return the name's box instead of its SVG
 * @returns {string | { x1: number, y1: number, x2: number, y2: number }}
 */
const archipelagoName = (archipelago, opts, box) => {
  const sc = opts.rangeNameScale;
  const ink = opts.rangeNameInk;
  if (!archipelago || archipelago.islands.length === 0 || sc <= 0 || ink <= 0) return '';
  const W = opts.width ?? 1000;
  const H = opts.height ?? 620;
  const label = archipelago.name.toUpperCase();
  const fs = ARCHIPELAGO_FONT * sc;
  const { region, islands } = archipelago;
  const atBottom = region.y + region.h >= H - 0.5;
  // The chain's extent along the edge, and its landward side.
  const x1 = Math.min(...islands.map((i) => i.x - i.reach));
  const x2 = Math.max(...islands.map((i) => i.x + i.reach));
  const inner = atBottom ? Math.min(...islands.map((i) => i.y - i.reach)) : Math.max(...islands.map((i) => i.y + i.reach));
  // Wide enough for the name (Spectral capitals run about 0.66 em, plus the tracking), kept on the plate.
  const half = Math.max((x2 - x1) / 2 + 6, (label.length * fs * (0.66 + ARCHIPELAGO_TRACK)) / 2 + 4);
  const cx = Math.max(half + 8, Math.min(W - half - 8, (x1 + x2) / 2));
  const sag = Math.min(8, Math.max(4, half * 0.04));
  // Baseline ends just landward of the islands; the middle bows farther from them.
  const y = atBottom ? inner - NAME_GAP : inner + NAME_GAP + fs * 0.7;
  const mid = atBottom ? y - sag : y + sag;
  const id = 'rgn-archipelago';
  if (box) return { x1: cx - half, y1: Math.min(y, mid) - fs, x2: cx + half, y2: Math.max(y, mid) + 3 };
  return (
    `<defs><path id="${id}" d="M${(cx - half).toFixed(1)} ${y.toFixed(1)} Q${cx.toFixed(1)} ${mid.toFixed(1)} ${(cx + half).toFixed(1)} ${y.toFixed(1)}"/></defs>` +
    `<text${rangeAttr(opts.range)} font-family="Spectral, Georgia, serif" font-size="${fs.toFixed(1)}" fill="${RANGE_FAINT}" ` +
    `opacity="${ink.toFixed(2)}" style="letter-spacing:${ARCHIPELAGO_TRACK}em;"${haloAttrs(opts, 3 * sc)}>` +
    `<textPath href="#${id}" startOffset="50%" text-anchor="middle">${label}</textPath></text>`
  );
};

/** Heightfield units → feet: an importance-9 summit (height ≈ 9) reads ≈ 9000 ft. */
export const FEET_PER_UNIT = 1000;
/** Elevation labels land on ROUND contours (every 1000 ft), like a real topo map. */
export const ELEVATION_STEP_FT = 1000;

/**
 * USGS-style elevation labels (ho-07.6). Iso-lines are extracted at *round* 1000-ft
 * elevations — independent of the visual contour interval — so the numbers read
 * 1000, 2000, 3000… rather than the rendered rings' off values. Each carries its
 * elevation in feet, set inline with a cream halo and rotated along the line. A
 * couple per level. Rendered only in the resting / frozen-terrain views (computed
 * once), not per world beat.
 * With a datum (`base`, ho-08's sea level), the numbers read feet ABOVE the
 * waterline and no labeled ring exists below it.
 * @param {Heightfield} hf
 * @param {{ elevationScale: number, base?: number }} opts size dial + datum elevation
 */
export const elevationLabelsSvg = (hf, opts) => {
  const base = opts.base ?? 0;
  let svg = '';
  for (
    let feet = ELEVATION_STEP_FT;
    base + feet / FEET_PER_UNIT < hf.max;
    feet += ELEVATION_STEP_FT
  ) {
    const segs = extractContour(hf, base + feet / FEET_PER_UNIT);
    if (segs.length < 8) continue;
    const stride = Math.max(8, Math.floor(segs.length / 2)); // ~a couple labels per level
    for (let i = Math.floor(stride / 2); i < segs.length; i += stride) {
      const [a, b] = segs[i];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      if (ang > 90) ang -= 180; // keep the numerals upright
      // The mirror fold is defensive symmetry: extractContour's case table
      // only leaves ±90 via its T→B segment, which always points down-page
      // (dy > 0), so a raw angle below −90 cannot occur today. Kept in case
      // the segment convention ever changes; excluded from branch coverage.
      /* v8 ignore next */
      if (ang < -90) ang += 180;
      const sz = 6 * opts.elevationScale;
      svg +=
        `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" dominant-baseline="central" ` +
        `transform="rotate(${ang.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})" ` +
        `font-family="Spectral, Georgia, serif" font-size="${sz.toFixed(1)}" fill="${ANNOTATION_GREY}" style="letter-spacing:0.04em;" ` +
        `paint-order="stroke" stroke="${REGISTER.paper}" stroke-width="${(2.4 * opts.elevationScale).toFixed(1)}" stroke-linejoin="round">${feet}</text>`;
    }
  }
  return svg;
};

/** The lake's name is set at most this size (× its dial), in px, and never under LAKE_NAME_MIN inside the water. */
const LAKE_NAME_FONT = 9;
const LAKE_NAME_MIN = 6;
/** Its tracking, in em, and the measure an italic Spectral letter runs to with it (≈ 0.47 em + the tracking). */
const LAKE_NAME_TRACK = 0.12;
const LAKE_NAME_EM = 0.47 + LAKE_NAME_TRACK;
/** The steepest the name is turned to follow the lake, in degrees — past it the name reads tipped. */
const LAKE_NAME_TILT = 30;

/**
 * Where a lake's name is set (ho-08.7): along the lake's long axis through its
 * middle, sized to the water it crosses, in the authorial italic of water
 * names. Where the lake is too narrow for the name at its least size, the name
 * is set level beneath the lake's lowest shore. Null where there is no water
 * to name or the dial is 0.
 * @param {{ mask: Uint8Array, cells: number }} body
 * @param {{ cols: number, rows: number, cell: number }} grid
 * @param {string} name
 * @param {number} scale the name's size dial (0 hides it)
 * @returns {{ x: number, y: number, angle: number, size: number, inside: boolean, length: number } | null}
 */
export const lakeNameLayout = (body, grid, name, scale) => {
  if (!name || scale <= 0 || body.cells < 2) return null;
  const { cols, rows, cell } = grid;
  let n = 0;
  let sx = 0;
  let sy = 0;
  let maxY = -Infinity;
  for (let k = 0; k < body.mask.length; k++) {
    if (!body.mask[k]) continue;
    const i = k % cols;
    const j = (k - i) / cols;
    n++;
    sx += i;
    sy += j;
    if (j > maxY) maxY = j;
  }
  const ci = sx / n;
  const cj = sy / n;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let k = 0; k < body.mask.length; k++) {
    if (!body.mask[k]) continue;
    const i = k % cols;
    const j = (k - i) / cols;
    xx += (i - ci) ** 2;
    yy += (j - cj) ** 2;
    xy += (i - ci) * (j - cj);
  }
  // The long axis (principal component), turned to read left to right and held within the tilt.
  let angle = (0.5 * Math.atan2(2 * xy, xx - yy) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  angle = Math.max(-LAKE_NAME_TILT, Math.min(LAKE_NAME_TILT, angle));
  const ux = Math.cos((angle * Math.PI) / 180);
  const uy = Math.sin((angle * Math.PI) / 180);
  const wet = (/** @type {number} */ x, /** @type {number} */ y) => {
    const i = Math.round(x / cell);
    const j = Math.round(y / cell);
    return i >= 0 && j >= 0 && i < cols && j < rows && body.mask[j * cols + i] === 1;
  };
  // The chord of water along that axis through the middle, half a cell at a step.
  const cx = ci * cell;
  const cy = cj * cell;
  let lo = 0;
  let hi = 0;
  const step = cell / 2;
  while (wet(cx + ux * (lo - step), cy + uy * (lo - step))) lo -= step;
  while (wet(cx + ux * (hi + step), cy + uy * (hi + step))) hi += step;
  const chord = hi - lo;
  const fits = (0.84 * chord) / (name.length * LAKE_NAME_EM);
  const size = Math.min(LAKE_NAME_FONT * scale, fits);
  if (size >= LAKE_NAME_MIN * Math.min(1, scale) && wet(cx, cy)) {
    const mid = (lo + hi) / 2;
    return {
      x: cx + ux * mid,
      y: cy + uy * mid,
      angle,
      size,
      inside: true,
      length: name.length * size * LAKE_NAME_EM,
    };
  }
  const level = LAKE_NAME_FONT * scale * 0.85;
  return {
    x: cx,
    y: (maxY + 0.5) * cell + level + 3,
    angle: 0,
    size: level,
    inside: false,
    length: name.length * level * LAKE_NAME_EM,
  };
};

/**
 * The lake's name, set as lakeNameLayout places it: italic Spectral in the
 * water ink, haloed in the lake's own pale fill inside the water and in paper
 * outside it.
 * @param {ReturnType<typeof lakeNameLayout>} at
 * @param {string} name
 * @param {number} [ink] 0–1 (the water's master dial)
 * @returns {string}
 */
export const lakeNameSvg = (at, name, ink = 1) => {
  if (!at || ink <= 0) return '';
  const halo = at.inside ? REGISTER.freshWaterFill : REGISTER.paper;
  // The text is set on its middle, a third of its size below the axis, so it sits centred on the water.
  return (
    `<text class="lake-name" x="0" y="${(at.size * 0.33).toFixed(2)}" text-anchor="middle" ` +
    `transform="translate(${at.x.toFixed(1)},${at.y.toFixed(1)}) rotate(${at.angle.toFixed(1)})" ` +
    `font-family="Spectral, Georgia, serif" font-style="italic" font-size="${at.size.toFixed(2)}" ` +
    `fill="${REGISTER.waterInk}" opacity="${Math.min(1, ink).toFixed(2)}" style="letter-spacing:${LAKE_NAME_TRACK}em;" ` +
    `paint-order="stroke" stroke="${halo}" stroke-width="${(at.size * 0.3).toFixed(2)}" stroke-linejoin="round">` +
    `${name}</text>`
  );
};

/**
 * The box the lake's name occupies (its turned text's bounds) — an obstacle
 * for the place-name layer. Null where no name is set.
 * @param {ReturnType<typeof lakeNameLayout>} at
 * @returns {{ x1: number, y1: number, x2: number, y2: number } | null}
 */
export const lakeNameBox = (at) => {
  if (!at) return null;
  const a = (at.angle * Math.PI) / 180;
  const hw = at.length / 2;
  const hh = at.size * 0.6;
  const ex = Math.abs(Math.cos(a)) * hw + Math.abs(Math.sin(a)) * hh;
  const ey = Math.abs(Math.sin(a)) * hw + Math.abs(Math.cos(a)) * hh;
  return { x1: at.x - ex, y1: at.y - ey, x2: at.x + ex, y2: at.y + ey };
};
