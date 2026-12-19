import { afterEach, describe, expect, it, vi } from 'vitest';
import { glassPicture } from '../src/glass-picture.js';

const PNG = 'data:image/png;base64,glyphs';
const SEAL = 'data:image/png;base64,seal';
const style = {
  opacity: '1', fontStyle: 'normal', fontWeight: '400', fontSize: '12px',
  fontFamily: 'Spectral, serif', fill: 'rgb(30, 28, 22)', fillOpacity: '0.8',
  stroke: 'none', strokeOpacity: '1', strokeWidth: '1px',
};

class Mark {
  /** @param {string} name @param {Record<string, string>} attrs @param {Mark[]} children */
  constructor(name, attrs = {}, children = []) {
    this.name = name;
    this.attrs = { ...attrs };
    this.children = children;
    /** @type {Mark | null} */
    this.parentElement = null;
    for (const child of children) child.parentElement = this;
    this.paint = { ...style };
    this.classList = { contains: (/** @type {string} */ name) => this.hasClass(name) };
    this.style = { removeProperty: vi.fn(() => { delete this.attrs.style; }) };
    /** @type {{ textContent: string, parentElement: Mark }[]} */
    this.runs = [];
    this.count = 0;
    this.baseURI = 'https://plate.example/garden/';
    this.viewBox = { baseVal: { x: 4, y: 2, width: 1000, height: 620 } };
    this.ownerDocument = {
      createElementNS: (/** @type {string} */ _ns, /** @type {string} */ name) => new Mark(name),
      createElement: () => makeCanvas(),
      createTreeWalker: () => {
        const runs = this.runs[Symbol.iterator]();
        return { nextNode: () => runs.next().value ?? null };
      },
    };
  }

  /** @param {string} name */
  hasClass(name) { return (this.attrs.class ?? '').split(' ').includes(name); }
  /** @param {string} name */
  hasAttribute(name) { return name in this.attrs; }
  /** @param {string} name */
  getAttribute(name) { return this.attrs[name] ?? null; }
  /** @param {string} name @param {string} value */
  setAttribute(name, value) { this.attrs[name] = value; }
  /** @param {string} name */
  removeAttribute(name) { delete this.attrs[name]; }
  /** @param {string} _ns @param {string} name */
  getAttributeNS(_ns, name) { return this.getAttribute(`xlink:${name}`); }
  /** @param {string} _ns @param {string} name */
  removeAttributeNS(_ns, name) { this.removeAttribute(`xlink:${name}`); }

  get textContent() { return this.runs.map((run) => run.textContent).join(''); }
  getNumberOfChars() { return this.count; }
  getBBox() { return { x: 10, y: 20, width: 30, height: 15 }; }
  /** @param {number} i */
  getStartPositionOfChar(i) { return { x: 14 + 5 * i, y: 24 }; }
  /** @param {number} i */
  getRotationOfChar(i) { return 10 * i; }

  /** @param {string} each @returns {boolean} */
  matches(each) {
    if (each === '[style*="animation"]') return !!this.attrs.style?.includes('animation');
    if (each === 'filter[id="lblglow"]') return this.name === 'filter' && this.attrs.id === 'lblglow';
    if (each === 'text.lake-name:not(defs *)') return this.name === 'text' && this.hasClass('lake-name') && !this.closest('defs');
    if (each.startsWith('.')) return this.hasClass(each.slice(1));
    const attributes = [...each.matchAll(/\[([\w-]+)\]/g)];
    if (attributes.length > 0) return attributes.every(([, name]) => this.hasAttribute(name));
    return this.name === each;
  }
  /** @param {string} selector @returns {Mark | null} */
  closest(selector) {
    return selector.split(', ').some((each) => this.matches(each)) ? this : this.parentElement?.closest(selector) ?? null;
  }
  /** @param {string} selector @returns {Mark[]} */
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [...(selector.split(', ').some((each) => child.matches(each)) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  /** @param {string} selector */
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  /** @returns {Mark} */
  cloneNode() { return new Mark(this.name, this.attrs, this.children.map((child) => child.cloneNode())); }
  /** @param {Mark} mark */
  prepend(mark) {
    this.children.unshift(mark);
    mark.parentElement = this;
  }
  /** @param {Mark} mark */
  replaceWith(mark) {
    if (this.parentElement) {
      const siblings = this.parentElement.children;
      siblings[siblings.indexOf(this)] = mark;
      mark.parentElement = this.parentElement;
    }
    this.parentElement = null;
  }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((mark) => mark !== this);
    this.parentElement = null;
  }
}

function makeCanvas() {
  /** @type {{ phase: string, char: string, font: string, color: string, alpha: number }[]} */
  const glyphs = [];
  const context = {
    font: '', lineJoin: '', strokeStyle: '', fillStyle: '', globalAlpha: 1,
    save: vi.fn(), restore: vi.fn(), scale: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    drawImage: vi.fn(),
    measureText: vi.fn((/** @type {string} */ char) => ({ width: char === 'W' ? 25 : 5 })),
    strokeText(/** @type {string} */ char) {
      glyphs.push({ phase: 'stroke', char, font: this.font, color: this.strokeStyle, alpha: this.globalAlpha });
    },
    fillText(/** @type {string} */ char) {
      glyphs.push({ phase: 'fill', char, font: this.font, color: this.fillStyle, alpha: this.globalAlpha });
    },
  };
  const canvas = {
    width: 300, height: 150, toDataURL: () => PNG, context, glyphs,
    getContext: vi.fn(() => /** @type {typeof context | null} */ (context)),
  };
  return canvas;
}

/** @param {string} contents @param {Record<string, string>} attrs */
function text(contents, attrs = {}) {
  const mark = new Mark('text', attrs);
  mark.runs.push({ textContent: contents, parentElement: mark });
  mark.count = contents.length;
  return mark;
}

function fixture() {
  const latin = text('  Ar ', { filter: 'url(#lblglow)', transform: 'translate(10,20)' });
  const native = new Mark('tspan');
  native.paint = { ...style, fontFamily: '"Noto Serif JP", serif', fontWeight: '500', fillOpacity: '0.5' };
  latin.runs.push({ textContent: '  行  ', parentElement: native });
  latin.count = 4;

  const lake = text('L', { class: 'lake-name' });
  lake.paint.stroke = '#ddebf2';
  const maskName = text('L', { class: 'lake-name' });
  maskName.count = 0; // A text in defs has no layout of its own.
  maskName.paint.fill = '#000';
  const mask = new Mark('defs', { 'data-map-paper-support': '' }, [maskName]);
  const filter = new Mark('filter', { id: 'lblglow' }, [
    new Mark('feMorphology', { radius: '2' }), new Mark('feFlood', { 'flood-color': '#fffdf7' }),
  ]);
  const town = new Mark('g', { class: 'gone', id: 'town' }, [text('Town')]);
  town.paint.opacity = '0';
  const peak = new Mark('g', { class: 'pale', id: 'peak' }, [latin]);
  peak.paint.opacity = '0.38';
  const veil = new Mark('g', { class: 'veil', id: 'current-veil' });
  veil.paint.opacity = '0.65';
  const active = new Mark('g', { 'data-map-paper': 'ink', id: 'active' }, [veil]);
  const leaving = new Mark('g', { 'data-map-paper': 'ink', 'data-leaving': '', id: 'leaving' }, [text('old')]);
  const pin = new Mark('g', { id: 'plate-pin' });
  const seal = new Mark('image', { 'xlink:href': 'seal.png', id: 'seal' });
  const animation = new Mark('g', { style: 'animation:emgBeacon 200ms;', id: 'beacon' });
  const hits = new Mark('g', { 'data-map-hits': 'slopes' }, [new Mark('circle')]);
  const map = new Mark('svg', { id: 'map', style: 'opacity:0.2' }, [filter, peak, town, lake, mask, active, leaving, pin, seal, animation, hits]);
  const canvas = makeCanvas();
  map.ownerDocument.createElement = vi.fn(() => canvas);

  const serialize = vi.fn((/** @type {Mark} */ map) => '<' + map.name + '/>');
  const svgLoads = vi.fn(() => true);
  const reads = vi.fn(() => true);
  const fetched = vi.fn(async () => new Response(new Blob(['seal']), { status: 200 }));
  vi.stubGlobal('NodeFilter', { SHOW_TEXT: 4 });
  vi.stubGlobal('getComputedStyle', (/** @type {Mark} */ mark) => mark.paint);
  vi.stubGlobal('XMLSerializer', class { serializeToString = serialize; });
  const autoLoad = vi.fn(() => true);
  /** @type {TestImage[]} */
  const images = [];
  class TestImage {
    /** @type {(() => void) | null} */
    onload = null;
    /** @type {(() => void) | null} */
    onerror = null;
    source = '';
    removeAttribute = vi.fn((/** @type {string} */ name) => {
      if (name === 'src') this.source = '';
    });
    constructor() { images.push(this); }
    /** @param {string} url */
    set src(url) {
      this.source = url;
      if (autoLoad()) queueMicrotask(() => svgLoads() ? this.onload?.() : this.onerror?.());
    }
  }
  vi.stubGlobal('Image', TestImage);
  vi.stubGlobal('FileReader', class {
    onload = () => {};
    onerror = () => {};
    result = SEAL;
    readAsDataURL() { queueMicrotask(() => reads() ? this.onload() : this.onerror()); }
  });
  vi.stubGlobal('fetch', fetched);
  let next = 0;
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:glass/${++next}`);
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (map));
  return { map, svg, serialize, svgLoads, fetched, reads, create, revoke, canvas, seal, autoLoad, images };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('glass picture', () => {
  it('freezes one plate with current chip ink, the connected paper and pin, and loaded glyphs', async () => {
    const { map, svg, canvas, seal, serialize, fetched, create, revoke, images } = fixture();
    const capture = glassPicture(svg);
    map.children.find((mark) => mark.attrs.id === 'active')?.remove();
    await expect(capture).resolves.toBe(canvas);

    const copy = serialize.mock.calls[0][0];
    expect(copy.attrs).toMatchObject({ width: '2400', height: '1488' });
    expect(copy.attrs).not.toHaveProperty('id');
    expect(copy.children[0].attrs).toMatchObject({ x: '4', y: '2', width: '1000', height: '620', fill: '#FDFCF9' });
    const mark = (/** @type {string} */ id) => copy.children.find((el) => el.attrs.id === id);
    expect(mark('peak')?.attrs.opacity).toBe('0.38');
    expect(mark('town')?.attrs.opacity).toBe('0');
    expect(mark('active')?.children[0].attrs.opacity).toBe('0.65');
    expect(mark('leaving')).toBeUndefined();
    expect(mark('plate-pin')).toBeDefined();
    expect(mark('beacon')?.attrs.style).toBeUndefined();
    expect(copy.querySelector('[data-map-hits]')).toBeNull();
    expect(copy.querySelector('text')).toBeNull();

    expect(mark('peak')?.children[0].attrs).toMatchObject({ href: PNG, transform: 'translate(10,20)' });
    expect(copy.querySelector('[data-map-paper-support]')?.children[0].attrs.href).toBe(PNG);
    expect(canvas.glyphs.slice(0, 6).map((g) => [g.phase, g.char, g.color])).toEqual([
      ['stroke', 'A', '#fffdf7'], ['stroke', 'r', '#fffdf7'], ['stroke', '行', '#fffdf7'],
      ['fill', 'A', style.fill], ['fill', 'r', style.fill], ['fill', '行', style.fill],
    ]);
    expect(canvas.glyphs[5]).toMatchObject({ font: 'normal 500 12px "Noto Serif JP", serif', alpha: 0.5 });
    expect(canvas.glyphs).toContainEqual(expect.objectContaining({ phase: 'fill', char: 'L', color: '#000' }));
    expect(canvas.context.rotate).toHaveBeenCalledWith(Math.PI / 6);
    expect(mark('seal')?.attrs).toEqual({ href: SEAL, id: 'seal' });
    expect(seal.attrs['xlink:href']).toBe('seal.png');
    expect(fetched).toHaveBeenCalledOnce();
    expect(fetched).toHaveBeenCalledWith(new URL('https://plate.example/garden/seal.png'), { mode: 'same-origin' });
    expect(create.mock.calls.map(([blob]) => /** @type {Blob} */ (blob).type)).toEqual(['image/svg+xml;charset=utf-8']);
    expect(revoke.mock.calls).toEqual([['blob:glass/1']]);
    expect(images[0].source).toBe('');
    expect(images[0].onload).toBeNull();
    expect(images[0].onerror).toBeNull();
    expect(canvas.context.drawImage).toHaveBeenCalledOnce();
    expect([canvas.width, canvas.height]).toEqual([2400, 1488]);
  });

  it('uses the same active seal asset for later captures', async () => {
    const { map, svg, fetched } = fixture();
    map.baseURI = 'https://plate.example/another-garden/';
    await glassPicture(svg);
    const again = fixture();
    again.map.baseURI = map.baseURI;
    await glassPicture(again.svg);
    expect(fetched).toHaveBeenCalledOnce();
    expect(again.fetched).not.toHaveBeenCalled();
  });

  it('revokes the temporary SVG and clears the canvas when decoding or drawing fails', async () => {
    const failedSvg = fixture();
    failedSvg.svgLoads.mockReturnValueOnce(false);
    await expect(glassPicture(failedSvg.svg)).rejects.toThrow('SVG could not be loaded');
    expect(failedSvg.revoke.mock.calls).toEqual([['blob:glass/1']]);
    expect([failedSvg.canvas.width, failedSvg.canvas.height]).toEqual([0, 0]);

    const failedDraw = fixture();
    failedDraw.canvas.context.drawImage.mockImplementationOnce(() => { throw new Error('Draw failed'); });
    await expect(glassPicture(failedDraw.svg)).rejects.toThrow('Draw failed');
    expect(failedDraw.revoke.mock.calls.at(-1)).toEqual(['blob:glass/1']);
    expect([failedDraw.canvas.width, failedDraw.canvas.height]).toEqual([0, 0]);
  });

  it('retries a local seal after fetch and file-reader errors', async () => {
    const { map, svg, fetched, reads, create, canvas } = fixture();
    map.baseURI = 'https://plate.example/retry/';
    fetched.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(glassPicture(svg)).rejects.toThrow('503');
    reads.mockReturnValueOnce(false);
    await expect(glassPicture(svg)).rejects.toThrow('Could not read the glass image');
    expect(create).not.toHaveBeenCalled();
    await expect(glassPicture(svg)).resolves.toBe(canvas);
    expect(fetched).toHaveBeenCalledTimes(3);
  });

  it('drops empty, invisible and unlaid labels', async () => {
    const { map, svg, canvas, serialize } = fixture();
    const unlaid = text('No room');
    unlaid.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
    const hidden = text('Hidden');
    hidden.paint.opacity = '0';
    for (const label of [text(''), unlaid, hidden]) map.prepend(label);
    await expect(glassPicture(svg)).resolves.toBe(canvas);
    expect(serialize.mock.calls[0][0].querySelector('text')).toBeNull();
    expect(canvas.glyphs.filter((glyph) => glyph.phase === 'fill').map((glyph) => glyph.char)).toEqual(['A', 'r', '行', 'L', 'L']);
  });

  it.each([
    ['CONSTRUCTIVE INTERFERENCE', 11, 'CTIVEINTER'],
    ['WABCDE', 2, 'AB'],
  ])('matches the visible part of the centred arc %s when Safari counts only visible characters', async (name, count, expected) => {
    const { map, svg, canvas } = fixture();
    const label = text(name);
    label.count = count;
    const arc = new Mark('textPath', { startOffset: '50%', 'text-anchor': 'middle' });
    label.children.push(arc);
    label.runs[0].parentElement = arc;
    label.getStartPositionOfChar = (i) => {
      if (i >= count) throw new Error('No position on this arc');
      return { x: 10 + i * 5, y: 24 };
    };
    map.prepend(label);
    await expect(glassPicture(svg)).resolves.toBe(canvas);
    expect(canvas.glyphs.slice(0, expected.length).map(g => g.char).join('')).toBe(expected);
  });

  it('cleans up after bad glyph metrics or an unavailable canvas context', async () => {
    const { map, svg, create, canvas } = fixture();
    const label = text('Unmatched');
    label.count = 2;
    map.prepend(label);
    await expect(glassPicture(svg)).rejects.toThrow('Could not match the glass glyphs');
    label.remove();
    canvas.getContext.mockReturnValueOnce(null);
    await expect(glassPicture(svg)).rejects.toThrow('A 2D canvas is required');
    expect(create).not.toHaveBeenCalled();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it('rejects an empty viewBox or an external image without drawing a picture', async () => {
    const { map, svg, seal, fetched, create } = fixture();
    map.viewBox.baseVal.width = 0;
    await expect(glassPicture(svg)).rejects.toThrow('nonempty map viewBox');
    map.viewBox.baseVal.width = 1000;
    seal.attrs.href = 'https://elsewhere.example/seal.png';
    await expect(glassPicture(svg)).rejects.toThrow('embed images from the site');
    expect(fetched).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe('canceling a glass picture', () => {
  it('leaves the live map and browser resources alone when already aborted', async () => {
    const { map, svg, fetched, create } = fixture();
    const clone = vi.spyOn(map, 'cloneNode');
    const controller = new AbortController();
    const reason = new Error('Garden changed');
    controller.abort(reason);

    await expect(glassPicture(svg, controller.signal)).rejects.toBe(reason);
    expect(clone).not.toHaveBeenCalled();
    expect(map.ownerDocument.createElement).not.toHaveBeenCalled();
    expect(fetched).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('checks after seal loading and keeps the shared asset for the next capture', async () => {
    const { map, svg, fetched, images, canvas } = fixture();
    map.baseURI = 'https://plate.example/cancel-seal/';
    /** @type {(response: Response) => void} */
    let finishFetch = () => {};
    fetched.mockReturnValueOnce(new Promise((resolve) => { finishFetch = resolve; }));
    const controller = new AbortController();

    const stale = glassPicture(svg, controller.signal);
    expect(fetched).toHaveBeenCalledOnce();
    controller.abort();
    finishFetch(new Response(new Blob(['seal'])));
    await expect(stale).rejects.toMatchObject({ name: 'AbortError' });
    expect(images).toHaveLength(0);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);

    await expect(glassPicture(svg)).resolves.toBe(canvas);
    expect(fetched).toHaveBeenCalledOnce();
  });

  it('releases a pending SVG image and its object URL as soon as capture aborts', async () => {
    const { svg, canvas, images, autoLoad, revoke } = fixture();
    autoLoad.mockReturnValue(false);
    const controller = new AbortController();
    const stale = glassPicture(svg, controller.signal);
    await vi.waitFor(() => expect(images[0]?.source).toBe('blob:glass/1'));

    controller.abort();
    await expect(stale).rejects.toMatchObject({ name: 'AbortError' });
    expect(images[0].removeAttribute).toHaveBeenCalledWith('src');
    expect(images[0].onload).toBeNull();
    expect(images[0].onerror).toBeNull();
    expect(revoke.mock.calls).toEqual([['blob:glass/1']]);
    expect(canvas.context.drawImage).not.toHaveBeenCalled();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);

    autoLoad.mockReturnValue(true);
    await expect(glassPicture(svg)).resolves.toBe(canvas);
    expect(canvas.context.drawImage).toHaveBeenCalledOnce();
  });

  it('skips drawing when the SVG loads just before an abort', async () => {
    const { svg, canvas, images, autoLoad, revoke } = fixture();
    autoLoad.mockReturnValue(false);
    const controller = new AbortController();
    const stale = glassPicture(svg, controller.signal);
    await vi.waitFor(() => expect(images[0]?.source).toBe('blob:glass/1'));

    images[0].onload?.();
    controller.abort();
    await expect(stale).rejects.toMatchObject({ name: 'AbortError' });
    expect(images[0].source).toBe('');
    expect(revoke.mock.calls).toEqual([['blob:glass/1']]);
    expect(canvas.context.drawImage).not.toHaveBeenCalled();
  });
});
