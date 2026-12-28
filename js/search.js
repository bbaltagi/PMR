/**
 * The current search: owns its state, queries the spots, and keeps the list and the map in step.
 */

import { fetchClosestPmrSpot, fetchNearbyPmrSpots } from './api.js';
import { filterSpots } from './filters.js';
import { formatCoordinate } from './format.js';
import { PARIS_CENTER } from './geo.js';
import { createMapController } from './map.js';
import { describeClosestSpot } from './messages.js';
import {
  copyAddress,
  focusMap,
  foldControls,
  hideBanner,
  notify,
  offerAreaSearch,
  scrollToSpot,
  showBanner,
  showControlsSummary,
  showDescription,
  showLoading,
  showLoadingMore,
  showNextPage,
  showSelection,
  showSpots,
} from './results-view.js';
import {
  RADIUS_OPTIONS,
  countRemaining,
  describeResults,
  pickSpotToFocus,
} from './results.js';
import { describeOrigin } from './startup.js';
import { setPressedButtons } from './ui.js';

const PAGE_SIZE = 100;

const state = {
  origin: { ...PARIS_CENTER, isGps: false },
  radiusMeters: 500,
  filter: 'all', // 'all' | 'wide' | 'multi' | 'compliant'
  allSpots: [],
  totalCount: 0, // records that match on the service
  receivedCount: 0, // records received so far: more than the spots if some were dropped
  selectedSpotId: null,
  isLoading: false, // waiting for the first page: there is nothing to show yet
  searchFailed: false, // the last search ended in an error: its result is unknown
  loadingMore: false,
};

let currentSearch = null; // AbortController of the last search
let searchStartListener = () => {};

export const mapController = createMapController('map', {
  controls: {
    topControls: document.querySelector('.map-floating-top'),
    bottomControls: [
      document.querySelector('.mobile-view-toggle'),
      document.querySelector('.map-hint'),
    ],
  },
  onSelectSpot: (spotId) => {
    const hasGrown = spotId && foldControls(); // its itineraries need the height of the map
    selectSpot(spotId, { panToSpot: false, openPopup: false });
    if (hasGrown) mapController.fitNewLayout();
    if (spotId) scrollToSpot(spotId);
  },
  onMapMovedAway: offerAreaSearch,
  onFocusLost: focusMap,
  onCopyAddress: copyAddress,
  onMapClickSearch: ({ lat, lon }) => {
    searchAround({ lat, lon, label: 'Point sélectionné sur la carte', fitToRadius: false });
  },
});

/**
 * A search starts with the page: there is one to keep, even without a spot, unless it failed.
 */
export function hasSearch() {
  return !state.searchFailed;
}

/**
 * Calls `listener` each time a search starts, wherever it was asked from.
 */
export function onSearchStart(listener) {
  searchStartListener = listener;
}

/* ==========================================================================
   Rendering
   ========================================================================== */
function getFilteredSpots() {
  return filterSpots(state.allSpots, state.filter);
}

function renderResults() {
  const visible = getFilteredSpots();
  // The selected spot may have been filtered out.
  if (!visible.some((spot) => spot.id === state.selectedSpotId)) state.selectedSpotId = null;

  const description = describeResults({ ...state, visible, loadedCount: state.allSpots.length });
  // An empty list shows why instead: rendering the spots first would be for nothing.
  if (!description.emptyState) {
    showSpots(visible, { selectedSpotId: state.selectedSpotId, onSelectSpot: toggleSpot });
  }
  showDescription(description, {
    originLabel: state.origin.label,
    closest: visible[0] ?? null,
    remaining: countRemaining(state),
    isLoadingMore: state.loadingMore,
    onAction: runAction,
  });
  mapController.renderSpots(visible, state.selectedSpotId);
}

function runAction(action) {
  switch (action.type) {
    case 'clear-filter':
      setFilter('all');
      break;
    case 'widen':
      setRadius(action.radiusMeters);
      break;
    case 'paris-center':
      searchParisCenter();
      break;
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

/* ==========================================================================
   Selection
   ========================================================================== */
function toggleSpot(spotId) {
  if (state.selectedSpotId === spotId) {
    state.selectedSpotId = null;
    showSelection(null);
    mapController.renderSpots(getFilteredSpots(), null); // closes the popup of the spot
    return;
  }
  selectSpot(spotId, { panToSpot: true, openPopup: true });
  scrollToSpot(spotId); // the unfolded card may end under the Carte / Liste pill
}

function selectSpot(spotId, { panToSpot, openPopup }) {
  state.selectedSpotId = spotId;
  showSelection(spotId);
  mapController.selectSpot(spotId, { panToSpot, openPopup });
}

/** The shortcut of the map view: the spot at the head of the list, with its popup. */
export function selectClosestSpot() {
  const [closest] = getFilteredSpots();
  if (!closest) return;
  if (foldControls()) mapController.fitNewLayout(); // before the map measures where to go
  selectSpot(closest.id, { panToSpot: true, openPopup: true });
  scrollToSpot(closest.id);
}

/** For a list shown again: it could not move to the spot chosen while it was hidden. */
export function revealSelectedSpot() {
  if (state.selectedSpotId) scrollToSpot(state.selectedSpotId);
}

/* ==========================================================================
   Search
   ========================================================================== */
function updateUrlParams() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('lat', formatCoordinate(state.origin.lat));
    url.searchParams.set('lon', formatCoordinate(state.origin.lon));
    url.searchParams.set('r', String(state.radiusMeters));
    window.history.replaceState(describeOrigin(state.origin), '', url);
  } catch {
    // Ignore history API issues on file:// origins
  }
}

function fetchPage(offset, signal) {
  return fetchNearbyPmrSpots({
    lat: state.origin.lat,
    lon: state.origin.lon,
    radiusMeters: state.radiusMeters,
    limit: PAGE_SIZE,
    offset,
    signal,
  });
}

/**
 * Searches the spots around a point. `keepBanner` keeps the message that explains why
 * the app searches there, and replaces the suggestion of the closest spot.
 */
export async function searchAround(request) {
  const { lat, lon, label, isGps = false, fitToRadius = true, keepBanner = false } = request;
  currentSearch?.abort();
  currentSearch = new AbortController();
  const { signal } = currentSearch;
  searchStartListener();

  Object.assign(state, {
    origin: { lat, lon, label, isGps },
    allSpots: [],
    totalCount: 0,
    receivedCount: 0,
    selectedSpotId: null,
    isLoading: true,
    searchFailed: false,
    loadingMore: false,
  });

  updateUrlParams();
  mapController.setOrigin(state.origin, { radiusMeters: state.radiusMeters, fitToRadius });
  mapController.renderSpots([], null);
  showLoading(label);
  if (!keepBanner) hideBanner(); // after: the focus may leave it for the summary of this search

  try {
    const { totalCount, receivedCount, spots } = await fetchPage(0, signal);
    if (signal.aborted) return;
    Object.assign(state, { allSpots: spots, totalCount, receivedCount, isLoading: false });
    renderResults();
    if (!spots.length && !keepBanner) await suggestClosestSpot(signal);
  } catch {
    if (signal.aborted) return; // replaced by a newer search, whatever the error
    showSearchFailure(() => searchAround({ lat, lon, label, isGps, fitToRadius }));
  }
}

async function suggestClosestSpot(signal) {
  const { lat, lon } = state.origin;
  // Only a suggestion: the search itself succeeded, so its failure is not reported.
  const closest = await fetchClosestPmrSpot(lat, lon, signal).catch(() => null);
  if (!closest || signal.aborted) return;
  showBanner({
    type: 'info',
    message: describeClosestSpot(closest),
    actions: [
      {
        label: 'Centrer sur cette place',
        onClick: () =>
          searchAround({ lat: closest.lat, lon: closest.lon, label: closest.addressLine }),
      },
    ],
  });
}

function showSearchFailure(retry) {
  Object.assign(state, { searchFailed: true, isLoading: false, allSpots: [], totalCount: 0, receivedCount: 0 });
  showBanner({
    type: 'error',
    message:
      'Impossible de contacter Open Data Paris pour le moment. Vérifiez votre connexion et réessayez.',
    actions: [{ label: 'Réessayer', onClick: retry }],
  });
  renderResults();
}

export function searchParisCenter(options) {
  return searchAround({ ...PARIS_CENTER, ...options });
}

export function searchVisibleArea() {
  return searchAround({
    ...mapController.getCenter(),
    label: 'Zone affichée sur la carte',
    fitToRadius: false,
  });
}

export async function loadMoreSpots() {
  if (state.loadingMore || countRemaining(state) === 0) return;
  state.loadingMore = true;
  showLoadingMore();
  const { signal } = currentSearch;
  let shownIds; // the spots listed when the page arrives

  try {
    const { receivedCount, spots } = await fetchPage(state.receivedCount, signal);
    if (signal.aborted) return;
    state.receivedCount += receivedCount;
    // An empty page is the end, whatever total was announced: asking again would not progress.
    if (!receivedCount) state.totalCount = state.receivedCount;
    shownIds = new Set(getFilteredSpots().map((spot) => spot.id));
    const knownIds = new Set(state.allSpots.map((spot) => spot.id));
    state.allSpots.push(...spots.filter((spot) => !knownIds.has(spot.id)));
  } catch {
    if (signal.aborted) return; // the page belongs to a newer search
    notify('Erreur lors du chargement des emplacements suivants');
  }
  state.loadingMore = false;
  const spotId = shownIds
    ? pickSpotToFocus(shownIds, getFilteredSpots(), countRemaining(state) > 0)
    : null; // after a failure, the button stays
  showNextPage(spotId, renderResults);
}

/* ==========================================================================
   Radius and filter
   ========================================================================== */
/**
 * Uses the radius of a shared link, if the page offers it, for the next search.
 */
export function restoreRadius(meters) {
  if (RADIUS_OPTIONS.includes(meters)) applyRadius(meters);
}

function applyRadius(meters) {
  state.radiusMeters = meters;
  setPressedButtons('.radius-btn', (btn) => Number(btn.dataset.radius) === meters);
  showControlsSummary(meters);
}

export function setRadius(meters) {
  if (state.radiusMeters === meters || !RADIUS_OPTIONS.includes(meters)) return;
  applyRadius(meters);
  searchAround(state.origin);
}

export function setFilter(filterKey) {
  state.filter = filterKey;
  setPressedButtons('.filter-chip', (btn) => btn.dataset.filter === filterKey);
  showControlsSummary(state.radiusMeters);
  if (!state.isLoading) renderResults();
}
