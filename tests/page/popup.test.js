import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openWithSpots, triggerOf } from './open-page.js';

const LAYOUT_DELAY_MS = 60;

const openPopups = (page) => page.map.spotMarkers().filter((marker) => marker.isPopupOpen);

/** A phone on the list: the map is there but not displayed. */
async function openOnTheList(t) {
  const page = await openWithSpots(t);
  await page.click('[data-mobile-view-btn="list"]');
  page.map.setHidden(true);
  return page;
}

async function showTheMap(page) {
  page.map.setHidden(false);
  await page.click('[data-mobile-view-btn="map"]');
  await page.wait(LAYOUT_DELAY_MS);
}

/** Gives an element of the page the place it takes on screen. */
function place(page, selector, rect) {
  page.find(selector).getBoundingClientRect = () => ({ ...rect, height: rect.bottom - rect.top });
}

describe('a spot chosen in the list, next to the map', () => {
  test('opens its popup once the map has stopped moving', async (t) => {
    const page = await openWithSpots(t);
    await page.click(triggerOf('A'));
    assert.equal(openPopups(page).length, 0);
    page.map.endMove();
    assert.deepEqual(openPopups(page), [page.map.spotMarkers()[0]]);
  });

  test('closes the popup of the previous spot while the map moves', async (t) => {
    const page = await openWithSpots(t);
    await page.click(triggerOf('A'));
    page.map.endMove();
    await page.click(triggerOf('B'));
    assert.equal(openPopups(page).length, 0);
  });

  test('only opens the popup of the last spot chosen during the move', async (t) => {
    const page = await openWithSpots(t);
    await page.click(triggerOf('A'));
    await page.click(triggerOf('B'));
    page.map.endMove();
    assert.equal(page.map.openedPopups.length, 1);
    assert.deepEqual(openPopups(page), [page.map.spotMarkers()[1]]);
  });

  test('does not open the popup of a spot unselected during the move', async (t) => {
    const page = await openWithSpots(t);
    await page.click(triggerOf('A'));
    await page.click(triggerOf('A'));
    page.map.endMove();
    assert.equal(page.map.openedPopups.length, 0);
  });

  test('waits for its own move when the choice cuts short a movement under way', async (t) => {
    const page = await openWithSpots(t);
    page.map.endMove(); // the map centres on the search
    page.map.startPan(); // a popup being brought into view, or a drag still gliding
    await page.click(triggerOf('A'));
    assert.equal(page.map.openedPopups.length, 0);
    page.map.endMove();
    assert.deepEqual(openPopups(page), [page.map.spotMarkers()[0]]);
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('does not offer to search the area the popup moved the map to', async (t) => {
    const page = await openWithSpots(t);
    page.map.endMove(); // the map centres on the search
    await page.click(triggerOf('A'));
    page.map.endMove();
    page.map.autoPanStart();
    page.map.endMove();
    assert.equal(page.find('#btn-search-area').hidden, true);
    page.map.drag(); // the user moves the map
    assert.equal(page.find('#btn-search-area').hidden, false);
  });
});

describe('a spot chosen in the list, on a phone where the map is hidden', () => {
  test('opens its popup when the map is shown', async (t) => {
    const page = await openOnTheList(t);
    await page.click(triggerOf('A'));
    page.map.endMove();
    assert.equal(page.map.openedPopups.length, 0);
    await showTheMap(page);
    assert.deepEqual(openPopups(page), [page.map.spotMarkers()[0]]);
  });

  test('does not take the new size of the shown map for a move of the user', async (t) => {
    const page = await openOnTheList(t);
    page.map.endMove(); // the map centres on the search
    await showTheMap(page);
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('moves the hidden map without an animation that would still run when it shows', async (t) => {
    const page = await openOnTheList(t);
    await page.click(triggerOf('A'));
    assert.deepEqual(page.map.moves.at(-1), { method: 'setView', animate: false });
  });

  test('opens its popup when the window grows enough to show the map again', async (t) => {
    const page = await openOnTheList(t);
    await page.click(triggerOf('A'));
    page.map.setHidden(false);
    page.map.resizeWindow();
    assert.equal(openPopups(page).length, 1);
  });

  const forgets = {
    'unselected it': (page) => page.click(triggerOf('B')),
    'started another search': (page) => page.click('[data-radius="250"]'),
    'filtered it out': (page) => page.click('[data-filter="wide"]'),
  };
  for (const [action, act] of Object.entries(forgets)) {
    test(`opens no popup when the user ${action} before showing the map`, async (t) => {
      const page = await openOnTheList(t);
      await page.click(triggerOf('B'));
      await act(page);
      await showTheMap(page);
      assert.equal(page.map.openedPopups.length, 0);
    });
  }

  test('keeps the popup to show when the list is filtered and still holds the spot', async (t) => {
    const page = await openOnTheList(t);
    await page.click(triggerOf('A'));
    await page.click('[data-filter="wide"]');
    await showTheMap(page);
    assert.equal(openPopups(page).length, 1);
  });
});

describe('a window resized after a spot was chosen far from the search', () => {
  // Leaflet delays some `moveend` events after a resize: this waits them all out.
  const AFTER_RESIZE_MS = 500;

  async function openFarFromTheSearch(t) {
    const page = await openWithSpots(t);
    page.map.endMove(); // the map centres on the search
    await page.click(triggerOf('A'));
    page.map.endMove(); // the map arrives on the spot
    return page;
  }

  test('does not offer to search the visible area', async (t) => {
    const page = await openFarFromTheSearch(t);
    page.map.setWidth(390);
    page.map.resizeWindow();
    await page.wait(AFTER_RESIZE_MS);
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('does not offer it after several quick resizes', async (t) => {
    const page = await openFarFromTheSearch(t);
    for (const width of [500, 700, 900, 390]) {
      page.map.setWidth(width);
      page.map.resizeWindow();
    }
    await page.wait(AFTER_RESIZE_MS);
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('does not offer it when the resize happens while the map moves to the spot', async (t) => {
    const page = await openWithSpots(t);
    page.map.endMove();
    await page.click(triggerOf('A'));
    page.map.resizeWindow();
    await page.wait(AFTER_RESIZE_MS);
    page.map.endMove(); // the map arrives on the spot
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('waits for the map to arrive before opening the popup of a spot', async (t) => {
    const page = await openWithSpots(t);
    page.map.endMove();
    await page.click(triggerOf('A'));
    page.map.resizeWindow();
    assert.equal(page.map.openedPopups.length, 0);
    page.map.endMove(); // the map arrives on the spot
    assert.deepEqual(openPopups(page), [page.map.spotMarkers()[0]]);
  });

  test('offers it after a popup opened by the resize moved the map at once', async (t) => {
    const page = await openOnTheList(t);
    page.map.endMove(); // the map centres on the search
    await page.click(triggerOf('A'));
    page.map.endMove(); // the map arrives on the spot
    page.map.panPopupsAtOnce();
    page.map.setHidden(false);
    page.map.resizeWindow();
    assert.equal(openPopups(page).length, 1);
    assert.equal(page.find('#btn-search-area').hidden, true);
    page.map.drag(); // the user moves the map
    assert.equal(page.find('#btn-search-area').hidden, false);
  });

  test('offers it as soon as the user moves the map', async (t) => {
    const page = await openFarFromTheSearch(t);
    page.map.resizeWindow();
    page.map.drag(); // a drag or an arrow key, right after the resize
    assert.equal(page.find('#btn-search-area').hidden, false);
  });
});

describe('the room left to a popup', () => {
  async function openFromTheMap(t, { height, topBottom, pillTop }) {
    const page = await openWithSpots(t);
    page.map.setHeight(height);
    place(page, '.map-floating-top', { top: 10, bottom: topBottom });
    if (pillTop) place(page, '.mobile-view-toggle', { top: pillTop, bottom: pillTop + 52 });
    const [marker] = page.map.spotMarkers();
    marker.openPopup(); // what Leaflet does on a click
    return marker.popup.options;
  }

  test('starts under the top controls and ends above the Carte / Liste switch', async (t) => {
    // The switch floats over the bottom of the map, 72px of it.
    const options = await openFromTheMap(t, { height: 543, topBottom: 112, pillTop: 471 });
    assert.deepEqual(options.autoPanPaddingTopLeft, [24, 120]);
    assert.deepEqual(options.autoPanPaddingBottomRight, [24, 80]);
    assert.equal(options.maxHeight, 301);
  });

  test('takes back the room of the top controls when they are hidden', async (t) => {
    const page = await openWithSpots(t);
    page.map.setHeight(256);
    place(page, '.map-floating-top', { top: 10, bottom: 112 });
    page.find('.map-floating-top').style.visibility = 'hidden';
    const [marker] = page.map.spotMarkers();
    marker.openPopup();
    assert.deepEqual(marker.popup.options.autoPanPaddingTopLeft, [24, 8]);
  });

  test('keeps the popup beside the zoom buttons', async (t) => {
    const page = await openWithSpots(t);
    page.map.setWidth(390);
    page.map.zoomButtons().getBoundingClientRect = () => ({ left: 10, right: 58, width: 48 });
    const [marker] = page.map.spotMarkers();
    marker.openPopup();
    assert.deepEqual(marker.popup.options.autoPanPaddingTopLeft, [66, 8]);
    assert.deepEqual(marker.popup.options.autoPanPaddingBottomRight, [24, 24]);
  });
});
