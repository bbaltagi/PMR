import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage } from './open-page.js';

const PLACES = {
  results: [
    { fulltext: 'Gare de Lyon, 75012 Paris', kind: 'poi', x: 2.373, y: 48.844 },
    { fulltext: 'Gare du Nord, 75010 Paris', kind: 'poi', x: 2.355, y: 48.88 },
  ],
};
const TYPING_PAUSE_MS = 220;
const BLUR_DELAY_MS = 160;

async function openWithSuggestions(t) {
  const page = await openPage(t);
  page.type('gare');
  await page.wait(TYPING_PAUSE_MS);
  await page.lastRequest().reply(PLACES);
  return page;
}

const activeOption = (page) => page.text('[aria-selected="true"] .autocomplete-item-main');
const isOpen = (page) => page.find('#search-input').getAttribute('aria-expanded') === 'true';

describe('address search', () => {
  test('asks the service once, after a pause in typing', async (t) => {
    const page = await openPage(t);
    const before = page.requests.length;
    page.type('gar');
    await page.wait(TYPING_PAUSE_MS - 1);
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS - 1);
    assert.equal(page.requests.length, before);
    await page.wait(1);
    assert.equal(page.requests.length, before + 1);
    assert.equal(page.lastRequest().params.get('text'), 'gare');
  });

  test('does not ask anything for fewer than 3 characters', async (t) => {
    const page = await openPage(t);
    const before = page.requests.length;
    page.type('ga');
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(page.requests.length, before);
  });

  test('the arrows move through the suggestions and Enter searches there', async (t) => {
    const page = await openWithSuggestions(t);
    assert.equal(isOpen(page), true);
    assert.equal(activeOption(page), 'Gare de Lyon, 75012 Paris');
    await page.press('#search-input', 'ArrowDown');
    assert.equal(activeOption(page), 'Gare du Nord, 75010 Paris');
    await page.press('#search-input', 'ArrowDown');
    assert.equal(activeOption(page), 'Gare de Lyon, 75012 Paris');
    await page.press('#search-input', 'ArrowUp');

    await page.press('#search-input', 'Enter');
    assert.equal(isOpen(page), false);
    assert.equal(page.find('#search-input').value, 'Gare du Nord, 75010 Paris');
    assert.equal(page.text('#search-origin-pill'), 'Gare du Nord, 75010 Paris');
    assert.match(page.lastRequest().params.get('where'), /POINT\(2.355000 48.880000\)/);
  });

  test('a suggestion can be chosen with the mouse', async (t) => {
    const page = await openWithSuggestions(t);
    await page.mouseDown('[data-ac-index="0"]');
    assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon, 75012 Paris');
  });

  test('Escape closes the suggestions and keeps the text', async (t) => {
    const page = await openWithSuggestions(t);
    await page.press('#search-input', 'Escape');
    assert.equal(isOpen(page), false);
    assert.equal(page.find('#autocomplete-list').hidden, true);
    assert.equal(page.find('#search-input').value, 'gare');
  });

  test('leaving the field closes the suggestions, after the time to click on one', async (t) => {
    const page = await openWithSuggestions(t);
    page.leaveAddressField();
    await page.wait(BLUR_DELAY_MS - 1);
    assert.equal(isOpen(page), true);
    await page.wait(1);
    assert.equal(isOpen(page), false);
  });

  test('the clear button empties the field and gives it the focus', async (t) => {
    const page = await openWithSuggestions(t);
    await page.click('#search-clear-btn');
    assert.equal(page.find('#search-input').value, '');
    assert.equal(page.find('#search-clear-btn').hidden, true);
    assert.equal(page.focused(), page.find('#search-input'));
  });

  test('Enter before the suggestions goes to the best match', async (t) => {
    const page = await openPage(t);
    page.type('gare de lyon');
    await page.press('#search-input', 'Enter');
    await page.lastRequest().reply(PLACES);
    assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon, 75012 Paris');
  });

  test('Enter tells the user when no address matches', async (t) => {
    const page = await openPage(t);
    page.type('zzzz');
    await page.press('#search-input', 'Enter');
    await page.lastRequest().reply({ results: [] });
    assert.equal(page.text('#toast'), 'Aucune adresse trouvée à Paris');
  });

  test('a failure of the service closes the suggestions', async (t) => {
    const page = await openWithSuggestions(t);
    page.type('gare du');
    await page.wait(TYPING_PAUSE_MS);
    await page.lastRequest().fail();
    assert.equal(isOpen(page), false);
  });
});
