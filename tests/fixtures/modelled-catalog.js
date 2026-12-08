/**
 * The catalog after the keisaku cutover, approximated in memory. `works.json`
 * is not edited in this repo for the family changes — keisaku delivers them
 * through its projection — so the hos that build on them (ho-08.1, ho-08.2,
 * ho-08.3) are proven against these models, and the tester can show one
 * (its `modelled catalog` switch). Pure functions over catalog data: no
 * imports, so the browser loads this file as it stands. Removed at the cutover.
 */

/**
 * The ruled Interference range: a new range nested in Kekkai (Destructive
 * Interference its summit; Kiku, Voice DNA, Superposition and a new Impedance
 * its members), and the interference site no longer a work.
 * @param {any} real the catalog as loaded — not mutated
 * @returns {any}
 */
export function modelInterference(real) {
  const data = structuredClone(real);
  data.families.push({
    id: 'interference',
    name: 'Interference',
    closeness: 'suite',
    peak_id: 'destructive-interference',
    parent: 'kekkai',
    description: null,
    color: null,
  });
  data.works = data.works.filter((/** @type {any} */ w) => w.id !== 'interference');
  for (const w of data.works) {
    if (['destructive-interference', 'kiku', 'voice-dna', 'superposition'].includes(w.id)) {
      w.family = 'interference';
      w.peak = w.id === 'destructive-interference' ? 'peak' : 'sub-peak';
      w.peak_of = null;
    }
  }
  const voice = data.works.find((/** @type {any} */ w) => w.id === 'voice-dna');
  data.works.push({ ...structuredClone(voice), id: 'impedance', name: 'Impedance', relationships: [] });
  return data;
}

/**
 * The Endeavors works at the importances the practitioner ruled (2026-12-05,
 * superseding the 10 / 9 / 7 / 3 of the day before): modest importances at
 * full island height, so a work's name is never set large — not even in the
 * emergence, before the island stands. Alone Together is a 5 beside Blueprint
 * for Creativity; Maitri Massage keeps its 3.
 * The first three are the members keisaku's projection lists today; Blueprint
 * for Creativity joins when it launches.
 */
export const ENDEAVORS = Object.freeze([
  { id: 'atmarcus-net', name: 'atmarcus.net', importance: 6 },
  { id: 'alone-together', name: 'Alone Together', importance: 5 },
  { id: 'maitri-massage', name: 'Maitri Massage', importance: 3 },
  { id: 'blueprint-for-creativity', name: 'Blueprint for Creativity', importance: 5 },
]);

/** The modelled essay that documents an Endeavors work — a town on its island. */
export const ENDEAVORS_ESSAY = 'an-essay-on-the-practice';

/**
 * The Endeavors range (kindred, no peak) added to a catalog: its first
 * `members` works, and — with `essay` — one writing that documents
 * atmarcus.net and nothing else.
 * @param {any} base a catalog — not mutated
 * @param {{ members?: number, essay?: boolean }} [opts] 3 members (today's projection) and the essay by default
 * @returns {any}
 */
export function modelEndeavors(base, opts = {}) {
  const data = structuredClone(base);
  const members = opts.members ?? 3;
  data.families.push({
    id: 'endeavors',
    name: 'Endeavors',
    closeness: 'kindred',
    peak_id: null,
    parent: null,
    description: null,
    color: null,
  });
  const peak = data.works.find((/** @type {any} */ w) => w.group !== 'writing' && w.status !== 'archived');
  for (const e of ENDEAVORS.slice(0, members)) {
    data.works.push({
      ...structuredClone(peak),
      id: e.id,
      name: e.name,
      native_script: null,
      native_translation: null,
      importance: e.importance,
      featured: false,
      family: 'endeavors',
      peak: 'peak',
      peak_of: null,
      relationships: [],
    });
  }
  if (opts.essay ?? true) {
    const writing = data.works.find(
      (/** @type {any} */ w) => w.group === 'writing' && w.status !== 'archived' && w.family == null,
    );
    data.works.push({
      ...structuredClone(writing),
      id: ENDEAVORS_ESSAY,
      name: 'An Essay on the Practice',
      outlet: null,
      relationships: [
        { target: 'atmarcus-net', type: 'documents', strength: 3, articulated_in: null, note: 'Modelled.' },
      ],
    });
  }
  return data;
}

/**
 * Pink Teaming as the practitioner ruled it on 2026-12-08, ahead of keisaku:
 * the mountain stands at importance 10, and Reading Instrument is out of the
 * catalog ("it's causing problems and I don't think it will be live on
 * release") — the work and every edge to it.
 * @param {any} base a catalog — not mutated
 * @returns {any}
 */
export function modelPinkTeaming(base) {
  const data = structuredClone(base);
  data.works = data.works.filter((/** @type {any} */ w) => w.id !== 'reading-instrument');
  for (const w of data.works) {
    w.relationships = w.relationships.filter(
      (/** @type {any} */ r) => r.target !== 'reading-instrument' && r.articulated_in !== 'reading-instrument',
    );
    if (w.id === 'pink-teaming') w.importance = 10;
  }
  return data;
}

/**
 * The whole modelled catalog: Interference, Pink Teaming as ruled, then Endeavors.
 * @param {any} real
 * @param {{ members?: number, essay?: boolean }} [opts]
 * @returns {any}
 */
export function modelled(real, opts) {
  return modelEndeavors(modelPinkTeaming(modelInterference(real)), opts);
}
