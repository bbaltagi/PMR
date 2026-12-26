/**
 * Pure text formatting shared by every module: no DOM, no network, no state.
 */

const WALKING_METERS_PER_MINUTE = 65; // gentle pace, about 4 km/h

/**
 * Escapes a value for insertion into an HTML template.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats a number with one decimal and a French decimal comma (e.g. "3,3").
 */
function formatDecimal(value) {
  return value.toFixed(1).replace('.', ',');
}

/**
 * Formats a distance in meters into a crisp French string (e.g. "140 m", "1,2 km").
 */
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '—';
  // Round before picking the unit, or 999.6 would read "1000 m".
  const rounded = Math.round(meters);
  if (rounded < 1000) {
    return `${rounded} m`;
  }
  return `${formatDecimal(meters / 1000)} km`;
}

/**
 * Estimates gentle walking time for accessibility context.
 */
export function formatWalkTime(meters) {
  if (!Number.isFinite(meters)) return '';
  const mins = Math.max(1, Math.round(meters / WALKING_METERS_PER_MINUTE));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `~${h} h ${m > 0 ? `${m} min` : ''}`.trim();
  }
  return `~${mins} min à pied`;
}

/**
 * Formats a search radius, always a round number (e.g. "500 m", "1 km").
 */
export function formatRadius(meters) {
  return meters >= 1000 ? `${meters / 1000} km` : `${meters} m`;
}

/**
 * Picks the form that agrees with a count. In French, 0 and 1 take the singular.
 */
export function agree(count, singular, plural) {
  return count > 1 ? plural : singular;
}

/**
 * Writes a count followed by the word that agrees with it (e.g. "1 emplacement").
 */
export function formatCount(count, singular, plural) {
  return `${count} ${agree(count, singular, plural)}`;
}

/**
 * Formats a number of parking places (e.g. "1 place", "3 places").
 */
export function formatPlaces(count) {
  return formatCount(count, 'place', 'places');
}

/**
 * Formats the size of a spot (e.g. "5,0 m × 3,3 m"), or null when it is not fully known.
 */
export function formatDimensions({ lengthM, widthM }) {
  return lengthM && widthM ? `${formatDecimal(lengthM)} m × ${formatDecimal(widthM)} m` : null;
}

/**
 * Formats an ISO date (e.g. "2024-03-31") the French way (e.g. "31/03/2024").
 */
export function formatDateFr(isoDate) {
  if (!isoDate) return 'Non renseignée';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Formats a latitude or longitude for a URL or a query: 6 decimals, about 10 cm.
 */
export function formatCoordinate(degrees) {
  return Number(degrees).toFixed(6);
}

/**
 * Uppercases the first letter and keeps the rest as is.
 */
export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
