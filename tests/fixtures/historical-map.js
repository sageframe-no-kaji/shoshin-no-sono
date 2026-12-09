import { createIndexer } from '../../src/indexer.js';

/**
 * The town dials as they stood before ho-08.45 took the towns off the
 * summits: no summit clearance, no ceiling, and the spike's two flanking rows
 * a side in a city. With these the towns are exactly what they were, so the
 * pinned hashes and review witnesses found on those towns keep proving what
 * they were pinned for — and prove these dials' zero.
 */
export const BEFORE_SUMMITS = Object.freeze({ summitClear: 0, townCeiling: 1, cityRows: 2 });

/**
 * The archived hashes and hydrology witnesses predate the two Pink Teaming
 * changes. That mountain stood at 8 and Reading Instrument had its own peak.
 * @param {import('../../src/indexer.js').CatalogData} catalog
 */
export function historicalIndexer(catalog) {
  const snapshot = structuredClone(catalog);
  const instrument = snapshot.works.find((work) => work.id === 'reading-instrument');
  if (!instrument) throw new Error('Pinned terrain requires the historical Reading Instrument peak');
  delete instrument.plot;
  const pink = snapshot.works.find((work) => work.id === 'pink-teaming');
  if (!pink) throw new Error('Pinned terrain requires the historical Pink Teaming peak');
  pink.importance = 8;
  return createIndexer(snapshot);
}
