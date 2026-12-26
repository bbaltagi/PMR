/**
 * The part of the page that shows a search: list, summary, messages and announcements.
 * Displays what it is given and reports clicks; js/search.js owns the state.
 */

import { describeRemaining } from './messages.js';
import { prefersReducedMotion } from './motion.js';
import { LIST_LOADING_LABEL } from './results.js';
import {
  hideStatusBanner,
  markSelectedSpot,
  renderEmptyState,
  renderLoadingSkeletons,
  renderSpotsList,
  showStatusBanner,
  showToast,
} from './ui.js';

const statusBanner = document.getElementById('status-banner');
const resultsCountEl = document.getElementById('results-count');
const searchOriginPill = document.getElementById('search-origin-pill');
const spotsListEl = document.getElementById('spots-list');
const loadMoreWrap = document.getElementById('load-more-wrap');
const btnLoadMore = document.getElementById('btn-load-more');
const btnSearchArea = document.getElementById('btn-search-area');
const mobileListCount = document.getElementById('mobile-list-count');
const mobileListButton = mobileListCount.closest('button');
const srLive = document.getElementById('sr-live');
const toastEl = document.getElementById('toast');

export function notify(text) {
  showToast(toastEl, text);
}

export function showBanner(options) {
  showStatusBanner(statusBanner, options);
}

export function hideBanner() {
  hideStatusBanner(statusBanner);
}

export function offerAreaSearch() {
  btnSearchArea.hidden = false;
}

export function showLoading(originLabel) {
  btnSearchArea.hidden = true;
  loadMoreWrap.hidden = true;
  if (mobileListButton.hasAttribute('aria-label')) labelListButton(LIST_LOADING_LABEL);
  renderLoadingSkeletons(spotsListEl);
  resultsCountEl.textContent = 'Recherche des places PMR…';
  searchOriginPill.textContent = originLabel;
}

export function showLoadingMore() {
  btnLoadMore.disabled = true;
  btnLoadMore.textContent = 'Chargement…';
}

async function copyAddress(address) {
  try {
    await navigator.clipboard.writeText(address);
    notify('Adresse copiée dans le presse-papiers');
  } catch {
    notify(address); // shows the address so that it can be copied by hand
  }
}

export function showSpots(spots, { selectedSpotId, onSelectSpot }) {
  renderSpotsList(spotsListEl, spots, { selectedSpotId, onSelectSpot, onCopyAddress: copyAddress });
}

export function showSelection(selectedSpotId) {
  markSelectedSpot(spotsListEl, selectedSpotId);
}

export function scrollToSpot(spotId) {
  const card = spotsListEl.querySelector(`[data-spot-id="${CSS.escape(spotId)}"]`);
  card?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

/**
 * Shows everything around the list. `description` comes from describeResults.
 */
export function showDescription(description, { originLabel, remaining, isLoadingMore, onAction }) {
  const { summary, listCount, listLabel, announcement, emptyState } = description;
  showSummary(summary);
  searchOriginPill.textContent = originLabel;
  searchOriginPill.title = originLabel;
  mobileListCount.textContent = listCount;
  labelListButton(listLabel);
  if (emptyState) renderEmptyState(spotsListEl, emptyState, () => onAction(emptyState.action));
  showRemaining(remaining, isLoadingMore);
  announce(announcement);
}

/** Without a label, the button is named by its visible text. */
function labelListButton(label) {
  if (label) mobileListButton.setAttribute('aria-label', label);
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
  btnLoadMore.textContent = describeRemaining(count);
  btnLoadMore.disabled = isLoadingMore;
}

/**
 * Clears the live region first, so that the same text is announced again.
 */
function announce(text) {
  srLive.textContent = '';
  requestAnimationFrame(() => {
    srLive.textContent = text;
  });
}
