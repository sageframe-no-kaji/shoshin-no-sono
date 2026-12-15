// Browser worker entry. Composition and validation live in tested pure modules.
import { loadWorks } from './indexer.js';
import { composePlate } from './plate.js';
import { createPlaygroundIndexer, plateOptions } from './playground.js';

const indexer = createPlaygroundIndexer(await loadWorks('../works.json'));
self.onmessage = ({ data }) => {
  const plate = composePlate(indexer, { themes: [], media: [], status: [] }, data.seed, plateOptions(data));
  self.postMessage(plate.svg);
};
