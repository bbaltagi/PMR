/**
 * HTML of the page content built by the app. Pure strings, no DOM.
 * Every value coming from a service or the user goes through escapeHtml.
 */

import {
  escapeHtml,
  formatCoordinate,
  formatDateFr,
  formatDimensions,
  formatDistance,
  formatPlaces,
  formatWalkTime,
} from './format.js';

const WHEELCHAIR_SVG = `
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12.5" cy="4.5" r="2.2"/>
    <path d="M11 8.5h3.8a1.1 1.1 0 0 1 0 2.2h-2.3l.5 2.5h4.2a1.3 1.3 0 0 1 1.2.8l1.4 3.4a1.15 1.15 0 1 1-2.1.9l-1.1-2.7h-4.7a1.3 1.3 0 0 1-1.25-1.02L9.7 9.9a1.25 1.25 0 0 1 1.3-1.4Z"/>
    <path d="M9.1 11.9a5.4 5.4 0 1 0 6.7 6.8 1.15 1.15 0 1 0-2.16-.78 3.1 3.1 0 1 1-3.85-3.85 1.15 1.15 0 1 0-.69-2.17Z"/>
  </svg>
`;

/**
 * Lists the navigation services, with the link that opens each of them at the spot.
 */
function navigationLinks(spot) {
  const lat = formatCoordinate(spot.lat);
  const lon = formatCoordinate(spot.lon);
  return {
    waze: `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`,
    gmaps: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`,
    apple: `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`,
    osm: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`,
  };
}

function navigationLinksHtml(spot, labels) {
  const links = navigationLinks(spot);
  const link = (service, modifier = '') =>
    `<a class="nav-btn${modifier}" href="${links[service]}" target="_blank" rel="noopener">${escapeHtml(labels[service])}</a>`;
  return [
    link('waze', ' nav-btn--waze'),
    link('gmaps', ' nav-btn--gmaps'),
    link('apple'),
    link('osm'),
  ].join('\n');
}

function badgeHtml(modifier, label) {
  return `<span class="badge badge--${modifier}">${escapeHtml(label)}</span>`;
}

/** Only several places stand out: one is the usual case. */
function placesBadge(spot) {
  return badgeHtml(spot.places > 1 ? 'places' : 'meta', formatPlaces(spot.places));
}

function widthBadge(spot, wideLabel) {
  return spot.isWide ? badgeHtml('wide', wideLabel) : badgeHtml('standard', 'Standard');
}

function signageBadge(spot, compliantLabel) {
  return spot.isCompliant ? badgeHtml('ok', compliantLabel) : badgeHtml('warn', spot.confsign);
}

function specHtml(label, value) {
  return `
    <div class="spot-spec-item">
      <span class="spot-spec-label">${escapeHtml(label)}</span>
      <span class="spot-spec-value">${escapeHtml(value)}</span>
    </div>`;
}

function copyButtonHtml(spot) {
  return `<button type="button" class="nav-btn nav-btn--copy" data-copy-address="${escapeHtml(spot.fullAddress)}">
          Copier l’adresse
        </button>`;
}

function addressNoteHtml(spot) {
  return spot.addressNote
    ? `<p class="spot-note">Précision de la Ville : ${escapeHtml(spot.addressNote)}</p>`
    : '';
}

function spotDetailsHtml(spot) {
  const signage = [spot.signhor, spot.signvert].filter(Boolean).join(' · ');
  return `
    <div class="spot-card-details">
      ${addressNoteHtml(spot)}
      <div class="spot-specs-grid">
        ${specHtml('Implantation', spot.locsta)}
        ${specHtml('Dimensions', formatDimensions(spot) ?? 'Non renseignées')}
        ${specHtml('Marquage / Panneau', signage || '—')}
        ${specHtml('Dernier relevé', formatDateFr(spot.datereleve))}
      </div>

      <span class="nav-actions-label">Itinéraire vers cette place</span>
      <div class="nav-actions">
        ${navigationLinksHtml(spot, {
          waze: 'Ouvrir Waze',
          gmaps: 'Google Maps',
          apple: 'Apple Plans',
          osm: 'OpenStreetMap',
        })}
        ${copyButtonHtml(spot)}
      </div>
      <p class="nav-actions-note">Disponibilité en temps réel non publiée par la Ville.</p>
    </div>`;
}

/** What tells one spot from another, in the names read by assistive technologies. */
function spotTraits(spot) {
  const traits = [formatPlaces(spot.places)];
  if (spot.isWide) traits.push('place élargie');
  if (!spot.isCompliant) traits.push('signalisation non conforme');
  return traits.join(', ');
}

/** What someone tabbing from spot to spot needs to choose, in the name of its button. */
function spotTriggerLabel(spot, isClosest) {
  const rank = isClosest ? 'La plus proche : ' : '';
  return `${rank}${spot.addressLine}, à ${formatDistance(spot.distanceMeters)}, ${spotTraits(spot)}`;
}

/** Plain text, not HTML: the name of the marker of a spot, also shown on hover. */
export function spotMarkerTitle(spot) {
  return `${spot.addressLine} (${spotTraits(spot)})`;
}

/** `isClosest` singles out the spot at the head of the list, sorted by distance. */
export function spotCardHtml(spot, isSelected, isClosest = false) {
  return `
    <li class="spot-card ${isSelected ? 'is-selected' : ''} ${isClosest ? 'spot-card--closest' : ''}" data-spot-id="${escapeHtml(spot.id)}">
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
        ${isClosest ? badgeHtml('closest', 'La plus proche') : ''}
        ${placesBadge(spot)}
        ${widthBadge(spot, 'Place élargie')}
        ${badgeHtml('meta', spot.typsta)}
        ${signageBadge(spot, 'Conforme')}
      </div>
      <button
        type="button"
        class="spot-card-trigger"
        aria-expanded="${isSelected}"
        aria-label="${escapeHtml(spotTriggerLabel(spot, isClosest))}"
      ></button>
      ${spotDetailsHtml(spot)}
    </li>`;
}

export function spotPopupHtml(spot, isClosest = false) {
  const meta = [spot.typsta, spot.locsta, formatDimensions(spot)].filter(Boolean).join(' · ');
  const distance = escapeHtml(formatDistance(spot.distanceMeters));
  const walkTime = escapeHtml(formatWalkTime(spot.distanceMeters));
  const signage = signageBadge(spot, 'Signalisation conforme');
  return `
    <div class="popup-card">
      <div class="popup-header">
        <h2 class="popup-title">${escapeHtml(spot.addressLine)}</h2>
        ${spot.isCompliant ? '' : signage}
        <p class="popup-subtitle"><strong>${distance}</strong> (${walkTime}) · ${escapeHtml(spot.arrondissementLabel)}</p>
      </div>
      <div class="popup-badges">
        ${isClosest ? badgeHtml('closest', 'La plus proche') : ''}
        ${placesBadge(spot)}
        ${widthBadge(spot, 'Élargie')}
        ${spot.isCompliant ? signage : ''}
      </div>
      <p class="popup-meta">${escapeHtml(meta)}</p>
      ${addressNoteHtml(spot)}
      <div class="popup-actions">
        ${navigationLinksHtml(spot, {
          waze: 'Waze',
          gmaps: 'Google Maps',
          apple: 'Plans',
          osm: 'OpenStreetMap',
        })}
      </div>
      ${copyButtonHtml(spot)}
    </div>`;
}

export function spotPinHtml(spot, isSelected, isClosest = false) {
  const wideClass = spot.isWide ? 'pmr-pin--wide' : '';
  const selectedClass = isSelected ? 'pmr-pin--selected' : '';
  const countBadge =
    spot.places > 1
      ? // Hidden: read, it would replace the whole name of the marker, which gives it too.
        `<span class="pmr-pin-count" aria-hidden="true">${escapeHtml(spot.places)}</span>`
      : '';
  const closestClass = isClosest ? ' pmr-pin--closest' : '';
  return `<div class="pmr-pin ${wideClass} ${selectedClass}${closestClass}">${WHEELCHAIR_SVG}${countBadge}</div>`;
}

export function originPinHtml(isGps) {
  return `<div class="origin-pin ${isGps ? '' : 'origin-pin--manual'}"><span class="origin-pin-pulse"></span><span class="origin-pin-core"></span></div>`;
}

export function emptyStateHtml({ title, message, actionLabel }) {
  const action = actionLabel
    ? `<button type="button" class="btn-secondary" id="empty-state-action">${escapeHtml(actionLabel)}</button>`
    : '';
  return `
    <li class="empty-state">
      <div class="empty-state-icon" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
        </svg>
      </div>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(message)}</p>
      ${action}
    </li>`;
}

export function loadingSkeletonHtml() {
  return `
    <li class="skeleton-card" aria-hidden="true">
      <div class="skeleton-line skeleton-line--title"></div>
      <div class="skeleton-line skeleton-line--sub"></div>
      <div class="skeleton-line skeleton-line--badges"></div>
    </li>`;
}

export function statusBannerHtml(message, actionLabels) {
  const buttons = actionLabels.map(
    (label, index) =>
      `<button type="button" class="btn-banner" data-banner-action="${index}">${escapeHtml(label)}</button>`
  );
  const actions = buttons.length
    ? `<div class="status-banner-actions">${buttons.join('')}</div>`
    : '';
  return `
    <div class="status-banner-body">
      <div>${escapeHtml(message)}</div>
      ${actions}
    </div>`;
}

export function suggestionHtml(place, index, isActive) {
  return `
    <li
      role="option"
      id="autocomplete-option-${index}"
      class="autocomplete-item ${isActive ? 'is-active' : ''}"
      aria-selected="${isActive}"
      data-ac-index="${index}"
    >
      <span class="autocomplete-item-icon" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
        </svg>
      </span>
      <span>
        <span class="autocomplete-item-main">${escapeHtml(place.label)}</span>
        <span class="autocomplete-item-sub">${escapeHtml(place.kind)}</span>
      </span>
    </li>`;
}
