// The essay's small map and its mark samples, composed off the page's own
// thread (ho-08.67): composed on it, they held every click for a second or two.
import { markSamples } from './explainer.js';
import { createIndexer, loadWorks } from './indexer.js';
import { composePlate } from './plate.js';

const plate = composePlate(createIndexer(await loadWorks('../works.json')), { themes: [], media: [], status: [] }, 61);
self.postMessage({ svg: plate.svg, width: plate.width, height: plate.height, samples: markSamples(plate.field.archipelago?.islands[0]) });
