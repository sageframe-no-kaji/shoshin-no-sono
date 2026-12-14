import { createIndexer } from './indexer.js';
import { LANDED_TUNERS } from './landed.js';

// Anchor works and enough writing to show a river, a road and a trail.
const PLAYGROUND_WORKS = new Set([
  'sageframe', 'ho-system', 'keisaku', 'dandori', 'kanyo', 'hozo', 'sage-zfs',
  'satori', 'glassroom', 'm4bookmaker', 'pink-teaming', 'destructive-interference',
  'star-actually', 'ho-actually', 'shodo', 'sutra',
  'palana', 'hitoiki', 'atmarcus-net', 'alone-together', 'blueprint-for-creativity',
  'constructive-interference', 'falcon-cameras', 'three-hours', 'the-same-lever',
  'the-empty-container', 'the-fourth-boundary', 'judgment-at-scale',
  'i-just-want-to-own-my-audiobooks', 'thinking-outside-the-skull', 'prompting-not-programming',
  'your-machines-are-not-strangers', 'everybody-is-shipping-work-nobody-asked-for',
  'pink-teaming-how-the-page-reads',
]);

/** @param {import('./indexer.js').CatalogData} data */
export const createPlaygroundIndexer = data => createIndexer(data, PLAYGROUND_WORKS);

/** @typedef {Record<string, number>} Values */
/** @typedef {{group:string, key:string, tuner:string, label:string, min:number, max:number, step:number, landed:number, sentence:string}} Dial */

/** @param {string} group @param {string} key @param {string} tuner @param {string} label
 * @param {number} min @param {number} max @param {number} step @param {string} sentence
 * @param {number} [landed] @returns {Dial} */
function dial(group, key, tuner, label, min, max, step, sentence, landed = LANDED_TUNERS[tuner]) {
  return { group, key, tuner, label, min, max, step, landed, sentence };
}

export const DIALS = [
  dial('The ground', 'seed', 'seed', 'Seed', 0, 2147483647, 1, 'Each number gives the works a different arrangement, and the same number brings that garden back.', 42),
  dial('The ground', 'rise', 'summitExp', 'Summit shape', 1, 1.4, 0.05, 'Change how the ground falls away from a summit to give the mountains different profiles.'),
  dial('The ground', 'blend', 'blendExp', 'Neighbouring peaks', 2, 5, 0.25, 'Lower values let neighbouring mountains rise together along a common ridge.'),
  dial('The ground', 'rough', 'noiseWeight', 'Rough ground', 0.1, 0.4, 0.05, 'Add small variations to the hillside so its contours bend around bumps and hollows.'),
  dial('The line', 'gap', 'interval', 'Contour interval', 0.22, 0.5, 0.02, 'Each line follows one height, so a smaller interval draws more lines up a slope.'),
  dial('The line', 'ink', 'contourInkScale', 'Contour ink', 0.5, 1.8, 0.1, 'Lighten or darken the contour lines without moving them.', 1),
  dial('The line', 'strokes', 'hachure', 'Slope strokes', 0, 1, 1, 'Short strokes follow the fall of the land so you can read which way a hillside faces.', 1),
  dial('The line', 'thin', 'hachureImportance', 'Thin the low slopes', 0, 1, 0.1, 'Leave fewer strokes on the lower slopes so the high ridges stand out.'),
  dial('The water', 'sea', 'waveThreshold', 'Sea level', 0.06, 0.10, 0.01, 'Raise the sea to see which parts of the coast become islands.'),
  dial('The water', 'water', 'rivers', 'Inland water', 0, 1, 1, 'Show where water gathers in lakes and how rivers find their way to the sea.'),
  dial('The water', 'river-width', 'riverInkScale', 'River width', 0.5, 2, 0.1, 'Broaden the rivers from their springs to their mouths.', 1),
  dial('The water', 'lake-size', 'lakeArea', 'Lake size', 4500, 8500, 100, 'Make Lake Coherence cover more or less ground.'),
  dial('The water', 'lake-outlet', 'lakeOutlet', 'Lake outlet', 0, 1, 1, 'Allow the lake to drain to the sea when the terrain offers an outlet.'),
  dial('The water', 'lake-rings', 'lakeRings', 'Lake waterlines', 0, 5, 1, 'Add lines inside the shoreline to see how they describe the shape of the lake.'),
  dial('The settlements', 'houses', 'density', 'Buildings per town', 0.8, 2, 0.1, 'Give each town more buildings to see its street pattern fill in.'),
  dial('The settlements', 'size', 'townBlockScale', 'Building size', 0.4, 0.88, 0.04, 'Enlarge the footprint of each building to make the blocks of a town easier to see.'),
  dial('The settlements', 'towns', 'writing', 'Writing', 0, 1, 1, 'The written works appear as settlements, so hiding them reveals the ground beneath.', 1),
  dial('The telling', 'names', 'peakLabelScale', 'Summit names', 0.3, 0.5, 0.025, 'Change the size of the summit names to see how much room the lettering takes on the map.'),
  dial('The telling', 'fire', 'beaconOpacity', 'Summit beacons', 0, 2.5, 0.05, 'Brighten the signal fires to pick out the summits that belong to each range.'),
];

/** Round a control to its nearest available stop. @param {Dial} d @param {number} value */
export function clampDial(d, value) {
  if (!Number.isFinite(value)) return d.landed;
  const bounded = Math.min(d.max, Math.max(d.min, value));
  return Number((d.min + Math.round((bounded - d.min) / d.step) * d.step).toFixed(8));
}

/** Read only exact, in-range decimal stops from untrusted values.
 * @param {Record<string, unknown>} raw @returns {Values} */
export function dialValues(raw = {}) {
  return Object.fromEntries(DIALS.map(d => {
    const value = raw[d.key];
    const n = typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : value;
    return [d.key, typeof n === 'number' && n === clampDial(d, n) ? n : d.landed];
  }));
}

/** The seed travels separately from the plate options. @param {Values} values */
export function plateOptions(values) {
  const clean = dialValues(values);
  /** @type {Record<string, number>} */
  const dials = { ...LANDED_TUNERS, cartoucheScale: 0, keyScale: 0 };
  for (const d of DIALS) {
    if (Object.hasOwn(dials, d.tuner)) dials[d.tuner] = clean[d.key];
  }
  dials.weightRegular *= clean.ink;
  dials.weightIndex *= clean.ink;
  dials.riverSpring *= clean['river-width'];
  dials.riverMouth *= clean['river-width'];
  return { dials, layers: { iso: true, hachure: !!clean.strokes }, writing: !!clean.towns };
}
