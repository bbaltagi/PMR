/**
 * Opens the real index.html with the real app, in a simulated page: no network, no real wait.
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

import { JSDOM } from 'jsdom';

import { createLeaflet } from './leaflet.js';
import { createSensors } from './sensors.js';

register('./fresh-modules.js', import.meta.url);

// jsdom must neither load the scripts nor the map library: the test imports the app itself.
const HTML = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace(
  /<script[\s\S]*?<\/script>/g,
  ''
);
let pageCount = 0;

export function record(id, extra = {}) {
  return {
    id_old: id,
    geo_point_2d: { lat: 48.857, lon: 2.353 },
    typevoie: 'RUE',
    nomvoie: `DE RIVOLI ${id}`,
    arrond: 4,
    plarel: 1,
    confsign: 'Conforme',
    ...extra,
  };
}

export const WIDE = record('A', { regpar: 'GIG/GIC Elargi', plarel: 2 });
export const STANDARD = record('B');

/** The button that selects a spot, in its card. */
export const triggerOf = (id) => `[data-spot-id="${id}"] .spot-card-trigger`;

export async function openWithSpots(t, records = [WIDE, STANDARD], total = records.length) {
  const page = await openPage(t);
  await page.replyWith(records, total);
  return page;
}

/**
 * Lets the pending promises run, so that the page shows the answer.
 */
function settle() {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/**
 * Stand-in for fetch: keeps each request pending until the test answers it.
 * `ignoreAborts` lets an answer that was already on its way arrive after the abort.
 */
function createNetwork({ ignoreAborts }) {
  const requests = [];
  const fetch = (url, { signal }) =>
    new Promise((resolve, reject) => {
      const abort = () => reject(new DOMException('This operation was aborted', 'AbortError'));
      if (signal.aborted) abort();
      else if (!ignoreAborts) signal.addEventListener('abort', abort, { once: true });
      requests.push({
        params: new URL(url).searchParams,
        isAborted: () => signal.aborted,
        reply: async (body, status = 200) => {
          resolve({ ok: status < 400, status, json: async () => body });
          await settle();
        },
        fail: async () => {
          reject(new TypeError('Failed to fetch'));
          await settle();
        },
      });
    });
  return { requests, fetch };
}

/**
 * Stand-in for the GPS: `locate` and `refuse` answer the last request, `requests` any of them.
 * `move` sends a new position to those who follow it, `watches` counts them.
 */
function createGps() {
  const requests = [];
  const watchers = new Map();
  let watchCount = 0;
  const codes = { PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
  return {
    api: {
      watchPosition: (onSuccess) => {
        watchCount += 1;
        watchers.set(watchCount, onSuccess);
        return watchCount;
      },
      clearWatch: (id) => watchers.delete(id),
      getCurrentPosition: (onSuccess, onError) => {
        requests.push({
          locate: async (latitude, longitude) => {
            onSuccess({ coords: { latitude, longitude } });
            await settle();
          },
          refuse: async () => {
            onError({ code: codes.PERMISSION_DENIED, ...codes });
            await settle();
          },
        });
      },
    },
    requests,
    locate: (latitude, longitude) => requests.at(-1).locate(latitude, longitude),
    refuse: () => requests.at(-1).refuse(),
    watches: () => watchers.size,
    move: async (heading, speed) => {
      watchers.forEach((onSuccess) => onSuccess({ coords: { heading, speed } }));
      await settle();
    },
  };
}

function setGlobals(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
}

/**
 * Tells which event types still have a capture listener on the document.
 */
function watchCaptureListeners(document) {
  const listeners = new Map();
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  document.addEventListener = (type, listener, options) => {
    if (options?.capture) listeners.set(listener, [...(listeners.get(listener) ?? []), type]);
    add(type, listener, options);
  };
  document.removeEventListener = (type, listener, options) => {
    if (options?.capture) listeners.set(listener, (listeners.get(listener) ?? []).filter((added) => added !== type));
    remove(type, listener, options);
  };
  return () => [...listeners.values()].flat();
}

/**
 * Opens the page for one test. `search` is the query string, `gpsPermission` the choice
 * the user made before ('granted' | 'prompt' | 'denied'). To reload a page, open it again with
 * its `address()`, as the browser keeps the state of the history. `resizeObserver` gives the
 * page a ResizeObserver, which `map.resizeMap()` triggers. `withoutRotatePlugin` leaves the map
 * library without its rotation; the other options are those of tests/page/sensors.js.
 */
export async function openPage(t, options = {}) {
  const { search = '', historyState = null, gpsPermission = 'prompt', ignoreAborts = false, reducedMotion = false, withoutLeaflet = false, resizeObserver = false, withoutRotatePlugin = false } = options;
  t.mock.timers.reset(); // left by a previous page of the same test
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { window } = new JSDOM(HTML, { url: `https://pmr.test/${search}` });
  const { document } = window;
  t.after(() => window.close());
  window.history.replaceState(historyState, '');
  const network = createNetwork({ ignoreAborts });
  const gps = createGps();
  const leaflet = createLeaflet({ withoutRotatePlugin });
  const sensors = createSensors(window, options);
  const copied = [];

  const watched = watchCaptureListeners(document);
  const scrolls = [];
  const scrolled = []; // the elements brought into view, in order
  // Not implemented by jsdom.
  window.Element.prototype.scrollIntoView = function scrollIntoView(options) {
    scrolls.push(options);
    scrolled.push(this);
  };
  window.matchMedia = (query) => ({ matches: reducedMotion && query === '(prefers-reduced-motion: reduce)' });
  setGlobals(t, {
    window,
    document,
    navigator: {
      geolocation: gps.api,
      permissions: { query: async () => ({ state: gpsPermission }) },
      clipboard: { writeText: async (text) => copied.push(text) },
    },
    fetch: network.fetch,
    requestAnimationFrame: (callback) => callback(),
    CSS: { escape: (text) => text },
    ResizeObserver: resizeObserver ? leaflet.ResizeObserver : undefined,
    L: withoutLeaflet ? undefined : leaflet.L,
  });

  pageCount += 1;
  await import(`../../js/app.js?page=${pageCount}`);
  await settle();

  const find = (selector) => document.querySelector(selector);
  return {
    window,
    find,
    findAll: (selector) => [...document.querySelectorAll(selector)],
    text: (selector) => find(selector).textContent.replace(/\s+/g, ' ').trim(),
    url: () => new URL(window.location.href),
    address: () => ({ search: window.location.search, historyState: window.history.state }),
    focused: () => document.activeElement,
    copied,
    captureListeners: watched,
    scrolls,
    scrolled,
    gps,
    sensors,
    map: leaflet,
    requests: network.requests,
    lastRequest: () => network.requests.at(-1),
    replyWith: (records, total = records.length) =>
      network.requests.at(-1).reply({ total_count: total, results: records }),
    click: async (selector) => {
      find(selector).click();
      await settle();
    },
    press: async (selector, key, modifiers) => {
      const event = new window.KeyboardEvent('keydown', { key, ...modifiers, bubbles: true, cancelable: true });
      find(selector).dispatchEvent(event);
      await settle();
      return event;
    },
    fire: async (selector, type) => {
      find(selector).dispatchEvent(new window.Event(type, { bubbles: true }));
      await settle();
    },
    leaveAddressField: () => {
      find('#search-input').focus();
      find('#search-input').blur();
    },
    type: (text) => {
      const input = find('#search-input');
      input.focus(); // text is only typed in a focused field
      input.value = text;
      input.dispatchEvent(new window.Event('input'));
    },
    mouseDown: async (selector, button = 0) => {
      const event = new window.MouseEvent('mousedown', { button, bubbles: true, cancelable: true });
      find(selector).dispatchEvent(event);
      await settle();
      return event;
    },
    wait: async (ms) => {
      t.mock.timers.tick(ms);
      await settle();
    },
  };
}
