import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { PARIS_CENTER } from '../js/geo.js';
import { describeOrigin, pointToOpen } from '../js/startup.js';

const params = (search) => new URLSearchParams(search);
const CHOSEN = { lat: 48.87, lon: 2.33, label: 'Gare du Nord' };

describe('pointToOpen', () => {
  test('opens a shared link at its point', () => {
    assert.deepEqual(pointToOpen(params('lat=48.87&lon=2.33'), null), {
      lat: 48.87,
      lon: 2.33,
      label: 'Position partagée',
    });
  });

  test('uses the default point when the address has none, or an invalid one', () => {
    for (const search of ['', 'lat=48.87', 'lon=2.33', 'lat=abc&lon=2.33', 'lat=0&lon=0']) {
      assert.equal(pointToOpen(params(search), null), null, search);
    }
  });

  test('uses the default point for coordinates outside the globe', () => {
    for (const search of ['lat=999&lon=999', 'lat=90.1&lon=2.33', 'lat=-91&lon=2.33', 'lat=48.87&lon=180.5', 'lat=48.87&lon=-181']) {
      assert.equal(pointToOpen(params(search), null), null, search);
    }
  });

  test('accepts coordinates on the very edge of the globe', () => {
    const { lat, lon } = pointToOpen(params('lat=-90&lon=180'), null);
    assert.deepEqual([lat, lon], [-90, 180]);
  });

  test('a reload keeps a point chosen by the user, with its name', () => {
    assert.deepEqual(pointToOpen(params('lat=48.87&lon=2.33'), describeOrigin(CHOSEN)), CHOSEN);
  });

  test('a reload keeps a shared link to the very centre of Paris', () => {
    const search = params(`lat=${PARIS_CENTER.lat}&lon=${PARIS_CENTER.lon}`);
    const shared = pointToOpen(search, null);
    assert.deepEqual(pointToOpen(search, describeOrigin(shared)), shared);
  });

  test('a reload forgets the centre of Paris and a GPS position', () => {
    for (const origin of [PARIS_CENTER, { ...CHOSEN, isGps: true }]) {
      const search = params(`lat=${origin.lat}&lon=${origin.lon}`);
      assert.equal(pointToOpen(search, describeOrigin(origin)), null);
    }
  });
});
