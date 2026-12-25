import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { describeResults } from '../js/results.js';

const search = (overrides = {}) => ({
  visible: [{ places: 2 }, { places: 1 }],
  loadedCount: 2,
  totalCount: 2,
  filter: 'all',
  radiusMeters: 500,
  origin: { label: 'Hôtel de Ville, Paris' },
  searchFailed: false,
  ...overrides,
});
const noSpot = (overrides) => search({ visible: [], loadedCount: 0, totalCount: 0, ...overrides });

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
