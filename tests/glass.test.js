import { describe, expect, it, vi } from 'vitest';
import { createGlass } from '../src/glass.js';

/** @typedef {{ createElement: (tag: string) => ElementStub, defaultView: ReturnType<typeof clock> }} DocumentStub */

class ElementStub extends EventTarget {
  /** @type {ElementStub[]} */
  children = [];
  /** @type {ElementStub | undefined} */
  parent;
  /** @type {Record<string, string>} */
  style = {};
  attributes = new Map();
  context = { globalCompositeOperation: '', drawImage: vi.fn() };
  scrollTo = vi.fn();
  focus = vi.fn();
  setPointerCapture = vi.fn();
  clientLeft = 1;
  clientTop = 1;
  clientWidth = 800;
  clientHeight = 600;
  width = 0;
  height = 0;
  scale = 1;
  value = '';
  max = '';
  hidden = false;
  inert = false;
  disabled = false;
  className = '';

  /** @param {string} tag @param {DocumentStub} ownerDocument */
  constructor(tag, ownerDocument) {
    super();
    this.tag = tag;
    this.ownerDocument = ownerDocument;
  }

  get offsetWidth() { return this.clientWidth + 2 * this.clientLeft; }
  get offsetHeight() { return this.clientHeight + 2 * this.clientTop; }
  getBoundingClientRect = vi.fn(() => ({
    left: 100, top: 50,
    width: this.offsetWidth * this.scale,
    height: this.offsetHeight * this.scale,
  }));
  getContext() { return this.context; }
  stepUp() { this.value = String(Math.min(4, Number(this.value) + 0.25)); }
  stepDown() { this.value = String(Math.max(1.25, Number(this.value) - 0.25)); }

  /** @param {string} name @param {string} value */
  setAttribute(name, value) { this.attributes.set(name, value); }
  /** @param {string} selector */
  querySelector(selector) { return this.children.find(({ className }) => `.${className}` === selector) ?? null; }
  /** @param {ElementStub} node */
  append(node) { this.insertBefore(node, null); }
  /** @param {ElementStub} node */
  before(node) { this.parent?.insertBefore(node, this); }

  /** @param {ElementStub} node @param {ElementStub | null} next */
  insertBefore(node, next) {
    if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
    node.parent = this;
    const i = next ? this.children.indexOf(next) : this.children.length;
    this.children.splice(i, 0, node);
  }
}

function clock() {
  let next = 0;
  const motion = { matches: false };
  /** @type {Map<number, FrameRequestCallback>} */
  const pending = new Map();
  return {
    pending,
    motion,
    matchMedia: vi.fn(() => motion),
    /** @param {FrameRequestCallback} callback */
    requestAnimationFrame(callback) { pending.set(++next, callback); return next; },
    /** @param {number} id */
    cancelAnimationFrame(id) { pending.delete(id); },
    /** @param {number} time */
    paint(time = 0) {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(time);
    },
  };
}

/** @param {{ width?: number, height?: number, scale?: number }} [geometry] */
function fixture({ width = 800, height = 600, scale = 1 } = {}) {
  const view = clock();
  /** @type {DocumentStub} */
  const doc = { createElement: (tag) => new ElementStub(tag, doc), defaultView: view };
  const frame = doc.createElement('div');
  frame.clientWidth = width;
  frame.clientHeight = height;
  frame.scale = scale;
  const dome = doc.createElement('div');
  frame.append(dome);
  const rim = doc.createElement('div');
  rim.className = 'glass';
  dome.append(rim);
  const elements = {
    frame, dome, size: doc.createElement('input'), power: doc.createElement('input'),
    diameter: doc.createElement('output'), factor: doc.createElement('output'),
    loupe: doc.createElement('button'), sliders: doc.createElement('div'), toggle: doc.createElement('button'),
  };
  const press = vi.fn();
  const point = vi.fn();
  const enabled = vi.fn(() => true);
  const onManualChange = vi.fn();
  const glass = createGlass(/** @type {Parameters<typeof createGlass>[0]} */ (
    /** @type {unknown} Same element interface, with deterministic geometry and scrolling. */ (
      { ...elements, press, point, enabled, onManualChange })
  ));
  const tray = frame.children[0];
  const desk = tray.children[0];
  const apertures = dome.children.slice(0, 2);
  const ports = apertures.map(({ children }) => children[0]);
  const copies = ports.map(({ children }) => children[0].children[0]);

  /** @param {number} [w] @param {number} [h] */
  function picture(w = 1600, h = 1200) {
    const raster = doc.createElement('canvas');
    raster.width = w;
    raster.height = h;
    glass.setPicture(/** @type {HTMLCanvasElement} */ (/** @type {unknown} Canvas stub. */ (raster)));
    return raster;
  }

  return { ...elements, press, point, enabled, onManualChange, glass, view, tray, desk, apertures, ports, copies, picture };
}

/** @param {ElementStub} el @param {string} type @param {number} x @param {number} y @param {Partial<PointerEvent>} [details] */
function pointer(el, type, x, y, details = {}) {
  const event = Object.assign(new Event(type, { cancelable: true, bubbles: true }), {
    clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0,
    ...details,
  });
  el.dispatchEvent(event);
  return event;
}

/** @param {ElementStub} el @param {string} key @param {Partial<KeyboardEvent>} [details] */
function key(el, key, details = {}) {
  const event = Object.assign(new Event('keydown', { cancelable: true, bubbles: true }), { key, ...details });
  el.dispatchEvent(event);
  return event;
}

/** @param {ElementStub} el */
const click = (el) => el.dispatchEvent(new Event('click', { bubbles: true }));

describe('the reading glass', () => {
  it('mounts the three scroll surfaces and draws both canvases only on a picture change', () => {
    const f = fixture();
    expect(f.tray.className).toBe('tray');
    expect(f.desk.className).toBe('desk');
    expect(f.desk.children).toEqual([f.dome]);
    expect(f.apertures.map((aperture) => aperture.className)).toEqual(['aperture', 'aperture core']);
    expect(f.copies.map(({ tag, className }) => [tag, className])).toEqual([['canvas', 'copy'], ['canvas', 'copy']]);
    expect(f.glass.isOn()).toBe(false);
    expect(f.dome.inert).toBe(true);
    expect(f.sliders.hidden).toBe(true);
    expect(f.diameter.value).toBe('21.5%');
    expect(f.factor.value).toBe('2.25×');

    const source = f.picture();
    click(f.toggle);
    expect(f.dome.inert).toBe(false);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(400, 300);
    expect(f.ports[0].scrollTo).toHaveBeenLastCalledWith(670, 502.5);
    expect(f.ports[1].scrollTo).toHaveBeenLastCalledWith(908, 683);
    expect(f.copies.map(({ width, height }) => [width, height])).toEqual([[1600, 1200], [1600, 1200]]);
    for (const copy of f.copies) expect(copy.context.drawImage).toHaveBeenCalledExactlyOnceWith(source, 0, 0);

    const replacement = f.picture();
    expect(f.dome.inert).toBe(false);
    for (const copy of f.copies) {
      expect(copy.context.drawImage).toHaveBeenLastCalledWith(replacement, 0, 0);
      expect(copy.context.globalCompositeOperation).toBe('copy');
    }
  });

  it('parks a requested centre while pending and clears both buffers without resetting settings', () => {
    const f = fixture();
    f.glass.showAt(0.25, 0.75);
    expect(f.glass.isOn()).toBe(true);
    expect(f.dome.inert).toBe(true);
    f.picture();
    expect(f.dome.inert).toBe(false);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(600, 150);
    f.power.value = '4';
    f.power.dispatchEvent(new Event('input'));
    click(f.loupe);
    f.glass.clear();
    expect(f.dome.inert).toBe(true);
    expect(f.copies.map(({ width, height }) => [width, height])).toEqual([[0, 0], [0, 0]]);
    pointer(f.dome, 'pointerdown', 301, 501);
    pointer(f.dome, 'pointerup', 301, 501);
    expect(f.press).not.toHaveBeenCalled();

    f.picture();
    expect(f.dome.inert).toBe(false);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(600, 150);
    expect(f.factor.value).toBe('4×');
    expect(f.sliders.hidden).toBe(true);
  });

  it('keeps the narrow size, centre and enlargement on resize', () => {
    const f = fixture({ width: 600, height: 360 });
    expect(f.size.max).toBe('54');
    expect(f.diameter.value).toBe('46%');
    expect(f.factor.value).toBe('3.5×');
    f.glass.showAt(0, 1);
    f.picture();
    f.frame.clientWidth = 900;
    f.frame.clientHeight = 400;
    f.glass.measure();
    expect(f.size.max).toBe('54');
    expect(f.dome.style.width).toBe('414px');
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(900, 0);
    expect(f.factor.value).toBe('3.5×');
    expect(f.copies[1].style.height).toBe('1400px');
    f.size.value = '36';
    f.size.dispatchEvent(new Event('input'));
    expect(f.size.max).toBe('40');
  });

  it('eases a visible glass between works using only the three scroll surfaces', () => {
    const f = fixture();
    f.picture();
    f.glass.showAt(0.25, 0.25);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(600, 450);
    expect(f.glass.isGliding()).toBe(false);
    f.glass.showAt(0.75, 0.75);
    expect(f.glass.isGliding()).toBe(true);
    expect(f.glass.isDragging()).toBe(false);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(600, 450);
    f.frame.getBoundingClientRect.mockClear();
    f.view.paint(100);
    f.view.paint(200);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(537, 403);
    f.view.paint(300);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(400, 300);
    expect(f.ports[0].scrollTo).toHaveBeenLastCalledWith(670, 502.5);
    expect(f.ports[1].scrollTo).toHaveBeenLastCalledWith(908, 683);
    f.view.paint(400);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(262, 197);
    f.view.paint(500);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(200, 150);
    expect(f.glass.isGliding()).toBe(false);
    expect(f.view.pending.size).toBe(0);
    expect(f.frame.getBoundingClientRect).not.toHaveBeenCalled();
    for (const copy of f.copies) expect(copy.context.drawImage).toHaveBeenCalledTimes(1);
  });

  it('retargets from the current centre and hands that position to the grip', () => {
    const f = fixture();
    f.picture();
    f.glass.showAt(0.25, 0.5);
    f.glass.showAt(0.75, 0.5);
    f.view.paint(0);
    f.view.paint(200);
    f.glass.showAt(0.75, 1);
    expect(f.view.pending.size).toBe(1);
    f.view.paint(210);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(400, 300);
    f.view.paint(410);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(300, 150);

    pointer(f.dome, 'pointerdown', 601, 501);
    expect(f.glass.isGliding()).toBe(false);
    expect(f.glass.isDragging()).toBe(true);
    expect(f.view.pending.size).toBe(0);
    pointer(f.dome, 'pointermove', 621, 511, { buttons: 1 });
    f.view.paint(430);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(280, 140);
    pointer(f.dome, 'pointerup', 621, 511);
    f.view.paint(900);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(280, 140);
    expect(f.press).not.toHaveBeenCalled();
  });

  /** @type {[string, (f: ReturnType<typeof fixture>) => void, number][]} */
  const interruptions = [
    ['clear', (f) => f.glass.clear(), 400],
    ['dismiss', (f) => f.glass.dismiss(), 400],
    ['resize', (f) => { f.frame.clientWidth = 900; f.glass.measure(); }, 450],
    ['hide', (f) => { f.enabled.mockReturnValue(false); f.glass.measure(); }, 400],
    ['arrow', (f) => key(f.dome, 'ArrowRight'), 395],
    ['slider', (f) => f.size.dispatchEvent(new Event('input')), 400],
  ];

  it.each(interruptions)('cancels the glide on %s', (_action, interrupt, left) => {
    const f = fixture();
    f.picture();
    f.glass.showAt(0.25, 0.5);
    f.glass.showAt(0.75, 0.5);
    f.view.paint(0);
    f.view.paint(200);
    interrupt(f);
    expect(f.glass.isGliding()).toBe(false);
    expect(f.view.pending.size).toBe(0);
    f.view.paint(500);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(left, 300);
  });

  it('moves immediately with reduced motion, including when the preference changes during a glide', () => {
    const f = fixture();
    f.picture();
    f.glass.showAt(0.25, 0.5);
    f.view.motion.matches = true;
    f.glass.showAt(0.75, 0.5);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(200, 300);
    expect(f.view.pending.size).toBe(0);
    expect(f.view.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    f.view.motion.matches = false;
    f.glass.showAt(0.25, 0.5);
    expect(f.view.pending.size).toBe(1);
    f.view.motion.matches = true;
    f.view.paint(100);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(600, 300);
    expect(f.view.pending.size).toBe(0);
  });

  it('reports only manual switch changes, including opening from the loupe', () => {
    const f = fixture();
    f.picture();
    f.glass.showAt(0.25, 0.5);
    expect(f.glass.isOn()).toBe(true);
    f.glass.dismiss();
    expect(f.glass.isOn()).toBe(false);
    expect(f.dome.inert).toBe(true);
    expect(f.sliders.hidden).toBe(true);
    expect(f.toggle.attributes.get('aria-checked')).toBe('false');
    expect(f.point).toHaveBeenCalledExactlyOnceWith(null, null);
    expect(f.onManualChange).not.toHaveBeenCalled();

    click(f.loupe);
    click(f.loupe);
    click(f.toggle);
    click(f.toggle);
    f.enabled.mockReturnValue(false);
    f.glass.measure();
    click(f.toggle);
    expect(f.onManualChange.mock.calls).toEqual([[true], [false], [true]]);
  });

  it('corrects hover and touch taps for magnification on a scaled, bordered frame', () => {
    const f = fixture({ scale: 2 });
    f.glass.showAt(0.5, 0.5);
    f.picture();
    // The sheet centre includes two client pixels of border on each axis.
    pointer(f.dome, 'pointermove', 947, 697);
    expect(f.point).toHaveBeenLastCalledWith(922, 672);
    pointer(f.dome, 'pointermove', 967, 697, { pointerType: 'touch' });
    expect(f.point).toHaveBeenCalledTimes(1);
    pointer(f.dome, 'pointerdown', 947, 697, { pointerType: 'touch' });
    pointer(f.dome, 'pointerup', 947, 697, { pointerType: 'touch' });
    expect(f.press).toHaveBeenCalledExactlyOnceWith(922, 672);

    pointer(f.dome, 'pointermove', 1062, 652);
    expect(f.point).toHaveBeenLastCalledWith(null, null);
    pointer(f.dome, 'pointerdown', 1062, 652);
    pointer(f.dome, 'pointerup', 1062, 652);
    expect(f.press).toHaveBeenCalledTimes(1);
  });

  it('cancels the follow-up touch activation only for touches on the glass', () => {
    const f = fixture();
    f.glass.showAt(0.5, 0.5);
    f.picture();
    const touch = { pointerType: 'touch' };
    pointer(f.dome, 'pointerdown', 501, 351, touch);
    pointer(f.dome, 'pointerup', 501, 351, touch);
    expect(f.press).toHaveBeenCalledExactlyOnceWith(501, 351);

    const touchEnd = new Event('touchend', { cancelable: true, bubbles: true });
    f.dome.dispatchEvent(touchEnd);
    expect(touchEnd.defaultPrevented).toBe(true);
    expect(f.press).toHaveBeenCalledTimes(1);

    for (const type of ['touchmove', 'touchend']) {
      const onSheet = new Event(type, { cancelable: true, bubbles: true });
      f.frame.dispatchEvent(onSheet);
      expect(onSheet.defaultPrevented).toBe(false);
    }
  });

  it('coalesces drag moves into three scrolls, keeps the grab offset and clears hover on release', () => {
    const f = fixture({ scale: 2 });
    f.glass.showAt(0.5, 0.5);
    f.picture();
    const scrolls = [f.tray, ...f.ports].map((part) => part.scrollTo);
    for (const scroll of scrolls) scroll.mockClear();
    pointer(f.dome, 'pointerdown', 942, 652);
    expect(f.dome.setPointerCapture).toHaveBeenCalledWith(1);
    expect(f.dome.focus).toHaveBeenCalledWith({ preventScroll: true });
    f.frame.getBoundingClientRect.mockClear();
    pointer(f.dome, 'pointermove', 962, 662, { buttons: 1 });
    pointer(f.dome, 'pointermove', 982, 672, { buttons: 1 });
    expect(f.glass.isDragging()).toBe(true);
    expect(f.view.pending.size).toBe(1);
    expect(f.point).not.toHaveBeenCalled();
    f.view.paint();
    expect(f.tray.scrollTo).toHaveBeenCalledExactlyOnceWith(380, 290);
    expect(f.ports[0].scrollTo).toHaveBeenCalledTimes(1);
    expect(f.ports[1].scrollTo).toHaveBeenCalledExactlyOnceWith(953, 705.5);
    expect(f.frame.getBoundingClientRect).not.toHaveBeenCalled();
    for (const copy of f.copies) expect(copy.context.drawImage).toHaveBeenCalledTimes(1);
    pointer(f.dome, 'pointerup', 1022, 692);
    click(f.dome);
    expect(f.glass.isDragging()).toBe(false);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(360, 280);
    expect(f.press).not.toHaveBeenCalled();
    expect(f.point).toHaveBeenCalledExactlyOnceWith(null, null);
  });

  it.each(['pointercancel', 'lostpointercapture'])('discards the pending motion on %s', (type) => {
    const f = fixture();
    f.glass.showAt(0.5, 0.5);
    f.picture();
    pointer(f.dome, 'pointerdown', 501, 351);
    pointer(f.dome, 'pointermove', 550, 351, { buttons: 1 });
    pointer(f.dome, type, 550, 351);
    f.view.paint();
    expect(f.glass.isDragging()).toBe(false);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(400, 300);
    pointer(f.dome, 'pointerup', 550, 351);
    expect(f.press).not.toHaveBeenCalled();
  });

  it('treats a move first seen on release as a drag', () => {
    const f = fixture();
    f.glass.showAt(0.5, 0.5);
    f.picture();
    pointer(f.dome, 'pointerdown', 501, 351);
    pointer(f.dome, 'pointerup', 507, 351);
    expect(f.press).not.toHaveBeenCalled();
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(394, 300);
  });

  it('scopes the keys and supports keyboard-only use after re-entry from the Table', () => {
    const f = fixture();
    f.picture();
    click(f.loupe);
    expect(f.glass.isOn()).toBe(true);
    expect(key(f.frame, 'ArrowLeft').defaultPrevented).toBe(false);
    expect(key(f.size, 'ArrowLeft').defaultPrevented).toBe(false);
    expect(key(f.dome, '+', { metaKey: true }).defaultPrevented).toBe(false);
    expect(key(f.dome, 'ArrowRight').defaultPrevented).toBe(true);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(395, 300);
    expect(key(f.dome, 'ArrowDown', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(f.tray.scrollTo).toHaveBeenLastCalledWith(395, 264);
    expect(key(f.loupe, '+').defaultPrevented).toBe(true);
    expect(f.factor.value).toBe('2.5×');

    f.enabled.mockReturnValue(false);
    f.glass.measure();
    expect(f.toggle.disabled).toBe(true);
    expect(f.dome.inert).toBe(true);
    expect(key(f.dome, 'Enter').defaultPrevented).toBe(false);
    f.enabled.mockReturnValue(true);
    f.glass.measure();
    expect(f.toggle.disabled).toBe(false);
    expect(f.dome.inert).toBe(false);
    expect(key(f.toggle, '−').defaultPrevented).toBe(true);
    expect(f.factor.value).toBe('2.25×');
    expect(key(f.dome, ' ').defaultPrevented).toBe(true);
    expect(f.press).toHaveBeenCalledExactlyOnceWith(506, 387);
  });
});
