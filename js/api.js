/**
 * Network access: Open Data Paris (stationnement-sur-voie-publique-emprises)
 * and the IGN Géoplateforme address autocomplete.
 */

import { capitalize, formatCoordinate } from './format.js';
import { normalizeSpot } from './spots.js';

const PARIS_API_BASE =
  'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/stationnement-sur-voie-publique-emprises/records';

const GEOCODE_COMPLETION_URL = 'https://data.geopf.fr/geocodage/completion/';

// Maximum wait for a complete response (headers and body) from Open Data Paris.
const SPOTS_TIMEOUT_MS = 12000;
// Shorter for the address service: the user is waiting with the keyboard open.
const GEOCODE_TIMEOUT_MS = 6000;

// Shortest text worth sending to the address autocomplete.
export const MIN_QUERY_LENGTH = 3;

const MIN_RADIUS_METERS = 100;
const MAX_RADIUS_METERS = 5000;
const MAX_SUGGESTIONS = 6;

const SELECT_FIELDS = [
  'id_old',
  'regpar',
  'typsta',
  'arrond',
  'plarel',
  'placal',
  'locsta',
  'numvoie',
  'compnumvoie',
  'typevoie',
  'nomvoie',
  'locnum',
  'lon',
  'lar',
  'confsign',
  'signhor',
  'signvert',
  'geo_point_2d',
  'geo_shape',
  'datereleve',
].join(',');

const PLACE_KINDS = {
  housenumber: 'Adresse',
  street: 'Voie',
  locality: 'Quartier',
  municipality: 'Commune',
};

/**
 * Returns a signal aborted by the caller's `signal` or after `timeoutMs`, and tells which one it was.
 * `release` must be called once the request is over.
 */
function linkAbort(signal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId =
    timeoutMs &&
    setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  const onParentAbort = () => controller.abort();
  // An already aborted signal never fires "abort" again.
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  return {
    signal: controller.signal,
    hasTimedOut: () => timedOut && !signal?.aborted,
    release() {
      clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onParentAbort);
    },
  };
}

/**
 * Sends a GET request and returns the parsed JSON body. Every request of the app goes through here.
 * Rejects with:
 * - an AbortError when the caller aborts `signal`;
 * - a TimeoutError when `timeoutMs` is given and the full response has not arrived in time;
 * - an Error carrying the HTTP `status` when the service answers with a failure.
 */
async function fetchJson(baseUrl, params, { service, signal, timeoutMs }) {
  const request = linkAbort(signal, timeoutMs);
  try {
    const response = await fetch(`${baseUrl}?${new URLSearchParams(params)}`, {
      signal: request.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw Object.assign(new Error(`Erreur ${service} (${response.status})`), {
        status: response.status,
      });
    }
    // Read the body here so that the timeout and the caller's abort still apply to it.
    return await response.json();
  } catch (err) {
    if (err.name === 'AbortError' && request.hasTimedOut()) {
      throw new DOMException(`${service} ne répond pas`, 'TimeoutError');
    }
    throw err;
  } finally {
    request.release();
  }
}

/**
 * Queries GIG/GIC records from Open Data Paris, nearest to the given point first.
 */
function fetchPmrRecords({ lat, lon, radiusMeters, limit, offset }, signal) {
  const point = `geom'POINT(${formatCoordinate(lon)} ${formatCoordinate(lat)})'`;
  const conditions = ['regpri="GIG/GIC"'];
  if (radiusMeters !== undefined) {
    conditions.push(`within_distance(geo_point_2d, ${point}, ${radiusMeters}m)`);
  }

  const params = {
    select: SELECT_FIELDS,
    where: conditions.join(' AND '),
    order_by: `distance(geo_point_2d, ${point})`,
    limit: String(limit),
  };
  if (offset !== undefined) params.offset = String(offset);

  return fetchJson(PARIS_API_BASE, params, {
    service: 'API Open Data Paris',
    signal,
    timeoutMs: SPOTS_TIMEOUT_MS,
  });
}

/**
 * Fetches nearby PMR (GIG/GIC) parking spots from Open Data Paris API v2.1.
 * Callers ignore an AbortError (search replaced) but report a TimeoutError: see fetchJson.
 */
export async function fetchNearbyPmrSpots({
  lat,
  lon,
  radiusMeters = 500,
  limit = 100,
  offset = 0,
  signal,
}) {
  const safeRadius = Math.max(MIN_RADIUS_METERS, Math.min(MAX_RADIUS_METERS, Math.round(radiusMeters)));
  const data = await fetchPmrRecords(
    { lat, lon, radiusMeters: safeRadius, limit, offset },
    signal
  );

  const records = data.results || [];
  const spots = records
    .map((record, idx) => normalizeSpot(record, { lat, lon }, offset + idx))
    .filter(Boolean);

  return {
    totalCount: Number(data.total_count) || spots.length,
    // Pages are counted in records of the service, including those that give no spot.
    receivedCount: records.length,
    spots,
  };
}

/**
 * Fetches the single closest PMR spot in Paris (no radius restriction),
 * helpful when the user searches in a sparse edge area.
 * Returns null when there is none or when the service answers with a failure.
 */
export async function fetchClosestPmrSpot(lat, lon, signal) {
  try {
    const data = await fetchPmrRecords({ lat, lon, limit: 1 }, signal);
    const first = data.results?.[0];
    return first ? normalizeSpot(first, { lat, lon }, 0) : null;
  } catch (err) {
    if (err.status !== undefined) return null;
    throw err;
  }
}

/**
 * Autocompletes Paris addresses and points of interest (hospitals, stations, museums...)
 * via the French government IGN Géoplateforme completion API.
 */
export async function searchParisPlaces(query, signal) {
  const trimmed = query.trim();
  if (trimmed.length < MIN_QUERY_LENGTH) return [];

  const data = await fetchJson(
    GEOCODE_COMPLETION_URL,
    { text: trimmed, terr: '75', maximumResponses: String(MAX_SUGGESTIONS) },
    { service: 'géocodage', signal, timeoutMs: GEOCODE_TIMEOUT_MS }
  );
  const results = Array.isArray(data.results) ? data.results : [];

  return results
    .filter((item) => typeof item.x === 'number' && typeof item.y === 'number')
    .map((item) => ({
      label: item.fulltext || item.street || trimmed,
      kind: formatPlaceKind(item.kind),
      lat: item.y,
      lon: item.x,
    }));
}

function formatPlaceKind(kind) {
  if (!kind) return 'Lieu à Paris';
  return PLACE_KINDS[kind] ?? capitalize(kind);
}
