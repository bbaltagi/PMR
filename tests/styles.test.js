import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const css = read('css/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const html = read('index.html');
const scripts = readdirSync(new URL('../js', import.meta.url)).map((file) => read(`js/${file}`));
const variables = new Map(
  [...css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value])
);

/**
 * Hexadecimal value of a color, whether it is written as is or as `rgb(var(--…-channels))`.
 */
function hexOf(name) {
  const value = variables.get(name);
  const channels = value.match(/^rgb\(var\((--[\w-]+)\)\)$/)?.[1];
  if (!channels) return value.toLowerCase();
  const numbers = variables.get(channels).split(' ').map(Number);
  return `#${numbers.map((number) => number.toString(16).padStart(2, '0')).join('')}`;
}

/** Red, green and blue of a color of the style sheet, from 0 to 255. */
function rgbOf(name) {
  const value = variables.get(name);
  const hsl = value.match(/^hsl\((\d+)deg (\d+)% (\d+)%\)$/)?.slice(1).map(Number);
  if (!hsl) return hexOf(name).match(/[0-9a-f]{2}/g).map((pair) => Number.parseInt(pair, 16));
  const [hue, saturation, lightness] = [hsl[0], hsl[1] / 100, hsl[2] / 100];
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  return [0, 8, 4].map((offset) => {
    const k = (offset + hue / 30) % 12;
    return Math.round(255 * (lightness - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
}

/** Contrast ratio between two colors, as defined by WCAG 2.2. */
function contrast(first, second) {
  const luminance = (name) => {
    const [red, green, blue] = rgbOf(name).map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

// The colors of the page: each text or control color with every background it is written on.
const TEXT_PAIRS = {
  '--text-primary': ['--bg-surface', '--bg-app', '--bg-subtle', '--bg-selected', '--bg-hover'],
  '--text-secondary': ['--bg-surface', '--bg-app', '--bg-subtle', '--bg-selected', '--bg-hover'],
  '--text-muted': ['--bg-surface', '--bg-app', '--bg-subtle', '--bg-selected', '--bg-hover', '--color-primary-soft'],
  '--text-inverse': ['--bg-inverse', '--color-primary', '--color-primary-hover'],
  '--text-inverse-muted': ['--bg-inverse'],
  '--color-primary': ['--bg-surface', '--color-primary-soft'],
  '--color-primary-text': ['--color-primary-soft'],
  '--color-wide': ['--color-wide-soft'],
  '--color-ok': ['--color-ok-soft'],
  '--color-warn': ['--color-warn-soft'],
  '--color-warn-text': ['--color-warn-soft'],
  '--color-danger-text': ['--color-danger-soft'],
  '--waze-text': ['--waze-bg', '--waze-bg-hover'],
  '--gmaps-text': ['--gmaps-bg', '--gmaps-bg-hover'],
};

const BORDER_PAIRS = {
  '--border-strong': ['--bg-surface', '--bg-app', '--bg-subtle', '--bg-selected', '--bg-map'],
  '--waze-border': ['--bg-surface', '--bg-selected'],
  '--waze-border-hover': ['--bg-surface', '--bg-selected'],
  '--gmaps-border': ['--bg-surface', '--bg-selected'],
  '--gmaps-border-hover': ['--bg-surface', '--bg-selected'],
};

// The smallest text is 12px with the default setting of the browser, where 1rem is 15px.
const MIN_FONT_SIZE_REM = 0.8;

function tooFaint(pairs, minimum) {
  return Object.entries(pairs).flatMap(([color, backgrounds]) =>
    backgrounds
      .filter((background) => contrast(color, background) < minimum)
      .map((background) => `${color} on ${background}: ${contrast(color, background).toFixed(2)}`)
  );
}

describe('style sheet', () => {
  test('every text has a contrast of at least 4.5:1 with its background', () => {
    assert.deepEqual(tooFaint(TEXT_PAIRS, 4.5), []);
  });

  test('every border of a control has a contrast of at least 3:1 with what surrounds it', () => {
    assert.deepEqual(tooFaint(BORDER_PAIRS, 3), []);
  });

  test('no text is smaller than 12px', () => {
    const sizes = [...css.matchAll(/font-size:\s*([\d.]+)rem/g)].map((match) => Number(match[1]));
    assert.ok(sizes.length > 0);
    assert.deepEqual(sizes.filter((size) => size < MIN_FONT_SIZE_REM), []);
  });

  test('forced colors keep a 3px focus ring, even on a button that has its own outline', () => {
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
    assert.match(forced, /:root :focus-visible \{\s*outline: 3px solid canvastext;/);
  });

  test('the two-column grids drop to one column when a large text no longer fits', () => {
    for (const grid of ['nav-actions', 'popup-actions', 'spot-specs-grid']) {
      const rules = [...css.matchAll(new RegExp(`\\.${grid}\\b[^{}]*\\{[^}]*\\}`, 'g'))].join('');
      assert.match(rules, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, max\(7rem, 40%\)\), 1fr\)\)/, grid);
    }
  });

  test('every variable is used, in the style sheet or by the map', () => {
    const uses = [css, ...scripts].join('\n');
    const unused = [...variables.keys()].filter(
      (name) => !uses.includes(`var(${name})`) && !uses.includes(`readColor('${name}')`)
    );
    assert.deepEqual(unused, []);
  });

  test('every color read by the map exists', () => {
    const names = [...scripts.join('\n').matchAll(/readColor\('([^']+)'\)/g)].map((match) => match[1]);
    assert.ok(names.length > 0);
    assert.deepEqual(names.filter((name) => !variables.has(name)), []);
  });

  test('every class is used by the page', () => {
    const uses = [html, ...scripts].join('\n');
    const classes = new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map((match) => match[1]));
    // The scripts write a variant either in full or as `badge--${type}`.
    const isUsed = (name) =>
      new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(uses) ||
      (name.includes('--') && uses.includes(`${name.split('--')[0]}--\${`));
    const unused = [...classes].filter((name) => !name.startsWith('leaflet-') && !isUsed(name));
    assert.deepEqual(unused, []);
  });

  test('the browser and the installed app use the colors of the page', () => {
    const manifest = JSON.parse(read('manifest.webmanifest'));
    const primary = hexOf('--color-primary');
    assert.equal(html.match(/name="theme-color" content="([^"]+)"/)[1].toLowerCase(), primary);
    assert.equal(manifest.theme_color.toLowerCase(), primary);
    assert.equal(manifest.background_color.toLowerCase(), hexOf('--bg-app'));
    assert.ok(read('favicon.svg').toLowerCase().includes(`fill="${primary}"`));
  });
});
