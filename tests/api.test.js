import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PARIS_CENTER,
  formatDistance,
  formatWalkTime,
  haversineMeters,
  isWithinParis,
  normalizeSpot,
} from '../js/api.js';

const HOTEL_DE_VILLE = { lat: 48.8566, lon: 2.3522 };
const TOUR_EIFFEL = { lat: 48.8584, lon: 2.2945 };

describe('haversineMeters', () => {
  test('returns about 4.2 km between Hôtel de Ville and Tour Eiffel', () => {
    const d = haversineMeters(HOTEL_DE_VILLE.lat, HOTEL_DE_VILLE.lon, TOUR_EIFFEL.lat, TOUR_EIFFEL.lon);
    assert.ok(Math.abs(d - 4226) < 20, `got ${d}`);
  });

  test('returns 0 for the same point', () => {
    assert.equal(haversineMeters(48.8566, 2.3522, 48.8566, 2.3522), 0);
  });

  test('is symmetric', () => {
    const ab = haversineMeters(HOTEL_DE_VILLE.lat, HOTEL_DE_VILLE.lon, TOUR_EIFFEL.lat, TOUR_EIFFEL.lon);
    const ba = haversineMeters(TOUR_EIFFEL.lat, TOUR_EIFFEL.lon, HOTEL_DE_VILLE.lat, HOTEL_DE_VILLE.lon);
    assert.ok(Math.abs(ab - ba) < 1e-6);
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
    const spot = normalizeSpot(fullRecord, HOTEL_DE_VILLE.lat, HOTEL_DE_VILLE.lon, 0);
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
      haversineMeters(HOTEL_DE_VILLE.lat, HOTEL_DE_VILLE.lon, SPOT.lat, SPOT.lon),
    );
  });

  test('returns null without numeric coordinates', () => {
    assert.equal(normalizeSpot({ nomvoie: 'ANJOU' }, 48.8566, 2.3522, 0), null);
    assert.equal(normalizeSpot({ geo_point_2d: { lat: '48.87', lon: 2.32 } }, 48.8566, 2.3522, 0), null);
  });

  test('describes a spot facing a street number', () => {
    const spot = normalizeSpot(
      { geo_point_2d: SPOT, typevoie: 'AV', nomvoie: 'DES CHAMPS-ELYSEES', numvoie: 3, locnum: 'vis-à-vis', arrond: 1 },
      48.8566,
      2.3522,
      0,
    );
    assert.equal(spot.addressLine, 'Face au 3 Avenue des Champs-Elysees');
    assert.equal(spot.arrondissementLabel, '75001 Paris (1er)');
    assert.equal(spot.fullAddress, 'Face au 3 Avenue des Champs-Elysees, 75001 Paris');
  });

  test('falls back to defaults for a minimal record', () => {
    const spot = normalizeSpot({ geo_point_2d: SPOT }, 48.8566, 2.3522, 3);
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
    assert.equal(normalizeSpot({ ...base, plarel: 0 }, 48.8566, 2.3522, 0).places, 1);
    assert.equal(normalizeSpot({ ...base, plarel: 0, placal: 3 }, 48.8566, 2.3522, 0).places, 3);
  });

  test('treats an out-of-range arrondissement as Paris', () => {
    const spot = normalizeSpot({ geo_point_2d: SPOT, arrond: 21 }, 48.8566, 2.3522, 0);
    assert.equal(spot.arrondissementLabel, 'Paris');
    assert.equal(spot.fullAddress, 'Voie publique, 75000 Paris');
  });
});
