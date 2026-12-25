/**
 * DOM rendering of the reusable components: spots list, status banner,
 * autocomplete suggestions, toggle buttons and toast.
 */

import { escapeHtml } from './format.js';
import { emptyStateHtml, spotCardHtml } from './templates.js';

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

export function renderLoadingSkeletons(listEl, count = 5) {
  listEl.innerHTML = Array.from({ length: count })
    .map(
      () => `
      <li class="skeleton-card" aria-hidden="true">
        <div class="skeleton-line skeleton-line--title"></div>
        <div class="skeleton-line skeleton-line--sub"></div>
        <div class="skeleton-line skeleton-line--badges"></div>
      </li>
    `
    )
    .join('');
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
  bannerEl.innerHTML = `
    <div class="status-banner-body">
      <div>${escapeHtml(message)}</div>
      ${
        actions.length
          ? `<div class="status-banner-actions">
              ${actions
                .map(
                  (act, idx) =>
                    `<button type="button" class="btn-banner" data-banner-action="${idx}">${escapeHtml(act.label)}</button>`
                )
                .join('')}
            </div>`
          : ''
      }
    </div>
  `;

  actions.forEach((act, idx) => {
    const btn = bannerEl.querySelector(`[data-banner-action="${idx}"]`);
    btn?.addEventListener('click', act.onClick);
  });

  bannerEl.hidden = false;
}

export function renderSuggestions(listEl, { results, activeIndex, onChoose }) {
  listEl.innerHTML = results
    .map(
      (item, idx) => `
      <li role="option" aria-selected="${idx === activeIndex ? 'true' : 'false'}">
        <button type="button" class="autocomplete-item ${idx === activeIndex ? 'is-active' : ''}" data-ac-index="${idx}">
          <span class="autocomplete-item-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
            </svg>
          </span>
          <span>
            <span class="autocomplete-item-main">${escapeHtml(item.label)}</span>
            <span class="autocomplete-item-sub">${escapeHtml(item.kind)}</span>
          </span>
        </button>
      </li>
    `
    )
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
