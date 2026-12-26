/**
 * Decides which search a page opens with. No DOM, no network.
 * The address holds the point, so that it can be shared. The history entry, which only a reload
 * brings back, tells whether the user chose that point.
 */

import { PARIS_CENTER } from './geo.js';

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

/**
 * What to keep in the history entry of the page about the current search.
 */
export function describeOrigin({ lat, lon, label, isGps }) {
  // A shared link may point to the same place: only the label tells them apart.
  const isParisCenter =
    lat === PARIS_CENTER.lat && lon === PARIS_CENTER.lon && label === PARIS_CENTER.label;
  return { label, isChosen: !isGps && !isParisCenter };
}

/**
 * Returns the point to search ({ lat, lon, label }), or null for the default one.
 */
export function pointToOpen(searchParams, savedOrigin) {
  if (savedOrigin?.isChosen === false) return null;
  const lat = Number(searchParams.get('lat'));
  const lon = Number(searchParams.get('lon'));
  // A missing parameter reads as 0, which is never in Paris. NaN fails both comparisons.
  const isOnGlobe = Math.abs(lat) <= MAX_LATITUDE && Math.abs(lon) <= MAX_LONGITUDE;
  if (!isOnGlobe || lat === 0 || lon === 0) return null;
  return { lat, lon, label: savedOrigin?.label ?? 'Position partagée' };
}
