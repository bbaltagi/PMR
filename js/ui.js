/**
 * DOM rendering of the reusable components: spots list, status banner, autocomplete suggestions,
 * toggle buttons, keyboard focus and toast.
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

/**
 * Marks a button as unavailable without `disabled`, which would take the focus away from it:
 * the caller ignores its clicks in the meantime.
 */
export function setButtonUnavailable(button, isUnavailable) {
  if (isUnavailable) button.setAttribute('aria-disabled', 'true');
  else button.removeAttribute('aria-disabled');
}

/**
 * Focuses the first of the candidates that accepts it: a hidden element does not.
 */
export function focusFirst(candidates) {
  for (const element of candidates) {
    element?.focus();
    if (element && document.activeElement === element) return;
  }
}

/**
 * Runs `update`, which may remove or hide what has the focus inside `container`: the focus is
 * then given to `recover` rather than left at the start of the page.
 */
export function updateKeepingFocus(container, update, recover) {
  const hadFocus = container.contains(document.activeElement);
  update();
  const active = document.activeElement;
  // A browser may not have taken the focus off an element that was just hidden.
  if (hadFocus && (!container.contains(active) || active.closest('[hidden]'))) recover();
}

/**
 * Replaces the content of the list, then gives the focus back to the same control of the same
 * spot, or to the button of the empty state, if it had it.
 */
function replaceListContent(listEl, html) {
  const active = listEl.contains(document.activeElement) ? document.activeElement : null;
  const card = active?.closest('.spot-card');
  const position = card ? [...card.querySelectorAll('a, button')].indexOf(active) : -1;

  listEl.innerHTML = html;

  if (!active) return;
  const successor = card
    ? listEl
        .querySelector(`[data-spot-id="${CSS.escape(card.dataset.spotId)}"]`)
        ?.querySelectorAll('a, button')[position]
    : active.id && listEl.querySelector(`#${CSS.escape(active.id)}`); // '#' alone is invalid
  successor?.focus({ preventScroll: true });
}

export function renderLoadingSkeletons(listEl) {
  listEl.innerHTML = loadingSkeletonHtml().repeat(SKELETON_COUNT);
}

/**
 * Shows the reason why the list is empty, with a button when `onAction` can fix it.
 */
export function renderEmptyState(listEl, emptyState, onAction) {
  replaceListContent(listEl, emptyStateHtml(emptyState));
  listEl.querySelector('#empty-state-action')?.addEventListener('click', onAction);
}

export function renderSpotsList(listEl, spots, { selectedSpotId, onSelectSpot, onCopyAddress }) {
  replaceListContent(
    listEl,
    spots.map((spot) => spotCardHtml(spot, spot.id === selectedSpotId)).join('')
  );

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
    // Keeps the focus in the field until the click.
    option.addEventListener('mousedown', (evt) => {
      if (evt.button === 0) evt.preventDefault();
    });
    // The choice waits for the click: screen readers and voice control send it on its own.
    option.addEventListener('click', () => onChoose(results[Number(option.dataset.acIndex)]));
  });

  listEl.hidden = false;
}

/**
 * Moves the selection on the options already shown: rendering them again would replace what
 * screen readers are reading. Returns the selected option, if any.
 */
export function markActiveSuggestion(listEl, activeIndex) {
  let active = null;
  listEl.querySelectorAll('[data-ac-index]').forEach((option) => {
    const isActive = Number(option.dataset.acIndex) === activeIndex;
    option.classList.toggle('is-active', isActive);
    option.setAttribute('aria-selected', String(isActive));
    if (isActive) active = option;
  });
  return active;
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

/**
 * Writes in a live region. Emptied first, so that the same text is announced again.
 */
export function announce(region, text, onWritten) {
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = text;
    onWritten?.();
  });
}

let toastTimer = null;
export function showToast(toastEl, text) {
  clearTimeout(toastTimer);
  // The delay starts once the text is there: a hidden tab draws no frame until it is back.
  announce(toastEl, text, () => {
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
      toastEl.textContent = ''; // or screen readers would still find it
    }, TOAST_DURATION_MS);
  });
}
