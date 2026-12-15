/**
 * The opening player (ho-08.56 Decision 3a), played on a fake surface by a
 * virtual clock. Its beats are the plan's, in order; its last frame is the
 * resting plate; reduced motion and an empty plan go straight there; a cancel
 * stops it where it stands. That its frames and timings are the tester's from
 * before the move is proven by tests/opening.trace.test.js.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { computeField } from '../src/cartographer.js';
import { buildEmergenceTimeline, emergencePlan } from '../src/emergence.js';
import { LANDED_TUNERS, fieldOptsFor } from '../src/landed.js';
import { composePlate, LANDED_LAYERS } from '../src/plate.js';
import {
  playOpening,
  openingSteps,
  floorStep,
  openingLayersSvg,
  crossFadeSvg,
  buildMs,
  townsFrameSvg,
  lakeNameFadeSvg,
  peakNameSvg,
  stepFrameSvg,
  fillFrameSvg,
  writingTerrainSvg,
  TOWN_GAP_MS,
} from '../src/opening-player.js';

// Each plate is a full field and settlement pass: seconds alone, longer
// under the hook's coverage run with every other file in parallel.
vi.setConfig({ testTimeout: 480_000 }); // ho-08.635: the file took 120 s on a quiet machine, under coverage; a limit at least four times that

const indexer = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));
const STATE = { themes: [], media: [], status: [] };
const SEED = 42;
const timeline = buildEmergenceTimeline(indexer);

/** A virtual clock: timers and frames run in time order when `run` is called. */
const virtualClock = () => {
  let now = 0;
  let n = 0;
  /** @type {{ at: number, n: number, fn: () => void }[]} */
  let queue = [];
  /** @type {number[]} */
  const delays = [];
  const clock = {
    now: () => now,
    later: (/** @type {() => void} */ fn, /** @type {number} */ ms) => {
      delays.push(ms);
      const item = { at: now + ms, n: ++n, fn };
      queue.push(item);
      return item;
    },
    clear: (/** @type {unknown} */ h) => {
      queue = queue.filter((q) => q !== h);
    },
    frame: (/** @type {() => void} */ fn) => {
      const item = { at: now + 16, n: ++n, fn };
      queue.push(item);
      return item;
    },
  };
  /** Run until nothing is pending, or `stop` says so. @param {() => boolean} [stop] */
  const run = (stop = () => false) => {
    while (queue.length > 0 && !stop()) {
      queue.sort((a, b) => a.at - b.at || a.n - b.n);
      const next = /** @type {{ at: number, fn: () => void }} */ (queue.shift());
      now = next.at;
      next.fn();
    }
  };
  return { clock, run, delays, pending: () => queue.length };
};

/** A fake surface: an element whose children are the ids its markup holds. */
const fakeSurface = (/** @type {{ drop?: boolean }} */ opts = {}) => {
  /** @param {string} name */
  const element = (name) => {
    let html = '';
    /** @type {Map<string, any>} */
    let kids = new Map();
    /** @type {string[]} */
    const attrs = [];
    const el = {
      name,
      attrs,
      get innerHTML() {
        return html;
      },
      set innerHTML(v) {
        html = opts.drop ? '' : v;
        kids = new Map();
      },
      insertAdjacentHTML(/** @type {string} */ _w, /** @type {string} */ v) {
        html += v;
      },
      setAttribute(/** @type {string} */ k, /** @type {string} */ v) {
        attrs.push(`${k}=${v}`);
      },
      querySelector(/** @type {string} */ sel) {
        const id = sel.replace(/^#/, '').split(' ')[0];
        if (!html.includes(`id="${id}"`)) return null;
        if (!kids.has(sel)) kids.set(sel, element(sel));
        return kids.get(sel);
      },
    };
    return el;
  };
  return element('map');
};

/**
 * Play an opening to its end, recording what it reports.
 * @param {Partial<import('../src/opening-player.js').OpeningOpts>} [over]
 * @param {{ drop?: boolean }} [surfaceOpts]
 */
const play = (over = {}, surfaceOpts = {}) => {
  const surface = fakeSurface(surfaceOpts);
  const vc = virtualClock();
  /** @type {string[]} */
  const phases = [];
  /** @type {import('../src/emergence.js').EmergenceStep[]} */
  const beats = [];
  /** @type {any[]} */
  const frozen = [];
  /** @type {import('../src/plate.js').Plate[]} */
  const rests = [];
  const handle = playOpening(/** @type {any} — the fake surface stands in for the map's <svg> */ (surface), {
    indexer,
    state: STATE,
    seed: SEED,
    dials: LANDED_TUNERS,
    layers: LANDED_LAYERS,
    writing: true,
    reducedMotion: false,
    clock: vc.clock,
    onPhase: (p) => phases.push(p),
    onBeat: (s) => beats.push(s),
    onFrozen: (f) => frozen.push(f),
    onRest: (p) => rests.push(p),
    ...over,
  });
  return { surface, vc, phases, beats, frozen, rests, handle };
};

describe('playOpening — the whole opening', () => {
  const run = play();
  run.vc.run();

  it('plays the beats the plan gives, in order: the world, then the writing', () => {
    const { worldSteps, writeSteps } = openingSteps(emergencePlan(timeline), true);
    expect(worldSteps.length).toBeGreaterThan(0);
    expect(writeSteps.length).toBeGreaterThan(0);
    expect(run.beats.map((s) => s.index)).toEqual([...worldSteps, ...writeSteps].map((s) => s.index));
  });

  it('rises, fills, writes and comes to rest', () => {
    expect(run.phases).toEqual(['rise', 'fill', 'writing', 'rest']);
    expect(run.frozen).toHaveLength(1);
    expect(run.frozen[0].towns.length).toBeGreaterThan(0);
  });

  it('ends on the resting plate', () => {
    const plate = composePlate(indexer, STATE, SEED);
    expect(run.surface.innerHTML).toBe(plate.svg);
    expect(run.rests).toHaveLength(1);
    expect(run.rests[0].svg).toBe(plate.svg);
    expect(run.vc.pending()).toBe(0);
  });

  it('keeps the beat timings of the dials', () => {
    const t = LANDED_TUNERS;
    const allowed = new Set([t.beatMs, t.holdMs, t.fadeMs, TOWN_GAP_MS]);
    for (const d of run.vc.delays) expect(allowed.has(d)).toBe(true);
    expect(run.vc.delays[run.vc.delays.length - 1]).toBe(t.fadeMs);
  });
});

describe('playOpening — short ways through', () => {
  /** The real timeline, trimmed so a play is quick. */
  const short = { ...timeline, world: timeline.world.slice(0, 2), writing: timeline.writing.slice(0, 2) };

  it('goes straight to the plate under reduced motion', () => {
    const r = play({ reducedMotion: true });
    expect(r.phases).toEqual(['rest']);
    expect(r.surface.innerHTML).toBe(composePlate(indexer, STATE, SEED).svg);
    expect(r.vc.pending()).toBe(0);
  });

  it('goes straight to the plate with nothing to play', () => {
    const r = play({ timeline: { ...timeline, world: [], writing: [] } });
    expect(r.phases).toEqual(['rest']);
    expect(r.beats).toEqual([]);
  });

  it('goes straight to the plate when the surface drops its layers', () => {
    const r = play({ timeline: short }, { drop: true });
    expect(r.phases).toEqual(['rest']);
  });

  it('builds the writing at once when no world rises', () => {
    const r = play({ timeline: { ...short, world: [] } });
    r.vc.run();
    expect(r.phases).toEqual(['rise', 'writing', 'rest']);
    expect(r.beats.every((s) => s.kind === 'arrive')).toBe(true);
  });

  it('writes nothing with the writing off, and rests on the townless plate', () => {
    const r = play({ timeline: short, writing: false });
    r.vc.run();
    expect(r.beats.some((s) => s.kind === 'arrive')).toBe(false);
    expect(r.frozen[0].towns).toEqual([]);
    expect(r.surface.innerHTML).toBe(composePlate(indexer, STATE, SEED, { writing: false }).svg);
  });

  it('skips the fill with the water off', () => {
    const r = play({ timeline: short, dials: { ...LANDED_TUNERS, rivers: 0 } });
    r.vc.run();
    expect(r.phases).toEqual(['rise', 'writing', 'rest']);
  });

  it('lays the caller overlay over every frame', () => {
    const r = play({ timeline: short, overlay: (peaks) => `<g class="dots">${peaks.length}</g>` });
    const terr = r.surface.querySelector('#emgTerr');
    expect(terr.innerHTML).toContain('class="dots"');
    r.vc.run();
    expect(r.surface.innerHTML).not.toContain('class="dots"'); // the plate is the caller's to mark
  });

  it('names its clip paths by the run it is given, or counts its own', () => {
    const given = play({ timeline: short, run: 7 });
    given.vc.run(() => given.phases.includes('fill'));
    expect(given.surface.querySelector('#emgTerr').innerHTML).toContain('id="emgFill7-0"');
    const counted = play({ timeline: short });
    counted.vc.run(() => counted.phases.includes('fill'));
    expect(counted.surface.querySelector('#emgTerr').innerHTML).toMatch(/id="emgFill\d+-0"/);
  });

  it('stops where it stands on cancel', () => {
    const r = play({ timeline: short });
    r.vc.run(() => r.beats.length >= 1);
    r.handle.cancel();
    const beats = r.beats.length;
    r.vc.run();
    expect(r.beats).toHaveLength(beats);
    expect(r.rests).toEqual([]);
    expect(r.phases).not.toContain('rest');
  });

  it('stops in the fill and in the writing on cancel', () => {
    const inFill = play({ timeline: short });
    inFill.vc.run(() => inFill.phases.includes('fill'));
    inFill.handle.cancel();
    inFill.vc.run();
    expect(inFill.phases).toEqual(['rise', 'fill']);
    const inWriting = play({ timeline: short });
    inWriting.vc.run(() => inWriting.beats.some((s) => s.kind === 'arrive'));
    inWriting.handle.cancel();
    inWriting.vc.run();
    expect(inWriting.rests).toEqual([]);
    // A cancel with nothing pending is harmless.
    inWriting.handle.cancel();
  });

  it('runs without its callbacks', () => {
    const surface = fakeSurface();
    const vc = virtualClock();
    playOpening(/** @type {any} — the fake surface */ (surface), {
      indexer,
      state: STATE,
      seed: SEED,
      dials: LANDED_TUNERS,
      layers: LANDED_LAYERS,
      writing: true,
      reducedMotion: false,
      clock: vc.clock,
      timeline: short,
    });
    vc.run();
    expect(surface.innerHTML).toBe(composePlate(indexer, STATE, SEED).svg);
  });
});

describe('the frames', () => {
  const t = LANDED_TUNERS;
  const final = computeField(indexer, STATE, SEED, fieldOptsFor(t));

  it('openingSteps splits the plan, writing or not', () => {
    const plan = emergencePlan(timeline);
    const on = openingSteps(plan, true);
    const off = openingSteps(plan, false);
    expect(on.worldSteps.every((s) => s.kind === 'rise' || s.kind === 'hold')).toBe(true);
    expect(on.writeSteps.every((s) => s.kind === 'arrive')).toBe(true);
    expect(off.writeSteps).toEqual([]);
    expect(off.worldSteps).toEqual(on.worldSteps);
  });

  it('floorStep holds the floor and nothing risen', () => {
    const f = floorStep(timeline);
    expect(f.index).toBe(-1);
    expect([...f.peakScale]).toEqual(timeline.floorIds);
    expect(f.ids).toEqual([]);
  });

  it('openingLayersSvg carries the glow filter only with hachures', () => {
    expect(openingLayersSvg(t, { iso: true, hachure: true })).toContain('lblglow');
    expect(openingLayersSvg(t, { iso: true, hachure: false })).toBe('<g id="emgTerr"></g><g id="emgTowns"></g><g id="emgNames"></g>');
  });

  it('crossFadeSvg fades the new frame over the last, or sets it plain', () => {
    expect(crossFadeSvg('<a/>', '<b/>', true, t)).toBe(`<g><a/></g><g style="animation:emgIn ${t.fadeMs}ms ease-out;"><b/></g>`);
    expect(crossFadeSvg('<a/>', '<b/>', false, t)).toBe('<b/>');
  });

  it('buildMs scales with the houses and never falls under 1 ms', () => {
    const town = /** @type {any} — only blocks is read */ ({ blocks: [1, 2, 3] });
    const byId = new Map([['a', town]]);
    expect(buildMs(['a'], byId, 10)).toBe(30);
    expect(buildMs(['missing'], byId, 10)).toBe(10);
    expect(buildMs([], byId, 0)).toBe(1);
  });

  it('townsFrameSvg draws the built towns whole and skips an unknown id', () => {
    const { towns } = composePlate(indexer, STATE, SEED);
    const byId = new Map(towns.map((x) => [x.id, x]));
    const frame = townsFrameSvg([towns[0]], [towns[1].id, 'missing'], byId, 0.5, t, LANDED_LAYERS);
    expect(frame.match(/translate\(/g)?.length).toBeGreaterThanOrEqual(2);
    expect(townsFrameSvg([], ['missing'], byId, 1, t, LANDED_LAYERS)).toBe('');
  });

  it('lakeNameFadeSvg is empty with the water off', () => {
    expect(lakeNameFadeSvg(final, t)).toContain('animation:emgIn');
    expect(lakeNameFadeSvg(final, { ...t, rivers: 0 })).toBe('');
  });

  it('peakNameSvg sets an island name small and skips a peak with no work', () => {
    const p = final.peaks[0];
    const islands = new Set([p.id]);
    const big = peakNameSvg(indexer, p, t, LANDED_LAYERS, new Set());
    const small = peakNameSvg(indexer, p, t, LANDED_LAYERS, islands);
    const size = (/** @type {string} */ s) => Number(/font-size="([\d.]+)"/.exec(s)?.[1]);
    expect(size(small)).toBeLessThan(size(big));
    expect(peakNameSvg(indexer, { ...p, id: 'no-such-work' }, t, LANDED_LAYERS, islands)).toBe('');
  });

  it('the frames take an overlay, and do without one', () => {
    const step = emergencePlan(timeline)[0];
    const dots = () => '<g class="dots"/>';
    expect(stepFrameSvg(indexer, STATE, SEED, step, final, t, LANDED_LAYERS, dots).svg).toContain('class="dots"');
    expect(stepFrameSvg(indexer, STATE, SEED, step, final, t, LANDED_LAYERS).svg).not.toContain('class="dots"');
    expect(fillFrameSvg(final, step, 'x', t, LANDED_LAYERS, SEED, dots).svg).toContain('class="dots"');
    const { towns, monasteries } = composePlate(indexer, STATE, SEED);
    expect(writingTerrainSvg(indexer, final, towns, monasteries, t, LANDED_LAYERS, SEED, dots).svg).toContain('class="dots"');
    expect(writingTerrainSvg(indexer, final, towns, monasteries, t, { iso: false, hachure: true }, SEED).svg).not.toContain('class="dots"');
  });

  it('the fill frame clips each body of water by its own id', () => {
    const { clipIds, fills, svg } = fillFrameSvg(final, emergencePlan(timeline)[0], 'emgFill3', t, LANDED_LAYERS, SEED);
    expect(clipIds).toHaveLength(fills.length);
    for (const id of clipIds) expect(svg).toContain(`<clipPath id="${id}">`);
  });
});

describe('purity', () => {
  it('src/opening-player.js names no browser global', () => {
    const code = readFileSync(new URL('../src/opening-player.js', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const name of ['window', 'document', 'localStorage', 'location', 'history', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', 'performance', 'matchMedia', 'fetch']) {
      expect(code).not.toMatch(new RegExp(`\\b${name}\\b`));
    }
  });
});
