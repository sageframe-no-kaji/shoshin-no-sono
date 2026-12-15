import js from '@eslint/js';
import globals from 'globals';

export default [
  // ho-process/pre-work/ is gitignored working material: the hos keep their
  // capture scripts there, and they are not the project's code. _site/ is a
  // copy of files read here already (scripts/stage-site.mjs).
  { ignores: ['node_modules/**', 'coverage/**', '_site/**', 'ho-process/pre-work/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.js', 'tests/**/*.mjs', '*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },
];
