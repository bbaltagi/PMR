import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { STANDARD, WIDE, openPage, openWithSpots, record, triggerOf } from './open-page.js';

const ANSWER_LIMIT_MS = 12000;
const TOAST_DURATION_MS = 2400;

const idsOf = (page) => page.findAll('.spot-card').map((card) => card.dataset.spotId);
const placeOf = (request) => request.params.get('where').match(/POINT\((\S+) (\S+)\)/).slice(1);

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

  test('names the list button after a failure, then shows the count again', async (t) => {
    const page = await openPage(t);
    const button = () => page.find('[data-mobile-view-btn="list"]');
    await page.lastRequest().reply({}, 503);
    assert.equal(button().getAttribute('aria-label'), 'Liste (recherche impossible)');

    await page.click('[data-banner-action="0"]');
    assert.equal(button().getAttribute('aria-label'), 'Liste (recherche en cours)');

    await page.replyWith([STANDARD]);
    assert.equal(button().hasAttribute('aria-label'), false);
    assert.equal(page.text('[data-mobile-view-btn="list"]'), 'Liste (1)');
  });

  const listButton = '[data-mobile-view-btn="list"]';
  const assertListButtonLoading = (page) => {
    assert.equal(page.text(listButton), 'Liste (…)');
    assert.equal(page.find(listButton).getAttribute('aria-label'), 'Liste (recherche en cours)');
  };

  test('shows no count on the list button during the first search', async (t) => {
    assertListButtonLoading(await openPage(t));
  });

  test('drops the previous count from the list button during a new search', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-radius="1000"]');
    assertListButtonLoading(page);

    await page.replyWith([STANDARD]);
    assert.equal(page.text(listButton), 'Liste (1)');
    assert.equal(page.find(listButton).hasAttribute('aria-label'), false);
  });

  test('announces a single spot in the singular', async (t) => {
    const page = await openWithSpots(t, [STANDARD]);
    assert.equal(page.text('#sr-live'), '1 emplacement PMR trouvé autour de Hôtel de Ville, Paris');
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

  test('says so without waiting for the closest spot', async (t) => {
    const page = await openWithSpots(t, []);
    assert.match(page.text('.empty-state'), /Aucune place PMR dans ce rayon/);
    assert.equal(page.text('#sr-live'), '0 emplacement PMR trouvé autour de Hôtel de Ville, Paris');
  });

  test('stays usable when the closest spot cannot be found', async (t) => {
    const page = await openWithSpots(t, []);
    await page.lastRequest().fail();
    assert.equal(page.find('#status-banner').hidden, true);
    assert.match(page.text('.empty-state'), /Aucune place PMR dans ce rayon/);
  });
});

describe('a search replaced by another one', () => {
  const isLoading = (page) =>
    page.text('#results-count') === 'Recherche des places PMR…' &&
    page.findAll('.skeleton-card').length === 5 &&
    page.map.spotMarkers().length === 0;

  async function replaceWhileLoadingMore(t) {
    const page = await openPage(t, { ignoreAborts: true });
    await page.replyWith([WIDE], 2);
    await page.click('#btn-load-more');
    const nextPage = page.lastRequest();
    await page.click('[data-radius="1000"]');
    return { page, nextPage };
  }

  test('hides its spots while the new one is loading, even after a change of filter', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-radius="1000"]');
    assert.equal(isLoading(page), true);
    await page.click('[data-filter="wide"]');
    assert.equal(isLoading(page), true);

    await page.replyWith([STANDARD, record('C', { regpar: 'GIG/GIC Elargi' })]);
    assert.deepEqual(idsOf(page), ['C']);
  });

  test('does not show its spots when they arrive late', async (t) => {
    const page = await openPage(t, { ignoreAborts: true });
    const [first] = page.requests;
    await page.click('[data-radius="1000"]');
    await first.reply({ total_count: 1, results: [WIDE] });
    assert.equal(isLoading(page), true);
  });

  test('does not show its closest spot', async (t) => {
    const page = await openPage(t, { ignoreAborts: true });
    await page.replyWith([]);
    const closest = page.lastRequest();
    await page.click('[data-radius="1000"]');
    assert.equal(closest.isAborted(), true);
    await closest.reply({ total_count: 1, results: [STANDARD] });
    assert.equal(isLoading(page), true);
    assert.equal(page.find('#status-banner').hidden, true);
  });

  test('does not report its failure', async (t) => {
    const page = await openPage(t, { ignoreAborts: true });
    const [first] = page.requests;
    await page.click('[data-radius="1000"]');
    await first.fail();
    assert.equal(isLoading(page), true);
    assert.equal(page.find('#status-banner').hidden, true);
  });

  test('does not report the failure of its next page', async (t) => {
    const { page, nextPage } = await replaceWhileLoadingMore(t);
    await nextPage.fail();
    assert.equal(isLoading(page), true);
    assert.equal(page.text('#toast'), '');
  });

  for (const answersFirst of ['the new search', 'the next page']) {
    test(`does not add its next page when ${answersFirst} answers first`, async (t) => {
      const { page, nextPage } = await replaceWhileLoadingMore(t);
      assert.equal(nextPage.isAborted(), true);

      const answers = [
        () => page.lastRequest().reply({ total_count: 2, results: [STANDARD] }),
        () => nextPage.reply({ total_count: 2, results: [record('OLD')] }),
      ];
      if (answersFirst === 'the next page') answers.reverse();
      for (const answer of answers) await answer();

      assert.deepEqual(idsOf(page), ['B']);
      assert.equal(page.map.spotMarkers().length, 1);
      assert.equal(page.text('#toast'), '');
      await page.click('#btn-load-more');
      assert.equal(page.lastRequest().params.get('offset'), '1');
      await page.replyWith([record('C')], 2);
      assert.deepEqual(idsOf(page), ['B', 'C']);
    });
  }
});

describe('reloading the page', () => {
  const reload = (t, page, options) => openPage(t, { ...page.address(), ...options });

  test('starts again from the centre of Paris, and uses the GPS if it is allowed', async (t) => {
    const page = await reload(t, await openWithSpots(t), { gpsPermission: 'granted' });
    assert.equal(page.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
    await page.gps.locate(48.87, 2.33);
    assert.equal(page.text('#search-origin-pill'), 'Ma position GPS');

    const again = await reload(t, page, { gpsPermission: 'prompt' });
    assert.equal(again.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
  });

  test('keeps the point chosen by the user, with its name', async (t) => {
    const first = await openWithSpots(t);
    first.map.rightClick(48.85, 2.33);
    const page = await reload(t, first);
    assert.equal(page.text('#search-origin-pill'), 'Point sélectionné sur la carte');
    assert.deepEqual(placeOf(page.lastRequest()), ['2.330000', '48.850000']);
  });

  test('keeps the point of a shared link', async (t) => {
    const page = await reload(t, await openPage(t, { search: '?lat=48.87&lon=2.33&r=1000' }));
    assert.equal(page.text('#search-origin-pill'), 'Position partagée');
    assert.match(page.lastRequest().params.get('where'), /POINT\(2.330000 48.870000\).*, 1000m\)$/);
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
    assert.match(page.text('#btn-load-more'), /\(1 restant\)/);
    await page.click('#btn-load-more');
    assert.equal(page.find('#btn-load-more').getAttribute('aria-disabled'), 'true');
    assert.equal(page.lastRequest().params.get('offset'), '2');

    await page.replyWith([STANDARD, record('C')], 3);
    assert.deepEqual(idsOf(page), ['A', 'B', 'C']);
    assert.equal(page.find('#load-more-wrap').hidden, true);
  });

  const isComplete = (page) => page.find('#load-more-wrap').hidden;

  test('reaches the end when a record of the first page has no coordinates', async (t) => {
    const firstPage = Array.from({ length: 99 }, (_, i) => record(`S${i}`));
    const page = await openWithSpots(t, [...firstPage, record('NOWHERE', { geo_point_2d: null })], 101);
    assert.match(page.text('#btn-load-more'), /\(1 restant\)/);
    await page.click('#btn-load-more');
    assert.equal(page.lastRequest().params.get('offset'), '100');

    await page.replyWith([record('LAST')], 101);
    assert.equal(idsOf(page).length, 100);
    assert.equal(isComplete(page), true);
    assert.equal(page.text('#results-count'), '100 emplacements · 100 places (500 m)');
  });

  test('reaches the end when the next page repeats a spot', async (t) => {
    const page = await openWithSpots(t, [WIDE, STANDARD], 3);
    await page.click('#btn-load-more');
    await page.replyWith([STANDARD], 3);
    assert.deepEqual(idsOf(page), ['A', 'B']);
    assert.equal(isComplete(page), true);
    assert.equal(page.text('#results-count'), '2 emplacements · 3 places (500 m)');
  });

  test('asks for the records after those already received, page after page', async (t) => {
    const page = await openWithSpots(t, [WIDE, record('NOWHERE', { geo_point_2d: null })], 5);
    await page.click('#btn-load-more');
    await page.replyWith([WIDE, STANDARD], 5);
    assert.match(page.text('#btn-load-more'), /\(1 restant\)/);
    await page.click('#btn-load-more');
    assert.equal(page.lastRequest().params.get('offset'), '4');
  });

  test('stops offering more when the next page is empty', async (t) => {
    const page = await openWithSpots(t, [WIDE], 2);
    await page.click('#btn-load-more');
    await page.replyWith([], 2);
    assert.equal(isComplete(page), true);
    assert.equal(page.text('#results-count'), '1 emplacement · 2 places (500 m)');
  });

  test('keeps the list and tells the user when it fails', async (t) => {
    const page = await openWithSpots(t, [WIDE], 2);
    await page.click('#btn-load-more');
    await page.lastRequest().fail();
    assert.match(page.text('#toast'), /Erreur lors du chargement/);
    assert.deepEqual(idsOf(page), ['A']);
    assert.equal(page.find('#btn-load-more').hasAttribute('aria-disabled'), false);
  });

  test('keeps saying that it loads after a change of filter', async (t) => {
    const page = await openWithSpots(t, [WIDE, STANDARD], 3);
    await page.click('#btn-load-more');
    await page.click('[data-filter="wide"]');
    assert.equal(page.text('#btn-load-more'), 'Chargement…');
    await page.replyWith([record('C')], 3);
    assert.equal(page.find('#load-more-wrap').hidden, true);
  });

  test('does not claim that no spot matches a filter while some are not loaded', async (t) => {
    const page = await openWithSpots(t, [STANDARD], 2);
    await page.click('[data-filter="wide"]');
    assert.match(page.text('.empty-state'), /Le seul emplacement PMR chargé ne correspond pas/);
    await page.click('#btn-load-more');
    await page.replyWith([record('C')], 2);
    await page.click('[data-filter="compliant"]');
    await page.click('[data-filter="wide"]');
    assert.match(page.text('.empty-state'), /2 emplacements PMR existent dans ce rayon/);
  });

  test('cannot be asked twice, even after a change of filter', async (t) => {
    const page = await openWithSpots(t, [WIDE, STANDARD], 3);
    await page.click('#btn-load-more');
    await page.click('[data-filter="wide"]');
    assert.equal(page.find('#btn-load-more').getAttribute('aria-disabled'), 'true');
    await page.click('#btn-load-more');
    assert.equal(page.requests.length, 2);
  });
});

describe('selecting a spot', () => {
  const isSelected = (page, id) => page.find(triggerOf(id)).getAttribute('aria-expanded') === 'true';

  test('a click on a card opens its popup, a second click deselects it', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="B"]');
    page.map.endMove();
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

  // A native button turns Enter and Space into a click: jsdom does not, so the test clicks it.
  test('the button of a card selects the spot once, then deselects it', async (t) => {
    const page = await openWithSpots(t);
    assert.equal(page.find(triggerOf('A')).tagName, 'BUTTON');
    await page.click(triggerOf('A'));
    assert.equal(isSelected(page, 'A'), true);
    await page.click(triggerOf('A'));
    assert.equal(isSelected(page, 'A'), false);
  });

  test('keeps the focus on the button after selecting and deselecting', async (t) => {
    const page = await openWithSpots(t);
    const button = page.find(triggerOf('B'));
    button.focus();
    for (const expected of [true, false]) {
      await page.click(triggerOf('B'));
      assert.equal(isSelected(page, 'B'), expected);
      assert.equal(page.focused(), button);
    }
  });

  test('puts the links and the copy button outside any button, in a plain list item', async (t) => {
    const page = await openWithSpots(t);
    assert.equal(page.findAll('.spot-card a, .spot-card [data-copy-address]').length, 10);
    assert.equal(page.findAll('.spot-card[role], .spot-card[tabindex]').length, 0);
    assert.equal(page.findAll('[role="button"] a, button a, button button').length, 0);
  });

  test('a click on a navigation link does not select the spot', async (t) => {
    const page = await openWithSpots(t);
    await page.click('[data-spot-id="B"] .nav-btn--waze');
    assert.equal(isSelected(page, 'B'), false);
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
    assert.equal(page.find('#toast').textContent, ''); // or screen readers would still find it
  });

  test('the same confirmation asked twice is announced twice', async (t) => {
    const page = await openWithSpots(t);
    const spoken = [];
    new page.window.MutationObserver((changes) => {
      spoken.push(...changes.map(({ addedNodes }) => [...addedNodes].map((node) => node.textContent).join('')));
    }).observe(page.find('#toast'), { childList: true });
    await page.click('[data-spot-id="B"] [data-copy-address]');
    await page.click('[data-spot-id="B"] [data-copy-address]');
    const message = 'Adresse copiée dans le presse-papiers';
    assert.deepEqual(spoken, [message, '', message]); // emptied, then filled again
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

describe('changing the radius', () => {
  test('ignores a radius that the page does not offer', async (t) => {
    const page = await openWithSpots(t);
    const button = page.find('[data-radius="1000"]');
    button.dataset.radius = '333';
    const before = page.lastRequest();

    await page.click('[data-radius="333"]');

    assert.equal(page.lastRequest(), before);
    assert.equal(button.getAttribute('aria-pressed'), 'false');
  });
});

describe('unexpected data from Open Data Paris', () => {
  const SHAPE = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] } };
  const records = [
    record('BAD', { geo_shape: { type: 'broken' } }),
    record('GOOD', { geo_shape: SHAPE }),
  ];
  const drawn = (page) => page.map.polygons().map((polygon) => polygon.shape);

  test('a shape that cannot be drawn hides neither the spots nor the other shapes', async (t) => {
    const page = await openPage(t);
    page.map.zoomTo(17);
    await page.replyWith(records);
    assert.deepEqual(idsOf(page), ['BAD', 'GOOD']);
    assert.equal(page.find('#status-banner').hidden, true);
    assert.deepEqual(drawn(page), [SHAPE]);
  });

  test('a spot with such a shape can still be selected', async (t) => {
    const page = await openWithSpots(t, records);
    await page.click(triggerOf('BAD'));
    assert.equal(page.find(triggerOf('BAD')).getAttribute('aria-expanded'), 'true');
    page.map.zoomTo(17);
    assert.deepEqual(drawn(page), [SHAPE]);
  });

  test('a spot with a numeric id can be selected', async (t) => {
    const page = await openWithSpots(t, [record(12)]);
    await page.click(triggerOf('12'));
    page.map.endMove();
    assert.equal(page.map.spotMarkers()[0].isPopupOpen, true);
  });

  test('a repeated or empty record does not add a card', async (t) => {
    const page = await openWithSpots(t, [WIDE, null, WIDE]);
    assert.deepEqual(idsOf(page), ['A']);
  });
});

describe('a map library that did not load', () => {
  const open = (t, options) => openPage(t, { withoutLeaflet: true, ...options });

  test('says so, and still lists the spots', async (t) => {
    const page = await open(t);
    assert.match(page.text('#status-banner'), /La carte n’a pas pu être chargée/);
    await page.replyWith([WIDE, STANDARD]);
    assert.match(page.text('#status-banner'), /La carte n’a pas pu être chargée/);
    assert.deepEqual(idsOf(page), ['A', 'B']);
    await page.click(triggerOf('A'));
    await page.click(triggerOf('A'));
    await page.click('[data-radius="1000"]');
    await page.click('[data-mobile-view-btn="map"]');
    await page.click('[data-tile-style="ign"]');
    await page.wait(1000);
    await page.replyWith([STANDARD]);
    assert.deepEqual(idsOf(page), ['B']);
  });

  test('says so on a shared link too', async (t) => {
    const page = await open(t, { search: '?lat=48.87&lon=2.33' });
    assert.match(page.text('#status-banner'), /La carte n’a pas pu être chargée/);
  });
});
