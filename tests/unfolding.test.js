/**
 * The line beneath the map (ho-08.67), on a virtual clock: the lines come in
 * order, each stands long enough to be read, and the last has its turn.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { createUnfolding, LAST_MS, LINES, LINE_MS, lineHtml, risesIn } from '../src/unfolding.js';

function stage() {
  let now = 0;
  let id = 0;
  /** @type {Array<{ id: number, at: number, fn: () => void }>} */
  let timers = [];
  /** @type {Array<[number, string]>} what was shown, and when */
  const shown = [];
  let html = '';
  const el = {
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = v;
      shown.push([now, v.replace(/<span data-leaving>.*?<\/span>/, '').replace(/<[^>]+>/g, '')]);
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

describe('the line beneath the map', () => {
  it('tells the opening in order, each line long enough to be read', () => {
    const s = stage();
    s.line.begin(4);
    for (let i = 0; i < 4; i++) { s.pass(2400); s.line.beat({ kind: 'rise' }); }
    s.line.beat({ kind: 'hold' });
    s.line.phase('fill');
    s.pass(1700);
    s.line.phase('writing');
    s.pass(15000);
    s.line.beat({ kind: 'arrive' });
    s.line.phase('rest');
    s.pass(LAST_MS);
    expect(s.lines().map(([, text]) => text)).toEqual([L.world, L.mountains, L.rivers, L.lake, L.roads, L.towns, L.open]);
    const at = s.lines().map(([t]) => t);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(LINE_MS);
    expect(s.shown.at(-1)?.[1]).toBe(''); // and then it is gone
    expect(s.waiting()).toBe(0);
  });

  it('when the map rests first, the lines still waiting are let go and the last comes next', () => {
    const s = stage();
    s.line.begin(1);
    s.line.beat({ kind: 'rise' });
    s.line.phase('fill');
    s.line.phase('writing');
    s.pass(100);
    s.line.phase('rest');
    s.pass(LINE_MS);
    expect(s.lines().map(([, text]) => text)).toEqual([L.world, L.open]);
  });

  it('another map begins the telling again, and nothing is left of the one before', () => {
    const s = stage();
    s.line.begin(2);
    s.pass(LINE_MS + 10);
    s.line.begin(2);
    s.pass(LINE_MS - 1);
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
    expect(lineHtml('a', '')).toBe('<span data-leaving>a</span>');
  });

  it("knows how many beats the real catalog's mountains take", () => {
    const indexer = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));
    expect(risesIn(indexer)).toBeGreaterThan(10);
  });
});
