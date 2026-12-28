/**
 * Decides what the page says about a search. No DOM, no network.
 */

import {
  agree,
  formatCount,
  formatDistance,
  formatPlaces,
  formatRadius,
} from './format.js';

export const RADIUS_OPTIONS = [250, 500, 1000, 2000]; // same values as the .radius-btn buttons

const SPOT_WORDS = ['emplacement', 'emplacements']; // singular, plural

/** The list button while a search is loading: the previous count would pass for the new one. */
export const LOADING_LIST_BUTTON = {
  listCount: '…',
  listLabel: 'Liste (recherche en cours)', // the ellipsis alone is read badly, or not at all
};

/** The shortcut to the closest spot, above the map of a phone. */
export function describeClosestShortcut({ addressLine, distanceMeters }) {
  return `La plus proche : ${addressLine} · ${formatDistance(distanceMeters)}`;
}

/** The radius and filter in use, shown on the button that unfolds them on a phone. */
export function describeControls({ radiusMeters, filterLabel }) {
  return `${formatRadius(radiusMeters)} · ${filterLabel}`;
}

/**
 * How many records of the search are still to be asked for.
 */
export function countRemaining({ totalCount, receivedCount }) {
  return Math.max(0, totalCount - receivedCount);
}

/**
 * Picks the spot to focus after a new page: the first one it adds to the list, else the last one
 * when there is no further page. Returns null to stay on the « load more » button, or when the
 * list is empty.
 */
export function pickSpotToFocus(shownIds, visible, hasMore) {
  const added = visible.find((spot) => !shownIds.has(spot.id));
  if (added) return added.id;
  return hasMore ? null : (visible.at(-1)?.id ?? null);
}

/**
 * Describes the results on screen: `visible` holds the loaded spots that pass the filter.
 */
export function describeResults(search) {
  const { visible, searchFailed, origin } = search;
  if (searchFailed) {
    return {
      summary: { text: 'Recherche impossible' },
      listCount: '–',
      listLabel: 'Liste (recherche impossible)', // the dash alone is read badly, or not at all
      announcement: `La recherche de places PMR autour de ${origin.label} a échoué`,
      emptyState: describeFailure(),
    };
  }
  return {
    summary: summarize(search),
    listCount: String(visible.length),
    listLabel: null, // the visible text names the button
    announcement: `${formatCount(visible.length, ...SPOT_WORDS)} PMR ${agree(visible.length, 'trouvé', 'trouvés')} autour de ${origin.label}`,
    emptyState: visible.length ? null : describeNoResult(search),
  };
}

/**
 * Splits the summary into the number of spots, shown in bold, and the text after it.
 */
function summarize({ visible, totalCount, receivedCount, filter, radiusMeters }) {
  const spotCount = visible.length;
  const places = formatPlaces(visible.reduce((sum, spot) => sum + spot.places, 0));
  const radius = formatRadius(radiusMeters);

  if (filter === 'all' && countRemaining({ totalCount, receivedCount }) > 0) {
    const total = formatCount(totalCount, ...SPOT_WORDS);
    return { count: spotCount, text: ` sur ${total} (${places} · ${radius})` };
  }
  return {
    count: spotCount,
    text: ` ${agree(spotCount, ...SPOT_WORDS)} · ${places} (${radius})`,
  };
}

/**
 * Nothing is known about the area after a failure: do not claim that it has no spot.
 */
function describeFailure() {
  return {
    title: 'Recherche impossible',
    message: 'Les places PMR autour de ce point n’ont pas pu être chargées.',
  };
}

/**
 * The filter only saw the loaded spots: it says nothing about those still to be loaded.
 */
function describeFilteredOut(loadedCount, remaining) {
  if (!remaining) {
    return `${formatCount(loadedCount, ...SPOT_WORDS)} PMR ${agree(loadedCount, 'existe', 'existent')} dans ce rayon, mais aucun ne correspond au filtre actif.`;
  }
  const none =
    loadedCount === 1
      ? 'Le seul emplacement PMR chargé ne correspond pas'
      : `Aucun des ${formatCount(loadedCount, ...SPOT_WORDS)} PMR chargés ne correspond`;
  return `${none} au filtre actif. D’autres restent à charger.`;
}

/**
 * Explains an empty list and suggests the next step: `action` names it, for the caller to run.
 */
function describeNoResult(search) {
  const { loadedCount, filter, radiusMeters } = search;
  if (loadedCount > 0 && filter !== 'all') {
    return {
      title: 'Aucune place avec ce filtre',
      message: describeFilteredOut(loadedCount, countRemaining(search)),
      actionLabel: 'Afficher toutes les places',
      action: { type: 'clear-filter' },
    };
  }

  const nextRadius = RADIUS_OPTIONS.find((radius) => radius > radiusMeters);
  if (nextRadius) {
    return {
      title: 'Aucune place PMR dans ce rayon',
      message: `Aucun emplacement GIG/GIC n’a été trouvé à moins de ${formatRadius(radiusMeters)} de ce point.`,
      actionLabel: `Élargir à ${formatRadius(nextRadius)}`,
      action: { type: 'widen', radiusMeters: nextRadius },
    };
  }

  return {
    title: 'Aucune place PMR trouvée',
    message: 'Ce point semble éloigné des voies couvertes par Open Data Paris (Paris intra-muros).',
    actionLabel: 'Revenir à Paris Centre',
    action: { type: 'paris-center' },
  };
}
