import { createIndexer } from '../../src/indexer.js';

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
