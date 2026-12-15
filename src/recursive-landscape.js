import { beaconSvg } from './beacon-map.js';
import { arcLengths, bridgesSvg, deckBare, drawnWet, findBridges, pointAt } from './bridges.js';
import { contourMapSvg } from './contour-map.js';
import { extractContour } from './contours.js';
import { applySeaDatum, buildHeightfield } from './field.js';
import { COAST_FRACTION, flood, noWater } from './hydrology.js';
import { hachureMapSvg } from './hachure-map.js';
import { labelGlowFilter, peakLabel, townLabel } from './label-map.js';
import { LANDED_TUNERS } from './landed.js';
import { REGISTER } from './register.js';
import { coastlineOverlaySvg, lakesSvg, seaMask, waterSvg } from './water-map.js';

const width = 640;
const height = 324;
const t = LANDED_TUNERS;

// Each row gives the control label, initial value, minimum, maximum and step.
/** @satisfies {Record<string, [string, number, number, number, number]>} */
export const controls = {
  seed: ['Terrain seed', 30, 1, 99, 1],
  hoX: ['Ho System east–west', 145, 101, 189, 1],
  hoY: ['Ho System north–south', 152, 104, 200, 1],
  keisakuX: ['Keisaku east–west', 283, 229, 337, 1],
  keisakuY: ['Keisaku north–south', 75, 40, 110, 1],
  gardenX: ['Garden east–west', 403, 349, 457, 1],
  gardenY: ['Garden north–south', 204, 158, 250, 1],
  radius: ['Massif breadth', 0.98, 0.7, 1.2, 0.02],
  tide: ['Tide height', 0.205, 0.1, 0.29, 0.001],
  tidePace: ['Tide pace (sec)', 24, 24, 144, 1],
  lakeLevel: ['Lake level (%)', 80, 0, 100, 1],
  contour: ['Contour interval', 0.76, 0.28, 1, 0.02],
  contourInk: ['Contour ink', 0.65, 0, 1, 0.05],
  hachureStep: ['Hachure spacing', 3, 2, 9, 1],
  hachureInk: ['Hachure ink', 0.6, 0, 1, 0.05],
  names: ['Place name size', 0.95, 0.85, 1.15, 0.05],
  isletSize: ['Islet breadth', 1, 0.7, 1.35, 0.05],
  chainDepth: ['South chain depth', 92, 72, 116, 2],
  insetScale: ['Inset scale', 0.28, 0.15, 0.42, 0.01],
  insetDrop: ['Inset drop', 3, 0, 24, 1],
};

/** @typedef {keyof typeof controls} ControlKey */
/** @typedef {Record<ControlKey, number> & {bridges: boolean}} Settings */
/** @typedef {import('./field.js').Heightfield} Heightfield */
/** @typedef {import('./bridges.js').Pt} Point */
/** @typedef {import('./bridges.js').BridgeRoute} BridgeRoute */
/** @typedef {import('./hydrology.js').WaterBody} WaterBody */
/** @typedef {{fill: number, body: WaterBody, svg: string}} RetainedLake */
/** @typedef {ReturnType<typeof buildGround>} Ground */

export const entries = /** @type {[ControlKey, (typeof controls)[ControlKey]][]} */ (Object.entries(controls));
export const defaults = {
  .../** @type {Record<ControlKey, number>} */ (Object.fromEntries(entries.map(([key, [, value]]) => [key, value]))),
  bridges: false,
};

/**
 * @param {string} id
 * @param {Point} from
 * @param {Point} to
 * @param {Point} bend
 * @param {[number, number, number][]} stones
 * @param {number} breadth
 */
function islandChain(id, from, to, bend, stones, breadth) {
  /** @param {number} f */
  const along = (f) => ({
    x: from.x + (to.x - from.x) * f + bend.x * 4 * f * (1 - f),
    y: from.y + (to.y - from.y) * f + bend.y * 4 * f * (1 - f),
  });
  const islands = stones.map(
    ([fraction, amplitude, radius], index) => ({
      ...along(fraction), id: `${id}-islet-${index + 1}`, importance: 2,
      amplitude, radius: radius * breadth,
    }),
  );
  /** @type {BridgeRoute} */
  const route = {
    id, kind: 'trail',
    pts: Array.from({ length: 33 }, (_, i) => along(0.07 + 0.86 * i / 32)),
  };
  return { islands, route };
}

/** @param {BridgeRoute[]} routes @param {Heightfield} field @param {WaterBody | undefined} lake */
function crossingMarks(routes, field, lake) {
  const water = noWater();
  if (lake) water.bodies.push(lake);
  const wet = drawnWet(water, field, { lakes: Boolean(lake), sea: true });
  const bridgeOpts = { pierSpacing: 15, minSpan: 5 };
  const markOpts = { trailOffset: 1.7, weight: 0.62, pierWidth: 1, pierReach: 1.55 };
  const ink = routes.map((route) => {
    const { id, pts } = route;
    const spans = findBridges([route], { wet }, bridgeOpts);
    const bare = deckBare(spans, markOpts);
    const lengths = arcLengths(pts);
    const length = lengths.at(-1) ?? 0;
    const steps = Math.ceil(length);
    let trail = '';
    let penDown = false;
    // Use the same curved alignment as the bridge deck. A straight chord
    // between its ends can cut across a shoreline or the lake.
    for (let i = 0; i <= steps; i++) {
      const { x, y } = pointAt(pts, lengths, length * i / steps);
      if (wet(x, y) || bare(x, y)) {
        penDown = false;
      } else {
        trail += `${penDown ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`;
        penDown = true;
      }
    }
    const trails = `<path d="${trail}" fill="none" stroke="${REGISTER.ink}" stroke-width="0.55" stroke-dasharray="1.5 2"/>`;
    return {
      main: `<g data-crossing="${id}">${trails}${bridgesSvg(spans, markOpts)}</g>`,
      inset: bridgesSvg(spans, { ...markOpts, weight: 1.25, pierWidth: 1.6, pierReach: 2 }),
    };
  });
  return {
    main: ink.map((route) => route.main).join(''),
    inset: ink.map((route) => route.inset).join(''),
  };
}

/** @param {Heightfield} hf @param {Point[]} peaks */
function centralBasin(hf, peaks) {
  const { cols, rows, cell, field } = hf;
  const edge = new Uint8Array(field.length);
  edge.fill(1, 0, cols);
  edge.fill(1, (rows - 1) * cols);
  for (let j = 1; j < rows - 1; j++) {
    edge[j * cols] = edge[(j + 1) * cols - 1] = 1;
  }
  const { filled } = flood(field, cols, rows, edge);
  const [a, b, c] = peaks;
  /** @param {Point} p @param {Point} q @param {number} x @param {number} y */
  const side = (p, q, x, y) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x);
  const area = side(a, b, c.x, c.y);
  if (area === 0) return null;

  let bottom = -1;
  let depth = 0.025;
  for (let k = 0; k < field.length; k++) {
    const hollow = filled[k] - field[k];
    if (hollow <= depth) continue;
    const x = (k % cols) * cell;
    const y = Math.floor(k / cols) * cell;
    if (Math.min(side(a, b, x, y) / area, side(b, c, x, y) / area, side(c, a, x, y) / area) < 0.07) continue;
    bottom = k;
    depth = hollow;
  }
  return bottom < 0 ? null : { bottom, depth };
}

/** @param {Ground} ground @param {number} fill */
function retainedLake(ground, fill) {
  if (!ground.basin || fill <= 0) return null;
  if (ground.lake?.fill === fill) return ground.lake;
  const hf = ground.field;
  const { cols, cell, field } = hf;
  const { bottom, depth } = ground.basin;
  // At 100% the surface stops just below the lowest pass out of the hollow.
  const level = field[bottom] + depth * 0.98 * fill / 100;
  const mask = new Uint8Array(field.length);
  mask[bottom] = 1;
  const queue = [bottom];
  /** @param {number} k */
  const add = (k) => {
    if (k < 0 || k >= field.length || mask[k] || field[k] >= level) return;
    mask[k] = 1;
    queue.push(k);
  };
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const k = queue[cursor];
    if (k % cols > 0) add(k - 1);
    if (k % cols < cols - 1) add(k + 1);
    add(k - cols);
    add(k + cols);
  }
  const pool = Float64Array.from(field, (elevation, k) => mask[k] ? elevation : Math.max(elevation, level + 1e-9));
  /** @type {WaterBody} */
  const body = {
    kind: 'lake', x: (bottom % cols) * cell, y: Math.floor(bottom / cols) * cell,
    level, mask, cells: queue.length, outline: extractContour({ ...hf, field: pool }, level),
  };
  ground.lake = { fill, body, svg: lakesSvg(hf, [body], { weight: 0.8, rings: 2 }) };
  return ground.lake;
}

/** @param {Settings} s */
export function buildGround(s) {
  const peaks = [
    { id: 'ho-system', name: 'Ho System', subtitle: 'Making', x: s.hoX, y: s.hoY, importance: 9, amplitude: 9, radius: 49 },
    { id: 'keisaku', name: 'Keisaku', subtitle: 'Knowing', x: s.keisakuX, y: s.keisakuY, importance: 7, amplitude: 7, radius: 44.5 },
    { id: 'shoshin-no-sono', name: 'Shoshin no Sono', subtitle: 'Encountering', x: s.gardenX, y: s.gardenY, importance: 8, amplitude: 8, radius: 48 },
  ].map((peak) => ({ ...peak, radius: peak.radius * s.radius }));

  const [ho, keisaku, garden] = peaks;
  const southDepth = Math.min(s.chainDepth, height - 38 - (ho.y + garden.y) / 2);
  const northDx = keisaku.x - ho.x;
  const northDy = keisaku.y - ho.y;
  const northLength = Math.hypot(northDx, northDy);
  const seaward = { x: 45 * northDy / northLength, y: -45 * northDx / northLength };
  const chains = [
    islandChain('ho-keisaku', ho, keisaku, seaward, [
      [0.44, 2.7, 7], [0.56, 3.22, 9], [0.68, 2.82, 7],
    ], s.isletSize),
    islandChain('keisaku-garden', keisaku, garden, { x: 46, y: -23 }, [
      [0.37, 2.7, 7], [0.46, 3.22, 9], [0.55, 2.82, 7],
    ], s.isletSize),
    islandChain('ho-garden', ho, garden, { x: 0, y: southDepth }, [
      [0.34, 3.65, 16], [0.5, 4.15, 18], [0.66, 3.7, 15],
    ], s.isletSize),
  ];
  const field = buildHeightfield([...peaks, ...chains.flatMap(({ islands }) => islands)], s.seed, {
    width, height, cell: 2, summitExp: t.summitExp, blendExp: t.blendExp, noiseWeight: t.noiseWeight,
  });
  return { peaks, routes: chains.map(({ route }) => route), field, basin: centralBasin(field, peaks), lake: /** @type {RetainedLake | null} */ (null) };
}

/** @param {Ground} ground @param {Settings} settings */
export function tidalMarks(ground, settings) {
  // The datum mutates its grid. Keep the seeded heights as the survey record
  // and flood a fresh copy without adding any tide-dependent terrain noise.
  const field = applySeaDatum({ ...ground.field, field: ground.field.field.slice() }, settings.tide);
  let lake = retainedLake(ground, settings.lakeLevel);
  if (lake && ground.basin && seaMask(field, COAST_FRACTION * field.max)[ground.basin.bottom]) lake = null;
  const crossings = settings.bridges ? crossingMarks(ground.routes, field, lake?.body) : { main: '', inset: '' };
  return {
    sea: waterSvg(field, {
      seed: settings.seed, seaTint: 0.19, coastWeight: 0.55,
      waveInk: 0.39, waveBand: 12, waveWeight: 0.15,
    }),
    lake: lake?.svg ?? '',
    inset: coastlineOverlaySvg(field, { coastWeight: 2.1 }) + crossings.inset,
    crossings: crossings.main,
  };
}

/** @param {Settings} s @param {Ground} ground */
export function renderGround(s, { peaks, field }) {
  const hachures = hachureMapSvg(field, {
    seed: s.seed, paper: 'none', sampleStep: s.hachureStep, slopeFloor: t.hachureSlopeFloor,
    slopeRef: t.hachureSlopeRef, lenBase: 2.15, lenScale: 3.1, wBase: t.hachureWBase,
    wScale: t.hachureWScale, posJitter: t.hachurePosJitter, angleJitter: t.hachureAngleJitter,
    importance: t.hachureImportance, shoreFade: 0,
  });
  const contours = contourMapSvg(field, {
    paper: 'none', interval: s.contour, base: field.max * t.isoShoreGap,
    weightRegular: 0.26, weightIndex: 0.56,
  });
  const colors = { 'ho-system': '#977583', keisaku: '#977583', 'shoshin-no-sono': REGISTER.terra };
  const beacons = beaconSvg(peaks, { beaconOpacity: 1.2, beaconImportance: 0.4, colors });
  const labelOpts = { labelRed: 0, labelGlow: 0.57, hachure: true, glowId: 'recursive-name-glow' };
  const names = peaks.map((peak) => peakLabel(peak.x, peak.y - 10, peak.name, null, s.names, labelOpts)).join('');
  const subtitles = peaks.map((peak) => townLabel(peak.x, peak.y + 26, peak.subtitle, s.names, labelOpts)).join('');

  const insetWidth = width * s.insetScale;
  const insetX = width - insetWidth - 15;
  const insetY = 15 + s.insetDrop;
  const garden = peaks[2];
  const tabX = insetX + insetWidth * 0.63;
  const bottom = insetY + height * s.insetScale;
  const leader = `M ${garden.x + 5} ${garden.y + 1} L ${tabX} ${bottom + 21} V ${bottom}`;
  const miniature = `translate(${insetX} ${insetY}) scale(${s.insetScale})`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="recursive-title recursive-description">
    <title id="recursive-title">A recursive landscape</title>
    <desc id="recursive-description">Three islands represent making through the Ho System, knowing through Keisaku, and encountering through Shoshin no Sono. The tide exposes and submerges the chains of islets between them. A lake can fill the central hollow when the tide leaves it inland. Bridges can be shown over the channels. The upper-right inset repeats the landscape and contains a smaller inset of its own.</desc>
    ${labelGlowFilter(0.57, 'recursive-name-glow')}
    <defs>
      <g id="recursive-sea"></g>
      <g id="recursive-lake"></g>
      <g id="recursive-impression">
        <rect width="${width}" height="${height}" fill="${REGISTER.paper}"/>
        <g opacity="${s.contourInk}">${contourMapSvg(field, { paper: 'none', interval: s.contour * 1.65, weightRegular: 0.95, weightIndex: 1.55 })}</g>
        <use href="#recursive-sea"/>
        <use href="#recursive-lake"/>
        <g id="recursive-inset-crossings"></g>
        ${beaconSvg(peaks, { beaconOpacity: 2, beaconImportance: 0, colors })}
      </g>
    </defs>
    <rect width="${width}" height="${height}" fill="${REGISTER.paper}"/>
    <g opacity="${s.hachureInk}">${hachures}</g>
    <g opacity="${s.contourInk}">${contours}</g>
    <use href="#recursive-sea"/><use href="#recursive-lake"/><g id="recursive-crossings"></g>
    <path d="${leader}" fill="none" stroke="${REGISTER.paper}" stroke-width="3"/>
    <path d="${leader}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="0.65"/>
    ${beacons}<g class="place-names" style="--place-type: ${16.5 * s.names}px">${names}</g>
    <g class="place-subtitles" style="--subtitle-type: ${12.5 * s.names}px">${subtitles}</g>
    <g transform="${miniature}">
      <use href="#recursive-impression"/>
      <g transform="${miniature}">
        <use href="#recursive-impression"/>
        <rect width="${width}" height="${height}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="0.5" vector-effect="non-scaling-stroke"/>
      </g>
      <rect width="${width}" height="${height}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="0.75" vector-effect="non-scaling-stroke"/>
    </g>
    <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#a69d8d" stroke-width="0.65"/>
  </svg>`;
}
