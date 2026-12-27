import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { openPage, openWithSpots, triggerOf } from './open-page.js';

const COMPASS = '#btn-compass';
const SENSOR_TIMEOUT_MS = 1500;
const GPS_FRESH_MS = 5000;
const LAYOUT_DELAY_MS = 60;
const ON = 'Orientation dynamique activée';
const OFF = 'Carte orientée nord en haut';
const RELEASED = 'Orientation dynamique désactivée';
const ORIENT = 'Orienter la carte dans le sens de déplacement';
const RESET = 'Remettre la carte nord en haut';
const DENIED =
  'Accès aux capteurs refusé : autorisez « Capteurs de mouvement » dans les paramètres du site (Android) ou « Mouvements et orientation » dans Safari (iPhone, en rouvrant l’onglet) pour orienter la carte avec la boussole. Vous pouvez toujours tourner la carte à deux doigts.';
const MISSING =
  'Aucune orientation reçue : cet appareil n’a pas de boussole compatible, ou l’accès « Capteurs de mouvement » est bloqué dans les paramètres du navigateur. Vous pouvez tourner la carte à deux doigts.';
const INSECURE =
  'La boussole automatique demande une connexion sécurisée (HTTPS) pour lire les capteurs du téléphone. Vous pouvez toujours tourner la carte à deux doigts.';

const isPressed = (page) => page.find(COMPASS).getAttribute('aria-pressed') === 'true';
const needle = (page) => page.find('.compass-needle').style.transform;
const banner = (page) => (page.find('#status-banner').hidden ? null : page.text('#status-banner'));

function assertButtonName(page, name) {
  assert.equal(page.find(COMPASS).getAttribute('aria-label'), name);
  assert.equal(page.find(COMPASS).title, name);
}

/** A compass of iOS, or any device that gives its heading. */
const face = (page, heading) => page.sensors.orient({ webkitCompassHeading: heading });

async function turnOn(page) {
  page.find(COMPASS).focus();
  await page.click(COMPASS);
}

/** The page with the map turned to face east. */
async function openFacingEast(t, options) {
  const page = await openWithSpots(t);
  Object.assign(page, options);
  await turnOn(page);
  face(page, 90);
  return page;
}

function watchErrors(t) {
  const { mock } = t.mock.method(console, 'error', () => {});
  return () => mock.calls.map((call) => call.arguments);
}

/** A phone on the list: the style sheet hides the map as soon as the view changes. */
async function showTheList(page) {
  page.map.setHidden(true);
  await page.click('[data-mobile-view-btn="list"]');
}

async function showTheMap(page) {
  page.map.setHidden(false);
  await page.click('[data-mobile-view-btn="map"]');
  await page.wait(LAYOUT_DELAY_MS);
}

describe('the compass button', () => {
  test('starts north up, without listening to any sensor', async (t) => {
    const page = await openWithSpots(t);
    assert.equal(page.find(COMPASS).hidden, false);
    assert.equal(isPressed(page), false);
    assert.deepEqual(page.sensors.listening(), []);
    assert.equal(page.map.bearing(), 0);
  });

  test('turns the map and its needle to the heading of the device', async (t) => {
    const page = await openFacingEast(t);
    assert.equal(isPressed(page), true);
    assert.equal(page.find(COMPASS).classList.contains('is-active'), true);
    assert.equal(page.text('#sr-live'), ON);
    assert.equal(page.map.bearing(), 270); // north on the left
    assert.equal(needle(page), 'rotate(270deg)');
  });

  test('brings the map and the needle back to north up on a second click', async (t) => {
    const page = await openFacingEast(t);
    await page.click(COMPASS);
    assert.equal(isPressed(page), false);
    assert.equal(page.find(COMPASS).classList.contains('is-active'), false);
    assert.equal(page.text('#sr-live'), OFF);
    assert.equal(page.map.bearing(), 0);
    assert.equal(needle(page), 'rotate(0deg)');
    assert.equal(page.map.turns.at(-1).animate, true);
    assert.deepEqual(page.sensors.listening(), []);
  });

  test('follows the device by steps, without trembling', async (t) => {
    const page = await openFacingEast(t);
    face(page, 130);
    assert.equal(page.map.bearing(), 260); // a quarter of the way
    face(page, 100.5);
    assert.equal(page.map.bearing(), 260);
  });

  test('does not offer to search the visible area when the map turns', async (t) => {
    const page = await openWithSpots(t);
    page.map.endMove(); // the map centres on the search
    await turnOn(page);
    face(page, 90);
    face(page, 180);
    assert.equal(page.find('#btn-search-area').hidden, true);
  });

  test('stays on, and goes on, when no reading comes after the first one', async (t) => {
    const page = await openFacingEast(t);
    await page.wait(SENSOR_TIMEOUT_MS);
    assert.equal(isPressed(page), true);
    assert.equal(page.map.bearing(), 270);
  });
});

describe('on iOS, which asks to allow the orientation', () => {
  test('asks within the click, then follows the compass', async (t) => {
    const page = await openPage(t, { orientationPermission: 'granted' });
    page.find(COMPASS).click();
    assert.equal(page.sensors.permission.calls, 1); // before anything is awaited
    assert.deepEqual(page.sensors.permission.args, []);
    await page.wait(0);
    face(page, 90);
    assert.equal(isPressed(page), true);
    assert.equal(page.map.bearing(), 270);
  });

  test('ignores a second click while the question is open', async (t) => {
    const page = await openPage(t, { orientationPermission: 'pending' });
    await turnOn(page);
    assert.equal(page.find(COMPASS).getAttribute('aria-disabled'), 'true');
    await page.click(COMPASS);
    assert.equal(page.sensors.permission.calls, 1);
    page.sensors.permission.answer('granted');
    await page.wait(0);
    assert.equal(page.find(COMPASS).hasAttribute('aria-disabled'), false);
    assert.equal(isPressed(page), true);
  });

  test('listens to the sensors when Chrome answers "prompt" to a click', async (t) => {
    const page = await openPage(t, { orientationPermission: 'prompt' });
    await turnOn(page);
    assert.deepEqual(page.sensors.permission.args, []);
    assert.equal(banner(page), null);
    face(page, 90);
    assert.equal(isPressed(page), true);
    assert.equal(page.map.bearing(), 270);
  });

  test('removes its explanation once a later try gets a heading', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    await page.wait(SENSOR_TIMEOUT_MS);
    assert.equal(banner(page), MISSING);
    await turnOn(page);
    face(page, 90);
    assert.equal(banner(page), null);
  });

  test('leaves the message of something else when a heading arrives', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    await page.click('#btn-locate');
    await page.gps.refuse();
    const message = banner(page);
    face(page, 90);
    assert.notEqual(message, null);
    assert.equal(banner(page), message);
  });

  for (const answer of ['denied', 'error']) {
    test(`stays north up and says so once when the answer is "${answer}"`, async (t) => {
      const errors = watchErrors(t);
      const page = await openPage(t, { orientationPermission: answer });
      await turnOn(page);
      assert.equal(isPressed(page), false);
      assert.equal(banner(page), DENIED);
      assert.notEqual(page.text('#sr-live'), DENIED); // announced once, by the banner
      assert.equal(page.focused(), page.find(COMPASS));
      assert.deepEqual(page.sensors.listening(), []);
      assert.deepEqual(errors(), []);
    });
  }
});

describe('with the absolute orientation of Android', () => {
  const options = { absoluteEvents: true, screenAngle: 0 };

  test('turns the map from the alpha angle and the turn of the screen', async (t) => {
    const page = await openPage(t, { ...options, screenAngle: 90 });
    await turnOn(page);
    page.sensors.orient({ alpha: 270, absolute: true }, 'deviceorientationabsolute');
    assert.equal(page.map.bearing(), 180); // heading 90 of the device, on a screen turned by 90
  });

  test('turns with the screen, even without a new reading', async (t) => {
    const page = await openPage(t, options);
    await turnOn(page);
    page.sensors.orient({ alpha: 0 }, 'deviceorientationabsolute');
    page.sensors.turnScreen(90);
    assert.equal(page.map.bearing(), 337.5); // a quarter of the way to 270
  });

  test('ignores the plain orientation events once the absolute one answers', async (t) => {
    const page = await openPage(t, options);
    await turnOn(page);
    page.sensors.orient({ alpha: 0 }, 'deviceorientationabsolute');
    page.sensors.orient({ alpha: 180, absolute: true });
    assert.equal(page.map.bearing(), 0);
  });
});

describe('the course of the GPS', () => {
  const options = { gpsPermission: 'granted' };

  async function openOnTheMove(t) {
    const page = await openPage(t, options);
    await turnOn(page);
    await page.gps.move(180, 10);
    return page;
  }

  test('turns the map of a device without a compass, all the way at each position', async (t) => {
    const page = await openOnTheMove(t);
    assert.equal(page.map.bearing(), 180);
    await page.gps.move(90, 10);
    assert.equal(page.map.bearing(), 270);
  });

  test('takes over from the compass while moving, then gives back once old', async (t) => {
    const page = await openPage(t, options);
    await turnOn(page);
    face(page, 0);
    await page.gps.move(100, 10);
    assert.equal(page.map.bearing(), 335); // a quarter of the way to the course
    face(page, 0);
    assert.equal(page.map.bearing(), 316.25); // still towards the course
    await page.wait(GPS_FRESH_MS);
    assert.equal(page.map.bearing(), 327.1875); // back towards the compass
  });

  test('is not followed while standing still', async (t) => {
    const page = await openPage(t, options);
    await turnOn(page);
    await page.gps.move(100, 0.2);
    assert.equal(page.map.bearing(), 0);
  });

  test('is no longer followed once north up', async (t) => {
    const page = await openOnTheMove(t);
    assert.equal(page.gps.watches(), 1);
    await page.click(COMPASS);
    assert.equal(page.gps.watches(), 0);
  });

  test('is not asked for before the user allows the position', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    assert.equal(page.gps.watches(), 0);
  });

  test('is followed once « Me localiser » gets a position', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    face(page, 0);
    await page.click('#btn-locate');
    await page.gps.locate(48.857, 2.353);
    assert.equal(page.gps.watches(), 1);
  });
});

describe('a device that cannot tell where it faces', () => {
  const readings = {
    'sends nothing': () => {},
    'only gives the relative angles of a computer': (page) => {
      page.sensors.orient({ alpha: 90, absolute: false });
      page.sensors.orient({ alpha: null, absolute: true });
    },
  };
  for (const [name, send] of Object.entries(readings)) {
    test(`goes back north up after a while when it ${name}`, async (t) => {
      const errors = watchErrors(t);
      const page = await openPage(t);
      await turnOn(page);
      send(page);
      await page.wait(SENSOR_TIMEOUT_MS - 1);
      assert.equal(isPressed(page), true);
      await page.wait(1);
      assert.equal(isPressed(page), false);
      assert.equal(page.find(COMPASS).hidden, false);
      assert.equal(banner(page), MISSING);
      assert.notEqual(page.text('#sr-live'), MISSING);
      assert.equal(page.focused(), page.find(COMPASS));
      assert.equal(page.map.bearing(), 0);
      assert.deepEqual(page.sensors.listening(), []);
      assert.deepEqual(errors(), []);
    });
  }

  test('is not waited for any longer each time the window changes size', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    await page.wait(SENSOR_TIMEOUT_MS - 1);
    page.map.resizeWindow(); // as when the address bar of a phone slides away
    await page.wait(1);
    assert.equal(isPressed(page), false);
  });

  test('stays north up on a page without a secure connection', async (t) => {
    const page = await openPage(t, { secureContext: false, orientationPermission: 'granted' });
    await turnOn(page);
    assert.equal(isPressed(page), false);
    assert.equal(banner(page), INSECURE);
    assert.notEqual(page.text('#sr-live'), INSECURE);
    assert.equal(page.focused(), page.find(COMPASS));
    assert.equal(page.sensors.permission.calls, 0);
    assert.deepEqual(page.sensors.listening(), []);
  });

  for (const missing of ['withoutLeaflet', 'withoutRotatePlugin']) {
    test(`has no compass button ${missing}`, async (t) => {
      const errors = watchErrors(t);
      const page = await openPage(t, { [missing]: true });
      await page.replyWith([]);
      assert.equal(page.find(COMPASS).hidden, true);
      assert.deepEqual(errors(), []);
    });
  }
});

describe('saving the battery', () => {
  const sensors = ['deviceorientation'];

  async function openFollowing(t) {
    const page = await openPage(t, { gpsPermission: 'granted' });
    await turnOn(page);
    face(page, 90);
    return page;
  }

  test('stops the sensors of a hidden page, and resumes them when it is back', async (t) => {
    const page = await openFollowing(t);
    page.sensors.setPageHidden(true);
    assert.deepEqual(page.sensors.listening(), []);
    assert.equal(page.gps.watches(), 0);
    assert.equal(isPressed(page), true);
    page.sensors.setPageHidden(false);
    await page.wait(0);
    assert.deepEqual(page.sensors.listening(), sensors);
    assert.equal(page.gps.watches(), 1);
  });

  test('stops the sensors while a phone shows the list, then resumes them', async (t) => {
    const page = await openFollowing(t);
    await showTheList(page);
    assert.deepEqual(page.sensors.listening(), []);
    assert.equal(page.gps.watches(), 0);
    page.sensors.setPageHidden(false); // back to the page, still on the list
    assert.deepEqual(page.sensors.listening(), []);
    await showTheMap(page);
    assert.deepEqual(page.sensors.listening(), sensors);
    assert.equal(page.gps.watches(), 1);
    assert.equal(page.map.turns.filter((turn) => turn.whileHidden).length, 0);
  });

  test('does not give up on sensors suspended before their first answer', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    page.sensors.setPageHidden(true);
    await page.wait(SENSOR_TIMEOUT_MS);
    assert.equal(isPressed(page), true);
    page.sensors.setPageHidden(false);
    await page.wait(SENSOR_TIMEOUT_MS);
    assert.equal(isPressed(page), false);
  });
});

describe('a turned map', () => {
  test('keeps its markers and opens the popup of a spot', async (t) => {
    const page = await openFacingEast(t);
    const markers = page.map.spotMarkers();
    assert.equal(markers.length, 2);
    markers[0].click();
    assert.equal(markers[0].isPopupOpen, true);
    assert.ok(markers[0].popup.options.autoPanPaddingTopLeft);
    assert.equal(page.map.bearing(), 270);
  });

  test('waits for the end of a flight to a spot before turning', async (t) => {
    const page = await openFacingEast(t);
    page.map.endMove();
    await page.click(triggerOf('A'));
    face(page, 130);
    assert.equal(page.map.bearing(), 270);
    page.map.endMove(); // the map arrives on the spot
    assert.equal(page.map.bearing(), 260);
    assert.equal(page.map.turns.filter((turn) => turn.duringFlight).length, 0);
    assert.equal(page.map.spotMarkers()[0].isPopupOpen, true);
  });

  test('goes back north up at once with reduced motion, and only turns by real steps', async (t) => {
    const page = await openPage(t, { reducedMotion: true });
    await turnOn(page);
    face(page, 90);
    face(page, 93);
    assert.equal(page.map.bearing(), 270);
    face(page, 140);
    assert.equal(page.map.bearing(), 220);
    await page.click(COMPASS);
    assert.equal(page.map.turns.at(-1).animate, false);
    assert.equal(page.map.bearing(), 0);
  });

  test('loads the tiles of the corners it uncovers, on phones too', async (t) => {
    const page = await openPage(t);
    // `leaflet-rotate` only listens to the rotation for such a layer, and Leaflet waits on phones.
    assert.equal(page.map.tileOptions().updateWhenIdle, false);
    await page.click('[data-tile-style="ign"]');
    assert.equal(page.map.tileOptions().updateWhenIdle, false);
  });

  test('can be turned with two fingers, but has no other gesture of the plugin', async (t) => {
    const page = await openPage(t);
    const { rotate, rotateControl, compassBearing, touchRotate, touchPitch, pitchDrag, shiftKeyRotate } =
      page.map.options();
    assert.equal(rotate, true);
    assert.deepEqual(
      [rotateControl, compassBearing, touchRotate, touchPitch, pitchDrag, shiftKeyRotate],
      [false, false, true, false, false, false]
    );
  });
});

describe('a map turned with two fingers', () => {
  test('turns the needle and offers to go back north up', async (t) => {
    const page = await openPage(t);
    assertButtonName(page, ORIENT);
    page.map.touchRotateTo(45);
    assert.equal(needle(page), 'rotate(45deg)');
    assert.equal(isPressed(page), false);
    assertButtonName(page, RESET);
  });

  test('keeps the usual button name below one degree', async (t) => {
    const page = await openPage(t);
    page.map.touchRotateTo(359.5);
    assertButtonName(page, ORIENT);
  });

  for (const secureContext of [true, false]) {
    test(`goes back north up without asking for the sensors (secure: ${secureContext})`, async (t) => {
      const page = await openPage(t, { secureContext, orientationPermission: 'granted' });
      page.map.touchRotateTo(120);
      await turnOn(page);
      assert.equal(page.map.bearing(), 0);
      assert.equal(needle(page), 'rotate(0deg)');
      assert.equal(page.text('#sr-live'), OFF);
      assert.equal(isPressed(page), false);
      assert.equal(page.sensors.permission.calls, 0);
      assert.deepEqual(page.sensors.listening(), []);
      assert.equal(banner(page), null);
      assertButtonName(page, ORIENT);
    });
  }

  test('keeps following the device after the slight turn of a pinch', async (t) => {
    const page = await openFacingEast(t);
    page.map.touchRotateTo(279);
    assert.equal(isPressed(page), true);
    assertButtonName(page, ORIENT);
    face(page, 130);
    assert.equal(page.map.bearing(), 260);
  });

  test('stops following the device, and keeps the angle chosen by the user', async (t) => {
    const page = await openFacingEast(t);
    page.map.touchRotateTo(280);
    assert.equal(isPressed(page), false);
    assert.equal(page.find(COMPASS).classList.contains('is-active'), false);
    assert.equal(page.map.bearing(), 280);
    assert.equal(needle(page), 'rotate(280deg)');
    assert.equal(page.text('#sr-live'), RELEASED);
    assertButtonName(page, RESET);
    assert.deepEqual(page.sensors.listening(), []);
  });

  test('stops waiting for a first heading once the user turns the map', async (t) => {
    const page = await openPage(t);
    await turnOn(page);
    page.map.touchRotateTo(350);
    await page.wait(SENSOR_TIMEOUT_MS);
    assert.equal(isPressed(page), false);
    assert.equal(page.map.bearing(), 350);
    assert.equal(banner(page), null);
  });

  test('is not turned back by a heading that waited for the end of a flight', async (t) => {
    const page = await openFacingEast(t);
    page.map.endMove();
    await page.click(triggerOf('A'));
    face(page, 130);
    page.map.touchRotateTo(45);
    page.map.endMove();
    assert.equal(page.map.bearing(), 45);
  });
});
