/**
 * API client for Open Data Paris (stationnement-sur-voie-publique-emprises)
 * and IGN Géoplateforme geocoding autocomplete (Paris).
 */

const PARIS_API_BASE =
  'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/stationnement-sur-voie-publique-emprises/records';

const GEOCODE_COMPLETION_URL = 'https://data.geopf.fr/geocodage/completion/';

// Maximum wait for a complete response (headers and body) to a nearby search.
const NEARBY_TIMEOUT_MS = 12000;

export const PARIS_CENTER = { lat: 48.8566, lon: 2.3522, label: 'Hôtel de Ville, Paris' };

// Rough bounding check around Paris (including Bois de Boulogne & Vincennes)
const PARIS_BOUNDS = {
  minLat: 48.805,
  maxLat: 48.912,
  minLon: 2.215,
  maxLon: 2.478,
};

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

const STREET_TYPE_EXPANSIONS = {
  AV: 'Avenue',
  BD: 'Boulevard',
  PL: 'Place',
  SQ: 'Square',
  IMP: 'Impasse',
  ALL: 'Allée',
  CRS: 'Cours',
  PASS: 'Passage',
  VLA: 'Villa',
  RTE: 'Route',
  CHE: 'Chemin',
  QUAI: 'Quai',
  RUE: 'Rue',
  CITE: 'Cité',
  COUR: 'Cour',
  PORT: 'Port',
  PONT: 'Pont',
  CAR: 'Carrefour',
  ESP: 'Esplanade',
  PARV: 'Parvis',
  PROM: 'Promenade',
  SENT: 'Sentier',
  GAL: 'Galerie',
  VOIE: 'Voie',
  RPT: 'Rond-Point',
};

const LOWERCASE_PARTICLES = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'et',
  'en',
  'sur',
  'sous',
  'aux',
  'au',
  'à',
  'd',
  'l',
]);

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
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Formats a distance in meters into a crisp French string (e.g. "140 m", "1,2 km").
 */
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/**
 * Estimates gentle walking time (~4 km/h ≈ 65 m/min) for accessibility context.
 */
export function formatWalkTime(meters) {
  if (!Number.isFinite(meters)) return '';
  const mins = Math.max(1, Math.round(meters / 65));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `~${h} h ${m > 0 ? `${m} min` : ''}`.trim();
  }
  return `~${mins} min à pied`;
}

/**
 * Title-cases a French street name while handling apostrophes, hyphens, and particles.
 */
function formatFrenchWords(raw, isFirstSegment = false) {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word, idx) => {
      const firstWord = isFirstSegment && idx === 0;
      const upperWord = word.toUpperCase();
      if (firstWord && STREET_TYPE_EXPANSIONS[upperWord]) {
        return STREET_TYPE_EXPANSIONS[upperWord];
      }
      // Handle apostrophes like d'anjou, l'opéra
      return word
        .split(/(['’-])/)
        .map((part, pIdx) => {
          if (part === "'" || part === '’' || part === '-') return part;
          if (!part) return '';
          if (!firstWord && pIdx === 0 && LOWERCASE_PARTICLES.has(part)) {
            return part;
          }
          if (pIdx > 0 && LOWERCASE_PARTICLES.has(part)) {
            return part;
          }
          return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join('');
    })
    .join(' ');
}

function formatStreetType(typevoie) {
  if (!typevoie) return '';
  const parts = typevoie.trim().split(/\s+/);
  return parts
    .map((part, idx) => {
      const upper = part.toUpperCase();
      if (idx === 0 && STREET_TYPE_EXPANSIONS[upper]) {
        return STREET_TYPE_EXPANSIONS[upper];
      }
      const lower = part.toLowerCase();
      if (idx > 0 && LOWERCASE_PARTICLES.has(lower)) {
        return lower;
      }
      // Handle e.g. "DE L'" or "D'"
      if (/^[a-z]['’]$/i.test(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ')
    .replace(/\s+(['’])/g, '$1')
    .replace(/(['’])\s+/g, '$1');
}

function formatArrondissement(arrond) {
  const num = Number(arrond);
  if (!Number.isInteger(num) || num < 1 || num > 20) return 'Paris';
  const postal = `750${String(num).padStart(2, '0')}`;
  const suffix = num === 1 ? '1er' : `${num}e`;
  return `${postal} Paris (${suffix})`;
}

/**
 * Normalizes a raw Open Data Paris record into an ergonomic PMR spot object.
 */
export function normalizeSpot(record, originLat, originLon, index) {
  const lat = record.geo_point_2d?.lat;
  const lon = record.geo_point_2d?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;

  const streetType = formatStreetType(record.typevoie);
  const streetName = formatFrenchWords(record.nomvoie, !streetType);
  const numStr = record.numvoie ? String(record.numvoie) : '';
  const compStr = record.compnumvoie ? ` ${record.compnumvoie.toLowerCase()}` : '';

  let streetFull = [streetType, streetName].filter(Boolean).join(' ');
  // Clean up spacing after apostrophe between typevoie ("RUE D'") and nomvoie ("ANJOU")
  streetFull = streetFull.replace(/(['’])\s+/g, '$1');

  const isVisAVis = record.locnum && record.locnum.toLowerCase().includes('vis');
  let addressLine = streetFull || 'Voie publique';
  if (numStr) {
    addressLine = isVisAVis
      ? `Face au ${numStr}${compStr} ${streetFull}`.trim()
      : `${numStr}${compStr} ${streetFull}`.trim();
  }

  const postalCode =
    Number.isInteger(Number(record.arrond)) && record.arrond >= 1 && record.arrond <= 20
      ? `750${String(record.arrond).padStart(2, '0')}`
      : '75000';

  const fullAddress = `${addressLine}, ${postalCode} Paris`;
  const places = Math.max(1, Number(record.plarel) || Number(record.placal) || 1);
  const isWide = Boolean(record.regpar && record.regpar.toLowerCase().includes('elarg'));
  const isCompliant = record.confsign === 'Conforme';
  const distanceMeters = haversineMeters(originLat, originLon, lat, lon);

  const lengthM = Number.isFinite(Number(record.lon)) ? Number(record.lon) : null;
  const widthM = Number.isFinite(Number(record.lar)) ? Number(record.lar) : null;

  const id =
    record.id_old ||
    `pmr-${lat.toFixed(6)}-${lon.toFixed(6)}-${index}`;

  return {
    id,
    lat,
    lon,
    distanceMeters,
    addressLine,
    arrondissementLabel: formatArrondissement(record.arrond),
    arrondissement: record.arrond,
    fullAddress,
    places,
    regpar: record.regpar || 'GIG/GIC Standard',
    isWide,
    typsta: record.typsta || 'Non précisé',
    locsta: record.locsta || 'Voie publique',
    locnum: record.locnum || null,
    lengthM,
    widthM,
    confsign: record.confsign || 'Non renseignée',
    isCompliant,
    signhor: record.signhor || null,
    signvert: record.signvert || null,
    datereleve: record.datereleve || null,
    geoShape: record.geo_shape || null,
  };
}

/**
 * Fetches nearby PMR (GIG/GIC) parking spots from Open Data Paris API v2.1.
 * Rejects with an AbortError when the caller aborts `signal`, and with a TimeoutError
 * when the full response has not arrived in time: callers ignore the former only.
 */
export async function fetchNearbyPmrSpots({
  lat,
  lon,
  radiusMeters = 500,
  limit = 100,
  offset = 0,
  signal,
}) {
  const safeLat = Number(lat).toFixed(6);
  const safeLon = Number(lon).toFixed(6);
  const safeRadius = Math.max(100, Math.min(5000, Math.round(radiusMeters)));

  const params = new URLSearchParams({
    select: SELECT_FIELDS,
    where: `regpri="GIG/GIC" AND within_distance(geo_point_2d, geom'POINT(${safeLon} ${safeLat})', ${safeRadius}m)`,
    order_by: `distance(geo_point_2d, geom'POINT(${safeLon} ${safeLat})')`,
    limit: String(limit),
    offset: String(offset),
  });

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, NEARBY_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  // An already aborted signal never fires "abort" again.
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  let data;
  try {
    const response = await fetch(`${PARIS_API_BASE}?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Erreur API Open Data Paris (${response.status})`);
    }
    // Read the body here so that the timeout and the caller's abort still apply to it.
    data = await response.json();
  } catch (err) {
    if (timedOut && err.name === 'AbortError' && !signal?.aborted) {
      throw new DOMException('Open Data Paris ne répond pas', 'TimeoutError');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }

  const spots = (data.results || [])
    .map((record, idx) => normalizeSpot(record, lat, lon, offset + idx))
    .filter(Boolean);

  return {
    totalCount: Number(data.total_count) || spots.length,
    spots,
  };
}

/**
 * Fetches the single closest PMR spot in Paris (no radius restriction),
 * helpful when the user searches in a sparse edge area.
 */
export async function fetchClosestPmrSpot(lat, lon, signal) {
  const safeLat = Number(lat).toFixed(6);
  const safeLon = Number(lon).toFixed(6);

  const params = new URLSearchParams({
    select: SELECT_FIELDS,
    where: 'regpri="GIG/GIC"',
    order_by: `distance(geo_point_2d, geom'POINT(${safeLon} ${safeLat})')`,
    limit: '1',
  });

  const response = await fetch(`${PARIS_API_BASE}?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) return null;
  const data = await response.json();
  const first = data.results?.[0];
  return first ? normalizeSpot(first, lat, lon, 0) : null;
}

/**
 * Autocompletes Paris addresses and points of interest (hospitals, stations, museums...)
 * via the French government IGN Géoplateforme completion API.
 */
export async function searchParisPlaces(query, signal) {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const params = new URLSearchParams({
    text: trimmed,
    terr: '75',
    maximumResponses: '6',
  });

  const response = await fetch(`${GEOCODE_COMPLETION_URL}?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Erreur géocodage (${response.status})`);
  }

  const data = await response.json();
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
  const map = {
    housenumber: 'Adresse',
    street: 'Voie',
    locality: 'Quartier',
    municipality: 'Commune',
  };
  if (map[kind]) return map[kind];
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}
