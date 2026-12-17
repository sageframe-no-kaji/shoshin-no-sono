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
} from '../src/plate.js';
import { matchesFilter } from '../src/filter.js';
import { chipVocabulary } from '../src/filters.js';
import { planRecede } from '../src/recede.js';
import { elevationLabelsSvg } from '../src/label-map.js';
import { corpusFloorSvg } from '../src/beacon-map.js';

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

describe('what the chips act on (ho-09)', () => {
  const { svg, marks, field, towns, monasteries, bridges } = plate42;
  const onMap = new Set([...field.peaks.map((p) => p.id), ...towns.map((x) => x.id)]);
  const all = (/** @type {RegExp} */ re) => [...svg.matchAll(re)].map((m) => m[1]);

  it('every road, trail, bridge and ridge line names two works on the map', () => {
    const ends = all(/data-ends="([^"]*)"/g);
    expect(ends.length).toBeGreaterThan(field.crests.length + 2 * bridges.length);
    for (const e of ends) {
      expect(e.split(' ')).toHaveLength(2);
      for (const id of e.split(' ')) expect(onMap.has(id), e).toBe(true);
    }
    for (const c of field.crests) expect(ends).toContain(`${c.aId} ${c.bId}`);
    for (const b of bridges) expect(ends).toContain(b.routeId.split(/[|→]/).join(' '));
    // None is drawn without its works: outside the named groups no route is left.
    const ground = svg.replace(/<defs>[\s\S]*?<\/defs>/g, '');
    const bare = ground.replace(/<g data-ends="[^"]*">[\s\S]*?<\/g>/g, '');
    expect(bare).not.toMatch(/class="bridge-/);
    expect(bare).not.toContain(featuresSvg(indexer, field, towns, LANDED_TUNERS).svg.match(/<path d="([^"]+)" fill="none" stroke="#2B2B2B"/)?.[1]);
  });

  it('every range name on the map names a range with works on it, the archipelago among them', () => {
    const ranges = all(/<text data-range="([^"]*)"/g);
    expect(ranges).toContain(ARCHIPELAGO);
    for (const id of ranges) expect(marks.ranges[id].some((w) => onMap.has(w)), id).toBe(true);
  });

  it('a monastery goes with its mountain', () => {
    expect(monasteries.length).toBeGreaterThan(0);
    for (const m of monasteries) expect(all(/data-work="([^"]*)" transform/g).filter((id) => id === m.id)).toHaveLength(2);
  });

  it('carries every drawn work, the names that found room, and survives being kept', () => {
    expect(new Set([...marks.mountains.map((m) => m.id), ...marks.towns])).toEqual(onMap);
    const named = new Set(all(/<(?:text|g) data-work="([^"]*)"(?=><text| x=)/g));
    expect(new Set(Object.keys(marks.placed))).toEqual(named);
    expect(JSON.parse(JSON.stringify(marks)).names.peaks).toHaveLength(field.peaks.length);
  });

  it('under any one chip, a matching work without a name takes one, and few find no room', () => {
    const vocabulary = chipVocabulary(indexer);
    const states = [
      ...vocabulary.types.map((x) => ({ ...UNFILTERED, types: [x] })),
      ...vocabulary.themes.map((x) => ({ ...UNFILTERED, themes: [x] })),
    ];
    for (const state of states) {
      const matching = new Set(indexer.works().filter((w) => onMap.has(w.id) && matchesFilter(w, state)).map((w) => w.id));
      const plan = planRecede(marks, matching);
      const added = [...plan.names.matchAll(/data-work="([^"]*)"/g)].map((m) => m[1]);
      for (const id of added) expect(matching.has(id) && !(id in marks.placed)).toBe(true);
      const without = [...matching].filter((id) => !(id in marks.placed) && !added.includes(id));
      // What ho-09 Decision 4 records over the eight gardens: two at most, and three under Writing.
      expect(without.length, JSON.stringify(state)).toBeLessThanOrEqual(JSON.stringify(state).includes('"types":["writing"]') ? 3 : 2);
    }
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

describe('the named groups inside the ground', () => {
  const t = LANDED_TUNERS;
  const { field, towns } = plate42;

  it('names the corpus floor, the elevations and the names, the names closing the ground', () => {
    for (const id of ['plate-floor', 'plate-elevations', 'plate-names']) expect(plate42.svg.match(new RegExp(`id="${id}"`, 'g'))).toHaveLength(1);
    expect(plate42.svg).toContain(`<g id="plate-floor">${corpusFloorSvg({ floorMarkerOpacity: t.floorMarkerOpacity })}</g>`);
    expect(plate42.svg).toContain(`<g id="plate-elevations">${elevationLabelsSvg(field.heightfield, { elevationScale: t.elevationScale })}</g>`);
    expect(plate42.svg).toContain(`<g id="plate-names">${namesLayerSvg(indexer, field, towns, t, LANDED_LAYERS)}</g></g><g id="plate-furniture">`);
  });

  it('the names are the lake, the ranges and the places, in that order', () => {
    expect(namesLayerSvg(indexer, field, towns, t, LANDED_LAYERS)).toBe(
      lakeNameLayerSvg(field, t) + rangeNamesSvg(indexer, field, t, LANDED_LAYERS, { works: true }) + placeNamesSvg(indexer, field, towns, t, LANDED_LAYERS, { works: true }),
    );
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
    // What ho-09 adds goes, and only in the shape it is added in.
    expect(unwrapPlate(wrap('<text data-range="r">R</text>', '', '<g id="plate-veil"></g><g data-ends="a b"><path d="M0 0"/></g>'))).toBe('<path d="M0 0"/><text>R</text><g/>');
    expect(unwrapPlate(wrap('', '', '<g id="plate-veil"><rect/></g>'))).toBeNull();
    expect(unwrapPlate(wrap('', '', '<g data-ends="a b" opacity="0.2"></g>'))).toBeNull();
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
