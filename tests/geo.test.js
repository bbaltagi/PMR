import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { PARIS_CENTER, haversineMeters, isWithinParis, maxZoomForRadius } from '../js/geo.js';

const HOTEL_DE_VILLE = { lat: 48.8566, lon: 2.3522 };
const TOUR_EIFFEL = { lat: 48.8584, lon: 2.2945 };

describe('haversineMeters', () => {
  test('returns about 4.2 km between Hôtel de Ville and Tour Eiffel', () => {
    const d = haversineMeters(HOTEL_DE_VILLE, TOUR_EIFFEL);
    assert.ok(Math.abs(d - 4226) < 20, `got ${d}`);
  });

  test('returns 0 for the same point', () => {
    assert.equal(haversineMeters(HOTEL_DE_VILLE, HOTEL_DE_VILLE), 0);
  });
});

describe('isWithinParis', () => {
  test('accepts the centre of Paris', () => {
    assert.equal(isWithinParis(PARIS_CENTER.lat, PARIS_CENTER.lon), true);
  });

  test('accepts the exact bounds', () => {
    assert.equal(isWithinParis(48.805, 2.215), true);
    assert.equal(isWithinParis(48.912, 2.478), true);
  });

  test('rejects points outside the bounds', () => {
    assert.equal(isWithinParis(48.8, 2.13), false); // Versailles
    assert.equal(isWithinParis(48.913, 2.35), false);
    assert.equal(isWithinParis(48.85, 2.479), false);
  });
});

describe('the closest zoom of a search radius', () => {
  test('is closer for a small radius, and never changes past 500 m', () => {
    assert.deepEqual([100, 250, 500, 1000, 2000].map(maxZoomForRadius), [17, 17, 16, 15, 15]);
  });
});
