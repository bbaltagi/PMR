import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  emptyStateHtml,
  spotCardHtml,
  spotPopupHtml,
  statusBannerHtml,
  suggestionHtml,
} from '../js/templates.js';

const SPOT = {
  id: 'X1',
  lat: 48.87,
  lon: 2.32,
  distanceMeters: 130,
  addressLine: "12 b Rue d'Anjou",
  arrondissementLabel: '75008 Paris (8e)',
  fullAddress: "12 b Rue d'Anjou, 75008 Paris",
  places: 2,
  isWide: true,
  typsta: 'Longitudinal',
  locsta: 'Chaussée',
  lengthM: 5,
  widthM: 3.3,
  confsign: 'Conforme',
  isCompliant: true,
  signhor: 'Pictogramme',
  signvert: null,
  datereleve: '2024-03-31',
};
const HOSTILE = '"><img src=x onerror=alert(1)>';

for (const [name, render] of [
  ['spotCardHtml', (spot) => spotCardHtml(spot, false)],
  ['spotPopupHtml', spotPopupHtml],
]) {
  describe(name, () => {
    test('links to every navigation service at the coordinates of the spot', () => {
      const html = render(SPOT);
      assert.ok(html.includes('https://waze.com/ul?ll=48.870000,2.320000&navigate=yes'));
      assert.ok(html.includes('destination=48.870000,2.320000&travelmode=driving'));
      assert.ok(html.includes('https://maps.apple.com/?daddr=48.870000,2.320000'));
      assert.ok(html.includes('#map=18/48.870000/2.320000'));
    });

    test('shows places, dimensions, distance and walking time', () => {
      const html = render(SPOT);
      for (const text of ['2 places', '5,0 m × 3,3 m', '130 m', '~2 min à pied']) {
        assert.ok(html.includes(text), text);
      }
    });

    test('marks a standard spot and shows the reason of non-compliant signage', () => {
      const html = render({ ...SPOT, isWide: false, isCompliant: false, confsign: 'Non conforme' });
      assert.match(html, /badge--standard">Standard</);
      assert.match(html, /badge--warn">Non conforme</);
    });

    test('never lets a value from the service become HTML', () => {
      const fields = ['id', 'addressLine', 'arrondissementLabel', 'fullAddress', 'typsta', 'locsta', 'confsign'];
      const hostile = Object.fromEntries(fields.map((field) => [field, HOSTILE]));
      assert.ok(!render({ ...SPOT, ...hostile, isCompliant: false }).includes('<img'));
    });
  });
}

describe('spotCardHtml', () => {
  test('exposes whether the spot is selected', () => {
    assert.match(spotCardHtml(SPOT, true), /aria-pressed="true"/);
    assert.match(spotCardHtml(SPOT, false), /aria-pressed="false"/);
  });

  test('says when the dimensions, the signage or the date are unknown', () => {
    const html = spotCardHtml({ ...SPOT, lengthM: null, signhor: null, datereleve: null }, false);
    assert.match(html, /Dimensions<\/span>\s*<span[^>]*>Non renseignées</);
    assert.match(html, /Panneau<\/span>\s*<span[^>]*>—</);
    assert.match(html, /relevé<\/span>\s*<span[^>]*>Non renseignée</);
  });
});

describe('emptyStateHtml', () => {
  test('shows a button only when there is an action, and escapes the texts', () => {
    const withAction = emptyStateHtml({ title: 'T', message: HOSTILE, actionLabel: 'Élargir' });
    assert.match(withAction, /id="empty-state-action">Élargir</);
    assert.ok(!withAction.includes('<img'));
    assert.ok(!emptyStateHtml({ title: 'T', message: 'M' }).includes('<button'));
  });
});

describe('statusBannerHtml', () => {
  test('numbers the actions and escapes the texts', () => {
    const html = statusBannerHtml(HOSTILE, ['Réessayer', HOSTILE]);
    assert.match(html, /data-banner-action="0">Réessayer</);
    assert.match(html, /data-banner-action="1"/);
    assert.ok(!html.includes('<img'));
  });

  test('shows no button without an action', () => {
    assert.ok(!statusBannerHtml('Message', []).includes('<button'));
  });
});

describe('suggestionHtml', () => {
  test('exposes the active suggestion and escapes the texts', () => {
    assert.match(suggestionHtml({ label: 'Gare', kind: 'Lieu' }, 2, true), /aria-selected="true"/);
    const html = suggestionHtml({ label: HOSTILE, kind: HOSTILE }, 2, false);
    assert.match(html, /aria-selected="false"/);
    assert.ok(!html.includes('<img'));
  });
});
