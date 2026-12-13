import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { filterSpots } from '../js/filters.js';

const SPOTS = [
  { id: 'a', isWide: true, places: 1, isCompliant: false },
  { id: 'b', isWide: false, places: 2, isCompliant: true },
  { id: 'c', isWide: true, places: 3, isCompliant: true },
  { id: 'd', isWide: false, places: 1, isCompliant: false },
];

const ids = (spots) => spots.map((s) => s.id);

describe('filterSpots', () => {
  test("'all' returns every spot in the same order", () => {
    assert.equal(filterSpots(SPOTS, 'all'), SPOTS);
  });

  test("'wide' keeps only widened spots, in order", () => {
    assert.deepEqual(ids(filterSpots(SPOTS, 'wide')), ['a', 'c']);
  });

  test("'multi' keeps spots with 2 places or more, in order", () => {
    assert.deepEqual(ids(filterSpots(SPOTS, 'multi')), ['b', 'c']);
  });

  test("'compliant' keeps spots with compliant signage, in order", () => {
    assert.deepEqual(ids(filterSpots(SPOTS, 'compliant')), ['b', 'c']);
  });

  test('an empty list stays empty for every filter', () => {
    for (const key of ['all', 'wide', 'multi', 'compliant']) {
      assert.deepEqual(filterSpots([], key), []);
    }
  });

  test('an unknown filter behaves like all', () => {
    assert.equal(filterSpots(SPOTS, 'unknown'), SPOTS);
  });
});
