/**
 * DOM rendering of the reusable components: spots list, status banner,
 * autocomplete suggestions, toggle buttons and toast.
 */

import {
  emptyStateHtml,
  loadingSkeletonHtml,
  spotCardHtml,
  statusBannerHtml,
  suggestionHtml,
} from './templates.js';

const SKELETON_COUNT = 5;
const TOAST_DURATION_MS = 2400;

/**
 * Marks the buttons of a group as pressed or not, visually and for assistive technologies.
 */
export function setPressedButtons(selector, isPressed) {
  document.querySelectorAll(selector).forEach((btn) => {
    const pressed = isPressed(btn);
    btn.classList.toggle('is-active', pressed);
    btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  });
}

export function renderLoadingSkeletons(listEl) {
  listEl.innerHTML = loadingSkeletonHtml().repeat(SKELETON_COUNT);
}

/**
 * Shows the reason why the list is empty, with a button when `onAction` can fix it.
 */
export function renderEmptyState(listEl, emptyState, onAction) {
  listEl.innerHTML = emptyStateHtml(emptyState);
  listEl.querySelector('#empty-state-action')?.addEventListener('click', onAction);
}

export function renderSpotsList(listEl, spots, { selectedSpotId, onSelectSpot, onCopyAddress }) {
  listEl.innerHTML = spots.map((spot) => spotCardHtml(spot, spot.id === selectedSpotId)).join('');

  listEl.querySelectorAll('.spot-card').forEach((card) => {
    const { spotId } = card.dataset;

    card.addEventListener('click', (evt) => {
      if (evt.target.closest('a, button')) return;
      onSelectSpot(spotId);
    });

    card.addEventListener('keydown', (evt) => {
      if (evt.key !== 'Enter' && evt.key !== ' ') return;
      if (evt.target.closest('a, button')) return;
      evt.preventDefault();
      onSelectSpot(spotId);
    });
  });

  listEl.querySelectorAll('button[data-copy-address]').forEach((btn) => {
    btn.addEventListener('click', () => onCopyAddress(btn.dataset.copyAddress));
  });
}

export function hideStatusBanner(bannerEl) {
  bannerEl.hidden = true;
  bannerEl.innerHTML = '';
}

export function showStatusBanner(bannerEl, { type, message, actions = [] }) {
  bannerEl.className = `status-banner status-banner--${type}`;
  bannerEl.innerHTML = statusBannerHtml(
    message,
    actions.map((action) => action.label)
  );

  actions.forEach((act, idx) => {
    const btn = bannerEl.querySelector(`[data-banner-action="${idx}"]`);
    btn?.addEventListener('click', act.onClick);
  });

  bannerEl.hidden = false;
}

export function renderSuggestions(listEl, { results, activeIndex, onChoose }) {
  listEl.innerHTML = results
    .map((place, index) => suggestionHtml(place, index, index === activeIndex))
    .join('');

  listEl.querySelectorAll('[data-ac-index]').forEach((btn) => {
    btn.addEventListener('mousedown', (evt) => {
      evt.preventDefault();
      onChoose(results[Number(btn.dataset.acIndex)]);
    });
  });

  listEl.hidden = false;
}

let toastTimer = null;
export function showToast(toastEl, text) {
  toastEl.textContent = text;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, TOAST_DURATION_MS);
}
