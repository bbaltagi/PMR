/**
 * Turns raw Open Data Paris records into the spot objects used by the app. No DOM, no network.
 */

import { capitalize, formatCoordinate } from './format.js';
import { haversineMeters } from './geo.js';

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
  QU: 'Quai',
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

// What may follow a street number: "bis", "b", "17-19", "10 bis". Anything else is a note.
const NUMBER_COMPLEMENT = /^(?:bis|ter|quater|bi|[a-z]|\d+(?:[-/]\d+)*(?: ?(?:bis|ter))?)$/i;

const LAYOUT_LABELS = {
  Lincoln: 'Encoche sur trottoir (Lincoln)',
  'Demi lincoln': 'Demi-encoche sur trottoir (Lincoln)',
  'Faux lincoln': 'Fausse encoche (faux Lincoln)',
};

/**
 * Removes the space left after an apostrophe, as in "Rue d' Anjou".
 */
function joinApostrophes(text) {
  return text.replace(/(['’])\s+/g, '$1');
}

/**
 * Title-cases one word, including compound ones such as "champs-elysées" or "d'anjou".
 */
function formatWord(word, isFirstWord) {
  return word
    .split(/(['’-])/)
    .map((part, index) => {
      const startsName = isFirstWord && index === 0;
      return LOWERCASE_PARTICLES.has(part) && !startsName ? part : capitalize(part);
    })
    .join('');
}

/**
 * Title-cases a French street name. `startsAddress` is true when no street type precedes it.
 */
function formatStreetName(raw, startsAddress) {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word, index) => {
      const isFirstWord = startsAddress && index === 0;
      const streetType = isFirstWord && STREET_TYPE_EXPANSIONS[word.toUpperCase()];
      return streetType || formatWord(word, isFirstWord);
    })
    .join(' ');
}

function formatStreetType(typevoie) {
  if (!typevoie) return '';
  const parts = typevoie.trim().split(/\s+/);
  const formatted = parts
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
      return capitalize(lower);
    })
    .join(' ')
    .replace(/\s+(['’])/g, '$1');
  return joinApostrophes(formatted);
}

/**
 * Returns the arrondissement number (1 to 20), or null when it is missing or out of range.
 */
function parseArrondissement(arrond) {
  const num = Number(arrond);
  return Number.isInteger(num) && num >= 1 && num <= 20 ? num : null;
}

function formatPostalCode(num) {
  return num ? `750${String(num).padStart(2, '0')}` : '75000';
}

function formatArrondissement(num) {
  if (!num) return 'Paris';
  return `${formatPostalCode(num)} Paris (${num === 1 ? '1er' : `${num}e`})`;
}

/**
 * The City writes a complement of the street number, or a note about the spot, in the same field,
 * the note sometimes behind asterisks.
 */
function readNumberComplement(compnumvoie) {
  const text = String(compnumvoie ?? '').replace(/^[\s*]+/, '').trim();
  if (NUMBER_COMPLEMENT.test(text)) return { complement: text.toLowerCase(), note: null };
  return { complement: null, note: text ? text.charAt(0).toUpperCase() + text.slice(1) : null };
}

/**
 * Builds the street line of an address, e.g. "12 b Rue d'Anjou" or "Face au 3 Rue de Rivoli".
 */
function formatAddressLine({ typevoie, nomvoie, numvoie, locnum }, complement) {
  const streetType = formatStreetType(typevoie);
  const streetName = formatStreetName(nomvoie, !streetType);
  // The apostrophe may end the type ("RUE D'") and the name follow it ("ANJOU").
  const street = joinApostrophes([streetType, streetName].filter(Boolean).join(' '));
  if (!numvoie) return street || 'Voie publique';

  const number = complement ? `${numvoie} ${complement}` : numvoie;
  const isFacing = locnum?.toLowerCase().includes('vis'); // "vis-à-vis"
  return `${isFacing ? 'Face au ' : ''}${number} ${street}`.trim();
}

/**
 * Spells out the codes of the City for faulty signage: SH is the road marking, SV the sign.
 */
function describeSignage(confsign) {
  if (!confsign) return 'Non renseignée';
  if (!/non-conforme/i.test(confsign)) return confsign;
  const hasMarking = /\bSH\b/.test(confsign);
  const hasSign = /\bSV\b/.test(confsign);
  if (hasMarking && hasSign) return 'Marquage au sol et panneau non conformes';
  if (hasMarking) return 'Marquage au sol non conforme';
  return hasSign ? 'Panneau non conforme' : confsign;
}

/**
 * Reads a measure or a count, which is positive. `Number` reads null and '' as 0: no value.
 */
function toPositiveNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function countPlaces({ plarel, placal }) {
  const places = toPositiveNumberOrNull(plarel) ?? toPositiveNumberOrNull(placal) ?? 1;
  return Math.max(1, Math.round(places));
}

function isWideSpot(regpar) {
  // Without its accents: "Élargi" is written with or without them.
  const plain = String(regpar ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '');
  return plain.toLowerCase().includes('elarg');
}

/**
 * Normalizes a raw record, or returns null when it is not a record with usable coordinates.
 * `index` makes the id unique when the record has none.
 */
export function normalizeSpot(record, origin, index) {
  const { lat, lon } = record?.geo_point_2d ?? {};
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;

  const arrondissement = parseArrondissement(record.arrond);
  const { complement, note } = readNumberComplement(record.compnumvoie);
  const addressLine = formatAddressLine(record, complement);

  return {
    // A string, as the page reads it back from the card of the spot.
    id: String(record.id_old || `pmr-${formatCoordinate(lat)}-${formatCoordinate(lon)}-${index}`),
    lat,
    lon,
    distanceMeters: haversineMeters(origin, { lat, lon }),
    addressLine,
    addressNote: note,
    arrondissementLabel: formatArrondissement(arrondissement),
    arrondissement: record.arrond,
    fullAddress: `${addressLine}, ${formatPostalCode(arrondissement)} Paris`,
    places: countPlaces(record),
    regpar: record.regpar || 'GIG/GIC Standard',
    isWide: isWideSpot(record.regpar),
    typsta: record.typsta || 'Non précisé',
    locsta: LAYOUT_LABELS[record.locsta] ?? (record.locsta || 'Voie publique'),
    // Open Data Paris names spot length and width in meters `lon` and `lar` (not longitude).
    lengthM: toPositiveNumberOrNull(record.lon),
    widthM: toPositiveNumberOrNull(record.lar),
    confsign: describeSignage(record.confsign),
    isCompliant: record.confsign === 'Conforme',
    signhor: record.signhor || null,
    signvert: record.signvert || null,
    datereleve: record.datereleve || null,
    geoShape: record.geo_shape || null,
  };
}

/**
 * Normalizes a page of records, leaving out the unusable ones and the repeated ids.
 * `offset` is the position of the page among the records of the search.
 */
export function parseSpots(records, origin, offset) {
  const spots = new Map();
  records.forEach((record, index) => {
    const spot = normalizeSpot(record, origin, offset + index);
    if (spot && !spots.has(spot.id)) spots.set(spot.id, spot);
  });
  return [...spots.values()];
}
