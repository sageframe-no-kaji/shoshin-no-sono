import { it, vi, expect, afterEach } from 'vitest';
import { pictureQueue } from '../src/picture-queue.js';

function setup() {
  vi.useFakeTimers();
  const actions = {
    capture: vi.fn(/** @param {AbortSignal} signal */ async (signal) => { signal.throwIfAborted(); return 'current'; }), display: vi.fn(), clear: vi.fn(),
    release: vi.fn(), failed: vi.fn(), busy: vi.fn(() => false),
  };
  return { ...actions, ...pictureQueue(actions) };
}
afterEach(() => { vi.useRealTimers(); });

it('drops a late drawing after a chip change and coalesces replacements', async () => {
  const q = setup();
  const finish = vi.fn();
  q.capture.mockImplementationOnce(() => new Promise(resolve => finish.mockImplementation(resolve)));
  q.request();
  await vi.advanceTimersByTimeAsync(80);
  q.invalidate();
  expect(q.clear).toHaveBeenCalledOnce();
  q.request();
  q.request();
  await vi.advanceTimersByTimeAsync(100);
  expect(q.capture).toHaveBeenCalledTimes(2);
  finish('late');
  await vi.runAllTimersAsync();
  expect(q.release.mock.calls).toEqual([['current'], ['late']]);
  expect(q.display.mock.calls).toEqual([['current']]);
  q.invalidate();
  expect(q.release).toHaveBeenCalledWith('current');
});

it('neither captures nor changes a surface in a drag', async () => {
  const q = setup();
  q.busy.mockReturnValueOnce(true).mockReturnValueOnce(false).mockReturnValueOnce(true);
  q.capture.mockResolvedValueOnce('discard');
  q.request();
  await vi.advanceTimersByTimeAsync(70);
  expect(q.capture).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(q.display.mock.calls).toEqual([['current']]);
  expect(q.release.mock.calls).toEqual([['discard'], ['current']]);
  q.capture.mockResolvedValueOnce('next');
  q.request();
  await vi.runAllTimersAsync();
  expect(q.release).toHaveBeenCalledWith('current');
});

it('reports failure for the current drawing and permits retry', async () => {
  const q = setup();
  q.capture.mockRejectedValueOnce(new Error('image unavailable'));
  q.request();
  await vi.runAllTimersAsync();
  expect(q.failed).toHaveBeenCalledOnce();
  q.request();
  await vi.runAllTimersAsync();
  expect(q.display).toHaveBeenCalledWith('current');
});

it('releases the source even when copying fails', async () => {
  const q = setup();
  q.display.mockImplementationOnce(() => { throw new Error('unavailable'); });
  q.request();
  await vi.runAllTimersAsync();
  expect(q.failed).toHaveBeenCalledOnce();
  expect(q.release).toHaveBeenCalledOnce();
});

it('aborts obsolete work before drawing and leaves a prepared picture in place', async () => {
  const q = setup();
  const aborted = vi.fn();
  q.capture.mockImplementationOnce((signal) =>
    new Promise((_, reject) => signal.addEventListener('abort', () => {
      aborted();
      reject(signal.reason);
    })));
  q.request();
  await vi.advanceTimersByTimeAsync(90);
  q.cancel();
  await vi.runAllTimersAsync();
  expect(aborted).toHaveBeenCalledOnce();
  expect(q.clear).not.toHaveBeenCalled();
  expect(q.failed).not.toHaveBeenCalled();
});
