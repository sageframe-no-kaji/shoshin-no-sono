/**
 * Keep just the latest request. Chip and garden changes clear the previous
 * picture immediately. While a hover changes the ink on the same sheet the
 * glass can keep moving with the last prepared picture.
 *
 * @template Picture
 * @param {{capture: (signal: AbortSignal) => Promise<Picture>, display: (picture: Picture) => void,
 *   clear: () => void, release: (picture: Picture) => void, busy: () => boolean,
 *   failed: (error: unknown) => void}} options
 */
export function pictureQueue({ capture, display, clear, release, busy, failed }) {
  /** @type {AbortController | null} */
  let active = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  function cancel() {
    clearTimeout(timer);
    active?.abort();
    active = null;
  }

  function request() {
    cancel();
    timer = setTimeout(run, 60);
  }

  async function run() {
    if (busy()) {
      timer = setTimeout(run, 80);
      return;
    }
    active = new AbortController();
    const { signal } = active;
    try {
      const next = await capture(signal);
      try {
        if (signal.aborted) return;
        if (busy()) request();
        else display(next);
      } finally {
        release(next);
      }
    } catch (error) {
      if (!signal.aborted) failed(error);
    } finally {
      if (active?.signal === signal) active = null;
    }
  }

  return {
    request,
    cancel,
    invalidate() {
      cancel();
      clear();
    },
  };
}
