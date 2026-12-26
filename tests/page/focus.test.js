import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { STANDARD, WIDE, openPage, openWithSpots, record, triggerOf } from './open-page.js';

const THIRD = record('C');

/** What the keyboard does: the button has the focus when it is activated. */
async function activate(page, selector) {
  page.find(selector).focus();
  await page.click(selector);
}

// jsdom keeps the focus on a hidden or disabled element, a browser does not: hence these checks.
function assertFocusOn(page, selector) {
  const element = page.find(selector);
  assert.equal(page.focused(), element, `the focus should be on ${selector}`);
  assert.equal(element.closest('[hidden]'), null, `${selector} should be shown`);
  assert.notEqual(element.disabled, true, `${selector} should not be disabled`);
}

describe('focus while loading more spots', () => {
  async function loadMore(t, records = [WIDE, STANDARD], total = 3) {
    const page = await openWithSpots(t, records, total);
    await activate(page, '#btn-load-more');
    return page;
  }

  test('stays on the button, which says it is unavailable and asks only once', async (t) => {
    const page = await loadMore(t);
    assertFocusOn(page, '#btn-load-more');
    assert.equal(page.find('#btn-load-more').getAttribute('aria-disabled'), 'true');

    await page.click('#btn-load-more');
    assert.equal(page.requests.length, 2);
  });

  test('moves to the first new spot, and shows it', async (t) => {
    const page = await loadMore(t, [WIDE], 3);
    await page.replyWith([STANDARD, THIRD], 3);
    assertFocusOn(page, triggerOf('B'));
    assert.equal(page.scrolls.length, 1);
  });

  test('moves to the first new spot when more pages remain', async (t) => {
    const page = await loadMore(t, [WIDE], 5);
    await page.replyWith([STANDARD], 5);
    assertFocusOn(page, triggerOf('B'));
    assert.equal(page.find('#btn-load-more').hasAttribute('aria-disabled'), false);
  });

  test('moves to the first new spot that passes the filter', async (t) => {
    const page = await openWithSpots(t, [WIDE], 3);
    await page.click('[data-filter="wide"]');
    await activate(page, '#btn-load-more');
    await page.replyWith([STANDARD, record('D', { regpar: 'GIG/GIC Elargi' })], 3);
    assertFocusOn(page, triggerOf('D'));
  });

  test('moves to the last spot when the last page is empty', async (t) => {
    const page = await loadMore(t);
    await page.replyWith([], 3);
    assertFocusOn(page, triggerOf('B'));
  });

  test('stays on the button when the new page adds nothing but more remain', async (t) => {
    const page = await loadMore(t, [WIDE, STANDARD], 5);
    await page.replyWith([STANDARD], 5);
    assertFocusOn(page, '#btn-load-more');
  });

  test('moves to the results when the last page leaves the filtered list empty', async (t) => {
    const page = await openWithSpots(t, [STANDARD], 2);
    await page.click('[data-filter="wide"]');
    await activate(page, '#btn-load-more');
    await page.replyWith([THIRD], 2);
    assertFocusOn(page, '#results-count');
  });

  test('stays on the button after a failure, to try again', async (t) => {
    const page = await loadMore(t);
    await page.lastRequest().fail();
    assertFocusOn(page, '#btn-load-more');
    assert.equal(page.find('#btn-load-more').hasAttribute('aria-disabled'), false);
  });

  test('is left alone when it went elsewhere in the meantime', async (t) => {
    const page = await loadMore(t);
    page.find('[data-radius="500"]').focus();
    await page.replyWith([THIRD], 3);
    assertFocusOn(page, '[data-radius="500"]');
  });

  for (const control of ['.spot-card-trigger', '.nav-btn--waze', '.nav-btn--gmaps', '[data-copy-address]']) {
    test(`stays on the same ${control} of a spot when the list is rebuilt`, async (t) => {
      const page = await loadMore(t);
      const selector = `[data-spot-id="B"] ${control}`;
      page.find(selector).focus();
      await page.replyWith([THIRD], 3);
      assertFocusOn(page, selector);
      assert.equal(page.scrolls.length, 0);
    });
  }

  test('follows to the search when it replaces the button', async (t) => {
    const page = await loadMore(t);
    page.map.rightClick(48.85, 2.33);
    assertFocusOn(page, '#results-count');
  });
});

describe('focus after the button of an empty list', () => {
  test('widening the radius leads to the results, during and after the search', async (t) => {
    const page = await openWithSpots(t, []);
    await activate(page, '#empty-state-action');
    assertFocusOn(page, '#results-count');
    await page.replyWith([WIDE]);
    assertFocusOn(page, '#results-count');
  });

  test('removing the filter leads to the results', async (t) => {
    const page = await openWithSpots(t, [STANDARD]);
    await page.click('[data-filter="wide"]');
    await activate(page, '#empty-state-action');
    assertFocusOn(page, '#results-count');
  });

  test('going back to the centre of Paris leads to the results', async (t) => {
    const page = await openPage(t, { search: '?r=2000' });
    await page.replyWith([]);
    await activate(page, '#empty-state-action');
    assertFocusOn(page, '#results-count');
  });

  test('stays on the button when the list is rebuilt around it', async (t) => {
    const page = await openWithSpots(t, [STANDARD], 2);
    await page.click('[data-filter="wide"]');
    await page.click('#btn-load-more');
    page.find('#empty-state-action').focus();
    await page.replyWith([THIRD], 2);
    assertFocusOn(page, '#empty-state-action');
  });

  test('is not moved when it was not on the button', async (t) => {
    const page = await openWithSpots(t, []);
    await page.click('#empty-state-action');
    assert.equal(page.focused(), page.find('body'));
  });
});

describe('focus after a button of the message', () => {
  async function openFailed(t) {
    const page = await openPage(t);
    await page.lastRequest().reply({}, 503);
    return page;
  }

  test('retrying leads to the results, whatever the answer', async (t) => {
    const page = await openFailed(t);
    await activate(page, '[data-banner-action="0"]');
    assertFocusOn(page, '#results-count');
    await page.lastRequest().fail();
    assertFocusOn(page, '#results-count');
  });

  test('centring on the closest spot leads to the results', async (t) => {
    const page = await openWithSpots(t, []);
    await page.replyWith([THIRD]);
    await activate(page, '[data-banner-action="0"]');
    assertFocusOn(page, '#results-count');
    await page.replyWith([THIRD]);
    assertFocusOn(page, '#results-count');
  });

  // On a phone in map view, the message is shown but the style sheet hides the results, which
  // then refuse the focus.
  test('falls back on the chosen radius when the results are not on screen', async (t) => {
    const page = await openFailed(t);
    page.find('#results-count').focus = () => {};
    await activate(page, '[data-banner-action="0"]');
    assertFocusOn(page, '[data-radius="500"]');
  });

  test('leads to the results when another message replaces the buttons', async (t) => {
    const page = await openPage(t);
    await page.click('#btn-locate');
    await page.lastRequest().reply({}, 503);
    page.find('[data-banner-action="0"]').focus();
    await page.gps.refuse();
    assertFocusOn(page, '#results-count');
  });
});

describe('focus after other buttons that become unavailable', () => {
  test('searching the visible area gives the focus back to the map', async (t) => {
    const page = await openWithSpots(t);
    page.find('#map').tabIndex = 0; // Leaflet does it on the real map
    page.map.move();
    await activate(page, '#btn-search-area');
    assertFocusOn(page, '#map');
  });

  test('locating keeps the focus on its button, which asks only once', async (t) => {
    const page = await openWithSpots(t);
    await activate(page, '#btn-locate');
    assertFocusOn(page, '#btn-locate');
    assert.equal(page.find('#btn-locate').getAttribute('aria-disabled'), 'true');

    await page.click('#btn-locate');
    assert.equal(page.gps.requests.length, 1);
  });
});
