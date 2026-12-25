/**
 * GPS position of the user, with failures explained in plain language.
 */

import { describeGpsFailure } from './messages.js';

const POSITION_OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 };

/**
 * Resolves with { lat, lon }, or rejects with an Error whose message can be shown to the user.
 */
export function getGpsPosition() {
  if (!('geolocation' in navigator)) {
    return Promise.reject(
      new Error(
        'Votre navigateur ne prend pas en charge la géolocalisation. Saisissez une adresse parisienne ci-dessus.'
      )
    );
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (error) => reject(new Error(describeGpsFailure(error))),
      POSITION_OPTIONS
    );
  });
}
