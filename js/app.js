/**
 * Main application orchestration for PMR Paris.
 * Connects geolocation, IGN Paris address autocomplete, Open Data Paris API,
 * Leaflet/OpenStreetMap map controller, and accessible UI controls.
 */

import {
  PARIS_CENTER,
  fetchClosestPmrSpot,
  fetchNearbyPmrSpots,
  formatDistance,
  isWithinParis,
  searchParisPlaces,
} from './api.js';
import { filterSpots } from './filters.js';
import { PmrMapController } from './map.js';
import {
  renderAutocomplete,
  renderLoadingSkeletons,
  renderSpotsList,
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
  loading: false,
  searchFailed: false, // the last search ended in an error: its result is unknown
  loadingMore: false,
  mobileView: 'map', // 'map' | 'list'
};

let fetchAbortController = null;
let acAbortController = null;
let acDebounceTimer = null;
let acResults = [];
let acActiveIndex = -1;

// DOM references
const appShell = document.getElementById('app-shell');
const btnLocate = document.getElementById('btn-locate');
const locateLabel = document.getElementById('locate-label');
const searchInput = document.getElementById('search-input');
const searchClearBtn = document.getElementById('search-clear-btn');
const autocompleteList = document.getElementById('autocomplete-list');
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
const infoModal = document.getElementById('info-modal');
const btnOpenInfo = document.getElementById('btn-open-info');
const btnCloseInfo = document.getElementById('btn-close-info');

// Initialize Leaflet map
const mapController = new PmrMapController('map', {
  onSelectSpot: (spotId, { fromMap } = {}) => {
    selectSpot(spotId, { panToSpot: !fromMap, openPopup: !fromMap, scrollList: fromMap });
  },
  onMapMovedAway: () => {
    btnSearchArea.hidden = false;
  },
  onMapClickSearch: ({ lat, lon }) => {
    searchAround({
      lat,
      lon,
      label: 'Point sélectionné sur la carte',
      isGps: false,
      fitToRadius: false,
    });
  },
});

function announce(text) {
  srLive.textContent = '';
  requestAnimationFrame(() => {
    srLive.textContent = text;
  });
}

function getFilteredSpots() {
  return filterSpots(state.allSpots, state.filter);
}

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

function renderResults() {
  const filtered = getFilteredSpots();
  const totalSpaces = filtered.reduce((acc, s) => acc + s.places, 0);

  // If selected spot is no longer in filtered list, clear selection
  if (state.selectedSpotId && !filtered.some((s) => s.id === state.selectedSpotId)) {
    state.selectedSpotId = null;
  }

  const radiusLabel =
    state.radiusMeters >= 1000
      ? `${state.radiusMeters / 1000} km`
      : `${state.radiusMeters} m`;

  if (state.searchFailed) {
    resultsCountEl.textContent = 'Recherche impossible';
  } else if (state.filter === 'all' && state.totalCount > state.allSpots.length) {
    resultsCountEl.innerHTML = `<strong>${filtered.length}</strong> sur ${state.totalCount} emplacements (${totalSpaces} places · ${radiusLabel})`;
  } else {
    resultsCountEl.innerHTML = `<strong>${filtered.length}</strong> emplacement${filtered.length > 1 ? 's' : ''} · ${totalSpaces} place${totalSpaces > 1 ? 's' : ''} (${radiusLabel})`;
  }

  searchOriginPill.textContent = state.origin.label;
  searchOriginPill.title = state.origin.label;
  mobileListCount.textContent = state.searchFailed ? '–' : String(filtered.length);

  let emptyState = null;
  if (!filtered.length) {
    if (state.searchFailed) {
      // Nothing is known about this area: do not claim that it has no spot.
      emptyState = {
        title: 'Recherche impossible',
        message: 'Les places PMR autour de ce point n’ont pas pu être chargées.',
      };
    } else if (state.allSpots.length > 0 && state.filter !== 'all') {
      emptyState = {
        title: 'Aucune place avec ce filtre',
        message: `${state.allSpots.length} emplacements PMR existent dans ce rayon, mais aucun ne correspond au filtre actif.`,
        actionLabel: 'Afficher toutes les places',
        onAction: () => setFilter('all'),
      };
    } else if (state.radiusMeters < 2000) {
      const nextRadius = state.radiusMeters < 500 ? 500 : state.radiusMeters < 1000 ? 1000 : 2000;
      emptyState = {
        title: 'Aucune place PMR dans ce rayon',
        message: `Aucun emplacement GIG/GIC n’a été trouvé à moins de ${radiusLabel} de ce point.`,
        actionLabel: `Élargir à ${nextRadius >= 1000 ? `${nextRadius / 1000} km` : `${nextRadius} m`}`,
        onAction: () => setRadius(nextRadius),
      };
    } else {
      emptyState = {
        title: 'Aucune place PMR trouvée',
        message: 'Ce point semble éloigné des voies couvertes par Open Data Paris (Paris intra-muros).',
        actionLabel: 'Revenir à Paris Centre',
        onAction: () => searchAround({ ...PARIS_CENTER, isGps: false, fitToRadius: true }),
      };
    }
  }

  renderSpotsList(spotsListEl, filtered, {
    selectedSpotId: state.selectedSpotId,
    onSelectSpot: (spotId) => {
      const toggleOff = state.selectedSpotId === spotId;
      if (toggleOff) {
        state.selectedSpotId = null;
        renderResults();
        return;
      }
      selectSpot(spotId, { panToSpot: true, openPopup: true, scrollList: false });
    },
    onCopyAddress: copyAddressToClipboard,
    emptyState,
  });

  mapController.renderSpots(filtered, state.selectedSpotId);

  const hasMore = state.allSpots.length < state.totalCount;
  loadMoreWrap.hidden = !hasMore;
  if (hasMore) {
    const remaining = state.totalCount - state.allSpots.length;
    btnLoadMore.textContent = `Charger plus d’emplacements (${remaining} restants)`;
    btnLoadMore.disabled = state.loadingMore;
  }

  announce(
    state.searchFailed
      ? `La recherche de places PMR autour de ${state.origin.label} a échoué`
      : `${filtered.length} emplacements PMR trouvés autour de ${state.origin.label}`
  );
}

function selectSpot(spotId, { panToSpot = true, openPopup = true, scrollList = false } = {}) {
  state.selectedSpotId = spotId;
  const filtered = getFilteredSpots();

  renderSpotsList(spotsListEl, filtered, {
    selectedSpotId: state.selectedSpotId,
    onSelectSpot: (id) => {
      if (state.selectedSpotId === id) {
        state.selectedSpotId = null;
        renderResults();
        return;
      }
      selectSpot(id, { panToSpot: true, openPopup: true, scrollList: false });
    },
    onCopyAddress: copyAddressToClipboard,
  });

  mapController.selectSpot(spotId, { panToSpot, openPopup });

  if (scrollList) {
    const card = spotsListEl.querySelector(`[data-spot-id="${CSS.escape(spotId)}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function copyAddressToClipboard(address) {
  try {
    await navigator.clipboard.writeText(address);
    showToast(toastEl, 'Adresse copiée dans le presse-papiers');
  } catch {
    showToast(toastEl, address);
  }
}

async function searchAround({
  lat,
  lon,
  label,
  isGps = false,
  fitToRadius = true,
  keepBanner = false,
}) {
  if (fetchAbortController) {
    fetchAbortController.abort();
  }
  fetchAbortController = new AbortController();
  const { signal } = fetchAbortController;

  state.origin = { lat, lon, label, isGps };
  state.selectedSpotId = null;
  state.loading = true;
  state.searchFailed = false;
  btnSearchArea.hidden = true;
  loadMoreWrap.hidden = true;

  if (!keepBanner) {
    showStatusBanner(statusBanner, null);
  }

  updateUrlParams();
  mapController.setOrigin(lat, lon, state.radiusMeters, isGps, fitToRadius);
  renderLoadingSkeletons(spotsListEl, 5);
  resultsCountEl.textContent = 'Recherche des places PMR…';
  searchOriginPill.textContent = label;

  try {
    const { totalCount, spots } = await fetchNearbyPmrSpots({
      lat,
      lon,
      radiusMeters: state.radiusMeters,
      limit: PAGE_SIZE,
      offset: 0,
      signal,
    });

    if (signal.aborted) return;

    state.allSpots = spots;
    state.totalCount = totalCount;
    state.loading = false;

    // If zero spots found, look up closest Paris spot to guide the user
    if (spots.length === 0 && !keepBanner) {
      const closest = await fetchClosestPmrSpot(lat, lon, signal).catch(() => null);
      if (closest && !signal.aborted) {
        showStatusBanner(statusBanner, {
          type: 'info',
          message: `La place PMR parisienne la plus proche se situe à ${formatDistance(closest.distanceMeters)} (${closest.addressLine}).`,
          actions: [
            {
              label: 'Centrer sur cette place',
              onClick: () =>
                searchAround({
                  lat: closest.lat,
                  lon: closest.lon,
                  label: closest.addressLine,
                  isGps: false,
                  fitToRadius: true,
                }),
            },
          ],
        });
      }
    }

    renderResults();
  } catch (err) {
    if (err.name === 'AbortError') return;
    state.loading = false;
    state.searchFailed = true;
    state.allSpots = [];
    state.totalCount = 0;
    showStatusBanner(statusBanner, {
      type: 'error',
      message:
        'Impossible de contacter Open Data Paris pour le moment. Vérifiez votre connexion et réessayez.',
      actions: [
        {
          label: 'Réessayer',
          onClick: () => searchAround({ lat, lon, label, isGps, fitToRadius }),
        },
      ],
    });
    renderResults();
  }
}

async function loadMoreSpots() {
  if (state.loadingMore || state.allSpots.length >= state.totalCount) return;
  state.loadingMore = true;
  btnLoadMore.disabled = true;
  btnLoadMore.textContent = 'Chargement…';

  try {
    const { spots } = await fetchNearbyPmrSpots({
      lat: state.origin.lat,
      lon: state.origin.lon,
      radiusMeters: state.radiusMeters,
      limit: PAGE_SIZE,
      offset: state.allSpots.length,
    });

    const seen = new Set(state.allSpots.map((s) => s.id));
    for (const s of spots) {
      if (!seen.has(s.id)) {
        state.allSpots.push(s);
        seen.add(s.id);
      }
    }
  } catch {
    showToast(toastEl, 'Erreur lors du chargement des emplacements suivants');
  } finally {
    state.loadingMore = false;
    renderResults();
  }
}

function setRadius(meters) {
  if (state.radiusMeters === meters) return;
  state.radiusMeters = meters;

  document.querySelectorAll('.radius-btn').forEach((btn) => {
    const active = Number(btn.dataset.radius) === meters;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  searchAround({
    ...state.origin,
    fitToRadius: true,
  });
}

function setFilter(filterKey) {
  state.filter = filterKey;
  document.querySelectorAll('.filter-chip').forEach((chip) => {
    const active = chip.dataset.filter === filterKey;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  renderResults();
}

function setMobileView(view) {
  state.mobileView = view;
  appShell.dataset.mobileView = view;

  document.querySelectorAll('.mobile-toggle-btn').forEach((btn) => {
    const active = btn.dataset.mobileViewBtn === view;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (view === 'map') {
    mapController.invalidateSize();
  }
}

function setLocateLoading(isLoading) {
  btnLocate.classList.toggle('is-loading', isLoading);
  btnLocate.disabled = isLoading;
  locateLabel.textContent = isLoading ? 'Localisation en cours…' : 'Me localiser';
}

function requestGeolocation({ silentOnError = false } = {}) {
  if (!('geolocation' in navigator)) {
    if (!silentOnError) {
      showStatusBanner(statusBanner, {
        type: 'warn',
        message:
          'Votre navigateur ne prend pas en charge la géolocalisation. Saisissez une adresse parisienne ci-dessus.',
      });
    }
    return;
  }

  if (!silentOnError) {
    setLocateLoading(true);
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      setLocateLoading(false);
      const { latitude: lat, longitude: lon } = position.coords;

      if (!isWithinParis(lat, lon)) {
        showStatusBanner(statusBanner, {
          type: 'warn',
          message:
            'Votre position GPS semble en dehors de Paris. Les données Open Data Paris couvrent uniquement Paris intra-muros (4 666 emplacements PMR).',
          actions: [
            {
              label: 'Explorer Paris Centre',
              onClick: () => searchAround({ ...PARIS_CENTER, isGps: false, fitToRadius: true }),
            },
            {
              label: 'Rechercher une adresse',
              onClick: () => searchInput.focus(),
            },
          ],
        });
        if (!state.allSpots.length) {
          searchAround({ ...PARIS_CENTER, isGps: false, fitToRadius: true, keepBanner: true });
        }
        return;
      }

      searchInput.value = '';
      searchClearBtn.hidden = true;
      showToast(toastEl, 'Position GPS trouvée');
      searchAround({
        lat,
        lon,
        label: 'Ma position GPS',
        isGps: true,
        fitToRadius: true,
      });
    },
    (error) => {
      setLocateLoading(false);
      if (silentOnError) return;

      let msg = 'Impossible d’obtenir votre position GPS.';
      if (error.code === error.PERMISSION_DENIED) {
        msg =
          'Accès à la géolocalisation refusé. Autorisez la localisation dans votre navigateur ou recherchez une adresse à Paris.';
      } else if (error.code === error.TIMEOUT) {
        msg = 'Délai dépassé lors de la localisation GPS. Réessayez ou saisissez une adresse.';
      }

      showStatusBanner(statusBanner, {
        type: 'warn',
        message: msg,
      });
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    }
  );
}

/* ==========================================================================
   Address & POI Autocomplete (IGN Géoplateforme — Paris)
   ========================================================================== */
function closeAutocomplete() {
  acResults = [];
  acActiveIndex = -1;
  autocompleteList.hidden = true;
  autocompleteList.innerHTML = '';
  searchInput.setAttribute('aria-expanded', 'false');
}

function chooseAutocompletePlace(place) {
  searchInput.value = place.label;
  searchClearBtn.hidden = false;
  closeAutocomplete();

  searchAround({
    lat: place.lat,
    lon: place.lon,
    label: place.label,
    isGps: false,
    fitToRadius: true,
  });
}

searchInput.addEventListener('input', () => {
  const query = searchInput.value.trim();
  searchClearBtn.hidden = query.length === 0;

  clearTimeout(acDebounceTimer);
  if (acAbortController) acAbortController.abort();

  if (query.length < 3) {
    closeAutocomplete();
    return;
  }

  acDebounceTimer = setTimeout(async () => {
    acAbortController = new AbortController();
    try {
      const results = await searchParisPlaces(query, acAbortController.signal);
      acResults = results;
      acActiveIndex = results.length ? 0 : -1;
      renderAutocomplete(autocompleteList, acResults, acActiveIndex, chooseAutocompletePlace);
      searchInput.setAttribute('aria-expanded', results.length ? 'true' : 'false');
    } catch (err) {
      if (err.name !== 'AbortError') {
        closeAutocomplete();
      }
    }
  }, 220);
});

searchInput.addEventListener('keydown', (evt) => {
  if (autocompleteList.hidden || !acResults.length) {
    if (evt.key === 'Enter' && searchInput.value.trim().length >= 3) {
      evt.preventDefault();
      searchParisPlaces(searchInput.value.trim())
        .then((res) => {
          if (res.length) chooseAutocompletePlace(res[0]);
          else showToast(toastEl, 'Aucune adresse trouvée à Paris');
        })
        .catch(() => {});
    }
    return;
  }

  if (evt.key === 'ArrowDown') {
    evt.preventDefault();
    acActiveIndex = (acActiveIndex + 1) % acResults.length;
    renderAutocomplete(autocompleteList, acResults, acActiveIndex, chooseAutocompletePlace);
  } else if (evt.key === 'ArrowUp') {
    evt.preventDefault();
    acActiveIndex = (acActiveIndex - 1 + acResults.length) % acResults.length;
    renderAutocomplete(autocompleteList, acResults, acActiveIndex, chooseAutocompletePlace);
  } else if (evt.key === 'Enter') {
    evt.preventDefault();
    const target = acResults[acActiveIndex] || acResults[0];
    if (target) chooseAutocompletePlace(target);
  } else if (evt.key === 'Escape') {
    closeAutocomplete();
  }
});

searchInput.addEventListener('blur', () => {
  setTimeout(closeAutocomplete, 160);
});

searchClearBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchClearBtn.hidden = true;
  closeAutocomplete();
  searchInput.focus();
});

/* ==========================================================================
   Event Listeners Wiring
   ========================================================================== */
btnLocate.addEventListener('click', () => requestGeolocation({ silentOnError: false }));

document.querySelectorAll('.radius-btn').forEach((btn) => {
  btn.addEventListener('click', () => setRadius(Number(btn.dataset.radius)));
});

document.querySelectorAll('.filter-chip').forEach((chip) => {
  chip.addEventListener('click', () => setFilter(chip.dataset.filter));
});

btnSearchArea.addEventListener('click', () => {
  const center = mapController.getCenter();
  searchAround({
    lat: center.lat,
    lon: center.lon,
    label: 'Zone affichée sur la carte',
    isGps: false,
    fitToRadius: false,
  });
});

document.querySelectorAll('.tile-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const style = btn.dataset.tileStyle;
    mapController.setTileStyle(style);
    document.querySelectorAll('.tile-btn').forEach((b) => {
      const active = b.dataset.tileStyle === style;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  });
});

document.querySelectorAll('.mobile-toggle-btn').forEach((btn) => {
  btn.addEventListener('click', () => setMobileView(btn.dataset.mobileViewBtn));
});

btnLoadMore.addEventListener('click', loadMoreSpots);

// Info modal handlers
function openInfoModal() {
  infoModal.hidden = false;
  btnCloseInfo.focus();
}

function closeInfoModal() {
  infoModal.hidden = true;
  btnOpenInfo.focus();
}

btnOpenInfo.addEventListener('click', openInfoModal);
btnCloseInfo.addEventListener('click', closeInfoModal);
infoModal.addEventListener('click', (evt) => {
  if (evt.target === infoModal) closeInfoModal();
});
document.addEventListener('keydown', (evt) => {
  if (evt.key === 'Escape' && !infoModal.hidden) {
    closeInfoModal();
  }
});

/* ==========================================================================
   Initial Boot
   ========================================================================== */
function boot() {
  const params = new URLSearchParams(window.location.search);
  const paramLat = Number(params.get('lat'));
  const paramLon = Number(params.get('lon'));
  const paramRadius = Number(params.get('r'));

  if ([250, 500, 1000, 2000].includes(paramRadius)) {
    state.radiusMeters = paramRadius;
    document.querySelectorAll('.radius-btn').forEach((btn) => {
      const active = Number(btn.dataset.radius) === paramRadius;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  if (Number.isFinite(paramLat) && Number.isFinite(paramLon) && paramLat !== 0 && paramLon !== 0) {
    searchAround({
      lat: paramLat,
      lon: paramLon,
      label: 'Position partagée',
      isGps: false,
      fitToRadius: true,
    });
    return;
  }

  // Load Paris Centre immediately so the user never faces an empty map
  searchAround({
    ...PARIS_CENTER,
    isGps: false,
    fitToRadius: true,
  });

  // If browser geolocation permission is already granted, immediately refine to user GPS
  if (navigator.permissions?.query) {
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((perm) => {
        if (perm.state === 'granted') {
          requestGeolocation({ silentOnError: true });
        }
      })
      .catch(() => {});
  }
}

boot();
