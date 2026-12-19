/** Ho-09.4's reading glass. The paper stays still under the two raster views. */

const WIDE = 650;
const GRIP = 5;
const CORE_INSET = 0.045;
const RIM_POWER = 0.54;
const GLIDE_MS = 400;

/** @param {number} value @param {number} max */
const clamp = (value, max) => Math.max(0, Math.min(value, max));

/** @param {number} diameter */
const coreInset = (diameter) => Math.round(CORE_INSET * diameter);

/** The round masks stay outside the scroll ports. @param {HTMLElement} dome */
function mount(dome) {
  const doc = dome.ownerDocument;
  /** @param {string} name */
  const div = (name) => {
    const element = doc.createElement('div');
    element.className = name;
    return element;
  };

  const tray = div('tray');
  const desk = div('desk');
  dome.before(tray);
  tray.append(desk);
  desk.append(dome);
  const front = dome.querySelector('.glass');
  const views = [true, false].map((rim) => {
    const aperture = div(rim ? 'aperture' : 'aperture core');
    const port = div('port');
    const track = div('');
    track.style.position = 'relative';
    const copy = doc.createElement('canvas');
    copy.className = 'copy';
    copy.setAttribute('aria-hidden', 'true');
    copy.width = copy.height = 0;
    track.append(copy);
    port.append(track);
    aperture.append(port);
    dome.insertBefore(aperture, front);
    return { aperture, port, track, copy, rim, scale: 1, inset: 0 };
  });
  let w = 0;
  let h = 0;

  /** @param {number} width @param {number} height @param {number} diameter @param {number} power */
  function fit(width, height, diameter, power) {
    const r = diameter / 2;
    w = Math.ceil(width);
    h = Math.ceil(height);
    desk.style.width = `${2 * w}px`;
    desk.style.height = `${2 * h}px`;
    dome.style.left = `${w - r}px`;
    dome.style.top = `${h - r}px`;
    dome.style.width = dome.style.height = `${diameter}px`;
    for (const view of views) {
      view.scale = view.rim ? 1 + (power - 1) * RIM_POWER : power;
      view.inset = view.rim ? 0 : coreInset(diameter);
      view.aperture.style.inset = `${view.inset}px`;
      view.copy.style.left = view.copy.style.top = `${r}px`;
      view.copy.style.width = `${width * view.scale}px`;
      view.copy.style.height = `${height * view.scale}px`;
      // Overscan preserves the same alignment at all four edges.
      view.track.style.width = `${Math.ceil(w * view.scale + diameter)}px`;
      view.track.style.height = `${Math.ceil(h * view.scale + diameter)}px`;
    }
  }

  /** @param {number} x @param {number} y */
  function move(x, y) {
    tray.scrollTo(w - x, h - y);
    for (const { port, scale, inset } of views) {
      port.scrollTo(x * scale + inset, y * scale + inset);
    }
  }

  /** @param {HTMLCanvasElement | null} source */
  function picture(source) {
    for (const { copy } of views) {
      if (!source) {
        copy.width = copy.height = 0;
        continue;
      }
      if (copy.width !== source.width) copy.width = source.width;
      if (copy.height !== source.height) copy.height = source.height;
      const context = copy.getContext('2d');
      if (!context) return false;
      context.globalCompositeOperation = 'copy';
      context.drawImage(source, 0, 0);
    }
    return true;
  }

  return { fit, move, picture };
}

/**
 * @typedef {Object} GlassOpts
 * @property {HTMLElement} frame The content box aligned with the drawn sheet.
 * @property {HTMLElement} dome The focusable disk, with its decorative .glass child.
 * @property {HTMLInputElement} size Diameter as a percent of sheet width.
 * @property {HTMLInputElement} power Magnification.
 * @property {HTMLOutputElement} diameter
 * @property {HTMLOutputElement} factor
 * @property {HTMLButtonElement} loupe
 * @property {HTMLElement} sliders
 * @property {HTMLButtonElement} toggle
 * @property {(clientX: number, clientY: number) => void} press Press at corrected sheet client coordinates.
 * @property {(clientX: number | null, clientY: number | null) => void} point Point at corrected sheet client coordinates, or clear.
 * @property {() => boolean} enabled Whether the current view allows the glass.
 * @property {(on: boolean) => void} [onManualChange] Receives switch changes from the toggle or loupe.
 */

/**
 * @typedef {Object} Grip
 * @property {number} id
 * @property {number} startX
 * @property {number} startY
 * @property {number} centerX
 * @property {number} centerY
 * @property {number} clientScaleX Sheet pixels per CSS client pixel.
 * @property {number} clientScaleY
 * @property {number} x
 * @property {number} y
 * @property {boolean} dragged
 */

/** @param {GlassOpts} opts */
export function createGlass({
  frame, dome, size, power, diameter, factor, loupe, sliders, toggle, press, point, enabled, onManualChange,
}) {
  const win = frame.ownerDocument.defaultView;
  if (!win) throw new Error('The reading glass needs a browser window');
  const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  dome.inert = true;
  const lens = mount(dome);
  dome.hidden = false;

  let width = 0;
  let height = 0;
  let radius = 0;
  let scale = 1;
  let anchorX = 0.5;
  let anchorY = 0.5;
  let x = 0;
  let y = 0;
  let initialized = false;
  let on = false;
  let ready = false;
  let expanded = false;
  let clearedPoint = false;
  /** @type {Grip | null} */
  let grip = null;
  /** @type {number | null} */
  let dragFrame = null;
  /** @type {number | null} */
  let glideFrame = null;

  const active = () => on && ready && width > 0 && height > 0 && enabled();

  function clearPoint() {
    if (clearedPoint) return;
    clearedPoint = true;
    point(null, null);
  }

  function stopGrip() {
    if (dragFrame !== null) win?.cancelAnimationFrame(dragFrame);
    dragFrame = null;
    grip = null;
  }

  function stopGlide() {
    if (glideFrame !== null) win?.cancelAnimationFrame(glideFrame);
    glideFrame = null;
  }

  function reflect() {
    const available = enabled();
    const visible = active();
    dome.inert = !visible;
    toggle.disabled = loupe.disabled = !available;
    size.disabled = power.disabled = !on || !available;
    sliders.hidden = !on || !expanded || !available;
    toggle.setAttribute('aria-checked', String(on));
    loupe.setAttribute('aria-expanded', String(!sliders.hidden));
    if (!visible) {
      stopGrip();
      stopGlide();
    }
  }

  function move() {
    x = Math.round(width * anchorX);
    y = Math.round(height * anchorY);
    lens.move(x, y);
  }

  /** @param {number} nextX @param {number} nextY */
  function place(nextX, nextY) {
    anchorX = clamp(nextX, width) / width;
    anchorY = clamp(nextY, height) / height;
    move();
  }

  /** @param {number} targetX @param {number} targetY Normalized centre. */
  function glideTo(targetX, targetY) {
    const startX = anchorX;
    const startY = anchorY;
    /** @type {number | null} */
    let started = null;

    /** @param {number} now */
    function step(now) {
      glideFrame = null;
      if (!active()) return;
      started ??= now;
      const progress = reducedMotion?.matches ? 1 : Math.min((now - started) / GLIDE_MS, 1);
      if (progress === 1) {
        anchorX = targetX;
        anchorY = targetY;
        move();
        return;
      }
      // Smoothstep gives the lens a gentle start and stop.
      const eased = progress * progress * (3 - 2 * progress);
      anchorX = startX + (targetX - startX) * eased;
      anchorY = startY + (targetY - startY) * eased;
      move();
      glideFrame = win?.requestAnimationFrame(step) ?? null;
    }

    glideFrame = win?.requestAnimationFrame(step) ?? null;
  }

  function adjust() {
    stopGlide();
    size.max = width < WIDE || Number(size.value) > 40 ? '54' : '40';
    diameter.value = `${size.value}%`;
    factor.value = `${power.value}×`;
    size.setAttribute('aria-valuetext', `${size.value} percent of map width`);
    power.setAttribute('aria-valuetext', `${power.value} times`);
    if (!width || !height) return;
    const span = Math.round(width * Number(size.value) / 100);
    radius = span / 2;
    scale = Number(power.value);
    lens.fit(width, height, span, scale);
    move();
  }

  function measure() {
    const nextWidth = frame.clientWidth;
    const nextHeight = frame.clientHeight;
    const wasVisible = !dome.inert;
    if (width !== nextWidth || height !== nextHeight) {
      stopGrip();
      width = nextWidth;
      height = nextHeight;
      if (!initialized && width > 0 && height > 0) {
        const narrow = width < WIDE;
        size.max = narrow ? '54' : '40';
        size.value = narrow ? '46' : '21.5';
        power.value = narrow ? '3.5' : '2.25';
        initialized = true;
      }
      adjust();
    }
    reflect();
    if (wasVisible && dome.inert) clearPoint();
  }

  /** @param {boolean} next @param {boolean} manual */
  function switchTo(next, manual = false) {
    if (next === on) return;
    on = next;
    expanded = next;
    reflect();
    if (!on) clearPoint();
    if (manual) onManualChange?.(next);
  }

  /** @param {HTMLCanvasElement} source The caller may release the raster after this returns. */
  function setPicture(source) {
    if (!source.width || !source.height) return clear();
    const painted = lens.picture(source);
    if (painted !== ready) {
      ready = painted;
      reflect();
    }
  }

  /** @param {number} nextX @param {number} nextY Normalized centre on the sheet. */
  function showAt(nextX, nextY) {
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return;
    stopGrip();
    stopGlide();
    const targetX = clamp(nextX, 1);
    const targetY = clamp(nextY, 1);
    const moves = x !== Math.round(width * targetX) || y !== Math.round(height * targetY);
    if (moves && !dome.inert && active() && !reducedMotion?.matches) {
      glideTo(targetX, targetY);
      return;
    }
    anchorX = targetX;
    anchorY = targetY;
    if (width && height) move();
    if (on) reflect();
    else switchTo(true);
  }

  const dismiss = () => switchTo(false);

  function clear() {
    const wasVisible = !dome.inert;
    ready = false;
    reflect();
    lens.picture(null);
    if (wasVisible) clearPoint();
  }

  function clientGeometry() {
    const rect = frame.getBoundingClientRect();
    if (!rect.width || !rect.height || !frame.offsetWidth || !frame.offsetHeight) return null;
    const pixelX = rect.width / frame.offsetWidth;
    const pixelY = rect.height / frame.offsetHeight;
    return {
      pixelX, pixelY,
      left: rect.left + frame.clientLeft * pixelX,
      top: rect.top + frame.clientTop * pixelY,
    };
  }

  /**
   * Undo the centre magnification and ignore the refracting ring.
   * @param {number} clientX @param {number} clientY
   */
  function through(clientX, clientY) {
    const geometry = clientGeometry();
    if (!geometry) return null;
    const { left, top, pixelX, pixelY } = geometry;
    const dx = (clientX - left) / pixelX - x;
    const dy = (clientY - top) / pixelY - y;
    if (Math.hypot(dx, dy) > radius - coreInset(2 * radius)) return null;
    return {
      x: left + (x + dx / scale) * pixelX,
      y: top + (y + dy / scale) * pixelY,
    };
  }

  /** @param {Grip} held @param {PointerEvent} event */
  function steer(held, event) {
    const dx = event.clientX - held.startX;
    const dy = event.clientY - held.startY;
    held.dragged ||= Math.hypot(dx, dy) > GRIP;
    held.x = held.centerX + dx * held.clientScaleX;
    held.y = held.centerY + dy * held.clientScaleY;
  }

  dome.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    if (!active() || grip || !event.isPrimary || event.button !== 0) return;
    const geometry = clientGeometry();
    if (!geometry) return;
    stopGlide();
    event.preventDefault();
    dome.focus({ preventScroll: true });
    dome.setPointerCapture(event.pointerId);
    grip = {
      id: event.pointerId, startX: event.clientX, startY: event.clientY,
      centerX: x, centerY: y, x, y, dragged: false,
      clientScaleX: 1 / geometry.pixelX, clientScaleY: 1 / geometry.pixelY,
    };
  });

  dome.addEventListener('pointermove', (event) => {
    event.stopPropagation();
    if (!active() || !event.isPrimary) return;
    if (grip) {
      if (event.pointerId !== grip.id) return;
      steer(grip, event);
      if (grip.dragged && dragFrame === null) {
        dragFrame = win.requestAnimationFrame(() => {
          dragFrame = null;
          if (grip && active()) place(grip.x, grip.y);
        });
      }
    } else if (event.pointerType !== 'touch' && event.buttons === 0) {
      const hit = through(event.clientX, event.clientY);
      if (hit) {
        clearedPoint = false;
        point(hit.x, hit.y);
      } else clearPoint();
    }
  });

  dome.addEventListener('pointerup', (event) => {
    event.stopPropagation();
    if (!grip || event.pointerId !== grip.id) return;
    const held = grip;
    stopGrip();
    if (!active()) return;
    steer(held, event);
    if (held.dragged) {
      place(held.x, held.y);
      clearPoint();
    } else {
      const hit = through(event.clientX, event.clientY);
      if (hit) press(hit.x, hit.y);
      else clearPoint();
    }
  });

  /** @param {PointerEvent} event */
  function cancel(event) {
    event.stopPropagation();
    if (grip?.id !== event.pointerId) return;
    const dragged = grip.dragged;
    stopGrip();
    if (dragged) clearPoint();
  }
  dome.addEventListener('pointercancel', cancel);
  dome.addEventListener('lostpointercapture', cancel);
  dome.addEventListener('pointerleave', (event) => {
    if (!grip && event.pointerType !== 'touch' && active()) clearPoint();
  });
  // Opening a card can scroll it under the finger before the follow-up click.
  dome.addEventListener('touchend', (event) => event.preventDefault(), { passive: false });
  // Pointer up owns activation, even when the browser sends a click after a drag.
  dome.addEventListener('click', (event) => event.stopPropagation());

  size.addEventListener('input', adjust);
  power.addEventListener('input', adjust);
  loupe.addEventListener('click', () => {
    if (!enabled()) return;
    if (!on) switchTo(true, true);
    else {
      expanded = !expanded;
      reflect();
    }
  });
  toggle.addEventListener('click', () => {
    if (enabled()) switchTo(!on, true);
  });

  /** @param {KeyboardEvent} event */
  function keys(event) {
    if (!active() || grip || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === '+' || key === '=' || key === '-' || key === '−') {
      event.preventDefault();
      if (key === '+' || key === '=') power.stepUp();
      else power.stepDown();
      adjust();
      return;
    }
    if (event.currentTarget === size || event.currentTarget === power) return;
    const step = event.shiftKey ? 36 : 5;
    switch (key) {
      case 'ArrowLeft': place(x - step, y); break;
      case 'ArrowRight': place(x + step, y); break;
      case 'ArrowUp': place(x, y - step); break;
      case 'ArrowDown': place(x, y + step); break;
      case 'Enter':
      case ' ': {
        if (event.currentTarget !== dome) return;
        const geometry = clientGeometry();
        if (!geometry) return;
        press(geometry.left + x * geometry.pixelX, geometry.top + y * geometry.pixelY);
        break;
      }
      default: return;
    }
    event.preventDefault();
    if (key.startsWith('Arrow')) {
      stopGlide();
      clearPoint();
    }
  }
  for (const control of [dome, size, power, loupe, toggle]) control.addEventListener('keydown', keys);

  measure();
  return {
    setPicture, showAt, dismiss, clear, measure,
    isOn: () => on, isDragging: () => grip !== null, isGliding: () => glideFrame !== null,
  };
}
