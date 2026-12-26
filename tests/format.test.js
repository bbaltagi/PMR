import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  capitalize,
  escapeHtml,
  formatCoordinate,
  formatDateFr,
  formatDimensions,
  formatDistance,
  formatPlaces,
  formatRadius,
  formatWalkTime,
} from '../js/format.js';

describe('escapeHtml', () => {
  test('escapes every character that can leave a text or an attribute', () => {
    assert.equal(escapeHtml(`<a href="x" id='y'>&</a>`), '&lt;a href=&quot;x&quot; id=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  test('returns an empty string for a missing value but keeps 0', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(0), '0');
  });
});

describe('formatDistance', () => {
  test('shows meters under 1 km', () => {
    assert.equal(formatDistance(140), '140 m');
    assert.equal(formatDistance(999.4), '999 m');
  });

  test('switches to km with a French decimal comma from 1000 m', () => {
    assert.equal(formatDistance(1000), '1,0 km');
    assert.equal(formatDistance(1234), '1,2 km');
  });

  test('switches to km when the distance rounds up to 1000 m', () => {
    assert.equal(formatDistance(999.5), '1,0 km');
    assert.equal(formatDistance(999.6), '1,0 km');
    assert.equal(formatDistance(1049.6), '1,0 km'); // km are rounded once, from the raw value
  });

  test('shows a dash for non-finite values', () => {
    assert.equal(formatDistance(NaN), '—');
    assert.equal(formatDistance(Infinity), '—');
    assert.equal(formatDistance(undefined), '—');
  });
});

describe('formatWalkTime', () => {
  test('uses 65 m per minute', () => {
    assert.equal(formatWalkTime(650), '~10 min à pied');
    assert.equal(formatWalkTime(130), '~2 min à pied');
  });

  test('never shows less than 1 minute', () => {
    assert.equal(formatWalkTime(0), '~1 min à pied');
    assert.equal(formatWalkTime(10), '~1 min à pied');
  });

  test('switches to hours from 60 minutes', () => {
    assert.equal(formatWalkTime(3900), '~1 h');
    assert.equal(formatWalkTime(4550), '~1 h 10 min');
  });

  test('returns an empty string for non-finite values', () => {
    assert.equal(formatWalkTime(NaN), '');
    assert.equal(formatWalkTime(Infinity), '');
  });
});

describe('formatRadius', () => {
  test('shows meters under 1 km and kilometers from 1000 m', () => {
    assert.equal(formatRadius(250), '250 m');
    assert.equal(formatRadius(1000), '1 km');
    assert.equal(formatRadius(2000), '2 km');
  });
});

describe('formatPlaces', () => {
  test('uses the plural from 2 places', () => {
    assert.equal(formatPlaces(0), '0 place');
    assert.equal(formatPlaces(1), '1 place');
    assert.equal(formatPlaces(2), '2 places');
  });
});

describe('formatDimensions', () => {
  test('shows length and width with a French decimal comma', () => {
    assert.equal(formatDimensions({ lengthM: 5, widthM: 3.3 }), '5,0 m × 3,3 m');
  });

  test('returns null when one side is unknown', () => {
    assert.equal(formatDimensions({ lengthM: 5, widthM: null }), null);
    assert.equal(formatDimensions({ lengthM: 0, widthM: 3.3 }), null);
  });
});

describe('formatDateFr', () => {
  test('turns an ISO date into a French date', () => {
    assert.equal(formatDateFr('2024-03-31'), '31/03/2024');
  });

  test('handles a missing date and keeps an unexpected format as is', () => {
    assert.equal(formatDateFr(null), 'Non renseignée');
    assert.equal(formatDateFr('2024'), '2024');
  });
});

describe('formatCoordinate', () => {
  test('keeps 6 decimals and accepts text', () => {
    assert.equal(formatCoordinate(48.85661234), '48.856612');
    assert.equal(formatCoordinate('2.35'), '2.350000');
  });
});

describe('capitalize', () => {
  test('changes the first letter only', () => {
    assert.equal(capitalize('élysées'), 'Élysées');
    assert.equal(capitalize('poi'), 'Poi');
    assert.equal(capitalize(''), '');
  });
});
