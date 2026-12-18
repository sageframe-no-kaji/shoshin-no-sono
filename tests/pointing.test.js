import { afterEach, expect, it, vi } from 'vitest';
import { createPointing, marksChip, REST_MS } from '../src/pointing.js';

const work = /** @type {const} */ ({ kind: 'work', id: 'a' });
const line = /** @type {const} */ ({ kind: 'ends', key: 'a b', ridge: false });

afterEach(() => { vi.useRealTimers(); });

it('rests on entry and exit and ignores a crossing or motion within a work', () => {
  vi.useFakeTimers();
  const show = vi.fn();
  const pointer = createPointing(show);
  pointer.point(line);
  pointer.point(work);
  vi.advanceTimersByTime(REST_MS - 1);
  pointer.point({ ...work });
  expect(show).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(show.mock.calls).toEqual([[work]]);
  pointer.point(null);
  vi.advanceTimersByTime(REST_MS - 1);
  expect(show).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  expect(show.mock.calls).toEqual([[work], [null]]);
});

it('holds immediately, cancels a pending hover and redraws on chip changes', () => {
  vi.useFakeTimers();
  const show = vi.fn();
  const pointer = createPointing(show);
  pointer.point(work);
  pointer.hold(line);
  pointer.point(null);
  vi.runAllTimers();
  pointer.hold(line);
  pointer.hold(line, true);
  pointer.hold(null);
  pointer.point(work);
  vi.runAllTimers();
  expect(show.mock.calls).toEqual([[line], [line], [null], [work]]);
});

it('distinguishes a ridge from another connection between the same works', () => {
  const show = vi.fn();
  const pointer = createPointing(show);
  pointer.hold(line);
  pointer.hold({ ...line, ridge: true });
  expect(show).toHaveBeenCalledTimes(2);
});

it('marks only the selected work’s type and theme values', () => {
  const selected = /** @type {import('../src/indexer.js').Work} */ ({ type: ['piece'], themes: ['craft'] });
  expect(marksChip(selected, 'types', 'piece')).toBe(true);
  expect(marksChip(selected, 'themes', 'craft')).toBe(true);
  expect(marksChip(selected, 'doors', 'craft')).toBe(false);
  expect(marksChip(selected, 'types', 'craft')).toBe(false);
  expect(marksChip(null, 'themes', 'craft')).toBe(false);
});

it('freezes the paper during a drag and lets the same target be pointed at afterwards', () => {
  vi.useFakeTimers();
  const show = vi.fn();
  const pointer = createPointing(show);
  pointer.point(line);
  pointer.pause();
  vi.runAllTimers();
  expect(show).not.toHaveBeenCalled();
  pointer.point(line);
  vi.runAllTimers();
  expect(show).toHaveBeenCalledWith(line);
});
