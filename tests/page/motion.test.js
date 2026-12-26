import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage, record } from './open-page.js';

async function selectSpotOnTheList(t, options) {
  const page = await openPage(t, options);
  await page.replyWith([record('A')]);
  await page.click('.spot-card-trigger');
  return page;
}

async function selectSpotOnTheMap(t, options) {
  const page = await openPage(t, options);
  await page.replyWith([record('A')]);
  page.map.spotMarkers()[0].click();
  return page;
}

const movesOf = (page) => page.map.moves.map(({ method, animate }) => `${method}:${animate}`);

describe('with the usual motion', () => {
  test('the map moves and the list scrolls smoothly', async (t) => {
    const listPage = await selectSpotOnTheList(t);
    assert.deepEqual(movesOf(listPage), ['fitBounds:true', 'flyTo:true']);
    const mapPage = await selectSpotOnTheMap(t);
    assert.equal(mapPage.scrolls.at(-1).behavior, 'smooth');
    mapPage.map.autoPan();
    assert.equal(movesOf(mapPage).at(-1), 'panBy:true');
    assert.equal(mapPage.map.options().zoomAnimation, true);
  });
});

describe('when the user asks for reduced motion', () => {
  const options = { reducedMotion: true };

  test('the map jumps to the search area and to the selected spot', async (t) => {
    const page = await selectSpotOnTheList(t, options);
    assert.deepEqual(movesOf(page), ['fitBounds:false', 'setView:false']);
  });

  test('the list jumps to the spot selected on the map', async (t) => {
    const page = await selectSpotOnTheMap(t, options);
    assert.equal(page.scrolls.at(-1).behavior, 'auto');
  });

  test('the map does not glide to show a popup, nor animate zoom and fading', async (t) => {
    const page = await selectSpotOnTheMap(t, options);
    page.map.autoPan();
    assert.equal(movesOf(page).at(-1), 'panBy:false');
    const { zoomAnimation, fadeAnimation, markerZoomAnimation, inertia } = page.map.options();
    assert.deepEqual([zoomAnimation, fadeAnimation, markerZoomAnimation, inertia], [false, false, false, false]);
  });
});

describe('the marker of the search point', () => {
  test('is not a button: it takes neither clicks nor the keyboard focus', async (t) => {
    const page = await openPage(t);
    const [origin] = page.map.originMarkers();
    assert.equal(origin.options.interactive, false);
    assert.equal(origin.options.keyboard, false);
    // A tooltip needs the hover that a marker without interaction never gets.
    assert.equal(origin.options.title, undefined);
  });
});
