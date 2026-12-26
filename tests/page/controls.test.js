import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage, record } from './open-page.js';

const PARIS = [48.87, 2.33];
const LYON = [45.76, 4.84];
const LAYOUT_DELAY_MS = 60;
const TYPING_PAUSE_MS = 220;

const PLACE = { fulltext: 'Gare de Lyon', x: 2.373, y: 48.844 };

/** Types an address and picks the suggestion, as a user would. */
async function chooseAddress(page) {
  page.type('gare');
  await page.wait(TYPING_PAUSE_MS);
  await page.lastRequest().reply({ results: [PLACE] });
  await page.press('#search-input', 'Enter');
  assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon');
}

function assertGpsButtonIdle(page) {
  assert.equal(page.text('#btn-locate'), 'Me localiser');
  assert.equal(page.find('#btn-locate').hasAttribute('aria-disabled'), false);
}

describe('GPS', () => {
  test('searches around the user and empties the address field', async (t) => {
    const page = await openPage(t);
    page.type('ga');
    await page.click('#btn-locate');
    assert.equal(page.text('#btn-locate'), 'Localisation en cours…');
    assert.equal(page.find('#btn-locate').getAttribute('aria-disabled'), 'true');

    await page.gps.locate(...PARIS);
    assert.equal(page.text('#btn-locate'), 'Me localiser');
    assert.equal(page.find('#btn-locate').hasAttribute('aria-disabled'), false);
    assert.equal(page.text('#search-origin-pill'), 'Ma position GPS');
    assert.match(page.lastRequest().params.get('where'), /POINT\(2.330000 48.870000\)/);
    assert.equal(page.find('#search-input').value, '');
  });

  test('explains a refusal and lets the user try again', async (t) => {
    const page = await openPage(t);
    await page.click('#btn-locate');
    await page.gps.refuse();
    assert.match(page.text('#status-banner'), /Accès à la géolocalisation refusé/);
    assert.equal(page.find('#btn-locate').hasAttribute('aria-disabled'), false);
  });

  test('outside Paris, explains why and shows the centre of Paris', async (t) => {
    const page = await openPage(t);
    await page.click('#btn-locate');
    await page.gps.locate(...LYON);
    assert.equal(page.requests.length, 1); // Paris is already being searched
    assert.match(page.text('#status-banner'), /en dehors de Paris/);
    assert.equal(page.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
    await page.replyWith([record('A')]);
    assert.equal(page.find('#status-banner').hidden, false);

    await page.click('[data-banner-action="1"]');
    assert.equal(page.focused(), page.find('#search-input'));
  });

  test('outside Paris after a search without a spot, keeps that search', async (t) => {
    const page = await openPage(t, { search: '?lat=48.87&lon=2.33' });
    await page.replyWith([]);
    await page.replyWith([]); // the closest spot
    const requestCount = page.requests.length;
    await page.click('#btn-locate');
    await page.gps.locate(...LYON);
    assert.equal(page.requests.length, requestCount);
    assert.equal(page.text('#search-origin-pill'), 'Position partagée');
    assert.match(page.text('#status-banner'), /en dehors de Paris/);
  });

  test('outside Paris after a failed search, shows the centre of Paris', async (t) => {
    const page = await openPage(t, { search: '?lat=48.87&lon=2.33' });
    await page.lastRequest().fail();
    await page.click('#btn-locate');
    await page.gps.locate(...LYON);
    assert.equal(page.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
  });

  test('a shared link with coordinates outside the globe opens on the centre of Paris', async (t) => {
    const page = await openPage(t, { search: '?lat=999&lon=999' });
    assert.match(page.lastRequest().params.get('where'), /POINT\(2.352200 48.856600\)/);
    assert.equal(page.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
  });

  const otherSearches = {
    'chose an address': chooseAddress,
    'right-clicked the map': async (page) => page.map.rightClick(48.85, 2.35),
    'chose a radius': (page) => page.click('[data-radius="250"]'),
    'searched the visible area': (page) => page.click('#btn-search-area'),
  };
  const gpsAnswers = {
    'a position in Paris': (page) => page.gps.locate(...PARIS),
    'a position outside Paris': (page) => page.gps.locate(...LYON),
    'a failure': (page) => page.gps.refuse(),
  };
  for (const [action, search] of Object.entries(otherSearches)) {
    for (const [answer, reply] of Object.entries(gpsAnswers)) {
      test(`ignores ${answer} when the user ${action} meanwhile`, async (t) => {
        const page = await openPage(t);
        await page.click('#btn-locate');
        await search(page);
        assertGpsButtonIdle(page);
        const origin = page.text('#search-origin-pill');
        const field = page.find('#search-input').value;
        const requestCount = page.requests.length;

        await reply(page);
        assert.equal(page.text('#search-origin-pill'), origin);
        assert.equal(page.find('#search-input').value, field);
        assert.equal(page.requests.length, requestCount);
        assert.equal(page.find('#status-banner').hidden, true);
        assert.equal(page.find('#toast').classList.contains('is-visible'), false);
        assertGpsButtonIdle(page);
      });
    }
  }

  test('keeps an address still being looked up after Enter', async (t) => {
    const page = await openPage(t);
    await page.click('#btn-locate');
    page.type('gare');
    await page.press('#search-input', 'Enter');
    assertGpsButtonIdle(page);
    await page.gps.locate(...PARIS);
    assert.equal(page.find('#search-input').value, 'gare');

    await page.lastRequest().reply({ results: [PLACE] });
    assert.equal(page.text('#search-origin-pill'), 'Gare de Lyon');
  });

  const lateAddressAnswers = {
    'a match': (request) => request.reply({ results: [PLACE] }),
    'a failure': (request) => request.fail(),
  };
  for (const [name, reply] of Object.entries(lateAddressAnswers)) {
    test(`drops an address entered before locating, when its lookup ends in ${name}`, async (t) => {
      const page = await openPage(t, { ignoreAborts: true });
      page.type('gare');
      await page.press('#search-input', 'Enter');
      const lookup = page.lastRequest();
      await page.click('#btn-locate');

      await reply(lookup);
      assert.equal(page.find('#toast').classList.contains('is-visible'), false);
      assert.equal(page.find('#btn-locate').getAttribute('aria-disabled'), 'true');

      await page.gps.locate(...PARIS);
      assert.equal(page.text('#search-origin-pill'), 'Ma position GPS');
      assertGpsButtonIdle(page);
    });
  }

  test('an abandoned answer does not end the wait for a new one', async (t) => {
    const page = await openPage(t);
    await page.click('#btn-locate');
    await page.click('[data-radius="250"]');
    await page.click('#btn-locate');

    await page.gps.requests[0].refuse();
    assert.equal(page.text('#btn-locate'), 'Localisation en cours…');
    assert.equal(page.find('#btn-locate').getAttribute('aria-disabled'), 'true');
    assert.equal(page.find('#status-banner').hidden, true);

    await page.gps.locate(...PARIS);
    assert.equal(page.text('#search-origin-pill'), 'Ma position GPS');
    assertGpsButtonIdle(page);
  });

  test('is used at startup only when the user has already allowed it', async (t) => {
    const page = await openPage(t, { gpsPermission: 'granted' });
    await page.gps.locate(...PARIS);
    assert.equal(page.text('#search-origin-pill'), 'Ma position GPS');
  });

  const userActions = {
    'typed an address': (page) => page.type('gare'),
    'chose a radius': (page) => page.click('[data-radius="250"]'),
    'moved the map': (page) => page.fire('#map', 'pointerdown'),
    'zoomed the map': (page) => page.fire('#map', 'wheel'),
    'pressed a key': (page) => page.press('#search-input', 'g'),
  };
  for (const [name, action] of Object.entries(userActions)) {
    test(`at startup, does not move a user who ${name} before the answer`, async (t) => {
      const page = await openPage(t, { gpsPermission: 'granted' });
      await action(page);
      const text = page.find('#search-input').value;
      await page.gps.locate(...PARIS);
      assert.equal(page.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
      assert.equal(page.find('#search-input').value, text);
    });
  }

  for (const gpsPermission of ['prompt', 'denied']) {
    test(`at startup, stops watching the user when the permission is "${gpsPermission}"`, async (t) => {
      const page = await openPage(t, { gpsPermission });
      assert.deepEqual(page.captureListeners(), []);
    });
  }

  test('at startup, watches the user until the position is known', async (t) => {
    const page = await openPage(t, { gpsPermission: 'granted' });
    assert.equal(page.captureListeners().length, 5);
    await page.gps.locate(...PARIS);
    assert.deepEqual(page.captureListeners(), []);
  });

  test('a failure at startup stays silent', async (t) => {
    const page = await openPage(t, { gpsPermission: 'granted' });
    await page.gps.refuse();
    assert.equal(page.find('#status-banner').hidden, true);
    assert.equal(page.text('#search-origin-pill'), 'Hôtel de Ville, Paris');
  });
});

describe('information window', () => {
  const close = {
    'its button': (page) => page.click('#btn-close-info'),
    Escape: (page) => page.press('#btn-close-info', 'Escape'),
    'a click outside': (page) => page.click('#info-modal'),
  };

  for (const [name, action] of Object.entries(close)) {
    test(`takes the focus, and gives it back when closed with ${name}`, async (t) => {
      const page = await openPage(t);
      await page.click('#btn-open-info');
      assert.equal(page.find('#info-modal').hidden, false);
      assert.equal(page.focused(), page.find('#btn-close-info'));

      await action(page);
      assert.equal(page.find('#info-modal').hidden, true);
      assert.equal(page.focused(), page.find('#btn-open-info'));
    });
  }

  const lastLink = '.modal-body a';
  const tabs = [
    ['Tab on the last element goes back to the first', lastLink, false, '#btn-close-info'],
    ['Shift+Tab on the first element goes to the last', '#btn-close-info', true, lastLink],
    ['Tab brings back a focus that left the window', '#btn-locate', false, '#btn-close-info'],
    ['Shift+Tab brings back a focus that left the window', '#btn-locate', true, lastLink],
  ];
  for (const [name, from, shiftKey, to] of tabs) {
    test(name, async (t) => {
      const page = await openPage(t);
      await page.click('#btn-open-info');
      page.find(from).focus();
      await page.press(from, 'Tab', { shiftKey });
      assert.equal(page.focused(), page.find(to));
    });
  }

  test('leaves Tab alone once the window is closed', async (t) => {
    const page = await openPage(t);
    page.find('#btn-locate').focus();
    await page.press('#btn-locate', 'Tab');
    assert.equal(page.focused(), page.find('#btn-locate'));
  });

  const behindTheWindow = ['.skip-links', '#app-shell', '.mobile-view-toggle'];
  const inertParts = (page) => behindTheWindow.filter((part) => page.find(part).hasAttribute('inert'));

  for (const [name, action] of Object.entries(close)) {
    test(`keeps screen readers off the page until closed with ${name}`, async (t) => {
      const page = await openPage(t);
      await page.click('#btn-open-info');
      assert.deepEqual(inertParts(page), behindTheWindow);

      // A browser refuses the focus to an element that is still inert.
      let inertOnReturn;
      page.find('#btn-open-info').focus = () => {
        inertOnReturn = inertParts(page);
      };
      await action(page);
      assert.deepEqual(inertOnReturn, []);
    });
  }

  test('stays open after a click inside', async (t) => {
    const page = await openPage(t);
    await page.click('#btn-open-info');
    await page.click('.modal-body');
    assert.equal(page.find('#info-modal').hidden, false);
  });
});

describe('view buttons', () => {
  test('the mobile buttons switch between the map and the list', async (t) => {
    const page = await openPage(t);
    await page.click('[data-mobile-view-btn="list"]');
    assert.equal(page.find('#app-shell').dataset.mobileView, 'list');
    assert.equal(page.find('[data-mobile-view-btn="list"]').getAttribute('aria-pressed'), 'true');
    assert.equal(page.find('[data-mobile-view-btn="map"]').getAttribute('aria-pressed'), 'false');
  });

  test('the map takes its new size when it comes back on mobile', async (t) => {
    const page = await openPage(t);
    await page.click('[data-mobile-view-btn="list"]');
    await page.wait(LAYOUT_DELAY_MS);
    assert.equal(page.map.resizeCount(), 0);
    await page.click('[data-mobile-view-btn="map"]');
    await page.wait(LAYOUT_DELAY_MS);
    assert.equal(page.find('#app-shell').dataset.mobileView, 'map');
    assert.equal(page.map.resizeCount(), 1);
  });

  test('the background buttons replace the map tiles and show which are used', async (t) => {
    const page = await openPage(t);
    assert.deepEqual(page.map.tileHosts(), ['tile.openstreetmap.org']);
    await page.click('[data-tile-style="ign"]');
    assert.deepEqual(page.map.tileHosts(), ['data.geopf.fr']);
    assert.equal(page.find('[data-tile-style="ign"]').getAttribute('aria-pressed'), 'true');
    assert.equal(page.find('[data-tile-style="osm"]').getAttribute('aria-pressed'), 'false');
  });
});

describe('skip links', () => {
  const view = (page) => page.find('#app-shell').dataset.mobileView;

  test('come before everything else that takes the focus', async (t) => {
    const page = await openPage(t);
    const [first, second] = page.findAll('a[href], button, input');
    assert.equal(first.textContent.trim(), 'Aller à la liste des places');
    assert.equal(second.textContent.trim(), 'Aller à la carte');
  });

  test('show the list and give it the focus, without changing the address', async (t) => {
    const page = await openPage(t);
    const { href } = page.url();
    await page.click('[data-skip-view="list"]');
    assert.equal(view(page), 'list');
    assert.equal(page.find('[data-mobile-view-btn="list"]').getAttribute('aria-pressed'), 'true');
    assert.equal(page.focused(), page.find('#results-count'));
    assert.equal(page.url().href, href);
  });

  test('come back to the map and give it the focus', async (t) => {
    const page = await openPage(t);
    await page.click('[data-mobile-view-btn="list"]');
    await page.click('[data-skip-view="map"]');
    assert.equal(view(page), 'map');
    assert.equal(page.focused(), page.find('#map'));
  });
});

describe('announcements', () => {
  // A live region that is itself hidden until it has something to say is often not read.
  test('the message banner sits in a live region that is always there', async (t) => {
    const page = await openPage(t);
    const banner = page.find('#status-banner');
    assert.equal(banner.hidden, true);
    const region = banner.parentElement.closest('[role="status"]');
    assert.ok(region);
    assert.equal(region.closest('[hidden]'), null);
  });

  test('the map legend is a named group', async (t) => {
    const page = await openPage(t);
    assert.equal(page.find('.map-legend').getAttribute('role'), 'group');
  });
});
