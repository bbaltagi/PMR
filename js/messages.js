/**
 * Messages that depend on a situation. No DOM, no network.
 */

import { agree, formatDistance } from './format.js';

/**
 * Explains a GeolocationPositionError to the user.
 */
export function describeGpsFailure(error) {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Accès à la géolocalisation refusé. Autorisez la localisation dans votre navigateur ou recherchez une adresse à Paris.';
  }
  if (error.code === error.TIMEOUT) {
    return 'Délai dépassé lors de la localisation GPS. Réessayez ou saisissez une adresse.';
  }
  return 'Impossible d’obtenir votre position GPS.';
}

export const NO_ADDRESS_MESSAGE = 'Aucune adresse trouvée à Paris';

export function describeClosestSpot(spot) {
  return `La place PMR parisienne la plus proche se situe à ${formatDistance(spot.distanceMeters)} (${spot.addressLine}).`;
}

export function describeRemaining(count) {
  return `Charger plus d’emplacements (${count} ${agree(count, 'restant', 'restants')})`;
}
