import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  describeClosestShortcut,
  describeControls,
  describeResults,
  pickSpotToFocus,
} from '../js/results.js';

const search = (overrides = {}) => ({
  visible: [{ places: 2 }, { places: 1 }],
  loadedCount: 2,
  receivedCount: 2,
  totalCount: 2,
  filter: 'all',
  radiusMeters: 500,
  origin: { label: 'Hôtel de Ville, Paris' },
  searchFailed: false,
  ...overrides,
});
const noSpot = (overrides) => search({ visible: [], loadedCount: 0, receivedCount: 0, totalCount: 0, ...overrides });

describe('describeResults', () => {
  test('counts the spots and their places when everything is loaded', () => {
    const { summary, listCount, announcement, emptyState } = describeResults(search());
    assert.deepEqual(summary, { count: 2, text: ' emplacements · 3 places (500 m)' });
    assert.equal(listCount, '2');
    assert.equal(announcement, '2 emplacements PMR trouvés autour de Hôtel de Ville, Paris');
    assert.equal(emptyState, null);
  });

  test('uses the singular for one spot with one place', () => {
    const { summary } = describeResults(search({ visible: [{ places: 1 }], loadedCount: 1, totalCount: 1 }));
    assert.deepEqual(summary, { count: 1, text: ' emplacement · 1 place (500 m)' });
  });

  for (const [count, announced] of [
    [0, '0 emplacement PMR trouvé'],
    [1, '1 emplacement PMR trouvé'],
    [2, '2 emplacements PMR trouvés'],
  ]) {
    test(`agrees the announcement with a count of ${count}`, () => {
      const visible = Array.from({ length: count }, () => ({ places: 1 }));
      const { announcement } = describeResults(search({ visible }));
      assert.equal(announcement, `${announced} autour de Hôtel de Ville, Paris`);
    });
  }

  for (const [loadedCount, message] of [
    [1, '1 emplacement PMR existe dans ce rayon, mais aucun ne correspond au filtre actif.'],
    [2, '2 emplacements PMR existent dans ce rayon, mais aucun ne correspond au filtre actif.'],
  ]) {
    test(`agrees the filter explanation with a count of ${loadedCount}`, () => {
      const filtered = search({ visible: [], filter: 'wide', loadedCount, totalCount: loadedCount });
      assert.equal(describeResults(filtered).emptyState.message, message);
    });
  }

  for (const [loadedCount, message] of [
    [1, 'Le seul emplacement PMR chargé ne correspond pas au filtre actif. D’autres restent à charger.'],
    [100, 'Aucun des 100 emplacements PMR chargés ne correspond au filtre actif. D’autres restent à charger.'],
  ]) {
    test(`only speaks for the ${loadedCount} loaded spots while some are not loaded`, () => {
      const filtered = search({ visible: [], filter: 'wide', loadedCount, receivedCount: loadedCount, totalCount: 250 });
      assert.equal(describeResults(filtered).emptyState.message, message);
    });
  }

  test('keeps the singular when the only spot in the area is not loaded', () => {
    const { summary } = describeResults(noSpot({ totalCount: 1 }));
    assert.deepEqual(summary, { count: 0, text: ' sur 1 emplacement (0 place · 500 m)' });
  });

  test('does not show a total once every record is received, even if some gave no spot', () => {
    const { summary } = describeResults(search({ receivedCount: 3, totalCount: 3 }));
    assert.deepEqual(summary, { count: 2, text: ' emplacements · 3 places (500 m)' });
  });

  test('names the list button after a failure, without the lone dash', () => {
    const { listLabel } = describeResults(noSpot({ searchFailed: true }));
    assert.equal(listLabel, 'Liste (recherche impossible)');
  });

  test('lets the visible count name the list button after a success', () => {
    assert.equal(describeResults(search()).listLabel, null);
  });

  test('shows the total while some spots are not loaded yet', () => {
    const { summary } = describeResults(search({ totalCount: 130, radiusMeters: 1000 }));
    assert.deepEqual(summary, { count: 2, text: ' sur 130 emplacements (3 places · 1 km)' });
  });

  test('never claims that there is no spot after a failure', () => {
    const { summary, listCount, announcement, emptyState } = describeResults(noSpot({ searchFailed: true }));
    assert.equal(summary.text, 'Recherche impossible');
    assert.equal(listCount, '–');
    assert.match(announcement, /a échoué$/);
    assert.equal(emptyState.title, 'Recherche impossible');
    assert.equal(emptyState.action, undefined);
  });

  test('offers to clear the filter when it hides every spot', () => {
    const { emptyState } = describeResults(search({ visible: [], filter: 'wide' }));
    assert.equal(emptyState.title, 'Aucune place avec ce filtre');
    assert.deepEqual(emptyState.action, { type: 'clear-filter' });
  });

  test('offers the next radius when the area is empty', () => {
    const nextOf = (radiusMeters) => describeResults(noSpot({ radiusMeters })).emptyState;
    assert.deepEqual(nextOf(250).action, { type: 'widen', radiusMeters: 500 });
    assert.deepEqual(nextOf(500).action, { type: 'widen', radiusMeters: 1000 });
    assert.deepEqual(nextOf(1000).action, { type: 'widen', radiusMeters: 2000 });
    assert.equal(nextOf(1000).actionLabel, 'Élargir à 2 km');
  });

  test('offers to go back to the centre of Paris from the largest radius', () => {
    const { emptyState } = describeResults(noSpot({ radiusMeters: 2000 }));
    assert.deepEqual(emptyState.action, { type: 'paris-center' });
  });
});

describe('pickSpotToFocus', () => {
  const spots = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];

  test('picks the first spot that the new page adds', () => {
    assert.equal(pickSpotToFocus(new Set(['A']), spots, false), 'B');
    assert.equal(pickSpotToFocus(new Set(['A', 'B']), spots, true), 'C');
  });

  test('picks the last spot when nothing is added and no page remains', () => {
    assert.equal(pickSpotToFocus(new Set(['A', 'B', 'C']), spots, false), 'C');
  });

  test('picks none when nothing is added and more pages remain', () => {
    assert.equal(pickSpotToFocus(new Set(['A', 'B', 'C']), spots, true), null);
  });

  test('picks none when the list is empty', () => {
    assert.equal(pickSpotToFocus(new Set(), [], false), null);
  });
});

describe('describeControls', () => {
  test('sums up the radius and the filter of the search', () => {
    assert.equal(describeControls({ radiusMeters: 500, filterLabel: 'Toutes' }), '500 m · Toutes');
    assert.equal(describeControls({ radiusMeters: 1000, filterLabel: 'Élargies' }), '1 km · Élargies');
  });
});

describe('describeClosestShortcut', () => {
  test('names the address and distance of the closest spot', () => {
    const spot = { addressLine: '4 Rue des Archives', distanceMeters: 157 };
    assert.equal(describeClosestShortcut(spot), 'La plus proche : 4 Rue des Archives · 157 m');
  });
});
