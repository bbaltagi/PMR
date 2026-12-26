import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage, openWithSpots, record, triggerOf } from './open-page.js';

const LAYOUT_DELAY_MS = 60;
const SEARCH_AREA = '#btn-search-area';

// Far enough from the centre of Paris, where the page searches, to be worth searching around.
const FAR = record('A', { geo_point_2d: { lat: 48.87, lon: 2.37 } });
const NEAR = record('B');

const fits = (page) => page.map.moves.filter(({ method }) => method === 'fitBounds');
const offersTheArea = (page) => !page.find(SEARCH_AREA).hidden;

async function open(t, options) {
  const page = await openPage(t, options);
  await page.replyWith([FAR, NEAR]);
  page.map.endMove(); // the map centres on the search
  return page;
}

/** A phone on the list: the map is there but not displayed. */
async function showTheList(page) {
  await page.click('[data-mobile-view-btn="list"]');
  page.map.setHidden(true);
}

async function showTheMap(page) {
  page.map.setHidden(false);
  await page.click('[data-mobile-view-btn="map"]');
  await page.wait(LAYOUT_DELAY_MS);
}

async function changeRadiusOnTheList(t, options) {
  const page = await open(t, options);
  await showTheList(page);
  page.map.moves.length = 0;
  page.map.resizeWindow();
  await page.click('[data-radius="2000"]');
  return page;
}

describe('zooming out', () => {
  test('stops at the city, far from a view of the whole world', async (t) => {
    const page = await openPage(t);
    assert.equal(page.map.options().minZoom, 11);
  });
});

describe('a map that is not displayed', () => {
  test('is neither measured nor fitted to the new radius', async (t) => {
    const page = await changeRadiusOnTheList(t);
    assert.equal(page.map.measuresWhileHidden(), 0);
    assert.equal(fits(page).length, 0);
  });

  test('is fitted to the last radius, without an animation, once shown', async (t) => {
    const page = await changeRadiusOnTheList(t);
    await showTheMap(page);
    assert.deepEqual(fits(page), [{ method: 'fitBounds', animate: false }]);
    assert.equal(offersTheArea(page), false);
    await showTheMap(page);
    assert.equal(fits(page).length, 1);
  });

  test('shows the spot chosen after the search, not the radius', async (t) => {
    const page = await changeRadiusOnTheList(t);
    await page.replyWith([FAR, NEAR]);
    await page.click(triggerOf('A'));
    await showTheMap(page);
    assert.equal(fits(page).length, 0);
    assert.equal(page.map.spotMarkers()[0].isPopupOpen, true);
  });

  test('keeps the view of a later search that asks for no fit', async (t) => {
    const page = await changeRadiusOnTheList(t);
    page.map.rightClick(48.85, 2.33);
    await showTheMap(page);
    assert.equal(fits(page).length, 0);
  });

  test('is measured once when the user comes back to it twice in a row', async (t) => {
    const page = await open(t);
    await page.click('[data-mobile-view-btn="map"]');
    await page.click('[data-mobile-view-btn="map"]');
    await page.wait(LAYOUT_DELAY_MS);
    assert.equal(page.map.resizeCount(), 1);
  });

  test('is not measured when the user goes back to the list at once', async (t) => {
    const page = await open(t);
    await page.click('[data-mobile-view-btn="map"]');
    await showTheList(page);
    await page.wait(LAYOUT_DELAY_MS);
    assert.equal(page.map.measuresWhileHidden(), 0);
  });
});

describe('a map that changes size while the window keeps its own', () => {
  const options = { resizeObserver: true };

  test('is measured again, which is not a move of the user', async (t) => {
    const page = await open(t, options);
    page.map.setHeight(500); // a message or the suggestions take room above the map
    page.map.resizeMap();
    assert.equal(page.map.resizeCount(), 1);
    assert.equal(offersTheArea(page), false);
  });

  test('is left alone while hidden', async (t) => {
    const page = await open(t, options);
    await showTheList(page);
    page.map.resizeMap();
    assert.equal(page.map.measuresWhileHidden(), 0);
  });
});

describe('a movement under way', () => {
  test('is ended before the map fits a radius, whose move is not taken for the user’s', async (t) => {
    const page = await open(t);
    page.map.startPan();
    await page.click('[data-radius="1000"]');
    page.map.drag(); // stands for the end of the animated fit
    assert.equal(offersTheArea(page), false);
  });

  async function flyToA(t) {
    const page = await open(t);
    await page.click(triggerOf('A'));
    assert.equal(page.map.isFlying(), true);
    return page;
  }

  const interruptions = {
    'a click on another marker': (page) => page.map.spotMarkers()[1].click(),
    'a right click on the map': (page) => page.map.rightClick(48.85, 2.33),
    'unselecting the spot': (page) => page.click(triggerOf('A')),
  };
  for (const [action, act] of Object.entries(interruptions)) {
    test(`stops the flight to a spot on ${action}`, async (t) => {
      const page = await flyToA(t);
      await act(page);
      assert.equal(page.map.isFlying(), false);
    });
  }

  test('stops the flight before the popup of a clicked marker moves the map', async (t) => {
    const page = await flyToA(t);
    page.map.panPopupsAtOnce();
    page.map.spotMarkers()[1].click();
    assert.equal(page.map.pansDuringFlight(), 0);
  });

  test('leaves the next move to the user once a flight is stopped', async (t) => {
    const page = await flyToA(t);
    await page.click(triggerOf('A'));
    page.map.drag();
    assert.equal(offersTheArea(page), true);
  });
});

describe('the offer to search the visible area', () => {
  async function arriveOnAFarSpot(t) {
    const page = await open(t);
    await page.click(triggerOf('A'));
    page.map.endMove();
    return page;
  }

  test('is not made by a zoom that leaves the centre where it was', async (t) => {
    const page = await arriveOnAFarSpot(t);
    for (const level of [18, 16]) {
      page.map.zoomTo(level);
      page.map.endMove();
      assert.equal(offersTheArea(page), false);
    }
  });

  test('is made once the user moves the centre', async (t) => {
    const page = await arriveOnAFarSpot(t);
    page.map.drag();
    assert.equal(offersTheArea(page), true);
  });
});

describe('a context menu asked for on the map', () => {
  /** What a browser sends before the context menu it was asked for. */
  async function askForAMenu(page, type, init) {
    const Event = type === 'keydown' ? page.window.KeyboardEvent : page.window.Event;
    page.find('#map').dispatchEvent(new Event(type, { bubbles: true, ...init }));
    page.map.rightClick(48.85, 2.33);
    await page.wait(0);
  }

  const keys = { 'Shift+F10': { key: 'F10', shiftKey: true }, 'the Menu key': { key: 'ContextMenu' } };
  for (const [name, init] of Object.entries(keys)) {
    test(`searches nowhere with ${name}, which points at no place`, async (t) => {
      const page = await openWithSpots(t);
      await askForAMenu(page, 'keydown', init);
      assert.equal(page.requests.length, 1);
    });
  }

  test('searches there with a press on the map, even after a key', async (t) => {
    const page = await openWithSpots(t);
    await askForAMenu(page, 'keydown', keys['Shift+F10']);
    await askForAMenu(page, 'pointerdown');
    assert.equal(page.requests.length, 2);
  });
});
