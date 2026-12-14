// Browser worker entry. Composition and validation live in tested pure modules.
import { createIndexer, loadWorks } from './indexer.js';
import { composePlate } from './plate.js';
import { plateOptions } from './playground.js';

const indexer = createIndexer(await loadWorks('../works.json'));
self.onmessage = ({ data }) => {
  const plate = composePlate(indexer, { themes: [], media: [], status: [] }, data.seed, plateOptions(data));
  self.postMessage(plate.svg);
};
