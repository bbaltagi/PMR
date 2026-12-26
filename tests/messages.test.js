import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { describeClosestSpot, describeGpsFailure, describeRemaining } from '../js/messages.js';

describe('describeGpsFailure', () => {
  const failure = (code) => ({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });

  test('tells a refusal, a timeout and an unavailable position apart', () => {
    assert.match(describeGpsFailure(failure(1)), /refusé/);
    assert.match(describeGpsFailure(failure(3)), /Délai dépassé/);
    assert.equal(describeGpsFailure(failure(2)), 'Impossible d’obtenir votre position GPS.');
  });
});

describe('describeClosestSpot', () => {
  test('gives the distance and the address', () => {
    assert.equal(
      describeClosestSpot({ distanceMeters: 1234, addressLine: 'Rue de Rivoli' }),
      'La place PMR parisienne la plus proche se situe à 1,2 km (Rue de Rivoli).'
    );
  });
});

describe('describeRemaining', () => {
  test('uses the plural from two spots left', () => {
    assert.equal(describeRemaining(2), 'Charger plus d’emplacements (2 restants)');
  });

  test('uses the singular for one spot left', () => {
    assert.equal(describeRemaining(1), 'Charger plus d’emplacements (1 restant)');
  });

  test('gives the number of spots left to load', () => {
    assert.equal(describeRemaining(30), 'Charger plus d’emplacements (30 restants)');
  });
});
