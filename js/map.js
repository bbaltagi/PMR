/**
 * Interactive OpenStreetMap (Leaflet) map controller for PMR Paris.
 * Renders user/search center, search radius, custom PMR markers,
 * exact curb polygons (geo_shape), and spot popups.
 */

import { PARIS_CENTER } from './geo.js';
import { MissingMap } from './missing-map.js';
import { prefersReducedMotion } from './motion.js';
import { fitPopup } from './popup-fit.js';
import { STACKING, SpotMarkers } from './spot-markers.js';
import { originPinHtml } from './templates.js';
import { TILE_LAYERS } from './tile-layers.js';

const FIT_PADDING_PX = 36; // keeps the radius away from the edges of the map
const PAN_DURATION_S = 0.45;
const STREET_ZOOM = 17; // close enough to see the outline of a spot on the road
const INITIAL_ZOOM = 15;
// The closest zoom used to fit a radius, depending on its size.
const FIT_MAX_ZOOM = { upTo250m: 17, upTo500m: 16, wider: 15 };
const ORIGIN_PIN_SIZE_PX = 22; // same size as .origin-pin
const MOVED_AWAY_METERS = 160; // farther than this, offer to search the visible area
const LAYOUT_DELAY_MS = 60; // lets the map become visible before measuring it

/**
 * Leaflet draws the shapes itself: it needs the colors of the style sheet as plain values.
 */
function readColor(name) {
  return window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function createOriginIcon(isGps) {
  return L.divIcon({
    className: 'origin-pin-wrapper',
    html: originPinHtml(isGps),
    iconSize: [ORIGIN_PIN_SIZE_PX, ORIGIN_PIN_SIZE_PX],
    iconAnchor: [ORIGIN_PIN_SIZE_PX / 2, ORIGIN_PIN_SIZE_PX / 2],
  });
}

/**
 * Leaflet ignores the setting of the system: its animations are turned off when the map is made,
 * and the glide that brings a popup into view, which has no option, is turned off at each move.
 */
function createMap(containerId) {
  const animate = !prefersReducedMotion();
  const map = L.map(containerId, {
    center: [PARIS_CENTER.lat, PARIS_CENTER.lon],
    zoom: INITIAL_ZOOM,
    zoomControl: false,
    preferCanvas: true,
    zoomAnimation: animate,
    fadeAnimation: animate,
    markerZoomAnimation: animate,
    inertia: animate,
    // The controller follows the window itself: Leaflet would fire a late `moveend`, taken for a
    // move of the user.
    trackResize: false,
  });

  const panBy = map.panBy.bind(map);
  map.panBy = (offset, options) =>
    panBy(offset, prefersReducedMotion() ? { ...options, animate: false } : options);
  return map;
}

/**
 * Keeps the whole radius visible without zooming in too close on a small one.
 */
function maxZoomForRadius(radiusMeters) {
  if (radiusMeters <= 250) return FIT_MAX_ZOOM.upTo250m;
  return radiusMeters <= 500 ? FIT_MAX_ZOOM.upTo500m : FIT_MAX_ZOOM.wider;
}

class PmrMapController {
  isAvailable = true;

  /**
   * `controls` are the elements floating over the map: `topControls` and `bottomControls`.
   * `onSelectSpot` receives the spot whose popup the user opens, or `null` when they close it.
   * `onFocusLost` is called when the marker that had the focus, or its popup, leaves the map.
   */
  constructor(containerId, { controls, onSelectSpot, onMapMovedAway, onMapClickSearch, onFocusLost }) {
    this.controls = controls;
    this.onFocusLost = onFocusLost;
    this.onSelectSpot = onSelectSpot;
    this.onMapMovedAway = onMapMovedAway;
    this.onMapClickSearch = onMapClickSearch;

    this.map = createMap(containerId);

    this.zoomControl = L.control
      .zoom({ position: 'bottomright', zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' })
      .addTo(this.map);

    this.tileLayers = {
      osm: L.tileLayer(TILE_LAYERS.osm.url, TILE_LAYERS.osm.options),
      ign: L.tileLayer(TILE_LAYERS.ign.url, TILE_LAYERS.ign.options),
    };
    this.currentStyle = 'osm';
    this.tileLayers.osm.addTo(this.map);

    this.radiusLayer = L.layerGroup().addTo(this.map);
    this.polygonLayer = L.layerGroup().addTo(this.map);
    this.markersLayer = L.layerGroup().addTo(this.map);
    this.originLayer = L.layerGroup().addTo(this.map);

    this.colors = {
      primary: readColor('--color-primary'),
      wide: readColor('--color-wide'),
      manualOrigin: readColor('--color-manual-origin'),
    };
    this.spotMarkers = new SpotMarkers(this.markersLayer, {
      onPopupOpen: (spotId) => this.followOpenedPopup(spotId),
      onPopupClose: (spotId) => this.followClosedPopup(spotId),
      onPopupContent: (popup) =>
        fitPopup(popup, {
          ...this.controls,
          mapElement: this.map.getContainer(),
          zoomButtons: this.zoomControl.getContainer(),
        }),
    });
    this.selectedSpotId = null;
    this.lastOrigin = null;
    this.suppressMoveEvent = false;
    this.isAdjusting = false;
    this.isFlying = false; // on the way to a chosen spot
    this.pendingPopupId = null; // spot whose popup waits for the map to be still and displayed

    this.listenToMap();
  }

  listenToMap() {
    this.map.on('moveend', () => {
      // An adjustment says nothing about the user, nor about a movement still under way.
      if (this.isAdjusting) return;
      this.isFlying = false;
      // A move the app asked for is not the user looking elsewhere.
      const isFromUser = !this.suppressMoveEvent;
      this.suppressMoveEvent = false;
      if (isFromUser) this.offerIfMovedAway();
      this.showPendingPopup();
    });
    // Leaflet moves the map by itself to bring a popup into view.
    this.map.on('autopanstart', () => {
      this.suppressMoveEvent = true;
    });
    window.addEventListener('resize', () => this.applyNewSize());

    // Long-press / right-click on map to search that exact location
    this.map.on('contextmenu', (evt) => {
      this.onMapClickSearch?.({ lat: evt.latlng.lat, lon: evt.latlng.lng });
    });

    // Show curb polygons automatically when zoomed in close
    this.map.on('zoomend', () => {
      this.renderVisiblePolygons();
    });
  }

  followOpenedPopup(spotId) {
    this.pendingPopupId = null; // or it would open again, over what the user did with it
    if (spotId !== this.selectedSpotId) this.onSelectSpot?.(spotId);
  }

  /** The app closes a popup only after the selection has left its spot: this one is the user's. */
  followClosedPopup(spotId) {
    if (spotId === this.selectedSpotId) this.onSelectSpot?.(null);
  }

  offerIfMovedAway() {
    if (!this.lastOrigin) return;
    const center = this.map.getCenter();
    const movedMeters = this.map.distance(
      [this.lastOrigin.lat, this.lastOrigin.lon],
      [center.lat, center.lng]
    );
    if (movedMeters > MOVED_AWAY_METERS) {
      this.onMapMovedAway?.({ lat: center.lat, lon: center.lng });
    }
  }

  setTileStyle(styleKey) {
    if (!this.tileLayers[styleKey] || styleKey === this.currentStyle) return;
    this.map.removeLayer(this.tileLayers[this.currentStyle]);
    this.tileLayers[styleKey].addTo(this.map);
    this.currentStyle = styleKey;
  }

  getCenter() {
    const c = this.map.getCenter();
    return { lat: c.lat, lon: c.lng };
  }

  invalidateSize() {
    setTimeout(() => this.applyNewSize(), LAYOUT_DELAY_MS);
  }

  applyNewSize() {
    this.adjustView(() => this.map.invalidateSize());
    // A wider window may bring back a map that was hidden. Once the adjustment is over: opening
    // the popup may move the map at once.
    this.showPendingPopup();
  }

  /** Runs a change of the view whose `moveend` events, fired at once, are not moves of the user. */
  adjustView(change) {
    this.isAdjusting = true;
    change();
    this.isAdjusting = false;
  }

  /**
   * Ends a movement under way before starting another, which would otherwise take its `moveend`
   * for its own. Not `map.stop()`, which may animate the zoom back to a whole level.
   */
  stopMoving() {
    this.isFlying = false; // a flight cut short says nothing
    this.adjustView(() =>
      this.map.setView(this.map.getCenter(), this.map.getZoom(), { animate: false })
    );
  }

  setOrigin({ lat, lon, isGps }, { radiusMeters, fitToRadius }) {
    this.lastOrigin = { lat, lon };
    this.originLayer.clearLayers();
    this.radiusLayer.clearLayers();

    const color = isGps ? this.colors.primary : this.colors.manualOrigin;
    L.circle([lat, lon], {
      radius: radiusMeters,
      color,
      weight: 1.5,
      opacity: 0.55,
      fillColor: color,
      fillOpacity: 0.06,
      dashArray: '6 6',
      interactive: false,
    }).addTo(this.radiusLayer);

    L.marker([lat, lon], {
      icon: createOriginIcon(isGps),
      zIndexOffset: STACKING.origin,
      // It only shows a place: neither a button for screen readers nor a stop for the keyboard.
      interactive: false,
      keyboard: false,
    }).addTo(this.originLayer);

    if (fitToRadius) this.fitRadius(lat, lon, radiusMeters);
  }

  fitRadius(lat, lon, radiusMeters) {
    this.suppressMoveEvent = true;
    this.map.fitBounds(L.latLng(lat, lon).toBounds(radiusMeters * 2), {
      padding: [FIT_PADDING_PX, FIT_PADDING_PX],
      maxZoom: maxZoomForRadius(radiusMeters),
      animate: !prefersReducedMotion(),
    });
  }

  renderSpots(spots, selectedSpotId) {
    const previousSelectedId = this.selectedSpotId;
    this.selectedSpotId = selectedSpotId;
    if (this.pendingPopupId !== selectedSpotId) this.pendingPopupId = null;
    // Before any popup is closed: without its fade, it leaves the page and the focus with it.
    const losesFocus = this.spotMarkers.show(spots, selectedSpotId);
    if (selectedSpotId !== previousSelectedId) {
      this.map.closePopup();
      this.spotMarkers.highlight(previousSelectedId, false);
      this.spotMarkers.highlight(selectedSpotId, true);
    }
    this.renderVisiblePolygons();
    if (losesFocus) this.onFocusLost?.();
  }

  selectSpot(spotId, { panToSpot, openPopup }) {
    this.spotMarkers.highlight(this.selectedSpotId, false);
    this.selectedSpotId = spotId;
    this.spotMarkers.highlight(spotId, true);

    const spot = this.spotMarkers.spotsById.get(spotId);
    this.pendingPopupId = null; // the movement stopped below must not open a popup
    if (spot && panToSpot) this.stopMoving();
    this.pendingPopupId = spot && openPopup ? spotId : null;
    if (this.pendingPopupId) this.map.closePopup();
    if (spot && panToSpot) {
      this.suppressMoveEvent = true;
      const targetZoom = Math.max(this.map.getZoom(), STREET_ZOOM);
      this.moveTo([spot.lat, spot.lon], targetZoom);
    } else {
      this.showPendingPopup();
    }

    this.renderVisiblePolygons();
  }

  /** A phone on the list does not display the map. */
  isDisplayed() {
    return this.map.getContainer().clientWidth > 0;
  }

  /**
   * Leaflet can only place a popup in view on a map that is displayed and no longer moving.
   */
  showPendingPopup() {
    // The window may be resized while the map flies.
    if (!this.pendingPopupId || this.isFlying || !this.isDisplayed()) return;
    const marker = this.spotMarkers.markersById.get(this.pendingPopupId);
    this.pendingPopupId = null;
    marker?.openPopup();
  }

  moveTo(position, zoom) {
    // Without an animation on a hidden map, which would otherwise still run when it shows.
    if (prefersReducedMotion() || !this.isDisplayed()) this.map.setView(position, zoom, { animate: false });
    else {
      this.isFlying = true;
      this.map.flyTo(position, zoom, { duration: PAN_DURATION_S });
    }
  }

  renderVisiblePolygons() {
    this.polygonLayer.clearLayers();
    const zoom = this.map.getZoom();

    for (const spot of this.spotMarkers.spotsById.values()) {
      const isSelected = spot.id === this.selectedSpotId;
      if (!spot.geoShape || (!isSelected && zoom < STREET_ZOOM)) continue;

      this.drawPolygon(spot, isSelected);
    }
  }

  drawPolygon(spot, isSelected) {
    const color = spot.isWide ? this.colors.wide : this.colors.primary;
    try {
      L.geoJSON(spot.geoShape, {
        style: {
          color,
          weight: isSelected ? 3 : 2,
          fillColor: color,
          fillOpacity: isSelected ? 0.36 : 0.22,
        },
        interactive: false,
      }).addTo(this.polygonLayer);
    } catch {
      // A malformed shape in the open data only costs its own outline: the spot keeps its marker,
      // and the error must not reach the search, which would report the service as unreachable.
    }
  }
}

/**
 * The map of the page, or a stand-in when Leaflet, loaded from a CDN, is missing.
 */
export function createMapController(containerId, options) {
  return typeof L === 'undefined' ? new MissingMap() : new PmrMapController(containerId, options);
}
