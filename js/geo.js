/**
 * Pure geography: the area covered by the app and distances. No DOM, no network.
 */

export const PARIS_CENTER = { lat: 48.8566, lon: 2.3522, label: 'Hôtel de Ville, Paris' };

// Rough bounding check around Paris (including Bois de Boulogne & Vincennes)
const PARIS_BOUNDS = {
  minLat: 48.805,
  maxLat: 48.912,
  minLon: 2.215,
  maxLon: 2.478,
};

/**
 * Checks whether coordinates are roughly within Paris intra-muros + woods.
 */
export function isWithinParis(lat, lon) {
  return (
    lat >= PARIS_BOUNDS.minLat &&
    lat <= PARIS_BOUNDS.maxLat &&
    lon >= PARIS_BOUNDS.minLon &&
    lon <= PARIS_BOUNDS.maxLon
  );
}

/**
 * Haversine distance in meters between two WGS84 points ({ lat, lon }).
 */
export function haversineMeters(from, to) {
  const earthRadiusMeters = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLon = toRad(to.lon - from.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLon / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// The closest zoom used to fit a radius, depending on its size.
const FIT_MAX_ZOOM = { upTo250m: 17, upTo500m: 16, wider: 15 };

/**
 * Keeps the whole radius visible without zooming in too close on a small one.
 */
export function maxZoomForRadius(radiusMeters) {
  if (radiusMeters <= 250) return FIT_MAX_ZOOM.upTo250m;
  return radiusMeters <= 500 ? FIT_MAX_ZOOM.upTo500m : FIT_MAX_ZOOM.wider;
}
