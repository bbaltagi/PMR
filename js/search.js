/**
 * The search and its results: owns the state, queries the spots, and keeps the list and the map in step.
 */

import { fetchClosestPmrSpot, fetchNearbyPmrSpots } from './api.js';
import { filterSpots } from './filters.js';
import { formatDistance } from './format.js';
import { PARIS_CENTER } from './geo.js';
import { PmrMapController } from './map.js';
import { RADIUS_OPTIONS, describeResults } from './results.js';
import {
  hideStatusBanner,
  renderEmptyState,
  renderLoadingSkeletons,
  renderSpotsList,
  setPressedButtons,
  showStatusBanner,
  showToast,
} from './ui.js';

const PAGE_SIZE = 100;

const state = {
  origin: { ...PARIS_CENTER, isGps: false },
  radiusMeters: 500,
  filter: 'all', // 'all' | 'wide' | 'multi' | 'compliant'
  allSpots: [],
  totalCount: 0,
  selectedSpotId: null,
  searchFailed: false, // the last search ended in an error: its result is unknown
  loadingMore: false,
};

let currentSearch = null; // AbortController of the last search

const statusBanner = document.getElementById('status-banner');
const resultsCountEl = document.getElementById('results-count');
const searchOriginPill = document.getElementById('search-origin-pill');
const spotsListEl = document.getElementById('spots-list');
const loadMoreWrap = document.getElementById('load-more-wrap');
const btnLoadMore = document.getElementById('btn-load-more');
const btnSearchArea = document.getElementById('btn-search-area');
const mobileListCount = document.getElementById('mobile-list-count');
const srLive = document.getElementById('sr-live');
const toastEl = document.getElementById('toast');

export const mapController = new PmrMapController('map', {
  onSelectSpot: (spotId) => {
    selectSpot(spotId, { panToSpot: false, openPopup: false });
    const card = spotsListEl.querySelector(`[data-spot-id="${CSS.escape(spotId)}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },
  onMapMovedAway: () => {
    btnSearchArea.hidden = false;
  },
  onMapClickSearch: ({ lat, lon }) => {
    searchAround({ lat, lon, label: 'Point sélectionné sur la carte', fitToRadius: false });
  },
});

export function notify(text) {
  showToast(toastEl, text);
}

export function showBanner(options) {
  showStatusBanner(statusBanner, options);
}

export function hasSpots() {
  return state.allSpots.length > 0;
}

function announce(text) {
  srLive.textContent = '';
  requestAnimationFrame(() => {
    srLive.textContent = text;
  });
}

/* ==========================================================================
   Rendering
   ========================================================================== */
function getFilteredSpots() {
  return filterSpots(state.allSpots, state.filter);
}

function renderList(spots) {
  renderSpotsList(spotsListEl, spots, {
    selectedSpotId: state.selectedSpotId,
    onSelectSpot: toggleSpot,
    onCopyAddress: copyAddressToClipboard,
  });
}

function renderSummary({ count, text }) {
  resultsCountEl.textContent = text;
  if (count === undefined) return;
  const countEl = document.createElement('strong');
  countEl.textContent = count;
  resultsCountEl.prepend(countEl);
}

function renderOrigin() {
  searchOriginPill.textContent = state.origin.label;
  searchOriginPill.title = state.origin.label;
}

function renderLoadMore() {
  const remaining = state.totalCount - state.allSpots.length;
  loadMoreWrap.hidden = remaining <= 0;
  if (remaining <= 0) return;
  btnLoadMore.textContent = `Charger plus d’emplacements (${remaining} restants)`;
  btnLoadMore.disabled = state.loadingMore;
}

function renderResults() {
  const visible = getFilteredSpots();
  // The selected spot may have been filtered out.
  if (!visible.some((spot) => spot.id === state.selectedSpotId)) state.selectedSpotId = null;

  const { summary, listCount, announcement, emptyState } = describeResults({
    ...state,
    visible,
    loadedCount: state.allSpots.length,
  });

  renderSummary(summary);
  renderOrigin();
  mobileListCount.textContent = listCount;
  if (emptyState) renderEmptyState(spotsListEl, emptyState, () => runAction(emptyState.action));
  else renderList(visible);
  mapController.renderSpots(visible, state.selectedSpotId);
  renderLoadMore();
  announce(announcement);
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
    renderResults();
    return;
  }
  selectSpot(spotId, { panToSpot: true, openPopup: true });
}

function selectSpot(spotId, { panToSpot, openPopup }) {
  state.selectedSpotId = spotId;
  renderList(getFilteredSpots());
  mapController.selectSpot(spotId, { panToSpot, openPopup });
}

async function copyAddressToClipboard(address) {
  try {
    await navigator.clipboard.writeText(address);
    notify('Adresse copiée dans le presse-papiers');
  } catch {
    notify(address); // shows the address so that it can be copied by hand
  }
}

/* ==========================================================================
   Search
   ========================================================================== */
function updateUrlParams() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('lat', state.origin.lat.toFixed(5));
    url.searchParams.set('lon', state.origin.lon.toFixed(5));
    url.searchParams.set('r', String(state.radiusMeters));
    window.history.replaceState({}, '', url);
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

function showLoading() {
  btnSearchArea.hidden = true;
  loadMoreWrap.hidden = true;
  renderLoadingSkeletons(spotsListEl);
  resultsCountEl.textContent = 'Recherche des places PMR…';
  searchOriginPill.textContent = state.origin.label;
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

  Object.assign(state, {
    origin: { lat, lon, label, isGps },
    selectedSpotId: null,
    searchFailed: false,
  });

  if (!keepBanner) hideStatusBanner(statusBanner);
  updateUrlParams();
  mapController.setOrigin(state.origin, { radiusMeters: state.radiusMeters, fitToRadius });
  showLoading();

  try {
    const { totalCount, spots } = await fetchPage(0, signal);
    if (signal.aborted) return;
    Object.assign(state, { allSpots: spots, totalCount });
    if (!spots.length && !keepBanner) await suggestClosestSpot(signal);
    renderResults();
  } catch (err) {
    if (err.name === 'AbortError') return; // replaced by a newer search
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
    message: `La place PMR parisienne la plus proche se situe à ${formatDistance(closest.distanceMeters)} (${closest.addressLine}).`,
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
  Object.assign(state, { searchFailed: true, allSpots: [], totalCount: 0 });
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
  if (state.loadingMore || state.allSpots.length >= state.totalCount) return;
  state.loadingMore = true;
  btnLoadMore.disabled = true;
  btnLoadMore.textContent = 'Chargement…';

  try {
    const { spots } = await fetchPage(state.allSpots.length);
    const knownIds = new Set(state.allSpots.map((spot) => spot.id));
    state.allSpots.push(...spots.filter((spot) => !knownIds.has(spot.id)));
  } catch {
    notify('Erreur lors du chargement des emplacements suivants');
  } finally {
    state.loadingMore = false;
    renderResults();
  }
}

/* ==========================================================================
   Radius and filter
   ========================================================================== */
/**
 * Selects a radius without searching. Ignores a value the page does not offer.
 */
export function applyRadius(meters) {
  if (!RADIUS_OPTIONS.includes(meters)) return;
  state.radiusMeters = meters;
  setPressedButtons('.radius-btn', (btn) => Number(btn.dataset.radius) === meters);
}

export function setRadius(meters) {
  if (state.radiusMeters === meters) return;
  applyRadius(meters);
  searchAround(state.origin);
}

export function setFilter(filterKey) {
  state.filter = filterKey;
  setPressedButtons('.filter-chip', (btn) => btn.dataset.filter === filterKey);
  renderResults();
}
