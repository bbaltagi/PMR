import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { haversineMeters } from '../js/geo.js';
import { normalizeSpot } from '../js/spots.js';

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

  test('treats an out-of-range arrondissement as Paris', () => {
    const spot = normalizeSpot({ geo_point_2d: SPOT, arrond: 21 }, HOTEL_DE_VILLE, 0);
    assert.equal(spot.arrondissementLabel, 'Paris');
    assert.equal(spot.fullAddress, 'Voie publique, 75000 Paris');
  });
});
