import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMapHits } from '../src/map-hits.js';
import { createMapPaper } from '../src/map-paper.js';

/** Minimal SVG stand-in. Its geometry and paint order are explicit in the fixture. */
class Mark {
  /** @param {string} localName @param {Record<string, string>} attrs @param {Mark[]} children */
  constructor(localName, attrs = {}, children = []) {
    this.localName = localName;
    this.attrs = { ...attrs };
    /** @type {Mark[]} */
    this.children = [];
    /** @type {Mark | null} */
    this.parentElement = null;
    this.style = { animation: attrs.style ?? '' };
    this.classList = {
      contains: (/** @type {string} */ name) => (this.attrs.class ?? '').split(' ').includes(name),
      /** @param {string[]} names */
      remove: (...names) => {
        this.attrs.class = (this.attrs.class ?? '').split(' ').filter((c) => !names.includes(c)).join(' ');
      },
    };
    this.append(...children);
    /** @type {Mark[]} */
    this.pointStack = [];
    /** @type {Mark[]} */
    this.intersections = [];
    this.getIntersectionList = vi.fn(() => this.intersections);
    this.ownerDocument = {
      createElementNS: (/** @type {string} */ _ns, /** @type {string} */ tag) => new Mark(tag),
      documentElement: { clientWidth: 1000, clientHeight: 700 },
      defaultView: { getComputedStyle: (/** @type {Mark} */ mark) => ({
        display: mark.attrs.display ?? 'inline',
        fill: mark.attrs.fill ?? 'black',
        opacity: mark.attrs.opacity ?? '0.5',
        pointerEvents: mark.attrs['pointer-events'] ?? 'auto',
        stroke: mark.attrs.stroke ?? 'none',
        visibility: mark.attrs.visibility ?? 'visible',
      }) },
      elementsFromPoint: () => this.pointStack,
    };
    this.status = fakeFade();
    this.animate = vi.fn(() => this.status);
    /** @type {ReturnType<typeof beacon>[]} */
    this.beats = [];
    /** @type {{ inverse: () => { multiply: () => object, dx?: number, dy?: number } } | null} */
    this.screen = { inverse: () => ({ multiply: () => ({}) }) };
    this.isPointInFill = vi.fn(() => true);
    this.isPointInStroke = vi.fn(() => true);
    this.box = { x: 10, y: 20, width: 30, height: 12 };
    this.length = 0;
    this.innerHTML = '';
    this.extraHtml = '';
  }

  get id() { return this.attrs.id ?? ''; }
  get parentNode() { return this.parentElement; }
  /** @returns {Mark | null} */
  get nextElementSibling() { return this.sibling(1); }
  /** @returns {Mark | null} */
  get previousElementSibling() { return this.sibling(-1); }

  /** @param {number} delta @returns {Mark | null} */
  sibling(delta) {
    const row = this.parentNode?.children;
    return row ? row[row.indexOf(this) + delta] ?? null : null;
  }

  /** @param {string} name */
  getAttribute(name) { return this.attrs[name] ?? null; }
  /** @param {string} name */
  hasAttribute(name) { return name in this.attrs; }
  /** @param {string} name @param {string} value */
  setAttribute(name, value) { this.attrs[name] = value; }
  /** @param {string} name */
  removeAttribute(name) { delete this.attrs[name]; }
  getScreenCTM() { return this.screen; }
  getBBox() { return this.box; }
  getBoundingClientRect() { return { left: 30, top: -180, width: 560, height: 400 }; }
  createSVGRect() { return { x: 0, y: 0, width: 0, height: 0 }; }
  getTotalLength() { return this.length; }
  /** @param {number} distance */
  getPointAtLength(distance) { return { x: 5 + distance, y: 6 + distance * (40 - distance) / 80 }; }
  getAnimations() { return this.beats; }

  /** @param {number} index @param {Mark} child */
  insert(index, child) {
    child.remove();
    child.parentElement = this;
    this.children.splice(index, 0, child);
  }
  /** @param {Mark[]} children */
  append(...children) { for (const child of children) this.insert(this.children.length, child); }
  /** @param {Mark} child */
  prepend(child) { this.insert(0, child); }
  /** @param {Mark} child */
  after(child) {
    child.remove();
    this.parentNode?.insert(this.parentNode.children.indexOf(this) + 1, child);
  }
  /** @param {Mark} child */
  before(child) {
    child.remove();
    this.parentNode?.insert(this.parentNode.children.indexOf(this), child);
  }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentElement = null;
  }
  /** @param {Mark[]} children */
  replaceChildren(...children) {
    for (const child of [...this.children]) child.remove();
    this.append(...children);
  }
  /** @returns {Mark} */
  cloneNode() {
    return new Mark(this.localName, this.attrs, this.children.map((child) => child.cloneNode()));
  }
  /** @param {Mark} el @returns {boolean} */
  contains(el) { return this === el || this.children.some((child) => child.contains(el)); }

  /** @param {string} selectors @returns {boolean} */
  matches(selectors) {
    return selectors.split(', ').some((selector) => {
      if (selector === '*') return true;
      if (selector.startsWith('#') && !selector.includes(' ')) return this.id === selector.slice(1);
      if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
      const required = /^\[([^\]]+)\](\.gone)?(?::not\((.+) \*\))?$/.exec(selector);
      if (required) {
        const [, attr, gone, except] = required;
        return this.hasAttribute(attr) && (!gone || this.classList.contains('gone')) && (!except || !this.closest(except));
      }
      if (selector === ':scope > #plate-floor ~ path') return this.localName === 'path' && this.parentNode?.id === 'plate-terrain';
      if (selector === '#plate-names > .lake-name') return this.parentNode?.id === 'plate-names' && this.classList.contains('lake-name');
      return selector === this.localName;
    });
  }
  /** @param {string} selector @returns {Mark | null} */
  closest(selector) { return this.matches(selector) ? this : this.parentNode?.closest(selector) ?? null; }
  /** @param {string} selector @returns {Mark[]} */
  querySelectorAll(selector) { return this.children.flatMap((c) => [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)]); }
  /** @param {string} selector */
  querySelector(selector) {
    if (selector === 'mask' && this.innerHTML.includes('<mask') && !this.children.some((c) => c.localName === 'mask')) {
      const mask = new Mark('mask');
      this.append(mask);
      return mask;
    }
    return this.querySelectorAll(selector)[0] ?? null;
  }
  /** @param {string} _where @param {string} html */
  insertAdjacentHTML(_where, html) { this.extraHtml += html; }
}

function fakeFade() {
  /** @type {() => void} */
  let settle = () => {};
  const finished = new Promise((resolve) => { settle = () => resolve(undefined); });
  return { finished, settle, cancel: vi.fn(() => settle()) };
}

function beacon(animationName = 'emgBeacon', playState = 'running') {
  return {
    animationName, playState,
    pause() { this.playState = 'paused'; },
    play() { this.playState = 'running'; },
  };
}

function fixture() {
  vi.stubGlobal('Element', Mark);
  vi.stubGlobal('SVGElement', Mark);
  vi.stubGlobal('SVGGeometryElement', class {
    /** @param {unknown} mark */
    static [Symbol.hasInstance](mark) {
      return mark instanceof Mark && ['path', 'rect', 'circle', 'line'].includes(mark.localName);
    }
  });
  vi.stubGlobal('DOMPoint', class {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
    /** @param {{ dx?: number, dy?: number }} matrix */
    matrixTransform(matrix) { return { x: this.x + (matrix.dx ?? 2), y: this.y + (matrix.dy ?? -3) }; }
  });

  const chip = new Mark('g', { class: 'veil' });
  const veil = new Mark('g', { id: 'plate-veil' }, [chip]);
  const water = new Mark('g', { opacity: '0.5' }, [new Mark('path', { d: 'M0,30 L90,30', fill: 'none', stroke: 'blue' })]);
  const rise = new Mark('path', { d: 'M0,0 L30,30' });
  const floor = new Mark('g', { id: 'plate-floor' });
  const ridge = new Mark('g', { 'data-ends': 'beta alpha', class: 'pale' }, [
    new Mark('path', { d: 'M5,6 Q20,20 45,6' }),
    new Mark('line', { x1: '20', x2: '26', y1: '13', y2: '19' }),
  ]);
  ridge.children[0].length = 40;
  const trail = new Mark('g', { 'data-ends': 'beta alpha', class: 'pale' }, [
    new Mark('path', { d: 'M5,15 L45,15' }), new Mark('path', { d: 'M6,16 L7,17' }),
  ]);
  const routes = new Mark('g', { mask: 'url(#bridge-casing)' }, [trail]);
  const bridge = new Mark('g', { class: 'bridges', opacity: '0.6' }, [
    new Mark('g', { 'data-ends': 'alpha beta' }, [new Mark('path', { d: 'M9,11 L40,11' })]),
  ]);
  const vanished = new Mark('g', { 'data-ends': 'village alpha', class: 'gone' }, [new Mark('path', { d: 'M0,9 L90,9' })]);
  const village = new Mark('g', { 'data-work': 'village', class: 'gone' }, [new Mark('path')]);
  const standing = new Mark('g', { 'data-work': 'standing' }, [new Mark('path')]);
  const peak = new Mark('g', { 'data-work': 'alpha', class: 'pale', style: 'emgBeacon 2800ms' }, [new Mark('circle')]);
  const alphaName = new Mark('text', { 'data-work': 'alpha', class: 'gone', id: 'named-alpha' });
  const betaName = new Mark('text', { 'data-work': 'beta' });
  const lakeName = new Mark('text', { class: 'lake-name' });
  const labels = new Mark('g', { id: 'plate-names' }, [lakeName, alphaName, betaName]);
  const pin = new Mark('g', { id: 'plate-pin' });
  const terrain = new Mark('g', { id: 'plate-terrain' }, [rise, veil, water, floor, routes, bridge, vanished, standing, village, ridge, peak, labels, pin]);
  const key = new Mark('g', { id: 'plate-furniture' });
  const map = new Mark('svg', {}, [terrain, key]);

  /** @type {Record<string, { x: number, y: number }>} */
  const points = { alpha: { x: 5, y: 6 }, beta: { x: 45, y: 6 }, solo: { x: 85, y: 15 }, village: { x: 30, y: 9 }, standing: { x: 30, y: 40 } };
  /** @type {import('../src/plate.js').PlateMarks} */
  const marks = {
    mountains: [{ id: 'alpha', ...points.alpha, reach: 20 }, { id: 'beta', ...points.beta, reach: 12 }, { id: 'solo', ...points.solo, reach: 10 }],
    towns: ['village', 'standing'],
    ranges: {},
    placed: {},
    names: {
      peaks: [], towns: [],
      opts: { labelRed: 0, labelGlow: 0, hachure: true, peakLabelScale: 1, importanceScale: 1, townLabelScale: 1, townLabelGap: 1 },
    },
  };
  const plate = { marks, width: 100, height: 60, workPosition: (/** @type {string} */ id) => points[id] ?? null };
  /** @type {ReturnType<ReturnType<typeof import('../src/indexer.js').createIndexer>['related']>} */
  const connections = [
    { work: /** @type {import('../src/indexer.js').Work} */ ({ id: 'beta' }), relation: 'validates', type: 'validates' },
    { work: /** @type {import('../src/indexer.js').Work} */ ({ id: 'village' }), relation: 'described by', type: 'documents' },
    { work: /** @type {import('../src/indexer.js').Work} */ ({ id: 'absent' }), relation: 'validates', type: 'validates' },
  ];
  const indexer = { related: (/** @type {string} */ id) => id === 'alpha' ? connections : [] };
  // The stand-in implements the SVG calls used by these controllers.
  const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (map));
  const target = (/** @type {Mark} */ mark) => /** @type {EventTarget} */ (/** @type {unknown} */ (mark));
  return { map, terrain, veil, chip, water, floor, alphaName, labels, svg, plate, indexer, pin, peak, ridge, key, target };
}

afterEach(() => vi.unstubAllGlobals());

describe('map hits', () => {
  it('sets slope, line, and place hit areas in paint order and shares the target result with glass', () => {
    const { map, terrain, veil, water, key, svg, plate, target } = fixture();
    const hits = createMapHits(svg, plate);
    hits.render();
    const [slopes, places, names] = terrain.querySelectorAll('[data-map-hits]');
    expect(veil.nextElementSibling).toBe(slopes);
    expect(slopes.nextElementSibling).toBe(water);
    const slope = slopes.children[0];
    expect(slope.getAttribute('r')).toBe('20');
    expect(hits.atTarget(target(slope))).toEqual({ kind: 'work', id: 'alpha' });
    const [trail, , bridge, crest, tick] = places.querySelectorAll('[data-hit-ends]');
    for (const hit of [trail, bridge, crest, tick]) {
      expect(hit.getAttribute('vector-effect')).toBe('non-scaling-stroke');
      expect(hit.getAttribute('stroke-width')).toBe('12');
      expect(hits.atTarget(target(hit))).toEqual({ kind: 'ends', key: 'alpha beta', ridge: hit === crest || hit === tick });
    }
    expect(tick.getAttribute('x2')).toBe('26');
    expect(names.querySelectorAll('[data-hit-work]').map((el) => el.getAttribute('data-hit-work'))).toEqual(['beta']);
    expect(names.children[0].getAttribute('x')).toBe('10.5');
    expect(places.querySelectorAll('[data-hit-work]').every((el) => el.getAttribute('data-hit-work') !== 'village')).toBe(true);
    expect(hits.atTarget(target(new Mark('g')))).toBeNull();
    expect(hits.atTarget(null)).toBeNull();
    map.pointStack = [new Mark('div'), tick, slope];
    expect(hits.atPoint(50, 80)).toEqual(hits.atTarget(target(tick)));
    map.pointStack = [key, slope];
    expect(hits.atPoint(50, 80)).toBeNull();
    map.pointStack = [];
    expect(hits.atPoint(50, 80)).toBeNull();
    hits.render();
    expect(terrain.querySelectorAll('[data-map-hits]')).toHaveLength(3);
    hits.remove();
    expect(terrain.querySelectorAll('[data-map-hits]')).toHaveLength(0);
  });

  it('raises only the curving ridge middle and preserves name priority over work marks', () => {
    const { map, terrain, svg, plate, target } = fixture();
    const hits = createMapHits(svg, plate);
    hits.render();
    const [, places, names] = terrain.querySelectorAll('[data-map-hits]');
    const [name, middle] = names.children;
    const broad = places.querySelectorAll('[data-hit-ends]').find((el) => el.getAttribute('data-hit-ridge') === 'true');
    const summit = places.children.find((el) => el.localName === 'circle' && el.getAttribute('data-hit-work') === 'alpha');
    const building = places.children.find((el) => el.localName === 'rect' && el.getAttribute('data-hit-work') === 'standing');
    expect(broad).toBeDefined();
    expect(summit).toBeDefined();
    expect(building).toBeDefined();
    expect(middle.getAttribute('stroke-width')).toBe('6');
    expect(middle.getAttribute('stroke-linecap')).toBe('butt');
    expect(middle.getAttribute('vector-effect')).toBe('non-scaling-stroke');
    expect(middle.getAttribute('d')).toBe('M17.00 10.20L21.00 10.80L25.00 11.00L29.00 10.80L33.00 10.20');

    const inPaintOrder = terrain.querySelectorAll('[data-map-hits]').flatMap((layer) => layer.children);
    const atOverlap = (/** @type {(Mark | undefined)[]} */ candidates) => {
      map.pointStack = inPaintOrder.filter((hit) => candidates.includes(hit)).reverse();
      return hits.atPoint(0, 0);
    };
    expect(atOverlap([name, middle, broad])).toEqual({ kind: 'ends', key: 'alpha beta', ridge: true });
    expect(atOverlap([name, broad, building])).toEqual({ kind: 'work', id: 'beta' });
    expect(atOverlap([broad, summit])).toEqual({ kind: 'work', id: 'alpha' });
    expect(atOverlap([broad])).toEqual(hits.atTarget(target(middle)));
  });

  it('queries offscreen points in local CSS pixels and keeps the top active name', () => {
    const { map, terrain, svg, plate } = fixture();
    const hits = createMapHits(svg, plate);
    hits.render();
    const [, places, names] = terrain.querySelectorAll('[data-map-hits]');
    const town = places.querySelectorAll('[data-hit-work]').find((mark) => mark.getAttribute('data-hit-work') === 'standing');
    if (!town) throw new Error('Missing fixture town hit');
    const paperName = new Mark('text', { 'data-map-paper-name': 'alpha', 'pointer-events': 'all' });
    const leaving = new Mark('g', { 'data-leaving': '' }, [
      new Mark('text', { 'data-map-paper-name': 'beta', 'pointer-events': 'all' }),
    ]);
    const hidden = new Mark('g', { class: 'gone' }, [
      new Mark('text', { 'data-map-paper-name': 'village' }),
    ]);
    const decoration = new Mark('text');
    terrain.append(paperName, leaving, hidden, decoration);
    map.intersections = [town, names.children[0], paperName, leaving.children[0], hidden.children[0], decoration];
    expect(hits.atPoint(74, -3)).toEqual({ kind: 'work', id: 'alpha' });
    expect(map.getIntersectionList).toHaveBeenCalledExactlyOnceWith({
      x: 43.99, y: 176.99, width: 0.02, height: 0.02,
    }, null);

    map.pointStack = [town];
    expect(hits.atPoint(74, 3)).toEqual({ kind: 'work', id: 'standing' });
    expect(map.getIntersectionList).toHaveBeenCalledTimes(1);
  });

  it('uses offscreen paint order for line hits, water, and furniture', () => {
    const { map, terrain, water, key, svg, plate } = fixture();
    const hits = createMapHits(svg, plate);
    hits.render();
    const [slopes, places] = terrain.querySelectorAll('[data-map-hits]');
    const ridge = places.children.find((part) => part.getAttribute('data-hit-ridge') === 'true');
    if (!ridge) throw new Error('Missing fixture ridge hit');
    const slope = slopes.children[0];
    const keyText = new Mark('text');
    const elevation = new Mark('text', { 'pointer-events': 'none' });
    key.append(keyText);
    terrain.append(elevation);
    map.intersections = [slope, water.children[0], ridge, elevation];
    expect(hits.atPoint(74, -3)).toEqual({ kind: 'ends', key: 'alpha beta', ridge: true });
    map.intersections = [slope, water.children[0], elevation];
    expect(hits.atPoint(74, -3)).toBeNull();
    map.intersections = [slope, ridge, keyText];
    expect(hits.atPoint(74, -3)).toBeNull();
  });

  it('ignores SVG resources returned by offscreen intersection testing above a slope', () => {
    const { map, terrain, water, svg, plate } = fixture();
    const hits = createMapHits(svg, plate);
    hits.render();
    const slope = terrain.querySelectorAll('[data-map-hits]')[0].children[0];
    const casing = new Mark('rect');
    const paper = new Mark('rect');
    terrain.append(new Mark('defs', {}, [new Mark('mask', {}, [casing])]),
      new Mark('mask', {}, [paper]));
    map.intersections = [slope, casing, paper];
    expect(hits.atPoint(74, -3)).toEqual({ kind: 'work', id: 'alpha' });
    expect(casing.isPointInFill).not.toHaveBeenCalled();
    expect(paper.isPointInFill).not.toHaveBeenCalled();

    // A slope accepts its outline too, even though it has no visible stroke.
    slope.isPointInFill.mockReturnValue(false);
    expect(hits.atPoint(74, -3)).toEqual({ kind: 'work', id: 'alpha' });
    expect(slope.isPointInStroke).toHaveBeenCalled();
    slope.isPointInStroke.mockReturnValue(false);
    expect(hits.atPoint(74, -3)).toBeNull();
    slope.isPointInFill.mockReturnValue(true);
    map.intersections = [slope, water.children[0], casing, paper];
    expect(hits.atPoint(74, -3)).toBeNull();
  });

  it('rejects offscreen water whose bounds overlap the point outside its painted geometry', () => {
    const { map, terrain, water, svg, plate } = fixture();
    const hits = createMapHits(svg, plate);
    hits.render();
    const [, places] = terrain.querySelectorAll('[data-map-hits]');
    const work = places.children.find((part) => part.localName === 'circle' && part.getAttribute('data-hit-work') === 'alpha');
    if (!work) throw new Error('Missing fixture work hit');
    const stroke = water.children[0];
    const fill = new Mark('path', { fill: 'blue', stroke: 'none' });
    water.append(fill);
    stroke.screen = { inverse: () => ({ multiply: () => ({}), dx: -32, dy: 180 }) };
    stroke.isPointInStroke.mockReturnValue(false);
    fill.isPointInFill.mockReturnValue(false);
    map.intersections = [work, stroke, fill];

    expect(hits.atPoint(74, -3)).toEqual({ kind: 'work', id: 'alpha' });
    expect(stroke.isPointInStroke).toHaveBeenCalledExactlyOnceWith({ x: 42, y: 177 });
    expect(stroke.isPointInFill).not.toHaveBeenCalled();
    expect(fill.isPointInFill).toHaveBeenCalledExactlyOnceWith({ x: 76, y: -6 });
    expect(fill.isPointInStroke).not.toHaveBeenCalled();

    fill.isPointInFill.mockReturnValue(true);
    expect(hits.atPoint(74, -3)).toBeNull();
  });

  it('distinguishes empty offscreen ground from unavailable hit testing', () => {
    const { map, svg, plate } = fixture();
    const hits = createMapHits(svg, plate);
    expect(hits.atPoint(74, -3)).toBeUndefined();
    hits.render();
    expect(hits.atPoint(74, -3)).toBeNull();
    map.getIntersectionList.mockImplementation(() => { throw new Error('Unavailable'); });
    expect(hits.atPoint(74, -3)).toBeUndefined();
  });

  it('skips an incomplete route and marks with no measured bounds', () => {
    const { terrain, labels, svg, plate } = fixture();
    const noScreen = new Mark('text', { 'data-work': 'beta' });
    const zero = new Mark('text', { 'data-work': 'solo' });
    noScreen.screen = null;
    zero.box.width = 0;
    labels.append(noScreen, zero);
    terrain.append(new Mark('g', { 'data-ends': 'alpha' }));
    terrain.append(new Mark('g', { 'data-ends': 'standing village' }, [new Mark('path', { d: 'M0,5 L90,5' })]));
    const hits = createMapHits(svg, plate);
    hits.render();
    expect(terrain.querySelectorAll('[data-hit-ends]')).toHaveLength(6);
    expect(labels.nextElementSibling?.querySelectorAll('[data-hit-work]').map((el) => el.getAttribute('data-hit-work'))).toEqual(['beta']);
  });

  it('leaves an undrawn plate empty', () => {
    const { map, svg, plate, indexer } = fixture();
    const missing = { ...plate, marks: null };
    const hits = createMapHits(svg, missing);
    hits.render();
    const paper = createMapPaper(svg, missing, indexer);
    paper.render({ kind: 'work', id: 'alpha' });
    paper.remove();
    expect(map.querySelector('[data-map-hits], [data-map-paper]')).toBeNull();
  });
});

describe('connected paper', () => {
  it('preserves water, restores pale ink and slopes, and leaves chip-removed towns out', () => {
    const { terrain, veil, alphaName, pin, peak, svg, plate, indexer } = fixture();
    const paper = createMapPaper(svg, plate, indexer);
    paper.render({ kind: 'work', id: 'alpha' }, { ease: false });
    const [slopes, ink] = terrain.querySelectorAll('[data-map-paper]');
    expect(veil.nextElementSibling).toBe(slopes);
    expect(ink.nextElementSibling).toBe(pin);
    expect(slopes.innerHTML).toContain('cx="5" cy="6" r="25"');
    expect(slopes.innerHTML).toContain('cx="45" cy="6" r="15"');
    expect(ink.innerHTML).toContain('cx="5.0" cy="6.0" r="25.0"');
    expect(ink.innerHTML).not.toContain('cx="30');
    const mask = ink.querySelector('mask');
    expect(mask?.extraHtml).toMatch(/<use href="#map-paper-\d+-water"\/>/);
    const support = terrain.querySelector('[data-map-paper-support]');
    expect(support?.children[0].children[0].children[0].getAttribute('stroke')).toBe('#000');
    expect(support?.children[0].children.some((m) => m.classList.contains('lake-name'))).toBe(true);
    expect(ink.children.some((m) => m.getAttribute('mask') === 'url(#bridge-casing)')).toBe(true);
    expect(ink.children.some((m) => m.getAttribute('opacity') === '0.6')).toBe(true);
    expect(ink.querySelectorAll('[data-map-paper-name]').map((m) => m.getAttribute('data-map-paper-name'))).toEqual(['alpha', 'beta']);
    expect(ink.querySelector('#named-alpha')).toBeNull();
    expect(alphaName.getAttribute('class')).toBe('gone');
    expect(peak.getAttribute('class')).toBe('pale');
    expect(peak.style.animation).toBe('emgBeacon 2800ms');
    paper.render({ kind: 'work', id: 'village' }, { ease: false });
    expect(terrain.querySelector('[data-map-paper]')).toBeNull();
    paper.remove();
    expect(terrain.querySelector('[data-map-paper-support]')).toBeNull();
  });

  it('copies a chip-placed name once at the position the chip chose', () => {
    const { labels, terrain, svg, plate, indexer } = fixture();
    labels.querySelectorAll('[data-work]').find((label) => label.getAttribute('data-work') === 'beta')?.remove();
    const chipName = new Mark('text', { 'data-work': 'beta', x: '41', y: '37' });
    labels.append(new Mark('g', { class: 'new-names' }, [chipName]));
    plate.marks.names.peaks.push({ id: 'beta', name: 'Beta', native: null, x: 45, y: 6, importance: 4 });

    const paper = createMapPaper(svg, plate, indexer);
    paper.render({ kind: 'work', id: 'alpha' }, { ease: false });
    const [, ink] = terrain.querySelectorAll('[data-map-paper]');
    const copies = ink.querySelectorAll('[data-map-paper-name]').filter((label) => label.getAttribute('data-map-paper-name') === 'beta');
    expect(copies).toHaveLength(1);
    expect(copies[0].attrs).toMatchObject({ x: '41', y: '37' });
    expect(ink.children.some((child) => child.innerHTML.includes('data-work="beta"'))).toBe(false);
  });

  it('rings the centre of a lone work on hover without laying paper over anything', () => {
    const { chip, terrain, veil, pin, svg, plate, indexer } = fixture();
    const paper = createMapPaper(svg, plate, indexer);
    paper.render({ kind: 'work', id: 'solo' }, { ease: false });
    const layers = terrain.querySelectorAll('[data-map-paper]');
    expect(layers).toHaveLength(1);
    const [ink] = layers;
    const ring = ink.querySelectorAll('circle').find((circle) => circle.getAttribute('stroke') === '#2B2B2B');
    expect(ring?.attrs).toMatchObject({ cx: '85', cy: '15', fill: 'none' });
    expect(ink.innerHTML).toBe('');
    expect(ink.nextElementSibling).toBe(pin);
    expect(chip.parentNode).toBe(veil);
  });

  it.each([
    ['solo', 'cx="85.0" cy="15.0" r="12.5"'],
    ['standing', 'cx="30.0" cy="40.0" r="18.0"'],
  ])('leaves just one opening when selecting the isolated work %s', (id, opening) => {
    const { chip, terrain, svg, plate, indexer } = fixture();
    chip.remove();
    const paper = createMapPaper(svg, plate, indexer);
    paper.render({ kind: 'work', id }, { ease: false });
    expect(paper.ringOnly).toBe(true);
    paper.render({ kind: 'work', id }, { ease: false, held: true });
    expect(paper.ringOnly).toBe(false);
    const ink = terrain.querySelector('[data-map-paper]');
    expect(ink?.innerHTML).toContain(opening);
    expect(ink?.innerHTML.match(/<circle /g)).toHaveLength(1);
    expect(ink?.querySelectorAll('line')).toHaveLength(0);
    expect(ink?.querySelectorAll('path')).toHaveLength(id === 'standing' ? 1 : 0);
  });

  it('lights just the chosen line kind', () => {
    const { chip, terrain, svg, plate, indexer } = fixture();
    chip.remove();
    const paper = createMapPaper(svg, plate, indexer);
    paper.render({ kind: 'ends', ridge: true, key: 'alpha beta' }, { ease: false });
    const ink = terrain.querySelector('[data-map-paper]');
    expect(ink?.querySelectorAll('line')).toHaveLength(1);
    expect(ink?.querySelectorAll('path')).toHaveLength(1);
    paper.render({ kind: 'ends', ridge: false, key: 'alpha beta' }, { ease: false });
    expect(terrain.querySelector('[data-map-paper]')?.querySelectorAll('path')).toHaveLength(3);
    paper.fade({ ease: false });
    expect(terrain.querySelector('[data-map-paper]')).toBeNull();
  });

  it('opens around a town seat without a mountain, even without a pin', () => {
    const { terrain, pin, svg, plate } = fixture();
    pin.remove();
    const town = /** @type {import('../src/indexer.js').Work} */ ({ id: 'standing' });
    const paper = createMapPaper(svg, plate, { related: () => [{ work: town, relation: 'companion', type: 'companion_to' }] });
    paper.render({ kind: 'work', id: 'alpha' }, { ease: false });
    const ink = terrain.children.at(-1);
    expect(ink?.getAttribute('data-map-paper')).toBe('ink');
    expect(ink?.innerHTML).toContain('cx="30.0" cy="40.0" r="18.0"');
  });

  it('holds beacons through CSS over both fades and releases on completion or interruption', async () => {
    const { chip, terrain, svg, plate, indexer } = fixture();
    chip.remove();
    const moving = beacon();
    const alreadyPaused = beacon('emgBeacon', 'paused');
    const other = beacon('another animation');
    terrain.beats = [moving, alreadyPaused, other];
    const paper = createMapPaper(svg, plate, indexer);
    paper.render({ kind: 'work', id: 'alpha' });
    const first = terrain.querySelector('[data-map-paper]');
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(true);
    expect(moving.playState).toBe('running'); // the stand-in does not apply CSS
    expect(other.playState).toBe('running');

    paper.render({ kind: 'ends', ridge: true, key: 'alpha beta' });
    const [leaving, arriving] = terrain.querySelectorAll('[data-map-paper]');
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(true);
    expect(leaving).toBe(first);
    expect(leaving.querySelector('[data-map-paper-name]')?.getAttribute('pointer-events')).toBe('none');
    expect(leaving.animate).toHaveBeenLastCalledWith([{ opacity: '0.5' }, { opacity: 0 }], expect.anything());
    leaving.status.settle();
    arriving.status.settle();
    await vi.waitFor(() => expect(terrain.querySelectorAll('[data-map-paper]')).toHaveLength(1));
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(false);
    expect(moving.playState).toBe('running');
    expect(alreadyPaused.playState).toBe('paused');

    paper.fade();
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(true);
    paper.finish();
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(false);
    expect(terrain.querySelectorAll('[data-map-paper]')).toHaveLength(0);
    paper.render({ kind: 'work', id: 'solo' });
    paper.remove();
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(false);
    expect(terrain.querySelectorAll('[data-map-paper]')).toHaveLength(0);

    paper.render({ kind: 'work', id: 'solo' });
    paper.fade({ ease: false });
    expect(terrain.hasAttribute('data-hold-beacons')).toBe(false);
  });
});
