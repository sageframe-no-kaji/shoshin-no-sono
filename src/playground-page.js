import { createPlaygroundGate } from './gate.js';
import { loadWorks } from './indexer.js';
import { createPlaygroundIndexer, DIALS, dialValues, plateOptions, clampDial } from './playground.js';
import { playOpening } from './opening-player.js';

/** @param {string} id */
const byId = id => /** @type {HTMLElement} */ (document.getElementById(id));
const map = byId('map');
const panel = byId('dials');
const status = byId('draw-status');
const gate = createPlaygroundGate(window);
const indexer = createPlaygroundIndexer(await loadWorks());
const worker = new Worker('./src/playground-worker.js', { type: 'module' });

for (const group of new Set(DIALS.map(d => d.group))) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>${group}</h3>`;
  for (const d of DIALS.filter(d => d.group === group)) {
    const toggle = d.min === 0 && d.max === 1 && d.step === 1;
    const row = document.createElement('div');
    row.className = 'dial';
    row.innerHTML = `<label for="${d.key}">${d.label}</label>
      <span class="dial-value" id="value-${d.key}"></span>
      <p id="note-${d.key}">${d.sentence}</p>
      <input id="${d.key}" aria-describedby="note-${d.key}" type="${toggle ? 'checkbox' : d.key === 'seed' ? 'number' : 'range'}"
        min="${d.min}" max="${d.max}" step="${d.step}">`;
    if (d.key === 'seed') row.insertAdjacentHTML('beforeend', '<button class="link" id="another">Draw another</button>');
    section.append(row);
  }
  panel.append(section);
}
panel.insertAdjacentHTML('beforeend', '<button class="link" id="opening">Play the opening</button>');

let values = gate.currentPlayground();
let revision = 0;
let pending = false;
let drawRevision = 0;
let timer = 0;
/** @type {{ cancel: () => void } | undefined} */
let player;

/** Let input settle, keeping at most one worker job and one latest request. */
function draw() {
  if (pending) return;
  pending = true;
  drawRevision = revision;
  worker.postMessage(values);
}
worker.onmessage = (/** @type {MessageEvent<string>} */ { data }) => {
  pending = false;
  if (drawRevision === revision) {
    map.innerHTML = data;
    status.textContent = `Seed ${values.seed}`;
  } else if (!player && !timer) draw();
};
worker.onerror = () => {
  pending = false;
  status.textContent = 'The garden could not be drawn. Reload to try again.';
};

function refresh() {
  values = gate.currentPlayground();
  for (const d of DIALS) {
    const input = /** @type {HTMLInputElement} */ (byId(d.key));
    const v = values[d.key];
    const moved = v !== d.landed;
    input.closest('.dial')?.toggleAttribute('data-moved', moved);
    input.value = String(v);
    input.checked = Boolean(v);
    input.disabled = d.group === 'The water' && d.key !== 'sea' && d.key !== 'water' && values.water === 0;
    const value = input.type === 'checkbox' ? (v ? 'On' : 'Off') : d.key === 'seed' ? '' : String(v);
    byId('value-' + d.key).textContent = [value, moved ? 'Changed' : ''].filter(Boolean).join(' · ');
  }
  player?.cancel();
  player = undefined;
  ++revision;
  clearTimeout(timer);
  status.textContent = 'Drawing the garden…';
  timer = window.setTimeout(() => { timer = 0; draw(); }, 150);
}
gate.onChange(refresh);

/** @param {Event} event */
function change(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if ((input.type === 'number') !== (event.type === 'change')) return;
  const d = DIALS.find(d => d.key === input.id);
  if (!d) return;
  const value = input.type === 'checkbox' ? Number(input.checked) : clampDial(d, input.valueAsNumber);
  gate.setPlayground({ ...values, [d.key]: value });
}
panel.addEventListener('input', change);
panel.addEventListener('change', change);
byId('another').onclick = () => gate.setPlayground({ ...values, seed: Math.floor(Math.random() * 0x80000000) });
byId('reset').onclick = () => gate.setPlayground(dialValues());
byId('opening').onclick = () => {
  clearTimeout(timer);
  timer = 0;
  player?.cancel();
  status.textContent = 'Playing the opening…';
  player = playOpening(map, {
    indexer, state: { themes: [], media: [], status: [] }, seed: values.seed,
    ...plateOptions(values), run: ++revision,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    clock: {
      now: () => performance.now(), later: (fn, ms) => setTimeout(fn, ms),
      clear: h => clearTimeout(/** @type {number} */ (h)), frame: fn => requestAnimationFrame(fn),
    },
    onRest: () => { status.textContent = `Seed ${values.seed}`; },
  });
};
gate.setPlayground(values);
