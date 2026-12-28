import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  emptyStateHtml,
  originPinHtml,
  spotCardHtml,
  spotMarkerTitle,
  spotPinHtml,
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
  const trigger = (html) => html.match(/<button[^>]*class="spot-card-trigger"[\s\S]*?<\/button>/)?.[0];

  test('exposes on its button whether the spot is expanded', () => {
    assert.match(trigger(spotCardHtml(SPOT, true)), /aria-expanded="true"/);
    assert.match(trigger(spotCardHtml(SPOT, false)), /aria-expanded="false"/);
  });

  const label = (spot) => trigger(spotCardHtml(spot, false)).match(/aria-label="([^"]*)"/)[1];

  test('names its button with what is needed to choose while tabbing', () => {
    assert.equal(label(SPOT), '12 b Rue d&#39;Anjou, à 130 m, 2 places, place élargie');
    assert.equal(
      label({ ...SPOT, isWide: false, places: 1, distanceMeters: 1250 }),
      '12 b Rue d&#39;Anjou, à 1,3 km, 1 place'
    );
  });

  test('warns about non-compliant signage in the names read by assistive technologies', () => {
    const spot = { ...SPOT, isCompliant: false, confsign: 'Non conforme' };
    assert.equal(
      label(spot),
      '12 b Rue d&#39;Anjou, à 130 m, 2 places, place élargie, signalisation non conforme'
    );
    assert.equal(spotMarkerTitle(spot), "12 b Rue d'Anjou (2 places, place élargie, signalisation non conforme)");
    assert.doesNotMatch(spotMarkerTitle(SPOT), /signalisation/);
  });

  test('selects through a native button that holds neither links nor headings', () => {
    const html = spotCardHtml(SPOT, false);
    assert.match(trigger(html), /^<button\s+type="button"/);
    assert.doesNotMatch(trigger(html), /<a\b|<h2/);
    assert.doesNotMatch(html, /role="button"|tabindex/);
  });

  test('says when the dimensions, the signage or the date are unknown', () => {
    const html = spotCardHtml({ ...SPOT, lengthM: null, signhor: null, datereleve: null }, false);
    assert.match(html, /Dimensions<\/span>\s*<span[^>]*>Non renseignées</);
    assert.match(html, /Panneau<\/span>\s*<span[^>]*>—</);
    assert.match(html, /relevé<\/span>\s*<span[^>]*>Non renseignée</);
  });
});

describe('what helps choosing quickly', () => {
  const trigger = (html) => html.match(/aria-label="([^"]*)"/)[1];

  test('marks the closest spot, in sight and in the name of its button', () => {
    const html = spotCardHtml(SPOT, false, true);
    assert.match(html, /badge--closest">La plus proche</);
    assert.match(trigger(html), /^La plus proche : 12 b/);
    assert.doesNotMatch(spotCardHtml(SPOT, false), /La plus proche/);
  });

  test('makes only several places stand out', () => {
    assert.match(spotCardHtml(SPOT, false), /badge--places">2 places</);
    assert.match(spotCardHtml({ ...SPOT, places: 1 }, false), /badge--meta">1 place</);
  });

  for (const [name, render] of [['card', (spot) => spotCardHtml(spot, false)], ['popup', spotPopupHtml]]) {
    test(`offers in the ${name} a short button that copies the full address`, () => {
      assert.match(
        render(SPOT),
        /data-copy-address="12 b Rue d&#39;Anjou, 75008 Paris">\s*Copier l’adresse\s*<\/button>/
      );
    });

    test(`shows in the ${name} the note of the City about the address, escaped`, () => {
      assert.match(render({ ...SPOT, addressNote: 'Angle rue Balzac' }), /Précision de la Ville : Angle rue Balzac/);
      assert.ok(!render({ ...SPOT, addressNote: HOSTILE }).includes('<img'));
      assert.doesNotMatch(render(SPOT), /Précision de la Ville/);
    });
  }

  test('gives the distance first in the popup, which a short map cuts below', () => {
    assert.match(spotPopupHtml(SPOT), /popup-subtitle"><strong>130 m<\/strong> \(~2 min à pied\) · 75008/);
  });

  test('warns of faulty signage right under the address of the popup, which a short map cuts below', () => {
    const html = spotPopupHtml({ ...SPOT, isCompliant: false, confsign: 'Panneau non conforme' });
    assert.match(html, /popup-title">[^<]*<\/h2>\s*<span class="badge badge--warn">Panneau non conforme</);
    assert.equal(html.match(/badge--warn/g).length, 1);
  });

  test('puts the itineraries of the popup before the copy of the address, as in the card', () => {
    const html = spotPopupHtml(SPOT);
    assert.ok(html.indexOf('popup-actions') < html.indexOf('data-copy-address'));
  });

  test('says next to the itineraries that availability is not published', () => {
    assert.match(spotCardHtml(SPOT, false), /Disponibilité en temps réel non publiée par la Ville\./);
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

  test('makes the option itself the target, with an id and nothing interactive inside', () => {
    const html = suggestionHtml({ label: 'Gare', kind: 'Lieu' }, 2, false);
    assert.match(html, /<li\s+role="option"\s+id="autocomplete-option-2"/);
    assert.match(html, /data-ac-index="2"/);
    assert.doesNotMatch(html, /<button|<a\b|tabindex/);
  });
});

describe('spotPinHtml', () => {
  test('marks wide and selected pins and shows the place count only above one', () => {
    const wideSelected = spotPinHtml(SPOT, true);
    assert.match(wideSelected, /class="pmr-pin pmr-pin--wide pmr-pin--selected"/);
    assert.match(wideSelected, /class="pmr-pin-count" aria-hidden="true">2</);

    const singleStandard = spotPinHtml({ ...SPOT, isWide: false, places: 1 }, false);
    assert.doesNotMatch(singleStandard, /pmr-pin--wide|pmr-pin--selected|pmr-pin-count/);
  });

  test('escapes a hostile place count if one ever reaches the template', () => {
    const html = spotPinHtml({ ...SPOT, places: { valueOf: () => 2, toString: () => HOSTILE } }, false);
    assert.ok(!html.includes('<img'));
  });
});

describe('originPinHtml', () => {
  test('distinguishes a manual search point from a GPS position', () => {
    assert.doesNotMatch(originPinHtml(true), /origin-pin--manual/);
    assert.match(originPinHtml(false), /origin-pin--manual/);
  });
});
