/**
 * The part of the page that shows a search: list, summary, messages and announcements.
 * Displays what it is given and reports clicks; js/search.js owns the state.
 */

import { describeRemaining } from './messages.js';
import { prefersReducedMotion } from './motion.js';
import {
  LOADING_LIST_BUTTON,
  describeClosestShortcut,
  describeControls,
} from './results.js';
import {
  announce,
  focusFirst,
  hideStatusBanner,
  markSelectedSpot,
  renderEmptyState,
  renderLoadingSkeletons,
  renderSpotsList,
  setButtonUnavailable,
  showStatusBanner,
  showToast,
  updateKeepingFocus,
} from './ui.js';

const LOADING_MORE_LABEL = 'Chargement…';

const statusBanner = document.getElementById('status-banner');
const resultsCountEl = document.getElementById('results-count');
const searchOriginPill = document.getElementById('search-origin-pill');
const spotsListEl = document.getElementById('spots-list');
const listContainer = spotsListEl.parentElement; // the list and the « load more » button
const mapEl = document.getElementById('map');
const loadMoreWrap = document.getElementById('load-more-wrap');
const btnLoadMore = document.getElementById('btn-load-more');
const btnClosest = document.getElementById('btn-closest');
const btnSearchArea = document.getElementById('btn-search-area');
const mobileListCount = document.getElementById('mobile-list-count');
const mobileListButton = mobileListCount.closest('button');
const srLive = document.getElementById('sr-live');
const toastEl = document.getElementById('toast');
const btnControls = document.getElementById('btn-controls');
const controlsSummary = document.getElementById('controls-summary');

export function notify(text) {
  showToast(toastEl, text);
}

/**
 * Where the focus goes when a search takes away the button that had it: the summary of the
 * results, else the chosen radius, else the button that unfolds it on a phone.
 */
function focusResults() {
  focusFirst(resultsTargets());
}

function resultsTargets() {
  return [resultsCountEl, document.querySelector('.radius-btn[aria-pressed="true"]'), btnControls];
}

/** For a marker that leaves the map with the focus: the map, unless it is not on screen. */
export function focusMap() {
  focusFirst([mapEl, ...resultsTargets()]);
}

let bannerMessage = null; // the one shown

export function showBanner(options) {
  bannerMessage = options.message;
  updateKeepingFocus(statusBanner, () => showStatusBanner(statusBanner, options), focusResults);
  // On a small screen, what is above the message may leave it no room in the sidebar.
  statusBanner.scrollIntoView({ block: 'nearest' });
}

export function hideBanner() {
  bannerMessage = null;
  updateKeepingFocus(statusBanner, () => hideStatusBanner(statusBanner), focusResults);
}

/** Hides the banner only if it still shows this message: another one may have replaced it. */
export function hideBannerShowing(message) {
  if (bannerMessage === message) hideBanner();
}

function updateList(update) {
  updateKeepingFocus(spotsListEl, update, focusResults);
}

export function offerAreaSearch() {
  btnSearchArea.hidden = false;
}

export function showLoading(originLabel) {
  // Set first: the focus may move there, and screen readers read it.
  resultsCountEl.textContent = 'Recherche des places PMR…';
  searchOriginPill.textContent = originLabel;
  showListButton(LOADING_LIST_BUTTON);
  showClosest(null);
  // The button is on the map: the focus stays there.
  updateKeepingFocus(
    btnSearchArea,
    () => {
      btnSearchArea.hidden = true;
    },
    () => mapEl.focus()
  );
  updateKeepingFocus(
    listContainer,
    () => {
      loadMoreWrap.hidden = true;
      renderLoadingSkeletons(spotsListEl);
    },
    focusResults
  );
}

export function showLoadingMore() {
  setButtonUnavailable(btnLoadMore, true); // js/search.js ignores a second request
  btnLoadMore.textContent = LOADING_MORE_LABEL;
}

/**
 * Runs `render`, which shows the answer of « load more ». If the button still has the focus,
 * it goes to the spot `spotId`; without one, it stays on the button while it is shown.
 */
export function showNextPage(spotId, render) {
  const wasOnButton = document.activeElement === btnLoadMore;
  render();
  if (!wasOnButton) return;
  if (spotId) {
    findCard(spotId).querySelector('.spot-card-trigger').focus({ preventScroll: true });
    scrollToSpot(spotId);
  } else if (loadMoreWrap.hidden) {
    focusResults();
  }
}

export async function copyAddress(address) {
  try {
    await navigator.clipboard.writeText(address);
    notify('Adresse copiée dans le presse-papiers');
  } catch {
    notify(address); // shows the address so that it can be copied by hand
  }
}

export function showSpots(spots, { selectedSpotId, onSelectSpot }) {
  const options = { selectedSpotId, onSelectSpot, onCopyAddress: copyAddress };
  updateList(() => renderSpotsList(spotsListEl, spots, options));
}

export function showSelection(selectedSpotId) {
  markSelectedSpot(spotsListEl, selectedSpotId);
}

function findCard(spotId) {
  return spotsListEl.querySelector(`[data-spot-id="${CSS.escape(spotId)}"]`);
}

export function scrollToSpot(spotId) {
  const card = findCard(spotId);
  card?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

/**
 * Folds the radius and filters of a phone; wider screens always show them. Returns whether they
 * were unfolded: the map has then grown.
 */
export function foldControls() {
  const wasUnfolded = btnControls.getAttribute('aria-expanded') === 'true';
  btnControls.setAttribute('aria-expanded', 'false');
  return wasUnfolded;
}

/** Keeps the folded radius and filters of a phone readable. */
export function showControlsSummary(radiusMeters) {
  const chip = document.querySelector('.filter-chip[aria-pressed="true"]');
  const filterLabel = chip.textContent.trim();
  controlsSummary.textContent = describeControls({ radiusMeters, filterLabel });
}

/**
 * Shows everything around the list. `description` comes from describeResults.
 */
export function showDescription(description, options) {
  const { originLabel, closest, remaining, isLoadingMore, onAction } = options;
  const { summary, listCount, listLabel, announcement, emptyState } = description;
  showSummary(summary);
  searchOriginPill.textContent = originLabel;
  searchOriginPill.title = originLabel;
  showListButton({ listCount, listLabel });
  showClosest(closest);
  if (emptyState) {
    updateList(() => renderEmptyState(spotsListEl, emptyState, () => onAction(emptyState.action)));
  }
  showRemaining(remaining, isLoadingMore);
  announce(srLive, announcement);
}

/** The closest spot of the list, or none: before an answer, or without a spot. */
function showClosest(spot) {
  updateKeepingFocus(
    btnClosest,
    () => {
      btnClosest.hidden = !spot;
      btnClosest.textContent = spot ? describeClosestShortcut(spot) : '';
    },
    focusResults
  );
}

/** Without a label, the button is named by its visible text. */
function showListButton({ listCount, listLabel }) {
  mobileListCount.textContent = listCount;
  if (listLabel) mobileListButton.setAttribute('aria-label', listLabel);
  else mobileListButton.removeAttribute('aria-label');
}

function showSummary({ count, text }) {
  resultsCountEl.textContent = text;
  if (count === undefined) return;
  const countEl = document.createElement('strong');
  countEl.textContent = count;
  resultsCountEl.prepend(countEl);
}

function showRemaining(count, isLoadingMore) {
  loadMoreWrap.hidden = count <= 0;
  if (count <= 0) return;
  btnLoadMore.textContent = isLoadingMore ? LOADING_MORE_LABEL : describeRemaining(count);
  setButtonUnavailable(btnLoadMore, isLoadingMore);
}
