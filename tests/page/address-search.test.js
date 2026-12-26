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
const GEOCODE_TIMEOUT_MS = 6000;
const FAILURE_MESSAGE = 'La recherche d’adresse a échoué. Réessayez dans un instant.';

async function openWithSuggestions(t, options) {
  const page = await openPage(t, options);
  page.type('gare');
  await page.wait(TYPING_PAUSE_MS);
  await page.lastRequest().reply(PLACES);
  return page;
}

const activeOption = (page) => page.text('[aria-selected="true"] .autocomplete-item-main');
const isOpen = (page) => page.find('#search-input').getAttribute('aria-expanded') === 'true';
const addressRequests = (page) => page.requests.filter((request) => request.params.has('text'));

// A new text is typed over open suggestions, before the pause ends or before the service answers.
async function editOpenSuggestions(t, { sent = false, ...options } = {}) {
  const page = await openWithSuggestions(t, options);
  page.type('gare du nord');
  if (sent) await page.wait(TYPING_PAUSE_MS);
  return page;
}

async function openWithEnterPending(t, options) {
  const page = await openPage(t, options);
  page.type('gare de lyon');
  await page.press('#search-input', 'Enter');
  return { page, enterRequest: page.lastRequest() };
}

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

  test('points the field to the active suggestion, until the list closes', async (t) => {
    const page = await openWithSuggestions(t);
    const described = () => page.find('#search-input').getAttribute('aria-activedescendant');
    for (const key of [null, 'ArrowDown', 'ArrowUp']) {
      if (key) await page.press('#search-input', key);
      assert.equal(described(), page.find('[role="option"][aria-selected="true"]').id);
    }
    assert.equal(page.findAll('[role="option"] :is(button, a, [tabindex])').length, 0);
    await page.press('#search-input', 'Escape');
    assert.equal(described(), null);
  });

  test('a suggestion can be chosen with the mouse, which leaves the focus in the field', async (t) => {
    const page = await openWithSuggestions(t);
    const press = await page.mouseDown('[data-ac-index="0"]');
    assert.equal(press.defaultPrevented, true);
    assert.equal(isOpen(page), true);
    await page.click('[data-ac-index="0"]');
    assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon, 75012 Paris');
  });

  // VoiceOver, TalkBack, a virtual cursor or voice control send a click without any mouse press.
  test('a click alone chooses a suggestion, as screen readers do', async (t) => {
    const page = await openWithSuggestions(t);
    await page.click('[data-ac-index="1"]');
    assert.equal(page.text('#search-origin-pill'), 'Gare du Nord, 75010 Paris');
  });

  for (const [name, button] of [
    ['middle', 1],
    ['right', 2],
  ]) {
    test(`the ${name} mouse button chooses no suggestion`, async (t) => {
      const page = await openWithSuggestions(t);
      const origin = page.text('#search-origin-pill');
      const press = await page.mouseDown('[data-ac-index="0"]', button);
      assert.equal(press.defaultPrevented, false);
      assert.equal(page.text('#search-origin-pill'), origin);
    });
  }

  test('the arrows and a new text keep the same options on screen', async (t) => {
    const page = await openWithSuggestions(t);
    const options = page.findAll('[role="option"]');
    const assertSameOptions = () => {
      page.findAll('[role="option"]').forEach((option, index) => assert.equal(option, options[index]));
    };
    await page.press('#search-input', 'ArrowDown');
    assertSameOptions();
    assert.equal(options[1].classList.contains('is-active'), true);
    assert.equal(options[0].classList.contains('is-active'), false);
    await page.press('#search-input', 'ArrowUp');
    page.type('gare du');
    assertSameOptions();
    assert.equal(options[0].getAttribute('aria-selected'), 'false');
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

  test('Enter before the pause sends a single request and no suggestions open', async (t) => {
    const { page, enterRequest } = await openWithEnterPending(t);
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 1);
    await enterRequest.reply(PLACES);
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(isOpen(page), false);
    assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon, 75012 Paris');
  });

  test('the clear button drops the suggestions still waiting for the pause', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    await page.click('#search-clear-btn');
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 0);
    assert.equal(isOpen(page), false);
  });

  test('a late answer does not reopen the list after the field is cleared', async (t) => {
    const page = await openPage(t, { ignoreAborts: true });
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS);
    await page.click('#search-clear-btn');
    await addressRequests(page).at(-1).reply(PLACES);
    assert.equal(isOpen(page), false);
  });

  test('choosing a suggestion drops the request still waiting for the pause', async (t) => {
    const page = await openWithSuggestions(t);
    page.type('gare du');
    await page.click('[data-ac-index="0"]');
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 1);
    assert.equal(isOpen(page), false);
  });

  test('a GPS position drops the suggestions still waiting for the pause', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    await page.click('#btn-locate');
    await page.gps.locate(48.857, 2.353);
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 0);
    assert.equal(isOpen(page), false);
  });

  for (const [action, act] of [
    ['typing again', async (page) => page.type('gare du')],
    ['clearing the field', (page) => page.click('#search-clear-btn')],
    ['pressing Enter again', (page) => page.press('#search-input', 'Enter')],
    [
      'choosing a newer suggestion',
      async (page) => {
        page.type('gare du');
        await page.wait(TYPING_PAUSE_MS);
        await page.lastRequest().reply({ results: [PLACES.results[1]] });
        await page.press('#search-input', 'Enter');
      },
    ],
    [
      'using the GPS',
      async (page) => {
        await page.click('#btn-locate');
        await page.gps.locate(48.857, 2.353);
      },
    ],
    ['searching the visible area', (page) => page.click('#btn-search-area')],
    ['a right click on the map', async (page) => page.map.rightClick(48.85, 2.33)],
    ['exploring Paris Centre after a GPS position outside Paris', async (page) => {
      await page.click('#btn-locate');
      await page.gps.locate(45.75, 4.85);
      await page.click('[data-banner-action="0"]');
    }],
    ['changing the radius', (page) => page.click('[data-radius="1000"]')],
  ]) {
    test(`${action} cancels the search started with Enter`, async (t) => {
      const { page, enterRequest } = await openWithEnterPending(t, { ignoreAborts: true });
      await act(page);
      assert.equal(enterRequest.isAborted(), true);
      const origin = page.text('#search-origin-pill');
      await enterRequest.reply(PLACES);
      assert.equal(page.text('#search-origin-pill'), origin);
    });
  }

  for (const [action, act] of [
    ['clearing the field', (page) => page.click('#search-clear-btn')],
    ['searching the visible area', (page) => page.click('#btn-search-area')],
  ]) {
    test(`a late failure after ${action} reports nothing`, async (t) => {
      const { page, enterRequest } = await openWithEnterPending(t, { ignoreAborts: true });
      await act(page);
      await enterRequest.fail();
      assert.equal(page.text('#toast'), '');
    });
  }

  test('leaving the field does not cancel the search started with Enter', async (t) => {
    const { page, enterRequest } = await openWithEnterPending(t);
    page.leaveAddressField();
    await page.wait(BLUR_DELAY_MS);
    await enterRequest.reply(PLACES);
    assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon, 75012 Paris');
  });

  test('leaving the field drops the suggestions still waiting for the pause', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    page.leaveAddressField();
    await page.wait(BLUR_DELAY_MS);
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 0);
  });

  test('leaving the field late in the pause sends no request at all', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS - 1);
    page.find('#search-input').blur();
    await page.wait(0);
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 0);
  });

  test('leaving the field with no list open aborts the pending request at once', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS);
    page.find('#search-input').blur();
    await page.wait(0);
    assert.equal(page.lastRequest().isAborted(), true);
  });

  test('suggestions answered after the field is left do not open the list', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS);
    page.find('#search-input').blur();
    await page.lastRequest().reply(PLACES);
    assert.equal(isOpen(page), false);
    assert.equal(page.find('#autocomplete-list').hidden, true);
  });

  test('coming back to the field at once keeps the suggestions coming', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    page.leaveAddressField();
    page.find('#search-input').focus();
    await page.wait(BLUR_DELAY_MS);
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 1);
  });

  for (const [failure, fail] of [
    ['answers with an error', (page, request) => request.reply({}, 503)],
    ['cannot be reached', (page, request) => request.fail()],
    ['does not answer in time', (page) => page.wait(GEOCODE_TIMEOUT_MS)],
  ]) {
    test(`Enter announces that the service ${failure}`, async (t) => {
      const { page, enterRequest } = await openWithEnterPending(t);
      await fail(page, enterRequest);
      const toast = page.find('#toast');
      assert.equal(page.text('#toast'), FAILURE_MESSAGE);
      assert.equal(toast.getAttribute('role'), 'status');
      assert.equal(toast.getAttribute('aria-live'), 'polite');
      assert.notEqual(page.text('#sr-live'), FAILURE_MESSAGE); // announced once, by the toast
    });
  }

  for (const [moment, sent] of [
    ['during the typing pause', false],
    ['before the service answers', true],
  ]) {
    test(`Enter ${moment} of a new text searches that text`, async (t) => {
      const page = await editOpenSuggestions(t, { sent });
      await page.press('#search-input', 'Enter');
      assert.equal(page.lastRequest().params.get('text'), 'gare du nord');
      assert.equal(isOpen(page), false);
      assert.equal(page.text('#search-origin-pill').includes('Gare de Lyon'), false);
      await page.lastRequest().reply({ results: [PLACES.results[1]] });
      assert.equal(page.text('#search-origin-pill'), 'Gare du Nord, 75010 Paris');
    });
  }

  test('no suggestion stays selected once the text changes, until the new ones arrive', async (t) => {
    const page = await editOpenSuggestions(t, { sent: true });
    assert.equal(isOpen(page), true);
    assert.equal(page.findAll('[role="option"][aria-selected="true"]').length, 0);
    assert.equal(page.find('#search-input').getAttribute('aria-activedescendant'), null);
    await page.lastRequest().reply(PLACES);
    assert.equal(activeOption(page), 'Gare de Lyon, 75012 Paris');
  });

  test('Enter after a text changed and put back searches it again', async (t) => {
    const page = await editOpenSuggestions(t);
    page.type('gare');
    await page.press('#search-input', 'Enter');
    assert.equal(page.lastRequest().params.get('text'), 'gare');
    assert.equal(addressRequests(page).length, 2);
  });

  for (const [key, expected] of [
    ['ArrowDown', 'Gare de Lyon, 75012 Paris'],
    ['ArrowUp', 'Gare du Nord, 75010 Paris'],
  ]) {
    for (const sent of [false, true]) {
      test(`${key} on outdated suggestions${sent ? ' with a request sent' : ''} keeps the list for Enter`, async (t) => {
        const page = await editOpenSuggestions(t, { sent, ignoreAborts: true });
        await page.press('#search-input', key);
        assert.equal(activeOption(page), expected);
        if (sent) await page.lastRequest().reply({ results: [PLACES.results[0]] });
        await page.wait(TYPING_PAUSE_MS);
        assert.equal(addressRequests(page).length, sent ? 2 : 1);
        assert.equal(activeOption(page), expected);
        await page.press('#search-input', 'Enter');
        assert.equal(page.text('#search-origin-pill'), expected);
      });
    }
  }

  test('Escape during the typing pause keeps the list closed and the text', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    const escape = await page.press('#search-input', 'Escape');
    await page.wait(TYPING_PAUSE_MS);
    assert.equal(addressRequests(page).length, 0);
    assert.equal(isOpen(page), false);
    assert.equal(escape.defaultPrevented, true);
  });

  test('Escape before the service answers keeps the list closed and the text', async (t) => {
    const page = await openPage(t, { ignoreAborts: true });
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS);
    const escape = await page.press('#search-input', 'Escape');
    await page.lastRequest().reply(PLACES);
    assert.equal(isOpen(page), false);
    assert.equal(escape.defaultPrevented, true);
  });

  test('Escape drops the new suggestions still awaited over an open list', async (t) => {
    const page = await editOpenSuggestions(t, { sent: true, ignoreAborts: true });
    await page.press('#search-input', 'Escape');
    await page.lastRequest().reply(PLACES);
    assert.equal(isOpen(page), false);
  });

  test('typing again after Escape brings the suggestions back', async (t) => {
    const page = await openPage(t);
    page.type('gare');
    await page.press('#search-input', 'Escape');
    page.type('gare d');
    await page.wait(TYPING_PAUSE_MS);
    await page.lastRequest().reply(PLACES);
    assert.equal(isOpen(page), true);
  });

  test('Escape cancels the search started with Enter', async (t) => {
    const { page, enterRequest } = await openWithEnterPending(t, { ignoreAborts: true });
    const origin = page.text('#search-origin-pill');
    await page.press('#search-input', 'Escape');
    await enterRequest.reply(PLACES);
    assert.equal(page.text('#search-origin-pill'), origin);
  });

  for (const [state, prepare] of [
    ['on an untouched field', async () => {}],
    ['after the suggestions are closed', async (page) => {
      page.type('gare');
      await page.press('#search-input', 'Escape');
    }],
    ['after an answer with no address', async (page) => {
      page.type('zzzz');
      await page.wait(TYPING_PAUSE_MS);
      await page.lastRequest().reply({ results: [] });
    }],
  ]) {
    test(`Escape ${state} is left to the browser, which empties the field`, async (t) => {
      const page = await openPage(t);
      await prepare(page);
      const escape = await page.press('#search-input', 'Escape');
      assert.equal(escape.defaultPrevented, false);
    });
  }

  test('leaving the field closes the suggestions after a failed Enter and more typing', async (t) => {
    const { page, enterRequest } = await openWithEnterPending(t);
    await enterRequest.fail();
    page.type('gare');
    await page.wait(TYPING_PAUSE_MS);
    await page.lastRequest().reply(PLACES);
    page.leaveAddressField();
    await page.wait(BLUR_DELAY_MS);
    assert.equal(isOpen(page), false);
  });
});
