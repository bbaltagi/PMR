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

describe('style sheet', () => {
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
