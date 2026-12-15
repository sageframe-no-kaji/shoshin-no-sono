// The Table's worker entry (ho-08.64). src/playground-worker.js, unchanged,
// listens only once it has read the catalog, and a job sent before then is
// lost. The Table asks as soon as the sheets begin to turn, so jobs that come
// early are kept here and handed on when it is ready.
/** @type {MessageEvent[]} */
const early = [];
self.onmessage = (event) => {
  early.push(event);
};
await import('./playground-worker.js');
for (const event of early) self.onmessage?.(event);
