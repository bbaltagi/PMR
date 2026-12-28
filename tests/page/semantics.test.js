import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage } from './open-page.js';

const TYPING_PAUSE_MS = 220;
const BLUR_DELAY_MS = 160;
const NO_RESULT = 'Aucune adresse trouvée à Paris';

const comesBefore = (first, second) =>
  Boolean(first.compareDocumentPosition(second) & first.ownerDocument.defaultView.Node.DOCUMENT_POSITION_FOLLOWING);

describe('page structure', () => {
  test('the controls above the map are reached by the keyboard before the map and its markers', async (t) => {
    const page = await openPage(t);
    const map = page.find('#map');
    for (const selector of ['#btn-compass', '#btn-search-area', '[data-tile-style="osm"]', '.map-legend']) {
      assert.ok(comesBefore(page.find(selector), map), selector);
    }
    assert.equal(page.findAll('a[href], button, input')[0].className, 'skip-link');
  });

  test('a single main region holds both the list of spots and the map', async (t) => {
    const page = await openPage(t);
    const mains = page.findAll('main, [role="main"]');
    assert.equal(mains.length, 1);
    assert.equal(mains[0].id, 'app-shell');
    for (const selector of ['#spots-list', '#search-input', '#map']) {
      assert.ok(mains[0].contains(page.find(selector)), selector);
    }
    assert.equal(page.findAll('aside').length, 0);
  });

  test('the information window is a native dialog, open only while shown', async (t) => {
    const page = await openPage(t);
    const modal = page.find('#info-modal');
    assert.equal(modal.tagName, 'DIALOG');
    assert.equal(modal.getAttribute('role'), null);
    assert.equal(modal.hasAttribute('open'), false);
    await page.click('#btn-open-info');
    assert.equal(modal.hasAttribute('open'), true);
    await page.click('#btn-close-info');
    assert.equal(modal.hasAttribute('open'), false);
  });
});

describe('a typed address that matches nothing', () => {
  const message = (page) => page.find('#search-no-result');

  async function typeUnknownAddress(t) {
    const page = await openPage(t);
    page.type('zzzz');
    await page.wait(TYPING_PAUSE_MS);
    await page.lastRequest().reply({ results: [] });
    return page;
  }

  test('says so under the field, in a live region that is always there', async (t) => {
    const page = await openPage(t);
    const region = message(page).closest('[role="status"]');
    assert.ok(region);
    assert.equal(region.closest('[hidden]'), null);
    assert.equal(message(page).hidden, true);

    page.type('zzzz');
    await page.wait(TYPING_PAUSE_MS);
    await page.lastRequest().reply({ results: [] });
    assert.equal(message(page).hidden, false);
    assert.equal(message(page).textContent, NO_RESULT);
    assert.equal(page.find('#search-input').getAttribute('aria-expanded'), 'false');
    assert.equal(page.findAll('[role="option"]').length, 0);
  });

  const dismissals = {
    'the text changes': (page) => page.type('zzzzz'),
    'the text gets too short': (page) => page.type('zz'),
    'the field is cleared': (page) => page.click('#search-clear-btn'),
    'Escape is pressed': (page) => page.press('#search-input', 'Escape'),
    'the field is left': async (page) => {
      page.find('#search-input').blur();
      await page.wait(BLUR_DELAY_MS);
    },
    'an address is chosen': async (page) => {
      page.type('gare');
      await page.wait(TYPING_PAUSE_MS);
      await page.lastRequest().reply({ results: [{ fulltext: 'Gare de Lyon', x: 2.373, y: 48.844 }] });
      await page.click('[data-ac-index="0"]');
    },
  };
  for (const [name, dismiss] of Object.entries(dismissals)) {
    test(`the message goes away once ${name}`, async (t) => {
      const page = await typeUnknownAddress(t);
      await dismiss(page);
      assert.equal(message(page).hidden, true);
      assert.equal(message(page).textContent, '');
    });
  }

  test('an answer that arrives after the field is left shows nothing', async (t) => {
    const page = await openPage(t, { ignoreAborts: true });
    page.type('zzzz');
    await page.wait(TYPING_PAUSE_MS);
    page.find('#search-input').blur();
    await page.lastRequest().reply({ results: [] });
    assert.equal(message(page).hidden, true);
  });
});
