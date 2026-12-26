/**
 * Machine-checked part of the rules in AGENTS.md.
 * A file in js/ is a pure module by default: access to the page or the network is granted here, file by file.
 */

import { readdirSync } from 'node:fs';

import js from '@eslint/js';
import globals from 'globals';

const NETWORK = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];

// Networking goes through fetchJson (js/api.js), which owns the timeout and the abort logic.
const noNetwork = {
  'no-restricted-globals': [
    'error',
    ...NETWORK.map((name) => ({ name, message: 'Passer par une fonction de js/api.js.' })),
  ],
  'no-restricted-properties': [
    'error',
    ...['window', 'self'].flatMap((object) =>
      NETWORK.map((property) => ({
        object,
        property,
        message: 'Passer par une fonction de js/api.js.',
      }))
    ),
    { object: 'navigator', property: 'sendBeacon', message: 'Passer par une fonction de js/api.js.' },
  ],
};

// A module may import the ones before it, never the ones after it.
const LAYERS = [
  'format',
  'filters',
  'geo',
  'startup',
  'spots',
  'messages',
  'results',
  'templates',
  'api',
  'motion',
  'map',
  'ui',
  'results-view',
  'geolocation',
  'autocomplete',
  'search',
  'app',
];

// Without this check, a forgotten module would escape the import rules unnoticed.
const unknownModules = readdirSync(new URL('./js', import.meta.url), { recursive: true }).filter(
  (file) => file.endsWith('.js') && !LAYERS.includes(file.slice(0, -'.js'.length))
);
if (unknownModules.length) {
  throw new Error(`À ajouter à LAYERS dans eslint.config.js : ${unknownModules.join(', ')}`);
}

// Modules allowed to use the page. The others are pure, and can be tested without a browser.
const PAGE_MODULES = LAYERS.slice(LAYERS.indexOf('motion')).map((name) => `js/${name}.js`);

const importsGoDown = LAYERS.slice(0, -1).map((name, index) => ({
  files: [`js/${name}.js`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: LAYERS.slice(index + 1).map((upper) => ({
          name: `./${upper}.js`,
          message: `js/${name}.js ne doit pas dépendre de js/${upper}.js : voir AGENTS.md.`,
        })),
      },
    ],
  },
}));

// Only the rendering module turns the templates into page content.
const noInnerHtml = {
  files: PAGE_MODULES,
  ignores: ['js/ui.js'],
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector:
          'MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML|write|writeln)$/]',
        message: 'Utiliser textContent, ou une fonction de rendu de js/ui.js.',
      },
    ],
  },
};

export default [
  js.configs.recommended,
  { linterOptions: { noInlineConfig: true } }, // a rule is changed here, never bypassed in a file
  {
    files: ['js/**/*.js'],
    // globalThis would bypass every check below.
    languageOptions: { globals: { ...globals.es2025, globalThis: 'off' } },
    rules: {
      eqeqeq: 'error',
      'no-duplicate-imports': 'error',
      'no-else-return': 'error',
      'no-nested-ternary': 'error',
      'no-shadow': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      // Limits recommended by ESLint: beyond them, split the function or the file.
      complexity: 'error',
      'max-depth': 'error',
      'max-lines': ['error', { skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { skipBlankLines: true, skipComments: true }],
      'max-params': 'error',
    },
  },
  ...importsGoDown,
  noInnerHtml,
  {
    files: ['js/api.js'],
    languageOptions: {
      globals: {
        AbortController: 'readonly',
        DOMException: 'readonly',
        URLSearchParams: 'readonly',
        clearTimeout: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  {
    files: PAGE_MODULES,
    languageOptions: { globals: globals.browser },
    rules: noNetwork,
  },
  {
    files: ['js/map.js'],
    languageOptions: { globals: { L: 'readonly' } }, // Leaflet, loaded by index.html
  },
  {
    files: ['tests/**/*.js', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
];
