/**
 * DOM rendering of the reusable components: spots list, status banner, autocomplete suggestions,
 * toggle buttons, focus of a modal window and toast.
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

  // The whole card selects its spot: the keyboard does it through the button of the card,
  // whose clicks reach this listener like the others.
  listEl.querySelectorAll('.spot-card').forEach((card) => {
    card.addEventListener('click', (evt) => {
      const control = evt.target.closest('a, button');
      if (control && !control.matches('.spot-card-trigger')) return;
      onSelectSpot(card.dataset.spotId);
    });
  });

  listEl.querySelectorAll('button[data-copy-address]').forEach((btn) => {
    btn.addEventListener('click', () => onCopyAddress(btn.dataset.copyAddress));
  });
}

/**
 * Moves the selection on the cards already shown: rendering them again would lose the focus.
 */
export function markSelectedSpot(listEl, selectedSpotId) {
  listEl.querySelectorAll('.spot-card').forEach((card) => {
    const isSelected = card.dataset.spotId === selectedSpotId;
    card.classList.toggle('is-selected', isSelected);
    card.querySelector('.spot-card-trigger').setAttribute('aria-expanded', String(isSelected));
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

  listEl.querySelectorAll('[data-ac-index]').forEach((option) => {
    option.addEventListener('mousedown', (evt) => {
      evt.preventDefault();
      onChoose(results[Number(option.dataset.acIndex)]);
    });
  });

  listEl.hidden = false;
}

/**
 * To call on a Tab keydown: wraps the focus around the links and buttons of a modal window,
 * and brings it back if it left them.
 */
export function keepTabInside(container, evt) {
  const focusable = [...container.querySelectorAll('a[href], button:not([disabled])')];
  const edge = evt.shiftKey ? focusable[0] : focusable.at(-1);
  if (document.activeElement !== edge && focusable.includes(document.activeElement)) return;
  evt.preventDefault();
  (evt.shiftKey ? focusable.at(-1) : focusable[0]).focus();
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
