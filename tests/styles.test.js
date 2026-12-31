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

const stringsIn = (code) => [...code.matchAll(/(['"`])((?:(?!\1).)*)\1/g)].map((match) => match[2]);

/**
 * The class names that the page or its scripts put on an element or look for: a class is not
 * used just because its name is also a word of the code.
 */
function usedClasses(source) {
  const lists = [
    // class="…" in the page and the templates, with the strings of its interpolations
    ...[...source.matchAll(/class="([^"]*)"/g)].map(([, value]) =>
      value.replace(/\$\{([^}]*)\}/g, (_, code) => ` ${stringsIn(code).join(' ')} `)
    ),
    // className = '…' and className: '…'
    ...[...source.matchAll(/className\s*[:=]\s*(['"`])(.*?)\1/g)].map((match) => match[2]),
    ...[...source.matchAll(/classList\.\w+\(([^)]*)\)/g)].flatMap((match) => stringsIn(match[1])),
    // A variant kept in a variable or passed to a function: ' nav-btn--waze'
    ...[...source.matchAll(/(['"])\s*([a-z][\w-]*--[\w-]+)\s*\1/g)].map((match) => match[2]),
    // CSS selectors: '.radius-btn'
    ...[...source.matchAll(/(['"`])(\.[a-z][^'"`\n]*)\1/g)].flatMap((match) =>
      [...match[2].matchAll(/\.([a-z][\w-]*)/g)].map((found) => found[1])
    ),
  ];
  const used = new Set(lists.flatMap((list) => list.split(/\s+/)));

  // A variant built as `badge--${type}` also needs its suffix written somewhere as a string.
  for (const [, base] of source.matchAll(/([a-z][\w-]*)--\$\{/g)) {
    for (const [, suffix] of source.matchAll(/'([a-z][\w-]*)'/g)) used.add(`${base}--${suffix}`);
  }
  return used;
}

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

  /** The declarations of the rules written for exactly this selector. */
  const declarationsOf = (selector, sheet = css) =>
    [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selectors]) => selectors.split(',').some((part) => part.trim() === selector))
      .map(([, , declarations]) => declarations)
      .join('');

  test('the links of the map credits are readable over any tile', () => {
    const credits = '.leaflet-container .leaflet-control-attribution';
    assert.match(declarationsOf(credits), /background: var\(--bg-surface\);/);
    assert.match(declarationsOf('.leaflet-control-attribution a'), /color: var\(--color-primary\);/);
  });

  test('the open suggestions come above the Carte / Liste pill', () => {
    const open = declarationsOf(".sidebar:has(.search-input[aria-expanded='true'])");
    assert.match(open, /z-index: auto;/); // or the suggestions stay at the level of the sidebar
    assert.ok(Number(variables.get('--z-suggestions')) > Number(variables.get('--z-view-toggle')));
  });

  test('the scrolled list leaves room above its first card for the focus ring', () => {
    const ring = declarationsOf(':focus-visible');
    const width = Number(ring.match(/outline: (\d+)px/)[1]);
    const offset = Number(ring.match(/outline-offset: (\d+)px/)[1]);
    const paddingTop = Number(declarationsOf('.spots-list-container').match(/padding: (\d+)px/)[1]);
    assert.ok(paddingTop >= width + offset, `${paddingTop}px for a ring of ${width + offset}px`);
  });

  test('long words and large texts wrap in the popup and the Carte / Liste pill', () => {
    assert.match(declarationsOf('.popup-card'), /overflow-wrap: anywhere;/);
    assert.doesNotMatch(declarationsOf('.mobile-toggle-btn'), /nowrap/);
  });

  test('forced colors keep a 3px focus ring, even on a button that has its own outline', () => {
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
    assert.match(forced, /:root :focus-visible \{\s*outline: 3px solid canvastext;/);
  });

  /** The content of the block opened by `header`, up to its closing brace. */
  const blockOf = (header) => {
    const start = css.indexOf(header);
    if (start < 0) return '';
    let depth = 0;
    for (let index = css.indexOf('{', start); index < css.length; index += 1) {
      if (css[index] === '{') depth += 1;
      else if (css[index] === '}') depth -= 1;
      if (depth === 0) return css.slice(css.indexOf('{', start) + 1, index);
    }
    return '';
  };

  test('a wide spot differs from a standard one by its shape, on the map and in the legend', () => {
    const shape = ['border-radius', 'transform', 'width', 'height'];
    const valueOf = (selector, property) =>
      declarationsOf(selector).match(new RegExp(`(?<![-\\w])${property}: ([^;]+);`))?.[1];
    for (const property of shape) {
      assert.ok(valueOf('.pmr-pin--wide', property), `pin ${property}`);
      assert.notEqual(valueOf('.pmr-pin--wide', property), valueOf('.pmr-pin', property), property);
    }
    assert.match(declarationsOf('.pmr-pin--wide'), /border-style: double;/);
    assert.match(declarationsOf('.legend-dot--wide'), /border-radius: /);
    assert.match(declarationsOf('.legend-dot--wide'), /width: /);
  });

  test('the point chosen by hand differs from the GPS position by its shape', () => {
    assert.match(declarationsOf('.origin-pin-core'), /border-radius: 50%;/);
    const manual = declarationsOf('.origin-pin--manual .origin-pin-core');
    assert.match(manual, /border-radius: 2px;/);
    assert.match(manual, /transform: rotate\(45deg\);/);
  });

  test('touch screens of any width get targets of at least 44px', () => {
    const touch = blockOf('@media (max-width: 899px), (pointer: coarse)');
    for (const selector of ['.tile-btn', '.radius-btn', '.filter-chip', '.nav-btn', '.popup-actions .nav-btn', '.btn-banner', '.btn-secondary', '.btn-search-area', '.autocomplete-item', '.skip-link']) {
      assert.match(declarationsOf(selector, touch), /min-height: 44px;/, selector);
    }
    for (const selector of ['.icon-btn', '.search-clear-btn', '.btn-compass', '.leaflet-touch .leaflet-bar a', '.pmr-pin::before']) {
      assert.match(declarationsOf(selector, touch), /width: 44px;/, selector);
      assert.match(declarationsOf(selector, touch), /height: 44px;/, selector);
    }
    assert.match(declarationsOf('.radius-btn', touch), /min-width: 44px;/);
    assert.match(touch, /--popup-close-size: max\(44px, 1\.7rem\);/);
  });

  test('the background and search buttons of a phone keep clear of the column of the zoom', () => {
    // Large text makes them wrap down to the zoom buttons, 58px wide from the left edge.
    const phone = blockOf('@media (max-width: 899px)');
    assert.match(declarationsOf('.map-toolbar', phone), /max-width: calc\(100% - 52px\);/);
    assert.match(declarationsOf('.map-floating-center', phone), /padding-left: 52px;/);
  });

  test('the native dialog of the information window loses the box drawn by the browser', () => {
    const dialog = declarationsOf('.modal-backdrop');
    for (const declaration of ['margin: 0', 'border: none', 'width: 100%', 'height: 100%', 'max-width: 100%', 'max-height: 100%', 'color: inherit']) {
      assert.match(dialog, new RegExp(`(?<![-\\w])${declaration};`), declaration);
    }
  });

  test('the north of the compass needle stands out from its south, active or not', () => {
    const screen = css.slice(0, css.indexOf('@media (forced-colors: active)'));
    const valueOf = (selector, property) =>
      declarationsOf(selector, screen).match(new RegExp(`(?<![-\\w])${property}: ([^;]+);`))?.[1];
    for (const button of ['.btn-compass', '.btn-compass.is-active']) {
      const color = valueOf(button, 'color') ?? valueOf('.btn-compass', 'color');
      const paint = (half, property) => {
        const value = valueOf(`${button} ${half}`, property) ?? valueOf(half, property);
        return value === 'currentcolor' ? color : value;
      };
      // Told apart by shape, a full half and a hollow one, and not by color alone.
      assert.equal(paint('.compass-north', 'fill'), 'var(--color-primary)', button);
      assert.equal(paint('.compass-south', 'fill'), 'none', button);
      assert.equal(paint('.compass-south', 'stroke'), 'var(--text-muted)', button);
    }
  });

  test('forced colors keep the compass needle in system colors, full north and hollow south', () => {
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
    const states = [['', 'buttontext'], ['.btn-compass.is-active ', 'highlighttext']];
    for (const [state, color] of states) {
      assert.match(declarationsOf(`${state}.compass-north`, forced), new RegExp(`fill: ${color};`));
      assert.match(declarationsOf(`${state}.compass-south`, forced), new RegExp(`stroke: ${color};`));
      assert.doesNotMatch(declarationsOf(`${state}.compass-south`, forced), /fill:/);
    }
  });

  test('the two-column grids drop to one column when a large text no longer fits', () => {
    for (const grid of ['nav-actions', 'popup-actions', 'spot-specs-grid']) {
      const rules = [...css.matchAll(new RegExp(`\\.${grid}\\b[^{}]*\\{[^}]*\\}`, 'g'))].join('');
      assert.match(rules, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, max\(7rem, 40%\)\), 1fr\)\)/, grid);
    }
  });

  test('the popup content keeps the minimum height of the popup layout on a short map', () => {
    const minimum = read('js/popup-layout.js').match(/MIN_CONTENT_HEIGHT_PX = (\d+);/)[1];
    assert.match(declarationsOf('.leaflet-popup-content'), new RegExp(`max-height: max\\(${minimum}px, `));
  });

  test('a large text leaves the map of a phone room for its controls', () => {
    assert.match(css, /max-height: min\(max\(50dvh, 100dvh - 220px\), 100dvh - 13em\);/);
  });

  test('the itineraries of a popup stay at its bottom while the rest scrolls', () => {
    const roomy = blockOf('@container (min-height: 18em)');
    assert.match(declarationsOf('.popup-actions', roomy), /position: sticky;\s*bottom: 0;/);
    assert.match(declarationsOf('.popup-actions'), /background: var\(--bg-surface\);/);
  });

  test('the map view of a phone keeps the origin, the count and the legend in sight', () => {
    const phone = blockOf('@media (max-width: 899px)');
    for (const selector of [".app-shell[data-mobile-view='map'] .results-bar", '.map-legend']) {
      assert.doesNotMatch(declarationsOf(selector, phone), /display: none;/, selector);
    }
    assert.match(declarationsOf(".sidebar-header:has(:where(.controls-toggle[aria-expanded='false'])) + .controls-section", phone), /display: none;/);
  });

  test('a phone held sideways shows the list beside a map of its full height', () => {
    const sideways = blockOf('@media (min-width: 40em) and (max-width: 899px) and (orientation: landscape)');
    assert.match(declarationsOf('.app-shell', sideways), /flex-direction: row;/);
    assert.match(declarationsOf('.app-shell[data-mobile-view] .map-stage', sideways), /height: 100%;/);
    assert.match(declarationsOf('.app-shell[data-mobile-view] .spots-list-container', sideways), /display: block;/);
    assert.match(declarationsOf('.mobile-view-toggle', sideways), /display: none;/);
  });

  test('the GPS button and the folded controls of a phone share a row that may wrap', () => {
    assert.match(declarationsOf('.locate-row', blockOf('@media (max-width: 899px)')), /flex-wrap: wrap;/);
  });

  test('the closest spot is offered on the map view of a phone only, at a touch size', () => {
    assert.match(declarationsOf('.btn-closest'), /display: none;/);
    assert.match(declarationsOf('.btn-closest'), /min-height: 44px;/);
    const sideways = blockOf('@media (min-width: 40em) and (max-width: 899px) and (orientation: landscape)');
    assert.match(declarationsOf('.app-shell[data-mobile-view] .btn-closest', sideways), /display: none;/);
  });

  test('the closest spot takes its own line, and leaves it to the unfolded filters', () => {
    const phone = blockOf('@media (max-width: 899px)');
    const shown = ".app-shell:where([data-mobile-view='map']) .btn-closest:where(:not([hidden]))";
    assert.match(declarationsOf(shown, phone), /flex: 1 0 100%;/);
    const unfolded = ".sidebar:has(:where(.controls-toggle[aria-expanded='true'])) .btn-closest";
    assert.match(declarationsOf(unfolded, phone), /display: none;/);
    assert.ok(phone.indexOf(unfolded) > phone.indexOf(shown)); // same weight: the last one wins
  });

  test('the popup of a small phone gets the room of the controls', () => {
    // Its map is up to 429px high (375 by 667); 30em is 450px with the 15px text of the page.
    const short = blockOf('@container (max-height: 30em)');
    assert.match(declarationsOf('.map-stage:has(.leaflet-popup) .map-floating-top', short), /visibility: hidden;/);
  });

  test('a very short map drops its zoom buttons before they reach the compass', () => {
    assert.match(declarationsOf('.leaflet-control-zoom', blockOf('@container (max-height: 17em)')), /visibility: hidden;/);
  });

  test('only what tells spots apart is colored among the badges', () => {
    assert.match(declarationsOf('.badge--standard'), /background: var\(--bg-subtle\);/);
  });

  test('the paragraphs of a popup keep their own margins, not the wide ones of Leaflet', () => {
    // `.leaflet-popup-content p` beats a single class.
    for (const paragraph of ['.popup-subtitle', '.popup-meta', '.spot-note']) {
      assert.match(declarationsOf(`.popup-card ${paragraph}`), /margin(-bottom)?: /, paragraph);
    }
  });

  test('a short phone gives the height of the subtitle of the page to the map', () => {
    const short = blockOf('@media (max-width: 899px) and (max-height: 40em)');
    assert.match(declarationsOf('.brand-text p', short), /display: none;/);
  });

  test('the tile switcher stacks its buttons on a map too narrow for its text, without a blank side', () => {
    // 19em is 285px with the default text, under the narrowest phone, and 570px with a doubled one.
    const narrow = blockOf('@container (max-width: 19em)');
    assert.match(declarationsOf('.tile-switcher', narrow), /flex-direction: column;\s*align-items: stretch;/);
  });

  test('a short map gives the room of the map credits to an open popup', () => {
    assert.match(css, /\.map-stage:has\(\.leaflet-popup\) \.leaflet-control-attribution[\s,]/);
  });

  test('the close button of a popup and the pin count grow with the text', () => {
    const close = declarationsOf('.leaflet-container a.leaflet-popup-close-button');
    assert.match(close, /width: var\(--popup-close-size\);/);
    assert.match(close, /line-height: 1;/);
    assert.match(declarationsOf('.popup-header'), /padding-right: calc\(var\(--popup-close-size\)/);
    assert.match(declarationsOf('.pmr-pin-count'), /min-height: 18px;/);
    assert.doesNotMatch(declarationsOf('.pmr-pin-count'), /(^|\s)height:/);
  });

  test('the controls at the edges of the screen keep clear of its notch and home bar', () => {
    assert.match(variables.get('--view-toggle-top'), /env\(safe-area-inset-bottom\)/);
    assert.match(declarationsOf('.mobile-view-toggle'), /bottom: calc\(20px \+ env\(safe-area-inset-bottom\)\);/);
    assert.match(declarationsOf('.sidebar-header'), /env\(safe-area-inset-top\)/);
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
    const used = usedClasses([html, ...scripts].join('\n'));
    // `url(...)` paths are not class selectors, even when they contain a dot.
    const declarations = css.replace(/url\([^)]*\)/g, '');
    const classes = new Set([...declarations.matchAll(/\.([a-z][\w-]*)/g)].map((match) => match[1]));
    const unused = [...classes].filter((name) => !name.startsWith('leaflet-') && !used.has(name));
    assert.deepEqual(unused, []);
  });

  test('a class named like a word of the code, or an unknown variant, counts as unused', () => {
    const used = usedClasses(`
      const filter = 'multi'; // a toast
      listEl.querySelector('.spot-card');
      el.classList.toggle('is-active', toast);
      html = \`<p class="badge badge--\${kind} \${open ? 'is-open' : ''}">\`;
      badge('ok');
    `);
    const expected = ['spot-card', 'is-active', 'badge', 'badge--ok', 'is-open'];
    assert.deepEqual(expected.filter((name) => !used.has(name)), []);
    assert.deepEqual(['filter', 'toast', 'badge--gone'].filter((name) => used.has(name)), []);
  });

  test('every variable is declared in :root', () => {
    const outside = css.replace(/(?<=(^|[{}])\s*):root\s*\{[^{}]*\}/g, '');
    assert.deepEqual(outside.match(/(?<=[{;]\s*)--[\w-]+(?=\s*:)/g) ?? [], []);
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
