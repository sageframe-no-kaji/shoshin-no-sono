import { readFileSync } from 'node:fs';
import { createIndexer } from '../../src/indexer.js';

/**
 * The catalog as it stood before the Keisaku import (ho-08.55): the 62
 * hand-picked works of July, as committed at 05cfb8e, moved to doors and
 * nothing else — each old group is a door of the same id, so the Writing door
 * holds exactly the old writing group, and every work carries the map
 * placement the old rule gave it (`plot`: drawn unless archived or opted out),
 * because the completion rule that replaced that rule reads status buckets
 * this catalog never had. The pinned hashes and the review witnesses were
 * found on this terrain; they keep proving on it, while the properties are
 * proven again on the imported catalog.
 * @returns {any} a fresh parse, untyped as JSON.parse is, like the works.json reads it stands in for — mutations stay local
 */
export const julyCatalog = () => JSON.parse(readFileSync(new URL('./catalog-2026-07.json', import.meta.url), 'utf8'));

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
  instrument.plot = true;
  const pink = snapshot.works.find((work) => work.id === 'pink-teaming');
  if (!pink) throw new Error('Pinned terrain requires the historical Pink Teaming peak');
  pink.importance = 8;
  return createIndexer(snapshot);
}
