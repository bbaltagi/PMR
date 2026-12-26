import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage, openWithSpots, triggerOf } from './open-page.js';

const LAYOUT_DELAY_MS = 60;

/** Gives an element the place it takes on screen. */
function place(element, rect) {
  element.getBoundingClientRect = () => ({ ...rect, height: rect.bottom - rect.top });
}

/** A popup opened from its marker, as Leaflet does on a click. */
function openPopupOf(page, index = 0) {
  const marker = page.map.spotMarkers()[index];
  marker.openPopup();
  return marker.popup;
}

async function resize(page, height) {
  page.map.setHeight(height);
  page.map.resizeWindow();
  await page.wait(LAYOUT_DELAY_MS);
}

describe('a message on a small screen', () => {
  test('is brought into view, as the controls above it may leave it no room', async (t) => {
    const page = await openPage(t);
    await page.lastRequest().reply({}, 503);
    assert.equal(page.scrolled.at(-1), page.find('#status-banner'));
    assert.deepEqual(page.scrolls.at(-1), { block: 'nearest' });
  });
});

describe('switching between the two views of a phone', () => {
  test('brings the map into view when it is shown again', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-mobile-view-btn="list"]');
    await page.click('[data-mobile-view-btn="map"]');
    assert.equal(page.scrolled.at(-1), page.find('#map'));
  });

  test('brings the spot chosen on the map into view in the list', async (t) => {
    const page = await openWithSpots(t);
    openPopupOf(page, 1);
    page.scrolled.length = 0; // the hidden list could not move then
    await page.click('[data-mobile-view-btn="list"]');
    assert.deepEqual(page.scrolled, [page.find('[data-spot-id="B"]')]);
  });

  test('leaves the list where it is when no spot is chosen', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-mobile-view-btn="list"]');
    assert.deepEqual(page.scrolled, []);
  });
});

describe('the room left to a popup by what floats at the bottom of the map', () => {
  // The window of jsdom is 768px high, as the map.
  const covers = {
    'the map credits': (page) => page.map.attribution(),
    'the hint of the right click': (page) => page.find('.map-hint'),
  };
  for (const [name, element] of Object.entries(covers)) {
    test(`ends the popup above ${name}`, async (t) => {
      const page = await openWithSpots(t);
      place(element(page), { top: 668, bottom: 700 });
      assert.deepEqual(openPopupOf(page).options.autoPanPaddingBottomRight, [24, 108]);
    });
  }

  test('ignores map credits that are hidden', async (t) => {
    const page = await openWithSpots(t);
    place(page.map.attribution(), { top: 668, bottom: 700 });
    page.map.attribution().style.visibility = 'hidden';
    assert.deepEqual(openPopupOf(page).options.autoPanPaddingBottomRight, [24, 24]);
  });
});

describe('a popup on a map that runs past the window', () => {
  test('stays in the part of the map on screen', async (t) => {
    const page = await openWithSpots(t);
    // Scrolled 100px past the top of a map that ends 132px below the window.
    page.map.L.map('map', {}).getContainer().getBoundingClientRect = () => ({
      top: -100, bottom: 900, height: 1000, left: 0, right: 860, width: 860,
    });
    const { options } = openPopupOf(page);
    assert.deepEqual(options.autoPanPaddingTopLeft, [24, 108]);
    assert.deepEqual(options.autoPanPaddingBottomRight, [24, 156]);
  });
});

describe('a popup already open when the map changes size', () => {
  async function openThenShrink(t) {
    const page = await openWithSpots(t);
    page.map.endMove(); // the map centres on the search
    await page.click(triggerOf('A'));
    page.map.endMove(); // the map arrives on the spot
    return page;
  }

  test('is fitted again to the new size', async (t) => {
    const page = await openThenShrink(t);
    const { options } = page.map.spotMarkers()[0].popup;
    const before = options.maxHeight;
    await resize(page, 400);
    assert.equal(options.maxHeight, before - 368);
  });

  test('brought back into view, does not offer to search the visible area', async (t) => {
    const page = await openThenShrink(t);
    page.map.panPopupsAtOnce();
    const { popup } = page.map.spotMarkers()[0];
    const redraw = popup.update;
    popup.update = () => {
      redraw();
      page.map.autoPanStart();
      page.map.endMove();
    };
    await resize(page, 400);
    assert.equal(page.find('#btn-search-area').hidden, true);
    page.map.drag(); // the user moves the map
    assert.equal(page.find('#btn-search-area').hidden, false);
  });

  test('keeps the focus on the same link of the popup', async (t) => {
    const page = await openThenShrink(t);
    page.find('.leaflet-popup .popup-actions a:nth-child(2)').focus();
    await resize(page, 400);
    assert.equal(page.focused(), page.find('.leaflet-popup .popup-actions a:nth-child(2)'));
  });

  test('is brought into view with the map when the screen is rotated', async (t) => {
    const page = await openThenShrink(t);
    page.map.setWidth(390);
    await resize(page, 400);
    assert.equal(page.scrolled.at(-1), page.find('#map'));
  });

  test('leaves the page where it is when only the height of the map changes', async (t) => {
    const page = await openThenShrink(t);
    page.scrolled.length = 0;
    await resize(page, 700); // as when the address bar of a phone slides away
    assert.deepEqual(page.scrolled, []);
  });

  test('is left closed once the user closed it', async (t) => {
    const page = await openThenShrink(t);
    page.map.spotMarkers()[0].closePopup();
    await resize(page, 400);
    assert.equal(page.map.openedPopups.length, 1);
  });
});
