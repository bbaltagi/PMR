import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { STANDARD, WIDE, openPage, openWithSpots, triggerOf } from './open-page.js';

const TOGGLE = '#btn-controls';

describe('the radius and filters of a phone', () => {
  test('start folded, and unfold and fold again with their button', async (t) => {
    const page = await openWithSpots(t);
    const toggle = page.find(TOGGLE);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(toggle.getAttribute('aria-controls'), 'controls-panel');
    assert.ok(page.find('#controls-panel [data-radius="500"]'));
    await page.click(TOGGLE);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    await page.click(TOGGLE);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  });

  test('are summed up on the button as they change', async (t) => {
    const page = await openWithSpots(t);
    assert.equal(page.text(TOGGLE), 'Rayon 500 m · Toutes');
    await page.click('[data-filter="wide"]');
    assert.equal(page.text(TOGGLE), 'Rayon 500 m · Élargies');
    await page.click('[data-radius="1000"]');
    assert.equal(page.text(TOGGLE), 'Rayon 1 km · Élargies');
  });

  test('are summed up with the radius of a shared link', async (t) => {
    const page = await openPage(t, { search: '?r=2000' });
    assert.equal(page.text(TOGGLE), 'Rayon 2 km · Toutes');
  });

  test('take the focus of the results when neither they nor the radius are on screen', async (t) => {
    const page = await openPage(t);
    await page.lastRequest().reply({}, 503);
    page.find('#results-count').focus = () => {};
    page.find('[data-radius="500"]').focus = () => {};
    page.find('[data-banner-action="0"]').focus();
    await page.click('[data-banner-action="0"]');
    assert.equal(page.focused(), page.find(TOGGLE));
  });
});

describe('the header of a phone', () => {
  test('keeps the colon of the origin with its word', async (t) => {
    const page = await openPage(t);
    assert.match(page.find('.search-origin').textContent, /Origine\u00a0:/);
  });

  test('has the GPS button and the radius and filters on one row', async (t) => {
    const page = await openPage(t);
    assert.ok(page.find('.locate-row #btn-locate'));
    assert.ok(page.find('.locate-row #btn-controls'));
  });
});

describe('a popup opened on the map', () => {
  test('folds the radius and filters, to leave its itineraries the height of the map', async (t) => {
    const page = await openWithSpots(t);
    await page.click(TOGGLE);
    page.map.spotMarkers()[0].openPopup();
    assert.equal(page.find(TOGGLE).getAttribute('aria-expanded'), 'false');
  });

  test('is fitted at once to the taller map, over the pan made for the shorter one', async (t) => {
    const page = await openWithSpots(t);
    const isFolded = () => page.find(TOGGLE).getAttribute('aria-expanded') === 'false';
    page.map.L.map('map', {}).getContainer().getBoundingClientRect = () => {
      const height = isFolded() ? 600 : 470;
      return { top: 0, bottom: height, height, left: 0, right: 320, width: 320 };
    };
    await page.click(TOGGLE);
    const marker = page.map.spotMarkers()[0];
    const { popup } = marker;
    const redraw = popup.update;
    const refits = [];
    popup.update = () => {
      refits.push({ whilePanning: page.map.isPanning() });
      redraw();
    };
    page.map.startPan(); // Leaflet brings the popup into view as it opens
    marker.openPopup();
    assert.deepEqual(refits, [{ whilePanning: false }]);
    assert.ok(popup.options.maxHeight > 0);
  });
});

describe('the closest spot on the map', () => {
  const pinOf = (page, index) => page.map.spotMarkers()[index].getElement().querySelector('.pmr-pin');

  test('is the only pin singled out, above the others, and follows the filter', async (t) => {
    const page = await openWithSpots(t, [STANDARD, WIDE]);
    const [first, second] = page.map.spotMarkers();
    assert.ok(pinOf(page, 0).classList.contains('pmr-pin--closest'));
    assert.ok(!pinOf(page, 1).classList.contains('pmr-pin--closest'));
    assert.ok(first.options.zIndexOffset > second.options.zIndexOffset);
    await page.click('[data-filter="wide"]');
    assert.ok(second.getElement().querySelector('.pmr-pin--closest'));
  });

  test('is told in its popup, and only there', async (t) => {
    const page = await openWithSpots(t, [STANDARD, WIDE]);
    const badgeOf = (marker) => {
      marker.openPopup();
      return marker.getPopup().getElement().querySelector('.badge--closest');
    };
    const [first, second] = page.map.spotMarkers();
    assert.equal(badgeOf(first).textContent, 'La plus proche');
    assert.equal(badgeOf(second), null);
  });

  test('is offered by a button that selects it and opens its popup', async (t) => {
    const page = await openWithSpots(t, [STANDARD, WIDE]);
    assert.match(page.text('#btn-closest'), /^La plus proche : .*Rivoli B · .+m$/);
    await page.click('#btn-closest');
    page.map.endMove();
    assert.equal(page.map.spotMarkers()[0].isPopupOpen, true);
    assert.equal(page.find('[data-spot-id="B"]').classList.contains('is-selected'), true);
  });

  test('is not offered without any spot', async (t) => {
    const page = await openWithSpots(t, []);
    assert.equal(page.find('#btn-closest').hidden, true);
  });
});

describe('choosing a spot', () => {
  test('says where the distances are measured from', async (t) => {
    const page = await openWithSpots(t);
    assert.equal(page.text('.search-origin'), 'Origine : Hôtel de Ville, Paris');
  });

  test('singles out the first spot of the list, whatever the filter', async (t) => {
    const page = await openWithSpots(t, [STANDARD, WIDE]);
    const closest = () => page.findAll('.badge--closest').map((badge) => badge.closest('li').dataset.spotId);
    assert.deepEqual(closest(), ['B']);
    await page.click('[data-filter="wide"]');
    assert.deepEqual(closest(), ['A']);
  });

  test('brings the unfolded card of the list into view', async (t) => {
    const page = await openWithSpots(t);
    await page.click(triggerOf('B'));
    assert.deepEqual(page.scrolled, [page.find('[data-spot-id="B"]')]);
    assert.equal(page.scrolls[0].block, 'nearest');
    await page.click(triggerOf('B'));
    assert.equal(page.scrolled.length, 1);
  });

  test('copies the address from the popup of the map', async (t) => {
    const page = await openWithSpots(t);
    page.map.spotMarkers()[1].openPopup();
    await page.click('.leaflet-popup [data-copy-address]');
    assert.deepEqual(page.copied, ['Rue de Rivoli B, 75004 Paris']);
    assert.equal(page.text('#toast'), 'Adresse copiée dans le presse-papiers');
  });
});

describe('the information window', () => {
  test('says that the service is independent and how a wide spot is drawn', async (t) => {
    const page = await openPage(t);
    const text = page.text('#info-modal');
    assert.match(text, /service civique indépendant, non affilié à la Ville de Paris/);
    assert.match(text, /cartouche rectangulaire à double bordure/);
    assert.match(text, /interrogés en direct/);
    assert.doesNotMatch(text, /interrogés en temps réel/);
  });
});
