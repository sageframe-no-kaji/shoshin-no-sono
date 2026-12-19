/**
 * A photograph of the resting plate for the glass. The SVG supplies the
 * geometry and laid-out glyph positions. Canvas paints the page's own
 * loaded fonts, which an SVG loaded as an image cannot reliably use.
 */
import { GLOW_ID } from './label-map.js';
import { REGISTER } from './register.js';

const SVG = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';
const RASTER_WIDTH = 2400;
const OMIT = '[data-map-hits], [data-map-paper][data-leaving]';

/** The cartouche's local seal stays the same across captures. @type {Map<string, Promise<string>>} */
const assetData = new Map();

/** @param {URL} url */
function embedAsset(url) {
  const cached = assetData.get(url.href);
  if (cached) return cached;

  /** @type {Promise<string>} */
  const pending = (async () => {
    const response = await fetch(url, { mode: 'same-origin' });
    if (!response.ok) throw new Error(`Could not load glass image ${url.pathname}: ${response.status}`);
    const blob = await response.blob();
    return /** @type {Promise<string>} */ (new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('Could not read the glass image.'));
      reader.readAsDataURL(blob);
    }));
  })();
  assetData.set(url.href, pending);
  void pending.catch(() => assetData.delete(url.href));
  return pending;
}

/** @param {HTMLImageElement} image @param {string} url @param {AbortSignal} [signal] */
async function loadSvg(image, url, signal) {
  let abort = () => {};
  try {
    await new Promise((resolve, reject) => {
      abort = () => reject(signal?.reason);
      image.onload = () => resolve(undefined);
      image.onerror = () => reject(new Error('The glass SVG could not be loaded.'));
      signal?.addEventListener('abort', abort, { once: true });
      image.src = url;
    });
  } finally {
    signal?.removeEventListener('abort', abort);
    image.onload = image.onerror = null;
  }
}

/**
 * Addressable characters on the plate use BMP scripts. Collapse SVG's
 * ordinary whitespace across text nodes, keeping the owning run for its style.
 * @param {SVGTextElement} text
 */
function characters(text) {
  /** @type {{ char: string, element: Element }[]} */
  const chars = [];
  const walker = text.ownerDocument.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element) continue;
    for (const value of node.textContent ?? '') {
      const char = /[\t\n\r ]/.test(value) ? ' ' : value;
      if (char !== ' ' || (chars.length > 0 && chars.at(-1)?.char !== ' ')) chars.push({ char, element });
    }
  }
  if (chars.at(-1)?.char === ' ') chars.pop();
  return chars;
}

/** @typedef {{ color: string, width: number }} Halo */

/** @param {CSSStyleDeclaration} paint */
const glyphFont = (paint) => `${paint.fontStyle} ${paint.fontWeight} ${paint.fontSize} ${paint.fontFamily}`;

/**
 * Both the lake and the range labels are centred on their paths. When a
 * name overruns the arc, Safari can number only the characters that fit.
 * Match those positions to the run with the most nearly equal overhangs.
 * Balance the ink by advance width, since even one end may change script.
 * @param {ReturnType<typeof characters>} chars
 * @param {number} count
 * @param {CanvasRenderingContext2D} context
 */
function visibleOnArc(chars, count, context) {
  const prefix = [0];
  for (const { char, element } of chars) {
    const paint = getComputedStyle(element);
    context.font = glyphFont(paint);
    const spacing = Number.parseFloat(paint.letterSpacing) || 0;
    prefix.push(prefix[prefix.length - 1] + context.measureText(char).width + spacing);
  }
  let first = 0;
  let best = Infinity;
  for (let i = 0; i + count <= chars.length; i++) {
    const difference = Math.abs(prefix[i] - (prefix[chars.length] - prefix[i + count]));
    if (difference < best) {
      best = difference;
      first = i;
    }
  }
  return chars.slice(first, first + count);
}

/**
 * Lay the individual glyphs exactly where SVG set them, including rotated
 * range names and mixed-font spans. Paint the halo before any of the ink.
 * @param {SVGTextElement} live @param {SVGTextElement} copy
 * @param {SVGTextElement} layout The corresponding visible text for a label in a mask's defs.
 * @param {HTMLCanvasElement} canvas @param {number} scale @param {Halo} halo
 */
function paintLabel(live, copy, layout, canvas, scale, halo) {
  const base = getComputedStyle(live);
  const count = layout.getNumberOfChars();
  if (!count || base.opacity === '0' || live.closest('.gone')) {
    copy.remove();
    return;
  }

  let chars = characters(live);
  const clippedArc = chars.length > count && live.querySelector('textPath');
  if ((!clippedArc && chars.length !== count) || chars.some(({ char }) => char.length !== 1)) {
    throw new Error(`Could not match the glass glyphs for "${live.textContent}": ${chars.length}/${count}`);
  }

  const box = layout.getBBox();
  if (!box.width || !box.height) {
    copy.remove();
    return;
  }
  const pad = Math.max(3, Number.parseFloat(base.fontSize) * 0.25, halo.width / 2 + 1);
  const x = Math.floor(box.x - pad);
  const y = Math.floor(box.y - pad);
  canvas.width = Math.ceil((box.x + box.width + pad - x) * scale);
  canvas.height = Math.ceil((box.y + box.height + pad - y) * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required for the glass.');
  if (clippedArc) chars = visibleOnArc(chars, count, context);
  context.scale(scale, scale);
  context.translate(-x, -y);
  context.lineJoin = 'round';

  const useHalo = live.getAttribute('filter') === `url(#${GLOW_ID})` && !live.hasAttribute('stroke');
  /** @type {Map<Element, CSSStyleDeclaration>} */
  const styles = new Map([[live, base]]);
  const glyphs = chars.flatMap(({ char, element }, i) => {
    if (char === ' ') return [];
    let paint = styles.get(element);
    if (!paint) {
      paint = getComputedStyle(element);
      styles.set(element, paint);
    }
    const { x, y } = layout.getStartPositionOfChar(i);
    return [{
      char, x, y, angle: layout.getRotationOfChar(i) * Math.PI / 180,
      font: glyphFont(paint),
      fill: paint.fill, fillOpacity: Number(paint.fillOpacity),
      stroke: useHalo ? halo.color : paint.stroke,
      strokeOpacity: Number(paint.strokeOpacity),
      lineWidth: useHalo ? halo.width : Number.parseFloat(paint.strokeWidth),
    }];
  });

  for (const stroke of [true, false]) {
    for (const glyph of glyphs) {
      context.save();
      context.translate(glyph.x, glyph.y);
      context.rotate(glyph.angle);
      context.font = glyph.font;
      if (stroke && glyph.stroke !== 'none' && glyph.lineWidth > 0) {
        context.strokeStyle = glyph.stroke;
        context.lineWidth = glyph.lineWidth;
        context.globalAlpha = glyph.strokeOpacity;
        context.strokeText(glyph.char, 0, 0);
      } else if (!stroke && glyph.fill !== 'none') {
        context.fillStyle = glyph.fill;
        context.globalAlpha = glyph.fillOpacity;
        context.fillText(glyph.char, 0, 0);
      }
      context.restore();
    }
  }

  const image = live.ownerDocument.createElementNS(SVG, 'image');
  for (const [key, value] of Object.entries({
    x, y, width: canvas.width / scale, height: canvas.height / scale, opacity: base.opacity,
  })) image.setAttribute(key, String(value));
  const transform = copy.getAttribute('transform');
  if (transform) image.setAttribute('transform', transform);
  image.setAttribute('href', canvas.toDataURL('image/png'));
  copy.replaceWith(image);
}

/**
 * Take the visual revision synchronously, before waiting for any asset.
 * Call after the page fonts have settled. The caller owns the finished
 * canvas and clears it when it no longer displays this revision.
 * @param {SVGSVGElement} map @param {AbortSignal} [signal] @returns {Promise<HTMLCanvasElement>}
 */
export async function glassPicture(map, signal) {
  signal?.throwIfAborted();
  const { x, y, width, height } = map.viewBox.baseVal;
  if (!(width > 0 && height > 0)) throw new Error('The glass needs a nonempty map viewBox.');
  const scale = RASTER_WIDTH / width;
  const rasterHeight = Math.max(1, Math.round(height * scale));
  const copy = /** @type {SVGSVGElement} */ (map.cloneNode(true));
  copy.removeAttribute('id');
  copy.removeAttribute('style');
  copy.setAttribute('width', String(RASTER_WIDTH));
  copy.setAttribute('height', String(rasterHeight));

  // Resolve the chip classes against the live CSS. Active connected paper
  // takes its settled opacity, and the old cross-fading paper is discarded.
  const chip = map.querySelectorAll('.pale, .gone, .veil');
  copy.querySelectorAll('.pale, .gone, .veil').forEach((mark, i) => {
    if (!mark.closest(OMIT)) mark.setAttribute('opacity', getComputedStyle(chip[i]).opacity);
  });
  for (const mark of copy.querySelectorAll('[style*="animation"]')) {
    /** @type {SVGElement} */ (mark).style.removeProperty('animation');
  }

  const canvas = map.ownerDocument.createElement('canvas');
  try {
    const filter = map.querySelector(`filter[id="${GLOW_ID}"]`);
    const halo = {
      color: filter?.querySelector('feFlood')?.getAttribute('flood-color') || REGISTER.paper,
      width: 2 * (Number(filter?.querySelector('feMorphology')?.getAttribute('radius')) || 1),
    };
    const assets = [...copy.querySelectorAll('image')].filter((image) => !image.closest(OMIT));
    const labels = map.querySelectorAll('text');
    const lake = /** @type {SVGTextElement | null} */ (map.querySelector('text.lake-name:not(defs *)'));
    copy.querySelectorAll('text').forEach((label, i) => {
      if (label.closest(OMIT)) return;
      const live = labels[i];
      // The water-preserving mask uses a black copy of the lake name. In
      // defs its glyphs are not laid out, so use its visible counterpart.
      const layout = live.closest('defs') && live.classList.contains('lake-name') && lake ? lake : live;
      paintLabel(live, label, layout, canvas, scale, halo);
    });
    canvas.width = canvas.height = 0;
    for (const node of copy.querySelectorAll(OMIT)) node.remove();

    const background = map.ownerDocument.createElementNS(SVG, 'rect');
    for (const [key, value] of Object.entries({ x, y, width, height, fill: REGISTER.paper })) {
      background.setAttribute(key, String(value));
    }
    copy.prepend(background);

    const base = new URL(map.baseURI);
    await Promise.all(assets.map(async (image) => {
      const href = image.getAttribute('href') ?? image.getAttributeNS(XLINK, 'href');
      if (!href || href.startsWith('data:') || href.startsWith('#')) return;
      const url = new URL(href, base);
      if (url.origin !== base.origin) throw new Error('The glass can only embed images from the site.');
      image.setAttribute('href', await embedAsset(url));
      image.removeAttributeNS(XLINK, 'href');
    }));

    // The seal is shared by captures. Only this snapshot observes the signal.
    signal?.throwIfAborted();
    const xml = new XMLSerializer().serializeToString(copy);
    const image = new Image();
    const svgURL = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      await loadSvg(image, svgURL, signal);
      signal?.throwIfAborted();
      canvas.width = RASTER_WIDTH;
      canvas.height = rasterHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('A 2D canvas is required for the glass.');
      context.drawImage(image, 0, 0);
    } finally {
      image.removeAttribute('src');
      URL.revokeObjectURL(svgURL);
    }

    return canvas;
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  }
}
