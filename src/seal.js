/**
 * The seal (ho-09.1) — a side of the column that tells what the Sageframe
 * seal is. Pressing the seal on the map, at the hub of the wind rose or in
 * the cartouche, turns the column to it, as a work's name turns it to a card.
 *
 * Three things live here, all pure:
 *
 * - `SEAL_TEXT`, every word the side says. Andrew edits it here.
 * - The bind rune's strokes, traced over sf-chop.png in the picture's own
 *   pixels (256 × 256), and which of them make each of the four runes. The
 *   side shows the brush original and, over it, a veil of the seal's red that
 *   lies on every stroke but the rune's own, so the rune stands out of the
 *   mark. The same strokes, cut out, are each rune's small figure.
 * - Where the two seals stand on the map's sheet, so the page can lay a
 *   button over each.
 *
 * The side's markup is a string; src/main.js sets it, turns to it and lights
 * a rune as its entry is pointed at, focused or tapped. Nothing here reads
 * the URL or the catalog.
 */

import { escapeHtml } from './filters.js';
import { sideChipsHtml } from './column.js';
import { LANDED_TUNERS, roseRect } from './landed.js';
import { HUB_R } from './rose-map.js';
import { CHOP_CENTRE } from './cartouche-map.js';

/** The side's heading id: focus moves to it when the side opens. */
export const SEAL_HEADING = 'seal-heading';

/** What the two buttons on the map are called, to a reader. */
export const SEAL_LABEL = 'About the seal';

/**
 * @typedef {'sowilo' | 'kenaz' | 'tiwaz' | 'nauthiz'} RuneId
 * @typedef {{ id: RuneId, char: string, name: string, sound: string, sense: string, reading: string }} Rune
 */

/**
 * Every word the side says, in the order it says them (Andrew, 18 December
 * 2026; his to edit). The meanings are the runes' usual ones; the readings
 * his friend gave are marked as hers. Apostrophes are typographic.
 */
export const SEAL_TEXT = Object.freeze({
  heading: 'A bind rune',
  intro:
    'I drew this mark early in my Sageframe work, by intuition. I meant it to look like a rune, but I had no real knowledge of runes and no intent behind it. ' +
    'A friend later found four old ones bound in it. A bind rune joins several on one stem, the way a monogram joins initials.',
  /** @type {ReadonlyArray<Rune>} */
  runes: Object.freeze([
    { id: 'tiwaz', char: 'ᛏ', name: 'Tiwaz', sound: 't', sense: 'the god Tyr', reading: 'The main rune, the arrow. Tyr put his hand in the wolf’s mouth as a pledge, and lost it. Justice, and bearing the cost of standing by what is true.' },
    { id: 'nauthiz', char: 'ᚾ', name: 'Nauthiz', sound: 'n', sense: 'need', reading: 'Read as the need-fire, rubbed from two sticks in winter because without it you die. What is essential.' },
    { id: 'kenaz', char: 'ᚲ', name: 'Kenaz', sound: 'k', sense: 'the torch', reading: 'Knowledge and craft. My friend’s reading: the fire a gathering forms around, a community of ideas.' },
    { id: 'sowilo', char: 'ᛋ', name: 'Sowilo', sound: 's', sense: 'the sun', reading: 'Light and guidance. My friend saw a spinning spiral.' },
  ]),
  closing: 'I didn’t choose these four, but they are the four I would have chosen.',
  shoshin: { native: '初心', roman: 'shoshin', gloss: 'beginner’s mind' },
});

// ── The strokes ─────────────────────────────────────────────────────────────

/** @typedef {readonly [number, number]} Point */

/**
 * The points the strokes run between, in sf-chop.png's pixels, found by
 * measuring the picture's cut-out strokes row by row and fitting their middle
 * lines (ho-09.1). The stem stands at x 124.5; the two barbs meet it at the
 * top; the left barb turns at `vertex` and comes back to the stem, and from
 * there one stroke runs down to the left and another down to the right. The
 * brush set the bar to the right a little higher than the line it continues,
 * so it starts from its own point on the stem.
 */
export const SEAL_POINTS = Object.freeze({
  apex: /** @type {Point} */ ([124.5, 50]),
  foot: /** @type {Point} */ ([124.5, 197]),
  vertex: /** @type {Point} */ ([80.7, 91.7]),
  right: /** @type {Point} */ ([169, 92]),
  turn: /** @type {Point} */ ([124.5, 135.5]),
  lowLeftFrom: /** @type {Point} */ ([124.5, 131]),
  lowLeft: /** @type {Point} */ ([84, 171.5]),
  barFrom: /** @type {Point} */ ([124.5, 131]),
  barEnd: /** @type {Point} */ ([151.5, 158.5]),
});

/** @typedef {'stem' | 'barbLeft' | 'barbRight' | 'bend' | 'lowLeft' | 'bar'} StrokeId */

/**
 * The six strokes of the mark, each from one point to another.
 * @type {Readonly<Record<StrokeId, { from: Point, to: Point }>>}
 */
export const SEAL_STROKES = Object.freeze({
  stem: { from: SEAL_POINTS.apex, to: SEAL_POINTS.foot },
  barbLeft: { from: SEAL_POINTS.apex, to: SEAL_POINTS.vertex },
  barbRight: { from: SEAL_POINTS.apex, to: SEAL_POINTS.right },
  bend: { from: SEAL_POINTS.vertex, to: SEAL_POINTS.turn },
  lowLeft: { from: SEAL_POINTS.lowLeftFrom, to: SEAL_POINTS.lowLeft },
  bar: { from: SEAL_POINTS.barFrom, to: SEAL_POINTS.barEnd },
});

/**
 * Which strokes make each rune. Tiwaz is the stem with both barbs, an arrow
 * pointing up; Nauthiz the stem crossed by the long stroke that falls from
 * the left; Kenaz the angle the left barb makes as it turns back to the stem;
 * Sowilo the zigzag from the top of the stem, out to the left, back to the
 * stem and down to the left again.
 * @type {Readonly<Record<RuneId, ReadonlyArray<StrokeId>>>}
 */
export const RUNE_STROKES = Object.freeze({
  sowilo: Object.freeze(/** @type {StrokeId[]} */ (['barbLeft', 'bend', 'lowLeft'])),
  kenaz: Object.freeze(/** @type {StrokeId[]} */ (['barbLeft', 'bend'])),
  tiwaz: Object.freeze(/** @type {StrokeId[]} */ (['stem', 'barbLeft', 'barbRight'])),
  nauthiz: Object.freeze(/** @type {StrokeId[]} */ (['stem', 'bend', 'bar'])),
});

/** How wide the veil lies on a stroke: the brush's strokes are 13 to 14 px across. */
export const VEIL_WIDTH = 18;

/** The seal's red (src/cartouche-map.js: deep vermilion, the customary seal red). */
export const SEAL_RED = '#9E2B20';

/** The part of the picture the side shows: the seal and a little paper round it. */
const VIEW = { x: 50, y: 36, w: 164, h: 182 };
/** The veil lies only inside the seal's inner border, which it must never dim. */
const INSIDE = { x: 67, y: 52.5, w: 130, h: 144.5 };

const n1 = (/** @type {number} */ v) => String(Math.round(v * 10) / 10);

/**
 * A stroke as a path segment, carried on past both its ends by `reach`: the
 * veil goes on over a brush's end, and over a joint, so a lit stroke that
 * meets a dimmed one ends cleanly where they meet.
 * @param {StrokeId} id @param {number} [reach] @returns {string}
 */
export function strokePath(id, reach = 0) {
  const { from, to } = SEAL_STROKES[id];
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const out = reach / Math.hypot(dx, dy);
  return `M${n1(from[0] - dx * out)} ${n1(from[1] - dy * out)}L${n1(to[0] + dx * out)} ${n1(to[1] + dy * out)}`;
}

/**
 * The veil for a rune: the seal's red over every stroke but the rune's own,
 * as an SVG mask and the rect it reveals. Where a stroke of the rune crosses
 * one that is not, the crossing stays lit.
 * @param {RuneId} rune @returns {{ mask: string, veil: string }}
 */
export function veilSvg(rune) {
  const lit = RUNE_STROKES[rune];
  const ids = /** @type {StrokeId[]} */ (Object.keys(SEAL_STROKES));
  const dim = ids.filter((id) => !lit.includes(id)).map((id) => strokePath(id, VEIL_WIDTH / 2)).join('');
  const keep = lit.map((id) => strokePath(id)).join('');
  const line = (/** @type {string} */ d, /** @type {string} */ ink) =>
    `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${VEIL_WIDTH}" stroke-linecap="butt" stroke-linejoin="miter"/>`;
  const mask = `<mask id="seal-veil-${rune}" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">${line(dim, 'white')}${line(keep, 'black')}</mask>`;
  const veil = `<rect class="seal-veil" data-rune="${rune}" x="${INSIDE.x}" y="${INSIDE.y}" width="${INSIDE.w}" height="${INSIDE.h}" fill="${SEAL_RED}" mask="url(#seal-veil-${rune})"/>`;
  return { mask, veil };
}

/**
 * The seal drawn large: the brush original, and the four veils, none showing
 * until a rune is lit.
 * @param {string} [href] the picture @returns {string}
 */
export function sealDrawingSvg(href = './sf-chop.png') {
  const veils = SEAL_TEXT.runes.map((r) => veilSvg(r.id));
  return (
    `<svg class="seal-drawing" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" role="img" aria-label="The Sageframe seal: four runes bound on one stem, and 初心 in its corner">` +
    `<defs>${veils.map((v) => v.mask).join('')}</defs>` +
    `<image href="${escapeHtml(href)}" x="0" y="0" width="256" height="256"/>` +
    veils.map((v) => v.veil).join('') +
    `</svg>`
  );
}

/**
 * A rune's small figure: its own strokes, cut from the seal, in ink.
 * @param {RuneId} rune @returns {string}
 */
export function runeFigureSvg(rune) {
  const ids = RUNE_STROKES[rune];
  const pts = ids.flatMap((id) => [SEAL_STROKES[id].from, SEAL_STROKES[id].to]);
  const pad = 9;
  const x0 = Math.min(...pts.map((p) => p[0])) - pad;
  const y0 = Math.min(...pts.map((p) => p[1])) - pad;
  const x1 = Math.max(...pts.map((p) => p[0])) + pad;
  const y1 = Math.max(...pts.map((p) => p[1])) + pad;
  // Every figure is drawn to the same scale, so the runes keep their sizes in the mark.
  const d = ids.map((id) => strokePath(id)).join('');
  return (
    `<svg class="seal-figure" viewBox="${n1(x0)} ${n1(y0)} ${n1(x1 - x0)} ${n1(y1 - y0)}" width="${n1((x1 - x0) / 6)}" height="${n1((y1 - y0) / 6)}" aria-hidden="true" focusable="false">` +
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="square" stroke-linejoin="miter"/></svg>`
  );
}

/**
 * One rune's entry: its figure, its name, its sound and what the name means,
 * then Andrew's reading. The name is a button, so the keyboard reaches it
 * and a reader hears whether its reading is open: where the column is short,
 * the entries fold to their names and one reading shows at a time (ho-09.1,
 * Andrew, 18 December), and src/main.js keeps `aria-expanded` to that.
 * @param {Rune} rune @returns {string}
 */
export function runeHtml(rune) {
  const dot = '<span class="seal-dot" aria-hidden="true"> · </span>';
  return (
    `<li class="seal-rune" data-rune="${rune.id}">` +
    `<span class="seal-glyph">${runeFigureSvg(rune.id)}</span>` +
    `<p class="seal-rune-text"><button type="button" class="seal-rune-head" aria-expanded="true" aria-controls="seal-reading-${rune.id}">` +
    `<span class="smallcaps seal-rune-name">${escapeHtml(rune.name)}</span>${dot}<i>${escapeHtml(rune.sound)}</i>${dot}<span class="seal-sense">${escapeHtml(rune.sense)}</span></button> ` +
    `<span class="seal-reading" id="seal-reading-${rune.id}">${escapeHtml(rune.reading)}</span></p></li>`
  );
}

/**
 * The whole side: the two chips at the top, the seal with the heading and
 * the opening words beside it, the runes, and the closing words.
 * @param {string} [href] the seal's picture @returns {string}
 */
export function sealSideHtml(href) {
  const t = SEAL_TEXT;
  const s = t.shoshin;
  return `<div class="card-bar">${sideChipsHtml(null)}</div>
<div class="card-body seal-body">
<div class="seal-top">
<div class="seal-art">${sealDrawingSvg(href)}</div>
<h2 class="card-name seal-heading" id="${SEAL_HEADING}" tabindex="-1">${escapeHtml(t.heading)}</h2>
<p class="seal-intro">${escapeHtml(t.intro)}</p>
</div>
<ul class="seal-runes" aria-label="The four runes">${t.runes.map(runeHtml).join('')}</ul>
<p class="seal-closing">${escapeHtml(t.closing)}</p>
<p class="seal-shoshin"><span lang="ja">${s.native}</span><span class="seal-dot" aria-hidden="true"> · </span><i>${escapeHtml(s.roman)}</i><span class="seal-dot" aria-hidden="true"> · </span>${escapeHtml(s.gloss)}</p>
</div>`;
}

// ── The seals on the map ───────────────────────────────────────────────────

/** The map's sheet, in its own coordinates (src/plate.js, src/compass.js). */
const SHEET = { width: 1000, height: 620 };

/**
 * @typedef {{ spot: 'rose' | 'cartouche', round: boolean, cx: number, cy: number, size: number }} SealSpot
 *   a seal on the sheet: its centre and its edge, in sheet units
 */

/**
 * Where the two seals stand on the map's sheet at a set of dials: in the hub
 * of the wind rose (the whole hub, a disc) and in the cartouche (the chop).
 * A piece scaled to nothing has no seal.
 * @param {import('./landed.js').Tuners} [t] @returns {SealSpot[]}
 */
export function sealSpots(t = LANDED_TUNERS) {
  /** @type {SealSpot[]} */
  const spots = [];
  if (t.roseScale > 0) {
    const r = roseRect(t);
    spots.push({ spot: 'rose', round: true, cx: r.x + r.w / 2, cy: r.y + r.h / 2, size: 2 * HUB_R * t.roseScale });
  }
  const cs = t.cartoucheScale;
  if (cs > 0 && t.cartoucheChop > 0) {
    const x = SHEET.width - 320 * cs - 16;
    spots.push({ spot: 'cartouche', round: false, cx: x + CHOP_CENTRE.x * cs, cy: 16 + CHOP_CENTRE.y * cs, size: t.cartoucheChop * cs });
  }
  return spots;
}

/**
 * A spot's place over the map as parts of its width and height, its centre
 * and its size; the page keeps a button from being too small to press.
 * @param {SealSpot} s @returns {{ left: string, top: string, width: string, height: string }}
 */
export function spotBox(s) {
  const part = (/** @type {number} */ v, /** @type {number} */ of) => `${((v / of) * 100).toFixed(4)}%`;
  return { left: part(s.cx, SHEET.width), top: part(s.cy, SHEET.height), width: part(s.size, SHEET.width), height: part(s.size, SHEET.height) };
}
