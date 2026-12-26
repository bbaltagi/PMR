/**
 * Machine-checked part of the style sheet rules in AGENTS.md.
 */

const LITERAL_COLOR = [
  '/#[0-9a-f]{3,8}\\b/i',
  '/\\b(rgb|hsl)a?\\(/i',
  '/\\b(hwb|lab|lch|oklab|oklch|color)\\(/i',
];

// One or several shadows of :root.
const SHADOW_VARIABLES = '/^var\\(--[\\w-]+\\)(,\\s*var\\(--[\\w-]+\\))*$/';

export default {
  extends: ['stylelint-config-standard'],
  ignoreDisables: true, // a rule is changed here, never bypassed in a file
  rules: {
    'declaration-no-important': true,
    'selector-max-id': 0,
    'selector-max-specificity': '0,3,1', // the highest one Leaflet needs to be overridden
    'color-named': 'never',
    'value-keyword-case': ['lower', { ignoreKeywords: ['BlinkMacSystemFont'] }], // a font name
    'no-unknown-custom-properties': true,
    'no-unknown-animations': true,
    // Lowercase words separated by hyphens, with an optional variant: .badge--wide
    'selector-class-pattern': '^[a-z][a-z0-9]*(-[a-z0-9]+)*(--[a-z0-9]+(-[a-z0-9]+)*)?$',
    // The range notation (width <= 899px) is unknown to Safari before 16.4.
    'media-feature-range-notation': 'prefix',
    'declaration-property-value-disallowed-list': [
      {
        // A custom property (--name) is the only place for a literal color.
        '/^(?!--)/': LITERAL_COLOR,
        outline: ['/\\bnone\\b/i', '/\\btransparent\\b/i', '/^0/', '/\\s0(px|r?em)?(\\s|$)/i'],
        'outline-color': ['/^transparent$/i'],
        'outline-style': ['none'],
        'outline-width': ['/^0/'],
        'font-size': ['/\\dpx\\b/i'], // also inside clamp() or calc()
        font: ['/px/'],
      },
      {
        message: (property, value) =>
          `« ${property}: ${value} » : voir la partie « Feuille de style » d'AGENTS.md.`,
      },
    ],
    // Stacking order and shadows come from :root only.
    'declaration-property-value-allowed-list': [
      {
        'z-index': ['/^var\\(--z-[\\w-]+\\)$/', 'auto', 'inherit', 'initial', 'unset', 'revert'],
        'box-shadow': [SHADOW_VARIABLES, 'none'],
        'text-shadow': [SHADOW_VARIABLES, 'none'],
      },
      {
        message: (property, value) =>
          `« ${property}: ${value} » : utiliser les variables de :root (voir AGENTS.md).`,
      },
    ],
  },
};
