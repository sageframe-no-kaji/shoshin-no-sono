/**
 * The plate (ho-08.56). The identity proof (Decision 4): on the eight seeds,
 * unfiltered and under Craft, `composePlate` at the landed settings draws the
 * markup the tester drew before the move, once its two wrapping groups and the
 * `data-work` attributes are stripped — and nothing else. The references were
 * captured from src/cartography-page.js by tests/fixtures/capture-tester-map.mjs.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createIndexer } from '../src/indexer.js';
import { unwrapPlate, stripWorkAttributes } from './fixtures/unwrap-plate.mjs';
import { ARCHIPELAGO } from '../src/cartographer.js';
import { LANDED_TUNERS } from '../src/landed.js';
import {
  composePlate,
  LANDED_LAYERS,
  NO_SETTLEMENTS,
  beaconsSvg,
  beaconColors,
  furnitureSvg,
  keySvg,
  roseLayerSvg,
  cartoucheLayerSvg,
  lakeNameAt,
  lakeNameLayerSvg,
  floorLayerSvg,
  oneTownSvg,
  townsSvg,
  monasteriesSvg,
  monasteryClearingsSvg,
  rangeNamesSvg,
  riversLayerSvg,
  lakesLayerSvg,
  terrainSvg,
  featuresSvg,
  placeNamesSvg,
  namesLayerSvg,
  elevationsLayerSvg,
  typeScaledDials,
  ZOOMED_GLOW_ID,
} from '../src/plate.js';
import { furnitureReserves } from '../src/landed.js';
import { elevationLabelsSvg } from '../src/label-map.js';

// Each plate is a full field and settlement pass: seconds alone, longer
// under the hook's coverage run with every other file in parallel.
vi.setConfig({ testTimeout: 720_000 }); // ho-08.635: the file took 177 s on a quiet machine, under coverage; a limit at least four times that

const indexer = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));
/** @type {{ hashes: Record<string, string> }} */
const reference = JSON.parse(readFileSync(new URL('./fixtures/plate-reference.json', import.meta.url), 'utf8'));

const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
const UNFILTERED = { themes: [], media: [], status: [] };
const CRAFT = { themes: ['craft'], media: [], status: [] };
const OPEN = '<g id="plate-terrain">';
const SEAM = '</g><g id="plate-furniture">';

/** sha256 hex. @param {string} s */
const sha = (s) => createHash('sha256').update(s).digest('hex');

/**
 * Strip exactly what the plate adds (tests/fixtures/unwrap-plate.mjs): the two
 * wrapping groups, the three groups ho-08.58 names in the ground, each as an
 * element, and the `data-work` attributes of opening tags.
 * @param {string} svg
 */
const strip = (svg) => {
  const bare = unwrapPlate(svg);
  expect(bare).not.toBeNull();
  return /** @type {string} */ (bare);
};

/** The work ids a plate's markup tags. @param {string} svg */
const taggedIds = (svg) => new Set([...svg.matchAll(/data-work="([^"]*)"/g)].map((m) => m[1]));

const plate42 = composePlate(indexer, UNFILTERED, 42);

describe('composePlate — identity with the tester before the move', () => {
  const cases = SEEDS.flatMap((seed) => [
    { seed, key: `${seed}`, state: UNFILTERED },
    { seed, key: `${seed}:craft`, state: CRAFT },
  ]);

  it('the fixture holds the sixteen references', () => {
    expect(Object.keys(reference.hashes).sort()).toEqual(cases.map((c) => c.key).sort());
  });

  it.each(cases)('seed $key draws the reference plate', ({ seed, key, state }) => {
    const plate = composePlate(indexer, state, seed);
    expect(sha(strip(plate.svg))).toBe(reference.hashes[key]);
  });
});

describe('composePlate — groups, works, positions', () => {
  it('returns two groups, terrain then furniture, each once', () => {
    const { svg } = plate42;
    expect(svg.match(/id="plate-terrain"/g)).toHaveLength(1);
    expect(svg.match(/id="plate-furniture"/g)).toHaveLength(1);
    expect(svg.startsWith(OPEN)).toBe(true);
    // The furniture group holds the key, the rose and the cartouche, and only them.
    const furniture = svg.slice(svg.indexOf(SEAM) + SEAM.length, -'</g>'.length);
    expect(furniture).toBe(furnitureSvg(plate42.field, LANDED_TUNERS));
    expect(furniture).toBe(keySvg(plate42.field, LANDED_TUNERS) + roseLayerSvg(plate42.field, LANDED_TUNERS) + cartoucheLayerSvg(plate42.field, LANDED_TUNERS));
    expect(furniture).not.toContain('data-work');
  });

  it('defaults to the landed dials, the landed layers and the writing on', () => {
    expect(composePlate(indexer, UNFILTERED, 42, { dials: LANDED_TUNERS, layers: LANDED_LAYERS, writing: true }).svg).toBe(plate42.svg);
    expect(LANDED_LAYERS).toEqual({ iso: true, hachure: true });
    expect(plate42.width).toBe(1000);
    expect(plate42.height).toBe(620);
  });

  it('tags every drawn work, and only catalog works', () => {
    const ids = taggedIds(plate42.svg);
    for (const p of plate42.field.peaks) expect(ids.has(p.id)).toBe(true);
    expect(plate42.towns.length).toBeGreaterThan(0);
    for (const t of plate42.towns) expect(ids.has(t.id)).toBe(true);
    for (const id of ids) expect(indexer.getWork(id)).toBeTruthy();
  });

  it("puts a peak's label and beacon, and a town's buildings and label, under its id", () => {
    const { svg } = plate42;
    const peak = plate42.field.peaks.find((p) => svg.includes(`<text data-work="${p.id}"`));
    expect(peak).toBeTruthy();
    if (peak) expect(svg).toContain(`<g data-work="${peak.id}" style="animation:emgBeacon`);
    const town = plate42.towns.find((x) => svg.includes(`<g data-work="${x.id}"><text`));
    expect(town).toBeTruthy();
    if (town) expect(svg).toContain(`<g data-work="${town.id}" transform="translate(`);
  });

  it('answers workPosition for a peak, a town and an island, and null for the rest', () => {
    const { field, towns, workPosition } = plate42;
    const islands = new Set((field.archipelago?.islands ?? []).map((i) => i.id));
    const peak = field.peaks.find((p) => !islands.has(p.id));
    const island = field.peaks.find((p) => islands.has(p.id));
    const town = towns[0];
    expect(peak && island && town).toBeTruthy();
    if (!peak || !island || !town) return;
    expect(workPosition(peak.id)).toEqual({ x: peak.x, y: peak.y });
    expect(workPosition(island.id)).toEqual({ x: island.x, y: island.y });
    expect(indexer.familyMembers(ARCHIPELAGO).some((w) => w.id === island.id)).toBe(true);
    expect(workPosition(town.id)).toEqual({ x: town.seat.x, y: town.seat.y });
    // The point is where the plate draws it: the peak's beacon is centred there.
    expect(plate42.svg).toContain(`<circle cx="${peak.x.toFixed(1)}" cy="${peak.y.toFixed(1)}"`);
    expect(workPosition('no-such-work')).toBeNull();
    // A copy: a caller cannot move the work.
    const p = workPosition(peak.id);
    if (p) p.x = -1;
    expect(workPosition(peak.id)).toEqual({ x: peak.x, y: peak.y });
  });

  it('draws no towns with the writing off', () => {
    const plate = composePlate(indexer, UNFILTERED, 42, { writing: false });
    expect(plate.towns).toEqual([]);
    expect(plate.monasteries).toEqual([]);
    const ids = taggedIds(plate.svg);
    for (const t of plate42.towns) expect(ids.has(t.id)).toBe(false);
    for (const p of plate.field.peaks) expect(ids.has(p.id)).toBe(true);
  });

  it('draws the iso plate without the glow filter, and the hachure plate without elevations', () => {
    const iso = composePlate(indexer, UNFILTERED, 42, { layers: { iso: true, hachure: false } });
    expect(iso.svg).not.toContain('id="lblglow"');
    expect(plate42.svg).toContain('id="lblglow"');
    const hachure = composePlate(indexer, UNFILTERED, 42, { layers: { iso: false, hachure: true } });
    expect(hachure.svg.length).toBeLessThan(plate42.svg.length);
  });

  it('takes its dials from the caller', () => {
    const plate = composePlate(indexer, UNFILTERED, 42, { dials: { ...LANDED_TUNERS, cartoucheScale: 0, keyScale: 0, roseScale: 0 } });
    expect(plate.svg.endsWith('<g id="plate-furniture"></g>')).toBe(true);
  });
});

describe('the layer functions', () => {
  const t = LANDED_TUNERS;
  const { field, towns, monasteries } = plate42;

  it('beaconsSvg tags each beacon only when asked', () => {
    const plain = beaconsSvg(field.peaks, t, { colors: beaconColors(field, t) });
    const tagged = beaconsSvg(field.peaks, t, { colors: beaconColors(field, t), works: true });
    expect(plain).not.toContain('data-work');
    expect(tagged.replace(/ data-work="[^"]*"/g, '')).toBe(plain);
    expect(beaconsSvg(field.peaks, { ...t, beaconOpacity: 0 }, { works: true })).toBe('');
    expect(beaconsSvg(field.peaks, t)).not.toContain('emgBeacon');
    expect(beaconsSvg(field.peaks, t, { pulse: true })).toContain('emgBeacon');
  });

  it('oneTownSvg builds a town house by house, labelled once it stands', () => {
    const town = towns.find((x) => x.match && x.blocks.length > 2);
    expect(town).toBeTruthy();
    if (!town) return;
    const done = oneTownSvg(town, 1, t, LANDED_LAYERS);
    expect(done).toContain('<text');
    expect(oneTownSvg(town, 1, t, LANDED_LAYERS, false)).not.toContain('<text');
    const half = oneTownSvg(town, 1.5 / town.blocks.length, t, LANDED_LAYERS);
    expect(half).toMatch(/<g opacity="0\.\d\d">/);
    expect(half).not.toContain('<text');
    expect(oneTownSvg({ ...town, match: false }, 1, t, LANDED_LAYERS)).toMatch(/^<g opacity="0.1">/);
    expect(oneTownSvg(town, 0, t, LANDED_LAYERS)).toBe(`<g transform="translate(${town.seat.x.toFixed(1)},${town.seat.y.toFixed(1)})"></g>`);
  });

  it('townsSvg dims a town the filter passes over and draws no clearing for it', () => {
    const town = towns[0];
    const dim = townsSvg([{ ...town, match: false }], t, { works: true });
    expect(dim.startsWith('<g opacity="0.1">')).toBe(true);
    expect(dim.match(/data-work=/g)).toHaveLength(1);
    expect(townsSvg([town], t)).not.toContain('data-work');
  });

  it('the monasteries recede with a filtered mountain', () => {
    expect(monasteries.length).toBeGreaterThan(0);
    const dim = monasteries.map((m) => ({ ...m, match: false }));
    expect(monasteriesSvg(dim, t).startsWith('<g opacity="0.1">')).toBe(true);
    expect(monasteryClearingsSvg(dim, t)).toBe('');
    expect(monasteryClearingsSvg(monasteries, t)).toContain('transform');
  });

  it('the water and its name go with the rivers dial', () => {
    expect(lakeNameAt(field, { ...t, rivers: 0 })).toBeNull();
    expect(riversLayerSvg(field, t)).toBe(riversLayerSvg(field, t, field.water.rivers));
    expect(lakesLayerSvg(field, t, [])).toBe(lakesLayerSvg({ ...field, water: { ...field.water, bodies: [] } }, t));
    const noLake = { ...field, water: { ...field.water, bodies: field.water.bodies.filter((b) => b.kind !== 'lake') } };
    expect(lakeNameAt(noLake, t)).toBeNull();
    expect(lakeNameLayerSvg(noLake, t)).toBe('');
  });

  it('terrainSvg draws nothing with both layers off', () => {
    expect(terrainSvg(field.heightfield, t, { iso: false, hachure: false }, 42)).toBe('');
  });

  it('featuresSvg finds no bridges with the bridges off', () => {
    const on = featuresSvg(indexer, field, towns, t);
    const off = featuresSvg(indexer, field, towns, { ...t, bridges: 0 });
    expect(off.bridges).toEqual([]);
    expect(on.bridges.length).toBeGreaterThan(0);
    expect(off.svg).not.toContain('bridge-casing');
  });

  it('rangeNamesSvg is empty without ranges', () => {
    expect(rangeNamesSvg(indexer, { ...field, ranges: [] }, t, LANDED_LAYERS)).toBe('');
    expect(rangeNamesSvg(indexer, { ...field, archipelago: null }, t, LANDED_LAYERS)).not.toBe('');
  });

  it('placeNamesSvg skips a peak with no work and tags nothing unless asked', () => {
    const ghost = { ...field.peaks[0], id: 'no-such-work' };
    const svg = placeNamesSvg(indexer, { ...field, peaks: [ghost], archipelago: null }, [], t, LANDED_LAYERS);
    expect(svg).toBe('');
    expect(placeNamesSvg(indexer, field, towns, t, LANDED_LAYERS)).not.toContain('data-work');
  });

  it('NO_SETTLEMENTS is empty', () => {
    expect(NO_SETTLEMENTS).toEqual({ towns: [], monasteries: [], exceptions: [] });
  });
});

describe('purity', () => {
  it('src/plate.js names no browser global', () => {
    const code = readFileSync(new URL('../src/plate.js', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const name of ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'history', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'fetch']) {
      expect(code).not.toMatch(new RegExp(`\\b${name}\\b`));
    }
  });

  it('composes with no browser present', () => {
    expect(typeof globalThis.window).toBe('undefined');
    expect(typeof globalThis.document).toBe('undefined');
    expect(plate42.svg.length).toBeGreaterThan(0);
  });
});

describe('the name layer at a type scale (ho-08.58)', () => {
  const t = LANDED_TUNERS;
  const { field, towns } = plate42;
  /** The contents of a named group in the plate. @param {string} id */
  const inner = (id) => {
    const open = `<g id="${id}">`;
    const at = plate42.svg.indexOf(open);
    expect(at).toBeGreaterThan(-1);
    return plate42.svg.slice(at + open.length);
  };

  it('names the elevations and the names inside the ground, the names closing it', () => {
    expect(plate42.svg.match(/id="plate-names"/g)).toHaveLength(1);
    expect(plate42.svg.match(/id="plate-elevations"/g)).toHaveLength(1);
    expect(plate42.svg).toContain(`<g id="plate-names">${plate42.names()}</g></g><g id="plate-furniture">`);
    expect(plate42.svg).toContain(`<g id="plate-elevations">${plate42.elevations()}</g>`);
    expect(inner('plate-elevations').startsWith(elevationLabelsSvg(field.heightfield, { elevationScale: t.elevationScale }))).toBe(true);
  });

  it('at 1, the names are exactly the plate’s: the lake, the ranges, the places', () => {
    expect(plate42.names(1)).toBe(namesLayerSvg(indexer, field, towns, t, LANDED_LAYERS));
    expect(plate42.names()).toBe(
      lakeNameLayerSvg(field, t) + rangeNamesSvg(indexer, field, t, LANDED_LAYERS) + placeNamesSvg(indexer, field, towns, t, LANDED_LAYERS, { works: true }),
    );
    expect(typeScaledDials(t, 1)).toBe(t);
  });

  it('at a half, every name is set at half its size, with its own glow at half the dilation', () => {
    const half = plate42.names(0.5);
    expect(half.startsWith(`<defs><filter id="${ZOOMED_GLOW_ID}"`)).toBe(true);
    expect(half).not.toContain('url(#lblglow)');
    expect(half).toContain(`url(#${ZOOMED_GLOW_ID})`);
    const ts = typeScaledDials(t, 0.5);
    expect(ts.peakLabelScale).toBe(t.peakLabelScale / 2);
    expect(ts.townLabelScale).toBe(t.townLabelScale / 2);
    expect(ts.rangeNameScale).toBe(t.rangeNameScale / 2);
    // The lake's name keeps its resting fit and is scaled as set (review F03).
    expect(ts.lakeName).toBe(t.lakeName);
    expect(ts.labelGlow).toBe(t.labelGlow / 2);
    expect(ts.elevationScale).toBe(t.elevationScale / 2);
    expect(ts.interval).toBe(t.interval);
    // A work's label: the same text, at half the size.
    const size = (/** @type {string} */ svg, /** @type {string} */ id) => {
      const m = new RegExp(`<text data-work="${id}"[^>]*font-size="([0-9.]+)"`).exec(svg);
      return m ? Number(m[1]) : null;
    };
    const shodo = size(plate42.names(), 'shodo');
    expect(shodo).toBeTruthy();
    expect(size(half, 'shodo')).toBeCloseTo(/** @type {number} */ (shodo) / 2, 0);
  });

  it('at a half, the collision pass finds room for at least the names it had', () => {
    const count = (/** @type {string} */ svg) => new Set([...svg.matchAll(/data-work="([^"]*)"/g)].map((m) => m[1])).size;
    expect(count(plate42.names(0.5))).toBeGreaterThanOrEqual(count(plate42.names()));
  });

  it('keeps names out of the reserves it is given', () => {
    const peak = field.peaks.find((p) => plate42.names().includes(`<text data-work="${p.id}"`));
    expect(peak).toBeTruthy();
    if (!peak) return;
    const over = [{ x: peak.x - 200, y: peak.y - 200, w: 400, h: 400 }];
    const kept = plate42.names(0.5, over);
    expect(kept).not.toContain(`<text data-work="${peak.id}"`);
    expect(plate42.names(0.5, furnitureReserves(t))).toBe(plate42.names(0.5));
  });

  it('the elevations at a half are the numerals at half size; none without the iso layer', () => {
    expect(plate42.elevations(0.5)).toBe(elevationLabelsSvg(field.heightfield, { elevationScale: t.elevationScale / 2 }));
    expect(elevationsLayerSvg(field.heightfield, t, { iso: false, hachure: true })).toBe('');
  });

  it('the iso plate brings no glow filter at a half, and its names halo by stroke', () => {
    const iso = namesLayerSvg(indexer, field, towns, t, { iso: true, hachure: false }, { typeScale: 0.5 });
    expect(iso).not.toContain('<filter');
    expect(iso).toContain('paint-order="stroke"');
  });

  it('the reserves are the furniture boxes, as copies', () => {
    const r = plate42.reserves();
    expect(r).toEqual(furnitureReserves(t).map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })));
    r[0].x = -1;
    expect(plate42.reserves()[0].x).not.toBe(-1);
  });
});

describe('the identity normaliser reads structure, not text (review F07, passes 1 and 2)', () => {
  const wrap = (/** @type {string} */ ground, floor = '', elevations = '') =>
    `<g id="plate-terrain"><g id="plate-floor">${floor}</g>${elevations}<g id="plate-names">${ground}</g></g><g id="plate-furniture"><g/></g>`;
  /** A terrain of the given children, with an empty floor and furniture. @param {string} children */
  const terrain = (children) => `<g id="plate-terrain"><g id="plate-floor"></g>${children}</g><g id="plate-furniture"><g/></g>`;

  it('keeps letters that read like the attribute', () => {
    const plain = unwrapPlate(wrap('<text data-work="shodo">Shodō</text>'));
    const lettered = unwrapPlate(wrap('<text data-work="shodo">Shodō data-work="proof"</text>'));
    expect(plain).toBe('<text>Shodō</text><g/>');
    expect(lettered).toBe('<text>Shodō data-work="proof"</text><g/>');
    expect(lettered).not.toBe(plain);
    expect(stripWorkAttributes('<g data-work="a" x="1">data-work="b"</g>')).toBe('<g x="1">data-work="b"</g>');
  });

  it('never strips from inside another attribute\'s quoted value', () => {
    const label = `<text aria-label='Open data-work="Example"'>X</text>`;
    expect(stripWorkAttributes(label)).toBe(label);
    expect(unwrapPlate(wrap(label))).toBe(`${label}<g/>`);
    expect(stripWorkAttributes(`<text data-work='a' aria-label="data-work='b'">X</text>`)).toBe(`<text aria-label="data-work='b'">X</text>`);
  });

  it('matches each group to its own end tag: a moved boundary is a different plate', () => {
    // Only A is dimmed in the first; in the second the names group sits inside
    // the dimmed group, so both labels inherit its opacity.
    const first = unwrapPlate(terrain('<g opacity="0.2"><text>A</text></g><g id="plate-names"><text>B</text></g>'));
    const second = unwrapPlate(terrain('<g opacity="0.2"><g id="plate-names"><text>A</text></g><text>B</text></g>'));
    expect(first).toBe('<g opacity="0.2"><text>A</text></g><text>B</text><g/>');
    expect(second).toBeNull();
    expect(second).not.toBe(first);
  });

  it('removes the inner groups only as direct children of the terrain, the names last', () => {
    const floor = '<g opacity="0.45"><line x1="60"/><text x="60">Floor · 2025</text></g>';
    const elev = '<g id="plate-elevations"><text x="1">1000</text></g>';
    expect(unwrapPlate(wrap('<text>N</text>', floor, elev))).toBe(`${floor}<text x="1">1000</text><text>N</text><g/>`);
    // The names not last.
    expect(unwrapPlate(terrain('<g id="plate-names"><text>B</text></g><text>A</text>'))).toBeNull();
    // An elevations group holding more than text is not a plate's.
    expect(unwrapPlate(wrap('', '', '<g id="plate-elevations"><g/></g>'))).toBeNull();
    // A named group with more than its id is not a bare wrapper.
    expect(unwrapPlate(terrain('<g id="plate-names" opacity="0.2"><text>B</text></g>'))).toBeNull();
    expect(unwrapPlate('<g id="plate-terrain"><g id="plate-floor"></g></g><g id="plate-furniture"></g>')).toBeNull();
    expect(unwrapPlate('<svg/>')).toBeNull();
    expect(unwrapPlate('<g id="plate-terrain"></g><g id="plate-furniture"></g></g><g id="plate-furniture"></g>')).toBeNull();
    expect(unwrapPlate('<g id="plate-terrain"><g id="plate-names"></g></g><g id="plate-furniture"></g><g/>')).toBeNull();
    expect(unwrapPlate('<g id="plate-terrain"><g id="plate-names"></g></g><g id="plate-other"></g>')).toBeNull();
    expect(unwrapPlate(wrap('<g id="plate-names"></g>'))).toBeNull();
    expect(unwrapPlate(wrap('', '<g><line/>'))).toBeNull();
    expect(unwrapPlate(wrap('', '', '<g id="plate-elevations"><text>1</text>'))).toBeNull();
    expect(unwrapPlate(wrap('<text>A</g>'))).toBeNull();
    expect(unwrapPlate(wrap('<text x="1>A</text>'))).toBeNull();
    expect(unwrapPlate(wrap('<text =1>A</text>'))).toBeNull();
    expect(stripWorkAttributes('<text')).toBeNull();
  });

  it('reads unquoted values and bare attributes, and keeps comments as text', () => {
    expect(stripWorkAttributes('<g data-work=a hidden x=1>t</g><!-- c -->')).toBe('<g hidden x=1>t</g><!-- c -->');
    expect(stripWorkAttributes('a < b')).toBe('a < b');
  });

  it('rejects the real seed-42 plate with its names group moved inside an earlier group', () => {
    const svg = plate42.svg;
    const at = svg.indexOf('<g id="plate-names">');
    const prior = svg.lastIndexOf('</g>', at - 1);
    const moved = svg.slice(0, prior) + '<g id="plate-names">' + svg.slice(prior, at) + svg.slice(at + '<g id="plate-names">'.length);
    expect(moved.length).toBe(svg.length);
    expect(unwrapPlate(svg)).not.toBeNull();
    expect(unwrapPlate(moved)).toBeNull();
  });
});

describe('every letter in the ground keeps its resting size at a type scale (review F03)', () => {
  const t = LANDED_TUNERS;

  it('the corpus-floor caption is its own group, its caption scaled and its line not', () => {
    expect(plate42.svg).toContain(`<g id="plate-floor">${plate42.floor()}</g>`);
    expect(plate42.floor()).toBe(floorLayerSvg(t));
    expect(plate42.floor()).toContain('font-size="9.5"');
    const half = plate42.floor(0.5);
    expect(half).toContain('font-size="4.75"');
    expect(half).toContain('y="585"');
    const line = (/** @type {string} */ svg) => /<line[^>]*\/>/.exec(svg)?.[0];
    expect(line(half)).toBe(line(plate42.floor()));
    expect(floorLayerSvg({ ...t, floorMarkerOpacity: 0 }, 0.5)).toBe('');
  });

  it("the lake's name keeps its resting fit where the water, not the dial, sets it (seed 99)", () => {
    const plate99 = composePlate(indexer, UNFILTERED, 99);
    const rest = lakeNameAt(plate99.field, t);
    expect(rest).toBeTruthy();
    if (!rest) return;
    // At seed 99 the chord limits the name below the dial's 9 px.
    expect(rest.size).toBeLessThan(9 * t.lakeName);
    const half = lakeNameAt(plate99.field, t, 0.5);
    expect(half).toEqual({ ...rest, size: rest.size / 2, length: rest.length / 2 });
    expect(plate99.names(0.5)).toContain(`font-size="${(rest.size / 2).toFixed(2)}"`);
    expect(plate99.names()).toContain(`font-size="${rest.size.toFixed(2)}"`);
    expect(lakeNameLayerSvg(plate99.field, t, 0.5)).toContain(`font-size="${(rest.size / 2).toFixed(2)}"`);
  });
});
