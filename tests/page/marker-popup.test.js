import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { STANDARD, WIDE, openWithSpots, openPage as openEmptyPage, record, triggerOf } from './open-page.js';

const POPUP_FADE_MS = 200;
const CLOSE = '.leaflet-popup-close-button';

// The spots of the page, in the order of their markers: A is wide with two places, B is not.
const markerOf = (page, id) => page.map.spotMarkers()[['A', 'B'].indexOf(id)];
const popupOf = (page, id) => markerOf(page, id).getPopup().getElement();

async function openPage(t, options) {
  const page = await openEmptyPage(t, options);
  await page.replyWith([WIDE, STANDARD]);
  page.map.endMove(); // the map centres on the search
  return page;
}

/** Sends a key to an element of the map. */
async function pressOn(page, element, key, modifiers) {
  const event = new page.window.KeyboardEvent('keydown', { key, ...modifiers, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  await page.wait(0);
  return event;
}

async function openByKey(page, id, key = 'Enter') {
  const element = markerOf(page, id).getElement();
  element.focus();
  return pressOn(page, element, key);
}

function assertSelection(page, selectedId) {
  for (const id of ['A', 'B']) {
    const isSelected = id === selectedId;
    const card = page.find(`[data-spot-id="${id}"]`);
    assert.equal(card.classList.contains('is-selected'), isSelected, `card ${id}`);
    assert.equal(page.find(triggerOf(id)).getAttribute('aria-expanded'), String(isSelected), `button ${id}`);
    assert.equal(markerOf(page, id).icon.html.includes('pmr-pin--selected'), isSelected, `marker ${id}`);
  }
}

describe('a popup opened from its marker', () => {
  const ways = {
    'a click': (page) => markerOf(page, 'B').click(),
    Enter: (page) => openByKey(page, 'B'),
    Space: (page) => openByKey(page, 'B', ' '),
  };
  for (const [way, open] of Object.entries(ways)) {
    test(`selects the spot in the list and on the map with ${way}`, async (t) => {
      const page = await openPage(t);
      await open(page);
      assert.equal(markerOf(page, 'B').isPopupOpen, true);
      assertSelection(page, 'B');
      assert.ok(markerOf(page, 'B').options.zIndexOffset > markerOf(page, 'A').options.zIndexOffset);
      assert.equal(page.scrolls.length, 1);
    });
  }

  test('shows the outline of the spot even when zoomed out', async (t) => {
    const shape = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] } };
    const page = await openWithSpots(t, [record('B', { geo_shape: shape })]);
    page.map.zoomTo(15);
    assert.equal(page.map.polygons().length, 0);
    page.map.spotMarkers()[0].click();
    assert.equal(page.map.polygons().length, 1);
    page.map.click();
    assert.equal(page.map.polygons().length, 0);
  });

  for (const key of ['Enter', ' ']) {
    const name = key === ' ' ? 'Space' : key;
    test(`takes the focus when ${name} opens it, without scrolling the page`, async (t) => {
      const page = await openPage(t);
      const event = await openByKey(page, 'A', key);
      assert.equal(event.defaultPrevented, true);
      assert.equal(page.focused(), popupOf(page, 'A').querySelector('.leaflet-popup-content-wrapper'));
      assert.equal(page.focused().getAttribute('aria-label'), markerOf(page, 'A').title);
    });

    test(`is closed by a second ${name} on the marker, which keeps the focus`, async (t) => {
      const page = await openPage(t);
      await openByKey(page, 'A', key);
      await openByKey(page, 'A', key);
      assert.equal(markerOf(page, 'A').isPopupOpen, false);
      assertSelection(page, null);
      assert.equal(page.focused(), markerOf(page, 'A').getElement());
    });
  }

  test('ignores the repeats of a key held down', async (t) => {
    const page = await openPage(t);
    const element = markerOf(page, 'A').getElement();
    await pressOn(page, element, ' ');
    const repeat = await pressOn(page, element, ' ', { repeat: true });
    assert.equal(repeat.defaultPrevented, true);
    assert.equal(markerOf(page, 'A').isPopupOpen, true);
  });

  test('does not take the focus when a click opens it', async (t) => {
    const page = await openPage(t);
    page.find('[data-radius="500"]').focus();
    markerOf(page, 'A').click();
    assert.equal(page.focused(), page.find('[data-radius="500"]'));
  });

  test('does not take the focus when the list opens it', async (t) => {
    const page = await openPage(t);
    page.find(triggerOf('A')).focus();
    await page.click(triggerOf('A'));
    page.map.endMove();
    assert.equal(markerOf(page, 'A').isPopupOpen, true);
    assert.equal(page.focused(), page.find(triggerOf('A')));
  });
});

describe('a popup closed by the user', () => {
  const ways = {
    'its close button': (page) => popupOf(page, 'B').querySelector(CLOSE).click(),
    'a click on the map': (page) => page.map.click(),
    'a second click on the marker': (page) => markerOf(page, 'B').click(),
    'Escape on the marker': (page) => pressOn(page, markerOf(page, 'B').getElement(), 'Escape'),
    'Escape in the popup': (page) => pressOn(page, popupOf(page, 'B').querySelector('.nav-btn--waze'), 'Escape'),
  };
  for (const [way, close] of Object.entries(ways)) {
    test(`unselects the spot with ${way}, and one click in the list opens it again`, async (t) => {
      const page = await openPage(t);
      markerOf(page, 'B').click();
      await close(page);
      assert.equal(markerOf(page, 'B').isPopupOpen, false);
      assertSelection(page, null);

      await page.click(triggerOf('B'));
      page.map.endMove();
      assert.equal(markerOf(page, 'B').isPopupOpen, true);
      assertSelection(page, 'B');
    });
  }

  const fromInside = {
    Enter: (page) => pressOn(page, page.focused(), 'Enter'),
    Space: (page) => pressOn(page, page.focused(), ' '),
    Escape: (page) => pressOn(page, page.focused(), 'Escape'),
  };
  for (const reducedMotion of [false, true]) {
    for (const [key, close] of Object.entries(fromInside)) {
      const motion = reducedMotion ? 'with reduced motion' : 'while it fades out';
      test(`gives the focus back to the marker after ${key} on the close button, ${motion}`, async (t) => {
        const page = await openPage(t, { reducedMotion });
        await openByKey(page, 'A');
        popupOf(page, 'A').querySelector(CLOSE).focus();
        await close(page);
        await page.wait(POPUP_FADE_MS);
        assert.equal(markerOf(page, 'A').isPopupOpen, false);
        assert.equal(page.focused(), markerOf(page, 'A').getElement());
        assertSelection(page, null);
      });
    }
  }

  test('leaves the focus alone when it was elsewhere', async (t) => {
    const page = await openPage(t);
    markerOf(page, 'A').click();
    page.find('[data-radius="500"]').focus();
    page.map.click();
    assert.equal(page.focused(), page.find('[data-radius="500"]'));
  });

  test('leaves Escape alone on a marker whose popup is closed', async (t) => {
    const page = await openPage(t);
    const event = await pressOn(page, markerOf(page, 'A').getElement(), 'Escape');
    assert.equal(event.defaultPrevented, false);
  });
});

describe('going from one spot to another', () => {
  test('from marker to marker selects the second one', async (t) => {
    const page = await openPage(t);
    markerOf(page, 'A').click();
    markerOf(page, 'B').click();
    assert.equal(markerOf(page, 'A').isPopupOpen, false);
    assertSelection(page, 'B');
  });

  test('from the list to a marker selects the marker', async (t) => {
    const page = await openPage(t);
    await page.click(triggerOf('A'));
    page.map.endMove();
    await openByKey(page, 'B');
    assertSelection(page, 'B');
  });

  test('from a marker to the list keeps the spot of the list selected', async (t) => {
    const page = await openPage(t);
    markerOf(page, 'A').click();
    await page.click(triggerOf('B'));
    assertSelection(page, 'B');
    page.map.endMove();
    assert.equal(markerOf(page, 'B').isPopupOpen, true);
    assertSelection(page, 'B');
  });

  test('from the list to the list keeps the last spot selected', async (t) => {
    const page = await openPage(t);
    await page.click(triggerOf('A'));
    page.map.endMove();
    await page.click(triggerOf('B'));
    page.map.endMove();
    assertSelection(page, 'B');
  });

  test('does not reopen a popup closed before the map reached its spot', async (t) => {
    const page = await openPage(t);
    await page.click(triggerOf('A'));
    markerOf(page, 'A').click();
    markerOf(page, 'A').click();
    page.map.endMove();
    assert.equal(markerOf(page, 'A').isPopupOpen, false);
    assertSelection(page, null);
  });
});

describe('the names and order of what is on the map', () => {
  test('a marker is named by its address, its places and its width', async (t) => {
    const page = await openPage(t);
    assert.equal(markerOf(page, 'A').getElement().title, 'Rue de Rivoli A (2 places, place élargie)');
    assert.equal(markerOf(page, 'B').getElement().title, 'Rue de Rivoli B (1 place)');
    // Any readable text inside the button would replace that name.
    const readable = markerOf(page, 'A').getElement().cloneNode(true);
    readable.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    assert.equal(readable.textContent.trim(), '');
  });

  test('a focused marker comes above its neighbours and the selected one', async (t) => {
    const page = await openPage(t);
    markerOf(page, 'A').click();
    const marker = markerOf(page, 'B');
    const resting = marker.options.zIndexOffset;
    marker.getElement().focus();
    assert.ok(marker.options.zIndexOffset > markerOf(page, 'A').options.zIndexOffset);
    marker.getElement().blur();
    assert.equal(marker.options.zIndexOffset, resting);
  });

  test('the close button of a popup is named in French', async (t) => {
    const page = await openPage(t);
    markerOf(page, 'A').click();
    const button = popupOf(page, 'A').querySelector(CLOSE);
    assert.equal(button.getAttribute('aria-label'), 'Fermer la fiche');
    assert.equal(button.title, 'Fermer la fiche');
  });

  test('the zoom buttons are named in French', async (t) => {
    const page = await openPage(t);
    const { zoomInTitle, zoomOutTitle } = page.map.zoomOptions();
    assert.deepEqual([zoomInTitle, zoomOutTitle], ['Zoomer', 'Dézoomer']);
  });

  test('the map is a named region', async (t) => {
    const page = await openPage(t);
    assert.equal(page.find('#map').getAttribute('role'), 'region');
    assert.equal(page.find('#map').getAttribute('aria-label'), 'Carte interactive des places PMR à Paris');
  });

  test('the title of a popup is a heading of level 2', async (t) => {
    const page = await openPage(t);
    markerOf(page, 'A').click();
    assert.equal(popupOf(page, 'A').querySelector('h2.popup-title').textContent, 'Rue de Rivoli A');
  });
});
