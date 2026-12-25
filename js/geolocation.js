/**
 * GPS position of the user, with failures explained in plain language.
 */

const POSITION_OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 };

function explainFailure(error) {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Accès à la géolocalisation refusé. Autorisez la localisation dans votre navigateur ou recherchez une adresse à Paris.';
  }
  if (error.code === error.TIMEOUT) {
    return 'Délai dépassé lors de la localisation GPS. Réessayez ou saisissez une adresse.';
  }
  return 'Impossible d’obtenir votre position GPS.';
}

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
      (error) => reject(new Error(explainFailure(error))),
      POSITION_OPTIONS
    );
  });
}
