import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { STANDARD, WIDE, openPage, openWithSpots, record, triggerOf } from './open-page.js';

const THIRD = record('C');
const POPUP_FADE_MS = 200;

const markerOf = (page, id) =>
  page.map.spotMarkers().find((marker) => new RegExp(`rivoli ${id} \\(`, 'i').test(marker.title));

/** The controls of a popup that the keyboard reaches. */
const POPUP_CONTROLS = ['.leaflet-popup-close-button', '.nav-btn--waze', '.nav-btn--gmaps'];

async function openPopupOf(page, id) {
  await page.click(triggerOf(id));
  page.map.endMove();
  assert.equal(markerOf(page, id).isPopupOpen, true);
}

async function loadMore(page, records = [THIRD]) {
  await page.click('#btn-load-more');
  return () => page.replyWith(records, 3);
}

function assertSelected(marker, isSelected) {
  assert.equal(marker.icon.html.includes('pmr-pin--selected'), isSelected);
}

describe('a marker of a spot that stays on the map', () => {
  test('keeps the focus when more spots are loaded', async (t) => {
    const page = await openWithSpots(t, [WIDE, STANDARD], 3);
    const answer = await loadMore(page);
    const element = markerOf(page, 'B').getElement();
    element.focus();
    await answer();
    assert.equal(page.focused(), element);
    assert.equal(page.map.spotMarkers().length, 3);
  });

  for (const control of POPUP_CONTROLS) {
    test(`keeps its popup open and the focus on ${control} when more spots are loaded`, async (t) => {
      const page = await openWithSpots(t, [WIDE, STANDARD], 3);
      await openPopupOf(page, 'B');
      const answer = await loadMore(page);
      const element = markerOf(page, 'B').getPopup().getElement().querySelector(control);
      element.focus();
      await answer();
      await page.wait(POPUP_FADE_MS);
      assert.equal(markerOf(page, 'B').isPopupOpen, true);
      assert.equal(page.focused(), element);
    });
  }

  test('keeps the focus when the filter keeps its spot', async (t) => {
    const page = await openWithSpots(t);
    const element = markerOf(page, 'A').getElement();
    element.focus();
    await page.click('[data-filter="wide"]');
    assert.equal(page.focused(), element);
    assert.equal(page.map.spotMarkers().length, 1);
  });

  test('is closed and no longer marked as selected when its spot is unselected', async (t) => {
    const page = await openWithSpots(t);
    await openPopupOf(page, 'B');
    const marker = markerOf(page, 'B');
    assertSelected(marker, true);
    const selectedOffset = marker.options.zIndexOffset;

    await page.click(triggerOf('B'));
    assert.equal(marker.isPopupOpen, false);
    assertSelected(markerOf(page, 'B'), false);
    assert.ok(markerOf(page, 'B').options.zIndexOffset < selectedOffset);
  });
});

describe('the focus of a marker that leaves the map', () => {
  /** A position asked before going to the map arrives while the focus is there. */
  async function locateWithFocusOn(page, element) {
    await page.click('#btn-locate');
    element.focus();
    await page.gps.locate(48.85, 2.33);
  }

  // Leaflet makes the map a stop for the keyboard.
  async function openWithFocusableMap(t, options) {
    const page = await openPage(t, options);
    await page.replyWith([WIDE, STANDARD]);
    page.find('#map').tabIndex = 0;
    return page;
  }

  test('goes to the map when another search clears it', async (t) => {
    const page = await openWithFocusableMap(t);
    await locateWithFocusOn(page, markerOf(page, 'A').getElement());
    assert.equal(page.focused(), page.find('#map'));
  });

  const closings = { 'is still fading out': false, 'closes at once with reduced motion': true };
  for (const [closing, reducedMotion] of Object.entries(closings)) {
    test(`goes to the map when it was in the popup, which ${closing}`, async (t) => {
      const page = await openWithFocusableMap(t, { reducedMotion });
      await openPopupOf(page, 'A');
      const link = markerOf(page, 'A').getPopup().getElement().querySelector('.nav-btn--waze');
      await locateWithFocusOn(page, link);
      assert.equal(page.focused(), page.find('#map'));
    });
  }

  test('goes to the results when the map is not on screen', async (t) => {
    const page = await openWithFocusableMap(t);
    page.find('#map').focus = () => {};
    await locateWithFocusOn(page, markerOf(page, 'A').getElement());
    assert.equal(page.focused(), page.find('#results-count'));
  });

  test('is left alone when it was elsewhere', async (t) => {
    const page = await openWithFocusableMap(t);
    await locateWithFocusOn(page, page.find('[data-radius="500"]'));
    assert.equal(page.focused(), page.find('[data-radius="500"]'));
  });
});
