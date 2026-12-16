/**
 * The line beneath the map (ho-08.67), on a virtual clock: the lines come in
 * order, each stands long enough to be read, and the last has its turn.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { beatsIn, createUnfolding, LAST_MS, LINES, LINE_MS, lineHtml } from '../src/unfolding.js';

function stage(html = '') {
  let now = 0;
  let id = 0;
  /** @type {Array<{ id: number, at: number, fn: () => void }>} */
  let timers = [];
  /** @type {Array<[number, string]>} what was shown, and when */
  const shown = [];
  const el = {
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = v;
      shown.push([now, v.replace(/<span data-leaving(?:="last")?>.*?<\/span>/, '').replace(/<[^>]+>/g, '')]);
    },
  };
  const clock = {
    now: () => now,
    later: (/** @type {() => void} */ fn, /** @type {number} */ ms) => { timers.push({ id: ++id, at: now + ms, fn }); return id; },
    clear: (/** @type {unknown} */ h) => { timers = timers.filter((t) => t.id !== h); },
  };
  const pass = (/** @type {number} */ ms) => {
    const end = now + ms;
    for (;;) {
      const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter((t) => t !== due);
      now = due.at;
      due.fn();
    }
    now = end;
  };
  const lines = () => shown.filter(([, text]) => text);
  return { el, pass, shown, lines, line: createUnfolding(el, clock), waiting: () => timers.length };
}
const L = LINES;

/** The catalog's own numbers of beats. */
const BEATS = { rises: 37, arrivals: 20 };

describe('the line beneath the map', () => {
  it('tells the drawing in order, in near equal parts, whatever its speed', () => {
    for (const total of [26000, 60000]) {
      const s = stage();
      s.line.begin(BEATS);
      for (let i = 0; i < 37; i++) { s.line.beat({ kind: 'rise' }); s.pass((total * 0.55) / 37); }
      s.line.phase('fill');
      s.line.beat({ kind: 'hold' });
      s.pass(total * 0.05);
      s.line.phase('writing');
      for (let i = 0; i < 20; i++) { s.line.beat({ kind: 'arrive' }); s.pass((total * 0.4) / 20); }
      s.line.phase('rest');
      s.pass(LAST_MS);
      expect(s.lines().map(([, text]) => text)).toEqual([L.world, L.mountains, L.rivers, L.lake, L.trails, L.towns, L.open]);
      const at = s.lines().map(([t]) => t);
      for (let i = 1; i < at.length; i++) {
        expect((at[i] - at[i - 1]) / total, `line ${i} at ${total}`).toBeGreaterThan(0.12);
        expect((at[i] - at[i - 1]) / total, `line ${i} at ${total}`).toBeLessThan(0.22);
      }
      expect(at[3] / total).toBeLessThanOrEqual(0.5); // the lake's, no later than half way
      expect(s.shown.at(-1)?.[1]).toBe(''); // and then it is gone
      expect(s.waiting()).toBe(0);
    }
  });

  it('a drawing too quick to read still gives each line its time, and the last comes next when it rests', () => {
    const s = stage();
    s.line.begin({ rises: 1, arrivals: 1 });
    s.line.beat({ kind: 'rise' });
    s.pass(LINE_MS - 1);
    expect(s.lines()).toHaveLength(1);
    s.pass(1);
    expect(s.lines().at(-1)?.[1]).toBe(L.mountains);
    s.line.phase('writing');
    s.line.phase('rest');
    s.pass(LINE_MS);
    expect(s.lines().map(([, text]) => text)).toEqual([L.world, L.mountains, L.open]);
  });

  it('the first line comes with the page, and is left as it stands', () => {
    const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(page).toContain(`<p class="unfolding" id="unfolding" aria-hidden="true">${lineHtml('', L.world)}</p>`);
    const s = stage(lineHtml('', L.world));
    s.line.begin(BEATS);
    expect(s.shown).toEqual([]);
  });

  it('another map begins the telling again, and nothing is left of the one before', () => {
    const s = stage();
    s.line.begin({ rises: 1, arrivals: 1 });
    s.line.beat({ kind: 'rise' });
    s.pass(LINE_MS + 10);
    s.line.begin(BEATS);
    s.pass(LINE_MS * 3);
    expect(s.lines().map(([, text]) => text)).toEqual([L.world, L.mountains, L.world]);
  });

  it('a map that comes straight to rest has the first line alone, until it stands', () => {
    const s = stage();
    s.line.wait();
    s.pass(LINE_MS * 3);
    expect(s.el.innerHTML).toBe(lineHtml('', L.world));
    s.line.clear();
    s.line.phase('rest');
    expect([s.el.innerHTML, s.waiting()]).toEqual(['', 0]);
  });

  it('one line leaves as the next arrives', () => {
    expect(lineHtml('a', 'b')).toBe('<span data-leaving>a</span><span>b</span>');
    expect(lineHtml('a', '')).toBe('<span data-leaving="last">a</span>'); // the last one, slowly
  });

  it("knows the real catalog's beats", () => {
    const { rises, arrivals } = beatsIn(createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'))));
    expect(rises).toBeGreaterThan(10);
    expect(arrivals).toBeGreaterThan(5);
  });
});
