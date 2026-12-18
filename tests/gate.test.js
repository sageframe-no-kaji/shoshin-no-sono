import { describe, it, expect, vi } from 'vitest';
import { dialValues } from '../src/playground.js';
import { parseState, serializeState, parseSeed, parseRender, parseLayers, parseView, serializeView, parseDials, serializeDials, hasLayerKeys, createGate } from '../src/gate.js';

describe('the URL grammar (parse/serialize)', () => {
  it('parses a full door', () => {
    expect(parseState('?theme=craft,agency&media=writing&status=shipped')).toEqual({
      themes: ['craft', 'agency'],
      media: ['writing'],
      status: ['shipped'],
    });
  });

  it('parses empty and missing params to empty state', () => {
    expect(parseState('')).toEqual({ themes: [], media: [], status: [] });
    expect(parseState('?')).toEqual({ themes: [], media: [], status: [] });
  });

  it('ignores unknown params — future keys degrade gracefully', () => {
    expect(parseState('?focus=ho-system&seed=abc&theme=craft').themes).toEqual(['craft']);
  });

  it('tolerates messy commas', () => {
    expect(parseState('?theme=craft,,agency,').themes).toEqual(['craft', 'agency']);
  });

  it('serializes with literal commas and skips empty categories', () => {
    expect(
      serializeState({ themes: ['craft', 'agency'], media: [], status: ['shipped'] }),
    ).toBe('?theme=craft,agency&status=shipped');
    expect(serializeState({ themes: [], media: [], status: [] })).toBe('');
  });

  it('round-trips', () => {
    const state = { themes: ['craft'], media: ['software', 'writing'], status: [] };
    expect(parseState(serializeState(state))).toEqual(state);
  });
});

describe('the seed channel (parseSeed)', () => {
  it('parses an integer seed', () => {
    expect(parseSeed('?seed=12345')).toBe(12345);
    expect(parseSeed('?theme=craft&seed=42')).toBe(42);
  });

  it('returns null for missing, empty, or non-integer seeds', () => {
    expect(parseSeed('')).toBeNull();
    expect(parseSeed('?theme=craft')).toBeNull();
    expect(parseSeed('?seed=')).toBeNull();
    expect(parseSeed('?seed=abc')).toBeNull();
    expect(parseSeed('?seed=3.5')).toBeNull();
  });
});

/** A history state carrying a visit id, as the Gate pushes it. */
const VISIT = expect.objectContaining({ shoshinVisit: expect.any(String) });

/** A stub window whose history actually updates location, like the real one. */
function stubWindow(initialSearch = '') {
  /** @type {Record<string, Array<() => void>>} */
  const handlers = {};
  const win = {
    location: { pathname: '/', search: initialSearch, href: `http://local/${initialSearch}` },
    history: {
      /** @type {unknown} */
      state: undefined,
      pushState: vi.fn((/** @type {unknown} */ data, _unused, /** @type {string} */ url) => {
        win.history.state = data;
        const q = url.indexOf('?');
        win.location.search = q === -1 ? '' : url.slice(q);
        win.location.href = `http://local${url}`;
      }),
    },
    addEventListener: (/** @type {string} */ type, /** @type {() => void} */ cb) => {
      (handlers[type] ??= []).push(cb);
    },
    firePopstate: () => handlers['popstate']?.forEach((cb) => cb()),
  };
  return win;
}

describe('createGate over a stub window', () => {
  it('currentState reads the URL', () => {
    const gate = createGate(stubWindow('?theme=craft'));
    expect(gate.currentState().themes).toEqual(['craft']);
  });

  it('setState merges partials, pushes the URL, and notifies', () => {
    const win = stubWindow('?theme=craft');
    const gate = createGate(win);
    const seen = vi.fn();
    gate.onChange(seen);

    gate.setState({ media: ['writing'] });

    expect(win.history.pushState).toHaveBeenCalledWith(VISIT, '', '/?theme=craft&media=writing');
    expect(seen).toHaveBeenCalledWith({ themes: ['craft'], media: ['writing'], status: [] });
  });

  it('clearing a category drops it from the URL', () => {
    const win = stubWindow('?theme=craft&media=writing');
    const gate = createGate(win);
    gate.setState({ themes: [] });
    expect(win.location.search).toBe('?media=writing');
  });

  it('popstate (browser back) notifies with the restored state', () => {
    const win = stubWindow('?status=shipped');
    const gate = createGate(win);
    const seen = vi.fn();
    gate.onChange(seen);
    win.firePopstate();
    expect(seen).toHaveBeenCalledWith({ themes: [], media: [], status: ['shipped'] });
  });

  it('shareableURL returns the current door', () => {
    const win = stubWindow('');
    const gate = createGate(win);
    gate.setState({ themes: ['craft'] });
    expect(gate.shareableURL()).toBe('http://local/?theme=craft');
  });

  it('currentSeed reads the seed from the URL', () => {
    expect(createGate(stubWindow('?seed=777')).currentSeed()).toBe(777);
    expect(createGate(stubWindow('?theme=craft')).currentSeed()).toBeNull();
  });

  it('preserves an existing seed across filter changes', () => {
    const win = stubWindow('?seed=777&theme=craft');
    const gate = createGate(win);
    gate.setState({ media: ['writing'] });
    expect(win.location.search).toBe('?theme=craft&media=writing&seed=777');
    expect(gate.currentSeed()).toBe(777);
  });

  it('does not invent a seed when the URL carries none', () => {
    const win = stubWindow('?theme=craft');
    const gate = createGate(win);
    gate.setState({ media: ['writing'] });
    expect(win.location.search).toBe('?theme=craft&media=writing');
  });
});

describe('the render channel (parseRender, ho-A-6.0)', () => {
  it('parses ?render=hachure into the hachure mode', () => {
    expect(parseRender('?render=hachure')).toBe('hachure');
    expect(parseRender('?theme=craft&render=hachure')).toBe('hachure');
  });

  it('defaults to contour for missing or unrecognized values', () => {
    expect(parseRender('')).toBe('contour');
    expect(parseRender('?')).toBe('contour');
    expect(parseRender('?render=contour')).toBe('contour');
    expect(parseRender('?render=oil')).toBe('contour');
    expect(parseRender('?render=')).toBe('contour');
  });
});

describe('the layers channel (parseLayers, ho-A-6.1)', () => {
  it('defaults to iso-only when neither layer key nor render= is present', () => {
    expect(parseLayers('')).toEqual({ iso: true, hachure: false });
    expect(parseLayers('?theme=craft')).toEqual({ iso: true, hachure: false });
  });

  it('parses ?iso=1&hachure=1 to both-layers', () => {
    expect(parseLayers('?iso=1&hachure=1')).toEqual({ iso: true, hachure: true });
  });

  it('treats presence-without-value as truthy', () => {
    expect(parseLayers('?iso&hachure')).toEqual({ iso: true, hachure: true });
    expect(parseLayers('?iso=&hachure=')).toEqual({ iso: true, hachure: true });
  });

  it('respects iso=0 to disable the iso layer', () => {
    expect(parseLayers('?iso=0&hachure=1')).toEqual({ iso: false, hachure: true });
    expect(parseLayers('?iso=0')).toEqual({ iso: false, hachure: false });
  });

  it('falls back to ?render= when no new keys are present', () => {
    expect(parseLayers('?render=hachure')).toEqual({ iso: false, hachure: true });
    expect(parseLayers('?render=contour')).toEqual({ iso: true, hachure: false });
  });

  it('new grammar wins: ?render= is ignored when any new key is present', () => {
    // `?render=` says one mode, but the new keys take over with per-key
    // defaults (iso defaults true, hachure defaults false) when present.
    expect(parseLayers('?render=contour&hachure=1')).toEqual({ iso: true, hachure: true });
    expect(parseLayers('?render=hachure&iso=1')).toEqual({ iso: true, hachure: false });
    expect(parseLayers('?render=hachure&iso=0&hachure=1')).toEqual({ iso: false, hachure: true });
  });
});

describe('createGate layers state (ho-A-6.1)', () => {
  it('currentLayers reads the URL with per-key defaults', () => {
    expect(createGate(stubWindow('')).currentLayers()).toEqual({ iso: true, hachure: false });
    // ?hachure=1 alone → iso defaults true (the v1.0 visitor surface), hachure on.
    expect(createGate(stubWindow('?hachure=1')).currentLayers()).toEqual({ iso: true, hachure: true });
    expect(createGate(stubWindow('?iso=0&hachure=1')).currentLayers()).toEqual({ iso: false, hachure: true });
    expect(createGate(stubWindow('?iso=1&hachure=1')).currentLayers()).toEqual({ iso: true, hachure: true });
  });

  it('setLayers merges a partial and notifies', () => {
    const win = stubWindow('?theme=craft');
    const gate = createGate(win);
    const seen = vi.fn();
    gate.onChange(seen);
    gate.setLayers({ hachure: true });
    expect(win.location.search).toBe('?theme=craft&hachure=1');
    expect(gate.currentLayers()).toEqual({ iso: true, hachure: true });
    expect(seen).toHaveBeenCalled();
  });

  it('setLayers to the default ({iso:true, hachure:false}) drops layer keys from the URL', () => {
    const win = stubWindow('?theme=craft&hachure=1');
    const gate = createGate(win);
    gate.setLayers({ hachure: false });
    expect(win.location.search).toBe('?theme=craft');
  });

  it('preserves layers across filter changes', () => {
    const win = stubWindow('?iso=0&hachure=1&theme=craft');
    const gate = createGate(win);
    gate.setState({ media: ['writing'] });
    expect(win.location.search).toBe('?theme=craft&media=writing&iso=0&hachure=1');
    expect(gate.currentLayers()).toEqual({ iso: false, hachure: true });
  });

  it('preserves layers and seed together', () => {
    const win = stubWindow('?seed=42&hachure=1');
    const gate = createGate(win);
    gate.setState({ themes: ['craft'] });
    expect(win.location.search).toBe('?theme=craft&seed=42&hachure=1');
  });

  it('a legacy ?render=hachure URL load reads as {iso:false, hachure:true}', () => {
    const gate = createGate(stubWindow('?render=hachure'));
    expect(gate.currentLayers()).toEqual({ iso: false, hachure: true });
  });
});

describe('the view channel (ho-08.57, ho-08.59): the side and the search', () => {
  it('parses the side, the search as typed, and reads the retired fold as nothing', () => {
    expect(parseView('')).toEqual({ side: 'roads', q: '', work: null, zoom: false, table: false, seal: false });
    expect(parseView('?side=index')).toEqual({ side: 'index', q: '', work: null, zoom: false, table: false, seal: false });
    expect(parseView('?side=index&q=semantic%20search')).toEqual({ side: 'index', q: 'semantic search', work: null, zoom: false, table: false, seal: false });
    expect(parseView('?side=roads')).toMatchObject({ side: 'roads' });
    expect(parseView('?side=nowhere')).toMatchObject({ side: 'roads' });
    expect(parseView('?fold=1')).toEqual({ side: 'roads', q: '', work: null, zoom: false, table: false, seal: false });
    expect(parseView('?fold')).toEqual(parseView(''));
  });

  it('a search implies the index (Decision 5)', () => {
    expect(parseView('?q=a+b')).toEqual({ side: 'index', q: 'a b', work: null, zoom: false, table: false, seal: false });
    expect(parseView('?side=roads&q=zfs')).toMatchObject({ side: 'index', q: 'zfs' });
    // A search of blanks is none, and implies nothing.
    expect(parseView('?q=%20%20')).toMatchObject({ side: 'roads' });
  });

  it('serializes only what departs from the roads with no search', () => {
    expect(serializeView({ q: '' })).toEqual([]);
    expect(serializeView({ side: 'roads', q: '   ' })).toEqual([]);
    expect(serializeView({ side: 'index', q: '' })).toEqual(['side=index']);
    expect(serializeView({ side: 'index', q: 'hōzō & co' })).toEqual(['side=index', `q=${encodeURIComponent('hōzō & co')}`]);
    // A search names the index even where the caller did not.
    expect(serializeView({ q: 'zfs' })).toEqual(['side=index', 'q=zfs']);
    expect(parseView(`?${serializeView({ side: 'index', q: 'hōzō & co' }).join('&')}`)).toEqual({ side: 'index', q: 'hōzō & co', work: null, zoom: false, table: false, seal: false });
  });

  it('the view stays out of the filter state', () => {
    expect(parseState('?side=index&fold=1&q=craft&theme=care')).toEqual({ themes: ['care'], media: [], status: [] });
  });
});

describe('createGate view state (ho-08.57, ho-08.59)', () => {
  /** A stub window with replaceState too. @param {string} [search] */
  const withReplace = (search = '') => {
    const win = stubWindow(search);
    const replaceState = vi.fn((_d, _u, /** @type {string} */ url) => win.history.pushState(null, '', url));
    return Object.assign(win, { history: { ...win.history, replaceState } });
  };

  it('currentView reads the URL', () => {
    expect(createGate(stubWindow('?side=index&q=zfs')).currentView()).toEqual({ side: 'index', q: 'zfs', work: null, zoom: false, table: false, seal: false });
  });

  it('a turn to a side is a step in history, and notifies', () => {
    const win = withReplace('?theme=care&seed=7');
    const gate = createGate(win);
    const seen = vi.fn();
    gate.onChange(seen);
    gate.setView({ side: 'index' });
    expect(win.history.replaceState).not.toHaveBeenCalled();
    expect(win.location.search).toBe('?theme=care&side=index&seed=7');
    expect(seen).toHaveBeenCalledTimes(1);
    gate.setView({ side: 'roads', q: '' });
    expect(win.location.search).toBe('?theme=care&seed=7');
    expect(win.history.pushState).toHaveBeenCalledTimes(2);
  });

  it('a link to the index, searched, opens on it (Decision 5)', () => {
    const gate = createGate(stubWindow('?side=index&q=zfs'));
    expect(gate.currentView()).toMatchObject({ side: 'index', q: 'zfs' });
  });

  it('the retired fold does no harm, and is not written again', () => {
    const win = stubWindow('?fold=1&seed=3');
    const gate = createGate(win);
    expect(gate.currentView()).toEqual({ side: 'roads', q: '', work: null, zoom: false, table: false, seal: false });
    gate.setView({ work: 'shodo' });
    expect(win.location.search).toBe('?work=shodo&seed=3');
  });

  it('a search as typed replaces the history entry where the window can', () => {
    const win = withReplace('?side=index');
    const gate = createGate(win);
    gate.setView({ q: 'ho' }, { replace: true });
    expect(win.history.replaceState).toHaveBeenCalledWith(null, '', '/?side=index&q=ho');
    expect(gate.currentView()).toEqual({ side: 'index', q: 'ho', work: null, zoom: false, table: false, seal: false });
    // Emptying the field keeps the index: the side is written, not inferred.
    gate.setView({ q: '' }, { replace: true });
    expect(gate.currentView()).toEqual({ side: 'index', q: '', work: null, zoom: false, table: false, seal: false });
  });

  it('a window without replaceState pushes instead', () => {
    const win = stubWindow('');
    const gate = createGate(win);
    gate.setView({ q: 'ho' }, { replace: true });
    expect(win.history.pushState).toHaveBeenCalledWith(VISIT, '', '/?side=index&q=ho');
  });

  it('filter and layer changes keep the view', () => {
    const win = stubWindow('?side=index&q=zfs');
    const gate = createGate(win);
    gate.setState({ types: ['utility'] });
    expect(win.location.search).toBe('?type=utility&side=index&q=zfs');
    gate.setLayers({ hachure: true });
    expect(gate.currentView()).toEqual({ side: 'index', q: 'zfs', work: null, zoom: false, table: false, seal: false });
  });

  it('a chip pressed on the roads leaves the roads showing (Decision 3)', () => {
    const win = stubWindow('');
    const gate = createGate(win);
    gate.setState({ types: ['utility'] });
    expect(gate.currentView().side).toBe('roads');
    expect(win.location.search).toBe('?type=utility');
  });

  it('"Show all" clears the chips and the search in one step, keeping the side', () => {
    const win = stubWindow('?type=utility&theme=care&side=index&q=zfs');
    const gate = createGate(win);
    gate.setState({ types: [], themes: [] }, { q: '' });
    expect(win.history.pushState).toHaveBeenCalledTimes(1);
    expect(win.location.search).toBe('?side=index');
  });
});

describe('the selection (ho-08.58 Decision 4): the card and the zoom', () => {
  it('parses the work as written and the zoom presence-truthy', () => {
    expect(parseView('?work=shodo&zoom')).toEqual({ side: 'roads', q: '', work: 'shodo', zoom: true, table: false, seal: false });
    expect(parseView('?work=shodo&zoom=1')).toMatchObject({ work: 'shodo', zoom: true });
    expect(parseView('?work=shodo&zoom=0')).toMatchObject({ work: 'shodo', zoom: false });
    expect(parseView('?work=')).toMatchObject({ work: null });
    expect(parseView('?work=%20')).toMatchObject({ work: null });
    // An id the catalog does not hold is still read: the page judges it.
    expect(parseView('?work=no-such-work')).toMatchObject({ work: 'no-such-work' });
  });

  it('serializes the card and a bare zoom after the side and the search, and round-trips', () => {
    expect(serializeView({ q: '', work: 'shodo', zoom: true })).toEqual(['work=shodo', 'zoom']);
    expect(serializeView({ side: 'index', q: 'x', work: null, zoom: false })).toEqual(['side=index', 'q=x']);
    const view = { side: /** @type {const} */ ('index'), q: 'ho', work: 'a&b', zoom: true, table: true, seal: false };
    expect(parseView(`?${serializeView(view).join('&')}`)).toEqual(view);
  });

  it('the selection stays out of the filter state', () => {
    expect(parseState('?work=shodo&zoom&theme=care')).toEqual({ themes: ['care'], media: [], status: [] });
  });

  it('opening a card is a step in history, keeping the filters, the side and the seed', () => {
    const win = stubWindow('?theme=care&side=index&seed=7');
    const gate = createGate(win);
    const seen = vi.fn();
    gate.onChange(seen);
    gate.setView({ work: 'shodo' });
    expect(win.location.search).toBe('?theme=care&side=index&work=shodo&seed=7');
    gate.setView({ zoom: true });
    expect(win.location.search).toBe('?theme=care&side=index&work=shodo&zoom&seed=7');
    expect(win.history.pushState).toHaveBeenCalledTimes(2);
    expect(seen).toHaveBeenCalledTimes(2);
    // Closing the card returns to the side that opened it (Decision 4).
    gate.setView({ work: null, zoom: false });
    expect(win.location.search).toBe('?theme=care&side=index&seed=7');
  });

  it('a chip keeps the open card', () => {
    const win = stubWindow('?work=shodo&zoom');
    const gate = createGate(win);
    gate.setState({ themes: ['craft'] });
    expect(win.location.search).toBe('?theme=craft&work=shodo&zoom');
    expect(gate.currentView()).toEqual({ side: 'roads', q: '', work: 'shodo', zoom: true, table: false, seal: false });
  });
});

describe('whether the URL names the layers (review F09)', () => {
  it('reads iso, hachure and render by exact name', () => {
    expect(hasLayerKeys('')).toBe(false);
    expect(hasLayerKeys('?iso=0')).toBe(true);
    expect(hasLayerKeys('?seed=1&hachure')).toBe(true);
    expect(hasLayerKeys('?render=contour')).toBe(true);
    expect(hasLayerKeys('?render-mode=x')).toBe(false);
    expect(hasLayerKeys('?isolate=1&hachures=1')).toBe(false);
  });

  it('the Gate answers for its window', () => {
    expect(createGate(stubWindow('?render-mode=x')).layersInURL()).toBe(false);
    expect(createGate(stubWindow('?theme=care&iso=1')).layersInURL()).toBe(true);
  });
});

describe('each history entry carries its own visit (review F04, pass 2)', () => {
  it('a push names a fresh visit; the arrival has none', () => {
    const win = stubWindow('?seed=99');
    const gate = createGate(win);
    expect(gate.currentVisit()).toBeNull();
    gate.setView({ work: 'sutra' });
    const first = gate.currentVisit();
    gate.setView({ work: null });
    gate.setView({ work: 'sutra' });
    const second = gate.currentVisit();
    expect(first).toEqual(expect.any(String));
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });

  it('a replace keeps the visit of its entry', () => {
    /** @type {any} */
    const win = stubWindow('');
    win.history.replaceState = vi.fn((/** @type {unknown} */ data, _u, /** @type {string} */ url) => {
      win.history.state = data;
      win.location.search = url.slice(url.indexOf('?'));
    });
    const gate = createGate(win);
    gate.setView({ work: 'shodo' });
    const visit = gate.currentVisit();
    gate.setView({ q: 'h' }, { replace: true });
    expect(gate.currentVisit()).toBe(visit);
    expect(win.location.search).toBe('?side=index&q=h&work=shodo');
  });

  it('back brings back the visit of its entry, with its state', () => {
    const win = stubWindow('');
    const gate = createGate(win);
    gate.setView({ work: 'a' });
    const a = /** @type {any} */ (win.history.state);
    gate.setView({ work: 'b' });
    // The browser restores the entry's state on popstate.
    win.history.state = a;
    win.location.search = '?work=a';
    win.firePopstate();
    expect(gate.currentVisit()).toBe(a.shoshinVisit);
  });

  it('a state the Gate did not write names no visit', () => {
    const win = stubWindow('');
    const gate = createGate(win);
    win.history.state = { other: 1 };
    expect(gate.currentVisit()).toBeNull();
    win.history.state = { shoshinVisit: 7 };
    expect(gate.currentVisit()).toBeNull();
  });
});

describe('the doors that choose (ho-08.64 Decision 8)', () => {
  it('ride beside the type and theme chips, and only when chosen', () => {
    expect(parseState('?doors=software,method&type=utility')).toEqual({ themes: [], media: [], status: [], types: ['utility'], doors: ['software', 'method'] });
    expect(parseState('')).not.toHaveProperty('doors');
    expect(serializeState({ themes: ['care'], media: [], status: [], doors: ['writing'] })).toBe('?theme=care&doors=writing');
    expect(serializeState({ themes: [], media: [], status: [], doors: [] })).toBe('');
  });

  it('are chosen in the same step as the turn to the index, and cleared by "Show all"', () => {
    const win = stubWindow('?theme=care');
    const gate = createGate(win);
    gate.setState({ doors: ['method'] }, { side: 'index' });
    expect(win.history.pushState).toHaveBeenCalledTimes(1);
    expect(win.location.search).toBe('?theme=care&doors=method&side=index');
    gate.setState({ types: [], themes: [], doors: [] }, { q: '' });
    expect(win.location.search).toBe('?side=index');
  });
});

describe("the Cartographer's Table in the URL (ho-08.64 Decision 5)", () => {
  /** A stub window whose replaceState keeps the entry's state, as a browser's does. @param {string} [search] */
  const withReplace = (search = '') => {
    /** @type {any} */
    const win = stubWindow(search);
    win.history.replaceState = vi.fn((/** @type {unknown} */ data, _u, /** @type {string} */ url) => {
      win.history.state = data;
      win.location.search = url.slice(url.indexOf('?'));
    });
    return win;
  };

  it('reads the Table presence-truthy, over whatever the front faces say', () => {
    expect(parseView('?table')).toMatchObject({ table: true, side: 'roads', work: null });
    expect(parseView('?table=0')).toMatchObject({ table: false });
    expect(parseView('?side=index&work=shodo&zoom&table')).toEqual({ side: 'index', q: '', work: 'shodo', zoom: true, table: true, seal: false });
    expect(serializeView({ side: 'index', q: '', work: 'shodo', zoom: true, table: true })).toEqual(['side=index', 'work=shodo', 'zoom', 'table']);
  });

  it('turning to the Table and back is two steps in history and changes nothing else', () => {
    const win = stubWindow('?theme=craft&side=index&work=shodo&zoom&seed=42');
    const gate = createGate(win);
    gate.openTable();
    expect(win.location.search).toBe('?theme=craft&side=index&work=shodo&zoom&table&seed=42');
    gate.setView({ table: false });
    expect(win.location.search).toBe('?theme=craft&side=index&work=shodo&zoom&seed=42');
    expect(win.history.pushState).toHaveBeenCalledTimes(2);
  });

  it("keeps the Table's seed apart from the map's", () => {
    const win = withReplace('?table&seed=42');
    const gate = createGate(win);
    expect(gate.currentDials().seed).toBe(11);
    gate.setDials({ ...gate.currentDials(), seed: 987, gap: 0.3 });
    expect(win.location.search).toBe('?table&seed=42&t.seed=987&t.gap=0.3');
    expect(gate.currentSeed()).toBe(42);
    expect(gate.currentDials()).toMatchObject({ seed: 987, gap: 0.3 });
    // A dial is set in place: back does not walk it stop by stop.
    expect(win.history.pushState).not.toHaveBeenCalled();
  });

  it('turning back leaves the dials, and so does every other write', () => {
    const win = withReplace('?table&t.seed=5&t.water=0');
    const gate = createGate(win);
    gate.setView({ table: false });
    expect(win.location.search).toBe('?t.seed=5&t.water=0');
    gate.setState({ themes: ['care'] });
    gate.setView({ work: 'shodo' });
    gate.setLayers({ hachure: true });
    expect(win.location.search).toBe('?theme=care&work=shodo&hachure=1&t.seed=5&t.water=0');
    gate.openTable();
    expect(gate.currentDials()).toEqual({ ...dialValues(), seed: 5, water: 0 });
  });

  it('a dial away from its stops reads as it landed, and a reset still names the seed', () => {
    expect(parseDials('?seed=5&gap=0.3')).toBeNull();
    expect(parseDials('?t.seed=-1&t.rough=Infinity&t.sea=99')).toEqual(dialValues());
    expect(serializeDials(null)).toEqual([]);
    expect(serializeDials(dialValues())).toEqual(['t.seed=11']);
    expect(serializeDials({ ...dialValues(), seed: 9, strokes: 0 })).toEqual(['t.seed=9', 't.strokes=0']);
    const moved = { ...dialValues(), seed: 9, 'river-width': 1.5 };
    expect(parseDials(`?${serializeDials(moved).join('&')}`)).toEqual(moved);
  });

  it('opens where it was left when its entry is from before the dials moved', () => {
    const left = { ...dialValues(), gap: 0.3 };
    const back = stubWindow('?theme=care');
    createGate(back).openTable(left);
    expect(back.location.search).toBe('?theme=care&table&t.seed=11&t.gap=0.3');
    // Dials in the URL win; a Table left as it landed writes none.
    const named = stubWindow('?t.seed=8');
    createGate(named).openTable(left);
    expect(named.location.search).toBe('?table&t.seed=8');
    const fresh = stubWindow('');
    createGate(fresh).openTable(dialValues());
    expect(fresh.location.search).toBe('?table');
  });
});

describe('a chip that turns the column to Search (ho-08.65)', () => {
  it('is one step in history: the filter, the side and the closed card together, the seed kept', () => {
    const win = stubWindow('?work=shodo&zoom&seed=42');
    const gate = createGate(win);
    const seen = vi.fn();
    gate.onChange(seen);
    gate.setState({ themes: ['care'] }, { side: 'index', work: null, zoom: false, table: false });
    expect(win.history.pushState).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(win.location.search).toBe('?theme=care&side=index&seed=42');
  });
});

describe('a new map takes the seed out of the address (ho-08.67)', () => {
  /** A stub window that keeps its entries, as a browser does. @param {string} search */
  const tab = (search) => {
    const location = { pathname: '/', search, href: `https://sageframe.net/${search}` };
    const go = (/** @type {unknown} */ state, /** @type {string} */ url) => {
      win.history.state = state;
      location.search = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    };
    const win = {
      location,
      history: {
        state: /** @type {unknown} */ ({ kept: true }),
        pushState: vi.fn((/** @type {unknown} */ s, /** @type {string} */ _u, /** @type {string} */ url) => go(s, url)),
        replaceState: vi.fn((/** @type {unknown} */ s, /** @type {string} */ _u, /** @type {string} */ url) => go(s, url)),
      },
      addEventListener: () => undefined,
    };
    return win;
  };

  it('in place, with the view asked for, and leaves the rest of the address alone', () => {
    const win = tab('?theme=craft&work=palana&zoom=1&seed=7');
    const gate = createGate(win);
    const heard = vi.fn();
    gate.onChange(heard);
    const before = gate.currentView();
    gate.dropSeed({ zoom: false });
    expect(gate.currentSeed()).toBeNull();
    expect(gate.currentState().themes).toEqual(['craft']);
    expect(gate.currentView()).toEqual({ ...before, zoom: false });
    expect(win.history.pushState).not.toHaveBeenCalled();
    expect(win.history.state).toEqual({ kept: true });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('and does no harm where the address names none', () => {
    const win = tab('?theme=craft');
    const gate = createGate(win);
    gate.dropSeed();
    expect(win.location.search).toBe('?theme=craft');
  });
});

describe('leaving the page (ho-09)', () => {
  const at = (/** @type {string} */ href) => {
    const win = stubWindow('');
    win.location.href = href;
    const assign = vi.fn();
    return { gate: createGate({ ...win, location: { ...win.location, assign } }), assign };
  };

  it('another page of the site leads away; this one under another choice does not, nor does anyone else\'s', () => {
    const { gate } = at('https://sageframe.net/index.html?theme=craft');
    expect(gate.leadsAway('https://sageframe.net/about.html')).toBe(true);
    expect(gate.leadsAway('about.html')).toBe(true);
    expect(gate.leadsAway('index.html?table')).toBe(false);
    expect(gate.leadsAway('https://example.org/about.html')).toBe(false);
  });

  it('goes where it is told', () => {
    const { gate, assign } = at('https://sageframe.net/');
    gate.leave('https://sageframe.net/about.html');
    expect(assign).toHaveBeenCalledExactlyOnceWith('https://sageframe.net/about.html');
  });
});

describe('the seal (ho-09.1)', () => {
  it('reads `seal` presence-truthy, and writes it bare, before the Table', () => {
    expect(parseView('?seal')).toMatchObject({ seal: true, side: 'roads', work: null });
    expect(parseView('?seal=1')).toMatchObject({ seal: true });
    expect(parseView('?seal=0')).toMatchObject({ seal: false });
    expect(parseView('?work=shodo&zoom&seal&table')).toMatchObject({ work: 'shodo', zoom: true, seal: true, table: true });
    expect(serializeView({ side: 'roads', q: '', seal: true })).toEqual(['seal']);
    expect(serializeView({ side: 'index', q: '', work: 'shodo', zoom: true, seal: true, table: true })).toEqual(['side=index', 'work=shodo', 'zoom', 'seal', 'table']);
    expect(serializeView({ side: 'roads', q: '', seal: false })).toEqual([]);
  });

  it('opening it is a step in history over what the column showed; closing it goes back to that', () => {
    const win = stubWindow('?theme=craft&work=shodo&zoom&seed=42');
    const gate = createGate(win);
    gate.setView({ seal: true });
    expect(win.location.search).toBe('?theme=craft&work=shodo&zoom&seal&seed=42');
    expect(gate.currentView()).toMatchObject({ work: 'shodo', zoom: true, seal: true });
    gate.setView({ seal: false });
    expect(win.location.search).toBe('?theme=craft&work=shodo&zoom&seed=42');
    expect(win.history.pushState).toHaveBeenCalledTimes(2);
  });

  it('stays under the Table, and through a chip and a zoom; the side chips take it away', () => {
    const win = stubWindow('?seal');
    const gate = createGate(win);
    gate.openTable();
    expect(gate.currentView()).toMatchObject({ seal: true, table: true });
    gate.setView({ table: false });
    gate.setState({ themes: ['care'] }, { zoom: false });
    expect(gate.currentView()).toMatchObject({ seal: true });
    gate.setView({ side: 'roads', q: '', work: null, zoom: false, table: false, seal: false });
    expect(win.location.search).toBe('?theme=care');
  });
});
