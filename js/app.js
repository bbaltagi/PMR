/**
 * Entry point: connects the buttons of the page, the GPS and the shared links to the search.
 */

import { AddressSearch } from './autocomplete.js';
import { connectCompass } from './compass.js';
import { isWithinParis } from './geo.js';
import { getGpsPosition } from './geolocation.js';
import { NO_ADDRESS_MESSAGE } from './messages.js';
import { notify, showBanner } from './results-view.js';
import {
  hasSearch,
  loadMoreSpots,
  mapController,
  onSearchStart,
  restoreRadius,
  revealSelectedSpot,
  searchAround,
  searchParisCenter,
  searchVisibleArea,
  selectClosestSpot,
  setFilter,
  setRadius,
} from './search.js';
import { pointToOpen } from './startup.js';
import { keepTabInside, setButtonUnavailable, setPressedButtons } from './ui.js';

// A click made by a screen reader comes without a pointer, and a dictated text without a key.
const FIRST_ACTIONS = ['pointerdown', 'wheel', 'click', 'keydown', 'input'];

const appShell = document.getElementById('app-shell');
const btnLocate = document.getElementById('btn-locate');
const locateLabel = document.getElementById('locate-label');
const infoModal = document.getElementById('info-modal');
const btnOpenInfo = document.getElementById('btn-open-info');
const btnCloseInfo = document.getElementById('btn-close-info');
// What an open modal window takes out of reach, virtual cursors of screen readers included.
const behindModal = document.querySelectorAll('.skip-links, #app-shell, .mobile-view-toggle');

let gpsRequest = null; // AbortController of the last click on « Me localiser »

const addressSearch = new AddressSearch({
  onSubmit: abandonGpsRequest,
  onChoose: ({ lat, lon, label }) => searchAround({ lat, lon, label }),
  onNoResult: () => notify(NO_ADDRESS_MESSAGE),
  onError: () => notify('La recherche d’adresse a échoué. Réessayez dans un instant.'),
});

const compass = connectCompass(mapController);

/* ==========================================================================
   Geolocation
   ========================================================================== */
function setLocateLoading(isLoading) {
  btnLocate.classList.toggle('is-loading', isLoading);
  setButtonUnavailable(btnLocate, isLoading);
  locateLabel.textContent = isLoading ? 'Localisation en cours…' : 'Me localiser';
}

/**
 * The browser cannot cancel a position request: its answer is ignored once abandoned.
 */
function abandonGpsRequest() {
  gpsRequest?.abort();
  setLocateLoading(false);
}

async function locateUser() {
  if (btnLocate.getAttribute('aria-disabled') === 'true') return; // already locating
  addressSearch.close(); // an address still being looked up must not replace the position
  gpsRequest = new AbortController();
  const { signal } = gpsRequest;
  setLocateLoading(true);
  try {
    const position = await getGpsPosition();
    if (!signal.aborted) searchAroundGps(position);
  } catch (err) {
    if (!signal.aborted) showBanner({ type: 'warn', message: err.message });
  } finally {
    // Once abandoned, the button is already reset, or waits for a newer request.
    if (!signal.aborted) setLocateLoading(false);
  }
}

/**
 * Uses the GPS at startup when the user has already allowed it, unless they start using
 * the page before the position is known.
 */
async function locateUserIfAllowed() {
  let hasActed = false;
  const noteAction = () => {
    hasActed = true;
  };
  FIRST_ACTIONS.forEach((type) => {
    document.addEventListener(type, noteAction, { capture: true, once: true });
  });
  try {
    const permission = await navigator.permissions?.query({ name: 'geolocation' });
    if (permission?.state !== 'granted') return;
    const position = await getGpsPosition();
    if (!hasActed) searchAroundGps(position);
  } catch {
    // The user asked for nothing: stay on the default area without a message.
  } finally {
    FIRST_ACTIONS.forEach((type) => {
      document.removeEventListener(type, noteAction, { capture: true });
    });
  }
}

function searchAroundGps({ lat, lon }) {
  compass.followGps();
  if (!isWithinParis(lat, lon)) {
    showOutsideParis();
    return;
  }
  addressSearch.clear();
  notify('Position GPS trouvée');
  searchAround({ lat, lon, label: 'Ma position GPS', isGps: true });
}

function showOutsideParis() {
  showBanner({
    type: 'warn',
    message:
      'Votre position GPS semble en dehors de Paris. Les données Open Data Paris couvrent uniquement Paris intra-muros (4 666 emplacements PMR).',
    actions: [
      { label: 'Explorer Paris Centre', onClick: () => searchParisCenter() },
      { label: 'Rechercher une adresse', onClick: () => addressSearch.focus() },
    ],
  });
  if (!hasSearch()) searchParisCenter({ keepBanner: true });
}

/* ==========================================================================
   Page controls
   ========================================================================== */
function onEachClick(selector, handler) {
  document.querySelectorAll(selector).forEach((btn) => {
    btn.addEventListener('click', () => handler(btn.dataset));
  });
}

function setMobileView(view) {
  appShell.dataset.mobileView = view;
  setPressedButtons('.mobile-toggle-btn', (btn) => btn.dataset.mobileViewBtn === view);
  compass.refresh(); // the sensors stop while the map is hidden
  if (view === 'list') {
    revealSelectedSpot();
    return;
  }
  // A page too short for its text scrolls: the map may be out of the window.
  document.getElementById('map').scrollIntoView({ block: 'nearest' });
  mapController.invalidateSize();
}

function setTileStyle(style) {
  mapController.setTileStyle(style);
  setPressedButtons('.tile-btn', (btn) => btn.dataset.tileStyle === style);
}

/** The target of a skip link may be in the view that a phone does not show. */
function connectSkipLinks() {
  document.querySelectorAll('[data-skip-view]').forEach((link) => {
    link.addEventListener('click', (evt) => {
      evt.preventDefault(); // the address keeps the search only
      setMobileView(link.dataset.skipView);
      document.querySelector(link.getAttribute('href')).focus();
    });
  });
}

/** On a phone, the radius and filters fold to leave their room to the map. */
function connectControlsToggle() {
  const toggle = document.getElementById('btn-controls');
  toggle.addEventListener('click', () => {
    const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!isExpanded));
  });
}

function setInfoModalOpen(isOpen) {
  // Not showModal(): the page itself makes the rest inert and handles Escape and Tab.
  infoModal.open = isOpen;
  infoModal.hidden = !isOpen;
  // Before the focus moves: an inert button refuses it.
  behindModal.forEach((element) => element.toggleAttribute('inert', isOpen));
  (isOpen ? btnCloseInfo : btnOpenInfo).focus();
}

function connectControls() {
  btnLocate.addEventListener('click', locateUser);
  document.getElementById('btn-search-area').addEventListener('click', searchVisibleArea);
  document.getElementById('btn-closest').addEventListener('click', selectClosestSpot);
  document.getElementById('btn-load-more').addEventListener('click', loadMoreSpots);

  onEachClick('.radius-btn', ({ radius }) => setRadius(Number(radius)));
  onEachClick('.filter-chip', ({ filter }) => setFilter(filter));
  onEachClick('.tile-btn', ({ tileStyle }) => setTileStyle(tileStyle));
  onEachClick('.mobile-toggle-btn', ({ mobileViewBtn }) => setMobileView(mobileViewBtn));
  connectSkipLinks();
  connectControlsToggle();

  btnOpenInfo.addEventListener('click', () => setInfoModalOpen(true));
  btnCloseInfo.addEventListener('click', () => setInfoModalOpen(false));
  infoModal.addEventListener('click', (evt) => {
    if (evt.target === infoModal) setInfoModalOpen(false);
  });
  document.addEventListener('keydown', (evt) => {
    if (infoModal.hidden) return;
    if (evt.key === 'Escape') setInfoModalOpen(false);
    else if (evt.key === 'Tab') keepTabInside(infoModal, evt);
  });
}

/* ==========================================================================
   Startup
   ========================================================================== */
function start() {
  connectControls();
  // A late address or GPS position must not replace a search started meanwhile.
  onSearchStart(() => {
    addressSearch.close();
    abandonGpsRequest();
  });

  const params = new URLSearchParams(window.location.search);
  restoreRadius(Number(params.get('r')));

  const point = pointToOpen(params, window.history.state);
  if (point) searchAround(point);
  else {
    // Load Paris Centre immediately so the user never faces an empty map
    searchParisCenter();
    locateUserIfAllowed();
  }
  if (!mapController.isAvailable) reportMissingMap(); // after the search, which hides the banner
}

function reportMissingMap() {
  showBanner({
    type: 'error',
    message:
      'La carte n’a pas pu être chargée. La liste des places reste disponible ; rechargez la page pour réessayer.',
  });
}

start();
