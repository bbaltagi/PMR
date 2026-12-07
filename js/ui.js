/**
 * UI rendering helpers for the PMR spots list, loading skeletons,
 * status banners, autocomplete suggestions, and toast feedback.
 */

import { formatDistance, formatWalkTime } from './api.js';
import { buildNavigationLinks } from './map.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateFr(isoDate) {
  if (!isoDate) return 'Non renseignée';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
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

export function renderSpotsList(
  listEl,
  spots,
  { selectedSpotId, onSelectSpot, onCopyAddress, emptyState }
) {
  if (!spots.length) {
    listEl.innerHTML = `
      <li class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
        </div>
        <h2>${escapeHtml(emptyState?.title || 'Aucune place PMR trouvée ici')}</h2>
        <p>${escapeHtml(emptyState?.message || 'Essayez d’agrandir le rayon de recherche ou de retirer un filtre.')}</p>
        ${
          emptyState?.actionLabel
            ? `<button type="button" class="btn-secondary" id="empty-state-action">${escapeHtml(emptyState.actionLabel)}</button>`
            : ''
        }
      </li>
    `;

    if (emptyState?.onAction) {
      const actionBtn = listEl.querySelector('#empty-state-action');
      actionBtn?.addEventListener('click', emptyState.onAction);
    }
    return;
  }

  listEl.innerHTML = spots
    .map((spot) => {
      const isSelected = spot.id === selectedSpotId;
      const placesLabel = spot.places > 1 ? `${spot.places} places` : '1 place';
      const nav = buildNavigationLinks(spot);
      const dims =
        spot.lengthM && spot.widthM
          ? `${spot.lengthM.toFixed(1).replace('.', ',')} m × ${spot.widthM.toFixed(1).replace('.', ',')} m`
          : 'Non renseignées';

      return `
        <li
          class="spot-card ${isSelected ? 'is-selected' : ''}"
          data-spot-id="${escapeHtml(spot.id)}"
          tabindex="0"
          role="button"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >
          <div class="spot-card-top">
            <div class="spot-address-block">
              <h2 class="spot-address">${escapeHtml(spot.addressLine)}</h2>
              <p class="spot-subaddress">${escapeHtml(spot.arrondissementLabel)}</p>
            </div>
            <div class="spot-distance-col">
              <span class="spot-distance">${escapeHtml(formatDistance(spot.distanceMeters))}</span>
              <span class="spot-walk-time">${escapeHtml(formatWalkTime(spot.distanceMeters))}</span>
            </div>
          </div>

          <div class="spot-badges">
            <span class="badge badge--places">${escapeHtml(placesLabel)}</span>
            <span class="badge ${spot.isWide ? 'badge--wide' : 'badge--standard'}">
              ${spot.isWide ? 'Place élargie' : 'Standard'}
            </span>
            <span class="badge badge--meta">${escapeHtml(spot.typsta)}</span>
            <span class="badge ${spot.isCompliant ? 'badge--ok' : 'badge--warn'}">
              ${spot.isCompliant ? 'Conforme' : escapeHtml(spot.confsign)}
            </span>
          </div>

          <div class="spot-card-details">
            <div class="spot-specs-grid">
              <div class="spot-spec-item">
                <span class="spot-spec-label">Implantation</span>
                <span class="spot-spec-value">${escapeHtml(spot.locsta)}</span>
              </div>
              <div class="spot-spec-item">
                <span class="spot-spec-label">Dimensions</span>
                <span class="spot-spec-value">${escapeHtml(dims)}</span>
              </div>
              <div class="spot-spec-item">
                <span class="spot-spec-label">Marquage / Panneau</span>
                <span class="spot-spec-value">${escapeHtml([spot.signhor, spot.signvert].filter(Boolean).join(' · ') || '—')}</span>
              </div>
              <div class="spot-spec-item">
                <span class="spot-spec-label">Dernier relevé</span>
                <span class="spot-spec-value">${escapeHtml(formatDateFr(spot.datereleve))}</span>
              </div>
            </div>

            <span class="nav-actions-label">Itinéraire vers cette place</span>
            <div class="nav-actions">
              <a class="nav-btn nav-btn--waze" href="${nav.waze}" target="_blank" rel="noopener">
                Ouvrir Waze
              </a>
              <a class="nav-btn nav-btn--gmaps" href="${nav.gmaps}" target="_blank" rel="noopener">
                Google Maps
              </a>
              <a class="nav-btn" href="${nav.apple}" target="_blank" rel="noopener">
                Apple Plans
              </a>
              <a class="nav-btn" href="${nav.osm}" target="_blank" rel="noopener">
                OpenStreetMap
              </a>
              <button type="button" class="nav-btn nav-btn--copy" data-copy-address="${escapeHtml(spot.fullAddress)}">
                Copier l’adresse (${escapeHtml(spot.fullAddress)})
              </button>
            </div>
          </div>
        </li>
      `;
    })
    .join('');

  listEl.querySelectorAll('.spot-card').forEach((card) => {
    const spotId = card.dataset.spotId;

    card.addEventListener('click', (evt) => {
      if (evt.target.closest('a, button[data-copy-address]')) return;
      onSelectSpot(spotId);
    });

    card.addEventListener('keydown', (evt) => {
      if (evt.key === 'Enter' || evt.key === ' ') {
        if (evt.target.closest('a, button')) return;
        evt.preventDefault();
        onSelectSpot(spotId);
      }
    });
  });

  listEl.querySelectorAll('button[data-copy-address]').forEach((btn) => {
    btn.addEventListener('click', (evt) => {
      evt.stopPropagation();
      onCopyAddress(btn.dataset.copyAddress);
    });
  });
}

export function showStatusBanner(bannerEl, options) {
  const { type = 'info', message, actions = [] } = options || {};
  if (!message) {
    bannerEl.hidden = true;
    bannerEl.innerHTML = '';
    return;
  }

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

export function renderAutocomplete(listEl, results, activeIndex, onChoose) {
  if (!results.length) {
    listEl.hidden = true;
    listEl.innerHTML = '';
    return;
  }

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
      const idx = Number(btn.dataset.acIndex);
      if (results[idx]) onChoose(results[idx]);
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
  }, 2400);
}
