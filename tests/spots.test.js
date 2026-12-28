import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { haversineMeters } from '../js/geo.js';
import { normalizeSpot, parseSpots } from '../js/spots.js';

const HOTEL_DE_VILLE = { lat: 48.8566, lon: 2.3522 };

describe('normalizeSpot', () => {
  const SPOT = { lat: 48.87, lon: 2.32 };
  const fullRecord = {
    geo_point_2d: SPOT,
    typevoie: "RUE D'",
    nomvoie: 'ANJOU',
    numvoie: 12,
    compnumvoie: 'B',
    arrond: 8,
    plarel: 2,
    regpar: 'GIG/GIC Elargi',
    confsign: 'Conforme',
    lon: '5',
    lar: '3.3',
    id_old: 'X1',
  };

  test('maps a complete Open Data Paris record into a spot', () => {
    const spot = normalizeSpot(fullRecord, HOTEL_DE_VILLE, 0);
    assert.equal(spot.id, 'X1');
    assert.equal(spot.lat, SPOT.lat);
    assert.equal(spot.lon, SPOT.lon);
    assert.equal(spot.addressLine, "12 b Rue d'Anjou");
    assert.equal(spot.fullAddress, "12 b Rue d'Anjou, 75008 Paris");
    assert.equal(spot.arrondissementLabel, '75008 Paris (8e)');
    assert.equal(spot.arrondissement, 8);
    assert.equal(spot.places, 2);
    assert.equal(spot.regpar, 'GIG/GIC Elargi');
    assert.equal(spot.isWide, true);
    assert.equal(spot.confsign, 'Conforme');
    assert.equal(spot.isCompliant, true);
    assert.equal(spot.lengthM, 5);
    assert.equal(spot.widthM, 3.3);
    assert.equal(
      spot.distanceMeters,
      haversineMeters(HOTEL_DE_VILLE, SPOT),
    );
  });

  test('returns null without numeric coordinates', () => {
    assert.equal(normalizeSpot({ nomvoie: 'ANJOU' }, HOTEL_DE_VILLE, 0), null);
    assert.equal(normalizeSpot({ geo_point_2d: { lat: '48.87', lon: 2.32 } }, HOTEL_DE_VILLE, 0), null);
  });

  test('describes a spot facing a street number', () => {
    const spot = normalizeSpot(
      { geo_point_2d: SPOT, typevoie: 'AV', nomvoie: 'DES CHAMPS-ELYSEES', numvoie: 3, locnum: 'vis-à-vis', arrond: 1 },
      HOTEL_DE_VILLE,
      0,
    );
    assert.equal(spot.addressLine, 'Face au 3 Avenue des Champs-Elysees');
    assert.equal(spot.arrondissementLabel, '75001 Paris (1er)');
    assert.equal(spot.fullAddress, 'Face au 3 Avenue des Champs-Elysees, 75001 Paris');
  });

  test('falls back to defaults for a minimal record', () => {
    const spot = normalizeSpot({ geo_point_2d: SPOT }, HOTEL_DE_VILLE, 3);
    assert.equal(spot.id, 'pmr-48.870000-2.320000-3');
    assert.equal(spot.addressLine, 'Voie publique');
    assert.equal(spot.arrondissementLabel, 'Paris');
    assert.equal(spot.fullAddress, 'Voie publique, 75000 Paris');
    assert.equal(spot.places, 1);
    assert.equal(spot.regpar, 'GIG/GIC Standard');
    assert.equal(spot.isWide, false);
    assert.equal(spot.confsign, 'Non renseignée');
    assert.equal(spot.isCompliant, false);
    assert.equal(spot.lengthM, null);
    assert.equal(spot.widthM, null);
  });

  test('counts at least one place and falls back to placal', () => {
    const base = { geo_point_2d: SPOT };
    assert.equal(normalizeSpot({ ...base, plarel: 0 }, HOTEL_DE_VILLE, 0).places, 1);
    assert.equal(normalizeSpot({ ...base, plarel: 0, placal: 3 }, HOTEL_DE_VILLE, 0).places, 3);
  });

  for (const value of [null, undefined, '', '   ', 0, '0', -2, 'abc', Infinity]) {
    test(`reads no dimension from ${JSON.stringify(value) ?? 'undefined'}`, () => {
      const spot = normalizeSpot({ geo_point_2d: SPOT, lon: value, lar: value }, HOTEL_DE_VILLE, 0);
      assert.deepEqual([spot.lengthM, spot.widthM], [null, null]);
    });
  }

  test('turns a numeric record id into a string', () => {
    assert.equal(normalizeSpot({ geo_point_2d: SPOT, id_old: 1234 }, HOTEL_DE_VILLE, 0).id, '1234');
  });

  for (const regpar of ['GIG/GIC Élargi', 'Place élargie', 'GIG/GIC E\u0301largi', 'GIG/GIC ELARGI']) {
    test(`recognizes the wide spot "${regpar}"`, () => {
      assert.equal(normalizeSpot({ geo_point_2d: SPOT, regpar }, HOTEL_DE_VILLE, 0).isWide, true);
    });
  }

  for (const [plarel, placal, places] of [
    [-1, 3, 3],
    [-1, -2, 1],
    ['', '2', 2],
    [2.6, undefined, 3],
    [0.2, 4, 1],
  ]) {
    test(`counts ${places} places for plarel ${JSON.stringify(plarel)} and placal ${placal}`, () => {
      assert.equal(normalizeSpot({ geo_point_2d: SPOT, plarel, placal }, HOTEL_DE_VILLE, 0).places, places);
    });
  }

  test('treats an out-of-range arrondissement as Paris', () => {
    const spot = normalizeSpot({ geo_point_2d: SPOT, arrond: 21 }, HOTEL_DE_VILLE, 0);
    assert.equal(spot.arrondissementLabel, 'Paris');
    assert.equal(spot.fullAddress, 'Voie publique, 75000 Paris');
  });
});

describe('the raw wording of the City', () => {
  const read = (extra) => normalizeSpot({ geo_point_2d: { lat: 48.87, lon: 2.32 }, ...extra }, HOTEL_DE_VILLE, 0);
  const street = { typevoie: 'RUE', nomvoie: 'CLER', numvoie: 12 };

  test('spells out the abbreviated quay', () => {
    assert.equal(read({ typevoie: 'QU', nomvoie: 'DE LA RAPEE' }).addressLine, 'Quai de la Rapee');
  });

  for (const [compnumvoie, number] of [
    ['B', '12 b'],
    ['BIS', '12 bis'],
    ['Ter', '12 ter'],
    ['*** BIS', '12 bis'],
    ['17-19', '12 17-19'],
    ['10 BIS', '12 10 bis'],
  ]) {
    test(`keeps the complement "${compnumvoie}" in the street number`, () => {
      const spot = read({ ...street, compnumvoie });
      assert.equal(spot.addressLine, `${number} Rue Cler`);
      assert.equal(spot.addressNote, null);
    });
  }

  for (const [compnumvoie, note] of [
    ['***travaux du 07/04/2026 au 30/06/2027', 'Travaux du 07/04/2026 au 30/06/2027'],
    ['*** angle rue Balzac', 'Angle rue Balzac'],
    ['proche du 20', 'Proche du 20'],
  ]) {
    test(`keeps the note "${compnumvoie}" out of the address`, () => {
      const spot = read({ ...street, compnumvoie });
      assert.equal(spot.addressLine, '12 Rue Cler');
      assert.equal(spot.fullAddress, '12 Rue Cler, 75000 Paris');
      assert.equal(spot.addressNote, note);
    });
  }

  for (const [confsign, label] of [
    ['SH Non-conforme', 'Marquage au sol non conforme'],
    ['SV Non-conforme', 'Panneau non conforme'],
    ['SH et SV Non-conformes', 'Marquage au sol et panneau non conformes'],
    ['Non conforme', 'Non conforme'],
  ]) {
    test(`words the signage "${confsign}" as "${label}"`, () => {
      const spot = read({ confsign });
      assert.equal(spot.confsign, label);
      assert.equal(spot.isCompliant, false);
    });
  }

  for (const [locsta, label] of [
    ['Lincoln', 'Encoche sur trottoir (Lincoln)'],
    ['Demi lincoln', 'Demi-encoche sur trottoir (Lincoln)'],
    ['Faux lincoln', 'Fausse encoche (faux Lincoln)'],
    ['Chaussée', 'Chaussée'],
  ]) {
    test(`words the layout "${locsta}" as "${label}"`, () => {
      assert.equal(read({ locsta }).locsta, label);
    });
  }
});

describe('parseSpots', () => {
  const at = { geo_point_2d: { lat: 48.87, lon: 2.32 } };

  test('skips the records that are not objects, and those without coordinates', () => {
    const spots = parseSpots([null, 'oops', 7, undefined, {}, { ...at, id_old: 'A' }], HOTEL_DE_VILLE, 0);
    assert.deepEqual(spots.map((spot) => spot.id), ['A']);
  });

  test('keeps one spot for records that share an id, even written differently', () => {
    const records = [{ ...at, id_old: '5' }, { ...at, id_old: 5 }, { ...at, id_old: '6' }];
    assert.deepEqual(parseSpots(records, HOTEL_DE_VILLE, 0).map((spot) => spot.id), ['5', '6']);
  });

  test('numbers the records without an id from the start of their page', () => {
    assert.deepEqual(parseSpots([at, at], HOTEL_DE_VILLE, 100).map((spot) => spot.id), [
      'pmr-48.870000-2.320000-100',
      'pmr-48.870000-2.320000-101',
    ]);
  });
});
