import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**', 'scripts/**'],
      // Browser-only wiring — deliberately untested per ho-01.5 Decision 9 /
      // the discipline's documented-exclusion rule. src/main.js is fetch +
      // window assignment + DOM glue. src/cartography-page.js is the
      // cartography page entry: DOM lookups, tuner panel + event wiring and
      // the readouts. The plate it draws (src/plate.js) and the opening it
      // plays (src/opening-player.js) moved out at ho-08.56 and are tested.
      // The two pages' entries are the same kind (ho-08.62, ho-08.61): the
      // playground's page and its module worker, the About page's entry and
      // the recursive landscape's form, tide and storage wiring. What they
      // draw (src/playground.js, src/explainer.js, src/recursive-landscape.js)
      // is tested.
      exclude: [
        'src/main.js', 'src/cartography-page.js',
        'src/playground-page.js', 'src/playground-worker.js',
        'src/explainer-page.js', 'src/recursive-landscape-page.js',
      ],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
