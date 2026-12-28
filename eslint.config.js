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
  'popup-layout',
  'tile-layers',
  'orientation',
  'motion',
  'map-bearing',
  'map-setup',
  'popup-fit',
  'popup-keyboard',
  'copy-buttons',
  'spot-markers',
  'spot-outlines',
  'search-origin',
  'missing-map',
  'map',
  'ui',
  'results-view',
  'geolocation',
  'heading-sensors',
  'compass',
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

// The DOM members that parse a string as HTML, however they are written:
// el.name, el['name'] or el[`name`].
const HTML_SINKS =
  '/^(innerHTML|outerHTML|insertAdjacentHTML|write|writeln|setHTMLUnsafe|createContextualFragment)$/';
const HTML_SINK_SELECTORS = [
  `MemberExpression[property.name=${HTML_SINKS}]`,
  `MemberExpression[property.value=${HTML_SINKS}]`,
  `MemberExpression[property.quasis.0.value.cooked=${HTML_SINKS}][property.expressions.length=0]`,
];

// Leaflet methods that parse strings as HTML only accept calls to *Html template functions.
const LEAFLET_HTML_METHODS =
  '/^(bindPopup|bindTooltip|setContent|setPopupContent|setTooltipContent)$/';
const LEAFLET_HTML_SINK_SELECTORS = [
  ":matches(CallExpression[callee.property.name='divIcon'], NewExpression[callee.property.name='DivIcon']) Property:matches([key.name='html'], [key.value='html']):not([value.type='CallExpression'][value.callee.name=/Html$/])",
  "CallExpression[callee.property.name=/^(popup|tooltip)$/] Property:matches([key.name='content'], [key.value='content']):not([value.type='CallExpression'][value.callee.name=/Html$/])",
  `CallExpression:matches([callee.property.name=${LEAFLET_HTML_METHODS}], [callee.property.value=${LEAFLET_HTML_METHODS}]):not([arguments.0.type='CallExpression'][arguments.0.callee.name=/Html$/])`,
];

// Only js/ui.js writes innerHTML, and Leaflet HTML sinks only accept *Html calls (see js/templates.js).
const noInnerHtml = {
  files: PAGE_MODULES,
  ignores: ['js/ui.js'],
  rules: {
    'no-restricted-syntax': [
      'error',
      ...HTML_SINK_SELECTORS.map((selector) => ({
        selector,
        message: 'Utiliser textContent, ou une fonction de rendu de js/ui.js.',
      })),
      ...LEAFLET_HTML_SINK_SELECTORS.map((selector) => ({
        selector,
        message: 'Passer par un gabarit *Html de js/templates.js.',
      })),
    ],
  },
};

export default [
  js.configs.recommended,
  { linterOptions: { noInlineConfig: true } }, // a rule is changed here, never bypassed in a file
  {
    files: ['js/**/*.js', 'scripts/**/*.js'],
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
      // Default ESLint limits: beyond them, check whether the function or file mixes roles.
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
    files: ['js/map.js', 'js/map-setup.js', 'js/spot-markers.js', 'js/spot-outlines.js', 'js/search-origin.js'],
    languageOptions: { globals: { L: 'readonly' } }, // Leaflet, loaded by index.html
  },
  {
    files: ['tests/**/*.js', 'scripts/**/*.js', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
];
