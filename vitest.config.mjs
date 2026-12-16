import { configDefaults, defineConfig } from 'vitest/config';

/**
 * The slow set (ho-08.635): the test files that belong to the proof tier
 * alone. Named here and nowhere else.
 *
 * A file earns its place here when it composes whole plates or fields across
 * seeds, or when it takes more than about five seconds on a quiet machine.
 * Each one sets its own time limit, at the top of the file, at least four
 * times its measured quiet-machine time, so a loaded machine does not fail
 * it. The measured times are in ho-process/hos/ho-08.635-two-tiers.md.
 *
 * A file not named here runs at every commit. Naming one takes it out of the
 * commit tier only: `npm run test:proofs` always runs every file.
 */
const SLOW = [
  'tests/*.seeds.test.js', // whole plates and fields, proved on eight seeds
  'tests/plate.test.js', // the sixteen plate identities
  'tests/opening.trace.test.js', // the three opening traces
  'tests/opening-player.test.js', // whole openings, played on a virtual clock
  'tests/cartographer.reference-site.test.js', // the reference site's whole fields: about ten seconds
];

export default defineConfig({
  test: {
    // Two projects, one suite. `npm test` runs `fast` alone, without
    // coverage, at every commit; `npm run test:proofs` runs both with
    // coverage and the thresholds, before a ho closes and before any push
    // that changes what the suite runs or reads (.pre-commit-config.yaml).
    // A bare `vitest run` runs both.
    projects: [
      { extends: true, test: { name: 'fast', exclude: [...configDefaults.exclude, ...SLOW] } },
      { extends: true, test: { name: 'proofs', include: SLOW } },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**', 'scripts/**'],
      // Browser-only wiring — deliberately untested per ho-01.5 Decision 9 /
      // the discipline's documented-exclusion rule. src/main.js is fetch +
      // window assignment + DOM glue. src/cartography-page.js is the
      // cartography page entry: DOM lookups, tuner panel + event wiring and
      // the readouts. The plate it draws (src/plate.js) and the opening it
      // plays (src/opening-player.js) moved out at ho-08.56 and are tested.
      // The others are the same kind (ho-08.61, ho-08.62): the instrument's
      // module workers, the About page's entry and the recursive landscape's
      // form, tide and storage wiring. What they draw (src/playground.js,
      // src/explainer.js, src/recursive-landscape.js) is tested, and so is the
      // instrument's controller (src/table.js, ho-08.64).
      exclude: [
        'src/main.js', 'src/cartography-page.js',
        'src/playground-worker.js', 'src/table-worker.js', 'src/essay-worker.js',
        'src/explainer-page.js', 'src/recursive-landscape-page.js',
      ],
      // The floor is the proof tier's: coverage is measured only there.
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
