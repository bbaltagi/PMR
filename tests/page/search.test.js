import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage, record } from './open-page.js';

const WIDE = record('A', { regpar: 'GIG/GIC Elargi', plarel: 2 });
const STANDARD = record('B');
const ANSWER_LIMIT_MS = 12000;
const TOAST_DURATION_MS = 2400;

const idsOf = (page) => page.findAll('.spot-card').map((card) => card.dataset.spotId);
const placeOf = (request) => request.params.get('where').match(/POINT\((\S+) (\S+)\)/).slice(1);

async function openWithSpots(t, records = [WIDE, STANDARD], total = records.length) {
  const page = await openPage(t);
  await page.replyWith(records, total);
  return page;
}

describe('opening the page', () => {
  test('searches around the centre of Paris and shows that it is loading', async (t) => {
    const page = await openPage(t);
    assert.deepEqual(placeOf(page.lastRequest()), ['2.352200', '48.856600']);
    assert.equal(page.text('#results-count'), 'Recherche des places PMR…');
    assert.equal(page.findAll('.skeleton-card').length, 5);
  });

  test('uses the point and the radius of a shared link', async (t) => {
    const page = await openPage(t, { search: '?lat=48.87&lon=2.33&r=1000' });
    assert.deepEqual(placeOf(page.lastRequest()), ['2.330000', '48.870000']);
    assert.match(page.lastRequest().params.get('where'), /, 1000m\)$/);
    assert.equal(page.find('[data-radius="1000"]').getAttribute('aria-pressed'), 'true');
    assert.equal(page.text('#search-origin-pill'), 'Position partagée');
  });

  test('ignores a radius that the page does not offer', async (t) => {
    const page = await openPage(t, { search: '?r=333' });
    assert.match(page.lastRequest().params.get('where'), /, 500m\)$/);
  });
});

describe('showing the results', () => {
  test('shows the spots in the list, on the map and to screen readers', async (t) => {
    const page = await openWithSpots(t);
    assert.deepEqual(idsOf(page), ['A', 'B']);
    assert.equal(page.map.spotMarkers().length, 2);
    assert.equal(page.text('#results-count'), '2 emplacements · 3 places (500 m)');
    assert.equal(page.text('#mobile-list-count'), '2');
    assert.equal(page.text('#sr-live'), '2 emplacements PMR trouvés autour de Hôtel de Ville, Paris');
  });

  test('writes the search in the address, so that it can be shared', async (t) => {
    const page = await openWithSpots(t);
    const { searchParams } = page.url();
    assert.equal(Number(searchParams.get('lat')), 48.8566);
    assert.equal(Number(searchParams.get('lon')), 2.3522);
    assert.equal(searchParams.get('r'), '500');
  });

  test('reports a failure and searches again on demand', async (t) => {
    const page = await openPage(t);
    await page.lastRequest().reply({}, 503);
    assert.match(page.text('#status-banner'), /Impossible de contacter Open Data Paris/);
    assert.equal(page.text('#results-count'), 'Recherche impossible');
    assert.match(page.text('#sr-live'), /a échoué$/);

    await page.click('[data-banner-action="0"]');
    assert.equal(page.find('#status-banner').hidden, true);
    await page.replyWith([STANDARD]);
    assert.deepEqual(idsOf(page), ['B']);
  });

  test('reports a service that does not answer within 12 seconds', async (t) => {
    const page = await openPage(t);
    await page.wait(ANSWER_LIMIT_MS);
    assert.match(page.text('#status-banner'), /Impossible de contacter Open Data Paris/);
  });
});

describe('an area without a spot', () => {
  test('offers a wider radius and points to the closest spot', async (t) => {
    const page = await openWithSpots(t, []);
    await page.replyWith([record('C')]);
    assert.match(page.text('#status-banner'), /la plus proche se situe à .*Rue de Rivoli/);
    assert.match(page.text('.empty-state'), /Aucune place PMR dans ce rayon/);

    await page.click('#empty-state-action');
    assert.match(page.lastRequest().params.get('where'), /, 1000m\)$/);
    assert.equal(page.find('[data-radius="1000"]').getAttribute('aria-pressed'), 'true');
  });

  test('the closest spot can become the new search point', async (t) => {
    const page = await openWithSpots(t, []);
    await page.replyWith([record('C', { geo_point_2d: { lat: 48.88, lon: 2.31 } })]);
    await page.click('[data-banner-action="0"]');
    assert.deepEqual(placeOf(page.lastRequest()), ['2.310000', '48.880000']);
    assert.equal(page.text('#search-origin-pill'), 'Rue de Rivoli C');
  });

  test('stays usable when the closest spot cannot be found', async (t) => {
    const page = await openWithSpots(t, []);
    await page.lastRequest().fail();
    assert.equal(page.find('#status-banner').hidden, true);
    assert.match(page.text('.empty-state'), /Aucune place PMR dans ce rayon/);
  });
});

describe('filters and radius', () => {
  test('a filter keeps the matching spots in the list and on the map', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-filter="wide"]');
    assert.deepEqual(idsOf(page), ['A']);
    assert.equal(page.map.spotMarkers().length, 1);
    assert.equal(page.find('[data-filter="wide"]').getAttribute('aria-pressed'), 'true');
    assert.equal(page.find('[data-filter="all"]').getAttribute('aria-pressed'), 'false');
  });

  test('a filter without a match can be removed from the list', async (t) => {
    const page = await openWithSpots(t, [STANDARD]);
    await page.click('[data-filter="wide"]');
    assert.match(page.text('.empty-state'), /Aucune place avec ce filtre/);
    await page.click('#empty-state-action');
    assert.deepEqual(idsOf(page), ['B']);
  });

  test('another radius starts a new search and cancels the previous one', async (t) => {
    const page = await openPage(t);
    const [first] = page.requests;
    await page.click('[data-radius="250"]');
    assert.equal(first.isAborted(), true);
    assert.equal(page.requests.length, 2);
    assert.match(page.lastRequest().params.get('where'), /, 250m\)$/);
  });
});

describe('loading more spots', () => {
  test('adds the next page without repeating a spot, then hides the button', async (t) => {
    const page = await openWithSpots(t, [WIDE, STANDARD], 3);
    assert.match(page.text('#btn-load-more'), /1 restants/);
    await page.click('#btn-load-more');
    assert.equal(page.find('#btn-load-more').disabled, true);
    assert.equal(page.lastRequest().params.get('offset'), '2');

    await page.replyWith([STANDARD, record('C')], 3);
    assert.deepEqual(idsOf(page), ['A', 'B', 'C']);
    assert.equal(page.find('#load-more-wrap').hidden, true);
  });

  test('keeps the list and tells the user when it fails', async (t) => {
    const page = await openWithSpots(t, [WIDE], 2);
    await page.click('#btn-load-more');
    await page.lastRequest().fail();
    assert.match(page.text('#toast'), /Erreur lors du chargement/);
    assert.deepEqual(idsOf(page), ['A']);
    assert.equal(page.find('#btn-load-more').disabled, false);
  });

  test('cannot be asked twice, even after a change of filter', async (t) => {
    const page = await openWithSpots(t, [WIDE, STANDARD], 3);
    await page.click('#btn-load-more');
    await page.click('[data-filter="wide"]');
    assert.equal(page.find('#btn-load-more').disabled, true);
  });
});

describe('selecting a spot', () => {
  const isSelected = (page, id) =>
    page.find(`[data-spot-id="${id}"]`).getAttribute('aria-pressed') === 'true';

  test('a click on a card opens its popup, a second click deselects it', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="B"]');
    assert.equal(isSelected(page, 'B'), true);
    assert.equal(page.map.spotMarkers()[1].isPopupOpen, true);
    assert.match(page.map.spotMarkers()[1].icon.html, /pmr-pin--selected/);
    await page.click('[data-spot-id="B"]');
    assert.equal(isSelected(page, 'B'), false);
  });

  test('selecting another spot deselects the first one, in the list and on the map', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="A"]');
    await page.click('[data-spot-id="B"]');
    assert.equal(isSelected(page, 'A'), false);
    assert.equal(isSelected(page, 'B'), true);
    const [first, second] = page.map.spotMarkers();
    assert.doesNotMatch(first.icon.html, /pmr-pin--selected/);
    assert.match(second.icon.html, /pmr-pin--selected/);
  });

  test('Enter and Space work like a click', async (t) => {
    const page = await openWithSpots(t);
    await page.press('[data-spot-id="A"]', 'Enter');
    assert.equal(isSelected(page, 'A'), true);
    await page.press('[data-spot-id="A"]', ' ');
    assert.equal(isSelected(page, 'A'), false);
  });

  test('a click on a marker selects the card', async (t) => {
    const page = await openWithSpots(t);
    page.map.spotMarkers()[0].click();
    assert.equal(isSelected(page, 'A'), true);
  });

  test('copying the address does not select the spot', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="B"] [data-copy-address]');
    assert.deepEqual(page.copied, ['Rue de Rivoli B, 75004 Paris']);
    assert.equal(page.text('#toast'), 'Adresse copiée dans le presse-papiers');
    assert.equal(isSelected(page, 'B'), false);
  });

  test('the confirmation of a copy disappears by itself', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="B"] [data-copy-address]');
    const isVisible = () => page.find('#toast').classList.contains('is-visible');
    assert.equal(isVisible(), true);
    await page.wait(TOAST_DURATION_MS);
    assert.equal(isVisible(), false);
  });

  test('a filter that hides the selected spot deselects it', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="B"]');
    await page.click('[data-filter="wide"]');
    await page.click('[data-filter="all"]');
    assert.equal(isSelected(page, 'B'), false);
  });
});

describe('searching from the map', () => {
  test('offers to search the visible area once the map has moved', async (t) => {
    const page = await openWithSpots(t);
    assert.equal(page.find('#btn-search-area').hidden, true);
    page.map.move();
    assert.equal(page.find('#btn-search-area').hidden, false);
    await page.click('#btn-search-area');
    assert.deepEqual(placeOf(page.lastRequest()), ['2.340000', '48.860000']);
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('a right click searches around that point', async (t) => {
    const page = await openWithSpots(t);
    page.map.rightClick(48.85, 2.33);
    assert.deepEqual(placeOf(page.lastRequest()), ['2.330000', '48.850000']);
    assert.equal(page.text('#search-origin-pill'), 'Point sélectionné sur la carte');
  });
});
