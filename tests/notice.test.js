/** The phone's notice (ho-08.66 Decision 3): once on a device, on a narrow screen alone, and again where storage is refused. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { NARROW, NOTICE_KEY, showNotice } from '../src/notice.js';

const device = (/** @type {Record<string, string>} */ held = {}) => ({
  held,
  getItem: (/** @type {string} */ k) => held[k] ?? null,
  setItem: (/** @type {string} */ k, /** @type {string} */ v) => { held[k] = v; },
});
/** A dialog that can be opened, and closed as its button or Escape closes it. */
const dialog = () => {
  /** @type {Array<() => void>} */
  const heard = [];
  return { showModal: vi.fn(), addEventListener: (/** @type {string} */ type, /** @type {any} */ fn) => { if (type === 'close') heard.push(fn); }, close: () => heard.forEach((fn) => fn()) };
};

describe('the notice', () => {
  it('is shown on a narrow screen until it has been closed there', () => {
    const storage = device();
    const first = dialog();
    expect(showNotice(first, { narrow: true, storage: () => storage })).toBe(true);
    expect(first.showModal).toHaveBeenCalledTimes(1);
    expect(storage.held).toEqual({});
    first.close();
    expect(storage.held).toEqual({ [NOTICE_KEY]: '1' });
    const second = dialog();
    expect(showNotice(second, { narrow: true, storage: () => storage })).toBe(false);
    expect(second.showModal).not.toHaveBeenCalled();
  });

  it('is not shown on a wide screen, and leaves no mark there', () => {
    const storage = device();
    const d = dialog();
    expect(showNotice(d, { narrow: false, storage: () => storage })).toBe(false);
    d.close();
    expect(storage.held).toEqual({});
  });

  it('shows every time where storage is refused, and does no harm', () => {
    const storage = () => { throw new Error('refused'); };
    for (let i = 0; i < 2; i++) {
      const d = dialog();
      expect(showNotice(d, { narrow: true, storage })).toBe(true);
      expect(() => d.close()).not.toThrow();
    }
  });

  it('stands in the page with its words and one button, and the width is the one styles.css uses', () => {
    const page = readFileSync('index.html', 'utf8').match(/<dialog[\s\S]*?<\/dialog>/)?.[0] ?? '';
    expect(page).toContain('This garden is made for a desktop. It works here, but the map is best on a larger screen.');
    expect(page.match(/<button/g)).toHaveLength(1);
    expect(page).toContain('method="dialog"');
    expect(readFileSync('styles.css', 'utf8')).toContain(`@media ${NARROW}`);
  });
});
