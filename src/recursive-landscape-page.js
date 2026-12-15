import { buildGround, controls, defaults, entries, renderGround, tidalMarks } from './recursive-landscape.js';

/** @typedef {import('./recursive-landscape.js').ControlKey} ControlKey */
/** @typedef {import('./recursive-landscape.js').Settings} Settings */

const storageKey = 'shoshin.explainer.recursive-landscape.dials.v1';
const tidePaintIntervalMs = 110;
const [, , lowTide, highTide] = controls.tide;

/** @returns {Settings} */
function readSaved() {
  const settings = { ...defaults };
  try {
    /** @type {Partial<Settings> | null} */
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    for (const [key, [, , min, max]] of entries) {
      const value = saved?.[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        settings[key] = Math.max(min, Math.min(max, value));
      }
    }
    if (typeof saved?.bridges === 'boolean') settings.bridges = saved.bridges;
  } catch {
    // Restricted storage still permits the in-page instrument.
  }
  return settings;
}

/**
 * @template {Element} T
 * @param {ParentNode} root
 * @param {string} selector
 * @param {new () => T} type
 * @returns {T}
 */
function element(root, selector, type) {
  const found = root.querySelector(selector);
  if (!(found instanceof type)) throw new Error('Missing recursive landscape element: ' + selector);
  return found;
}

export function mountRecursiveLandscape() {
  const workbench = document.querySelector('.recursive-workbench');
  if (!workbench) return;
  const plate = element(workbench, '#recursive-plate', HTMLElement);
  const form = element(workbench, '#recursive-dials', HTMLFormElement);
  const status = element(workbench, '#recursive-status', HTMLElement);
  const tideButton = element(workbench, '#recursive-tide-motion', HTMLButtonElement);
  const tuneButton = element(workbench, '#recursive-toggle-tune', HTMLButtonElement);
  const closeTune = element(workbench, '#recursive-close-tune', HTMLButtonElement);
  const bridgeSwitch = element(workbench, '#recursive-bridges', HTMLInputElement);
  const tuner = element(workbench, '#recursive-tune', HTMLElement);
  const reset = element(workbench, '#recursive-reset', HTMLButtonElement);
  const copy = element(workbench, '#recursive-copy', HTMLButtonElement);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let settings = readSaved();
  let frame = 0;
  /** @type {ReturnType<typeof buildGround> | undefined} */
  let ground;
  let tideFrame = 0;
  let rising = true;
  let ticking = false;

  form.innerHTML = entries.map(([key, [label, , min, max, step]]) =>
    `<label for="recursive-${key}"><span>${label}</span><output for="recursive-${key}"></output><input type="range" id="recursive-${key}" name="${key}" min="${key === 'tide' ? min.toFixed(3) : min}" max="${max}" step="${step}"></label>`,
  ).join('');

  /** @param {ControlKey} key */
  function setControl(key) {
    const value = settings[key];
    element(form, '#recursive-' + key, HTMLInputElement).value = String(value);
    element(form, `output[for="recursive-${key}"]`, HTMLOutputElement).value =
      key === 'tide' ? value.toFixed(3) : String(value);
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      // The live controls still work when browser storage is unavailable.
    }
  }

  function paintTide() {
    if (!ground) return;
    const marks = tidalMarks(ground, settings);
    element(plate, '#recursive-sea', SVGElement).innerHTML = marks.sea;
    element(plate, '#recursive-lake', SVGElement).innerHTML = marks.lake;
    element(plate, '#recursive-crossings', SVGElement).innerHTML = marks.crossings;
    element(plate, '#recursive-inset-crossings', SVGElement).innerHTML = marks.inset;
  }

  function update() {
    for (const [key] of entries) setControl(key);
    bridgeSwitch.checked = settings.bridges;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      ground = buildGround(settings);
      plate.innerHTML = renderGround(settings, ground);
      paintTide();
    });
    save();
  }

  function pauseTide() {
    cancelAnimationFrame(tideFrame);
    ticking = false;
    tideButton.textContent = 'Play tide';
    save();
  }

  function playTide() {
    cancelAnimationFrame(tideFrame);
    ticking = true;
    tideButton.textContent = 'Pause tide';
    const range = highTide - lowTide;
    const start = performance.now();
    const phase = Math.acos(1 - 2 * (settings.tide - lowTide) / range);
    const startPhase = rising ? phase : 2 * Math.PI - phase;
    const periodMs = settings.tidePace * 1000;
    let lastPaint = start;
    /** @param {number} now */
    const tick = (now) => {
      if (now - lastPaint >= tidePaintIntervalMs) {
        const angle = startPhase + 2 * Math.PI * (now - start) / periodMs;
        const level = Number((lowTide + range * (1 - Math.cos(angle)) / 2).toFixed(3));
        rising = Math.sin(angle) >= 0;
        if (level !== settings.tide) {
          settings.tide = level;
          setControl('tide');
          paintTide();
        }
        lastPaint = now;
      }
      tideFrame = requestAnimationFrame(tick);
    };
    tideFrame = requestAnimationFrame(tick);
  }

  /** @param {boolean} tuning */
  const setTuning = (tuning) => {
    workbench.toggleAttribute('data-tuning', tuning);
    tuneButton.setAttribute('aria-expanded', String(tuning));
    tuner.inert = !tuning;
  };

  tideButton.addEventListener('click', () => ticking ? pauseTide() : playTide());
  tuneButton.addEventListener('click', () => setTuning(tuner.inert));
  closeTune.addEventListener('click', () => {
    setTuning(false);
    tuneButton.focus();
  });
  bridgeSwitch.addEventListener('change', () => {
    settings.bridges = bridgeSwitch.checked;
    paintTide();
    save();
  });
  reducedMotion.addEventListener('change', ({ matches }) => {
    if (matches) pauseTide();
  });

  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('input', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || !Object.hasOwn(controls, target.name)) return;
    const key = /** @type {ControlKey} */ (target.name);
    settings[key] = target.valueAsNumber;
    status.textContent = '';
    if (key === 'tide') {
      pauseTide();
      setControl('tide');
      paintTide();
    } else if (key === 'tidePace') {
      setControl('tidePace');
      if (ticking) playTide();
      save();
    } else if (key === 'lakeLevel') {
      setControl('lakeLevel');
      paintTide();
      save();
    } else {
      update();
    }
  });

  reset.addEventListener('click', () => {
    const wasPlaying = ticking;
    pauseTide();
    settings = { ...defaults };
    rising = true;
    update();
    if (wasPlaying) playTide();
    status.textContent = 'Defaults restored';
  });

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(settings, null, 2));
      status.textContent = 'Settings copied';
    } catch {
      status.textContent = 'Clipboard unavailable';
    }
  });

  update();
  if (!reducedMotion.matches) playTide();
}
