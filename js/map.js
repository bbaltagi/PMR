/**
 * Interactive OpenStreetMap (Leaflet) map controller for PMR Paris.
 * Renders user/search center, search radius, custom PMR markers,
 * exact curb polygons (geo_shape), and spot popups.
 */

import { PARIS_CENTER, maxZoomForRadius } from './geo.js';
import { MissingMap } from './missing-map.js';
import { prefersReducedMotion } from './motion.js';
import { fitPopup } from './popup-fit.js';
import { STACKING, SpotMarkers } from './spot-markers.js';
import { drawSpotOutlines } from './spot-outlines.js';
import { originPinHtml } from './templates.js';
import { TILE_LAYERS } from './tile-layers.js';

const FIT_PADDING_PX = 36; // keeps the radius away from the edges of the map
const PAN_DURATION_S = 0.45;
const STREET_ZOOM = 17; // close enough to see the outline of a spot on the road
const INITIAL_ZOOM = 15;
const MIN_ZOOM = 11; // the whole city and its surroundings: the app has nothing to show farther out
const ORIGIN_PIN_SIZE_PX = 22; // same size as .origin-pin
const MOVED_AWAY_METERS = 160; // farther than this, offer to search the visible area
// A zoom around the centre leaves it in place, give or take the rounding to whole pixels.
const PANNED_METERS = 5;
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
    minZoom: MIN_ZOOM,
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

class PmrMapController {
  isAvailable = true;

  /**
   * `controls` are the elements floating over the map: `topControls`, and the list of
   * `bottomControls`, to which the map adds its own credits.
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
      onPopupContent: (popup) => this.preparePopup(popup),
    });
    this.selectedSpotId = null;
    this.lastOrigin = null;
    this.suppressMoveEvent = false;
    this.isAdjusting = false;
    this.isFlying = false; // on the way to a chosen spot
    this.pendingPopupId = null; // spot whose popup waits for the map to be still and displayed
    this.pendingFit = null; // radius to show once the map is displayed
    this.sizeTimer = null;
    this.width = this.map.getContainer().clientWidth; // to tell a rotation from another resize
    this.lastCenter = { ...this.map.getCenter() }; // where the last movement left the map

    this.listenToMap();
  }

  listenToMap() {
    this.map.on('moveend', () => {
      const previousCenter = this.lastCenter;
      // Copied: what Leaflet returns may be the object it goes on moving.
      this.lastCenter = { ...this.map.getCenter() };
      // An adjustment says nothing about the user, nor about a movement still under way.
      if (this.isAdjusting) return;
      this.isFlying = false;
      // A move the app asked for is not the user looking elsewhere.
      const isFromUser = !this.suppressMoveEvent;
      this.suppressMoveEvent = false;
      if (isFromUser) this.offerIfMovedAway(previousCenter);
      this.showPendingPopup();
    });
    // Leaflet moves the map by itself to bring a popup into view.
    this.map.on('autopanstart', () => {
      this.suppressMoveEvent = true;
    });
    this.followSize();
    this.listenToContextMenu();

    // Show curb polygons automatically when zoomed in close
    this.map.on('zoomend', () => {
      this.renderVisiblePolygons();
    });
  }

  /** The messages and suggestions above the map change its size without resizing the window. */
  followSize() {
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', () => this.applyNewSize());
    } else new ResizeObserver(() => this.applyNewSize()).observe(this.map.getContainer());
  }

  /** A long press or a right click on the map searches that exact location. */
  listenToContextMenu() {
    // The keyboard asks for a context menu too (Shift+F10, Menu key), but points at no place:
    // the browser then gives the middle or a corner of the map.
    let isFromKeyboard = false;
    const container = this.map.getContainer();
    const noteInput = (evt) => {
      isFromKeyboard = evt.type === 'keydown';
    };
    container.addEventListener('keydown', noteInput, true);
    container.addEventListener('pointerdown', noteInput, true);
    this.map.on('contextmenu', (evt) => {
      if (!isFromKeyboard) this.onMapClickSearch?.({ lat: evt.latlng.lat, lon: evt.latlng.lng });
    });
  }

  /** Called before Leaflet sizes a popup and moves the map to it. */
  preparePopup(popup) {
    // A marker clicked during a flight: it would go on, away from the popup.
    if (this.isFlying) this.stopMoving();
    const { topControls, bottomControls } = this.controls;
    fitPopup(popup, {
      topControls,
      bottomControls: [...bottomControls, this.map.attributionControl.getContainer()],
      mapElement: this.map.getContainer(),
      zoomButtons: this.zoomControl.getContainer(),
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

  offerIfMovedAway(previousCenter) {
    if (!this.lastOrigin) return;
    const center = this.map.getCenter();
    // A zoom alone shows the same place closer: the user has not looked elsewhere.
    if (this.map.distance(previousCenter, center) <= PANNED_METERS) return;
    const movedMeters = this.map.distance(
      [this.lastOrigin.lat, this.lastOrigin.lon],
      [center.lat, center.lng]
    );
    if (movedMeters > MOVED_AWAY_METERS) {
      this.onMapMovedAway?.();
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
    clearTimeout(this.sizeTimer);
    this.sizeTimer = setTimeout(() => this.applyNewSize(), LAYOUT_DELAY_MS);
  }

  applyNewSize() {
    // Leaflet would keep the size of a hidden map, 0 by 0, and compute its next views from it.
    if (!this.isDisplayed()) return;
    this.adjustView(() => {
      this.map.invalidateSize();
      if (this.pendingFit) this.showRadius(this.pendingFit, { animate: false });
      this.pendingFit = null;
    });
    // Once the adjustment is over: fitting or opening a popup may move the map at once, which
    // Leaflet announces (`autopanstart`). A wider window may bring back a map that was hidden.
    const { clientWidth } = this.map.getContainer();
    this.spotMarkers.refitPopup(this.selectedSpotId, { reveal: clientWidth !== this.width });
    this.width = clientWidth;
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
    this.suppressMoveEvent = false; // nor will it say that it has ended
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
    else {
      this.pendingFit = null;
      if (this.isFlying) this.stopMoving();
    }
  }

  fitRadius(lat, lon, radiusMeters) {
    this.stopMoving(); // or the end of the movement under way would pass for the end of this one
    const fit = { lat, lon, radiusMeters };
    // A hidden map has no size to fit a radius in: it waits until the map shows.
    this.pendingFit = this.isDisplayed() ? null : fit;
    if (this.pendingFit) return;
    this.suppressMoveEvent = true;
    this.showRadius(fit, { animate: !prefersReducedMotion() });
  }

  showRadius({ lat, lon, radiusMeters }, { animate }) {
    this.map.fitBounds(L.latLng(lat, lon).toBounds(radiusMeters * 2), {
      padding: [FIT_PADDING_PX, FIT_PADDING_PX],
      maxZoom: maxZoomForRadius(radiusMeters),
      animate,
    });
  }

  renderSpots(spots, selectedSpotId) {
    const previousSelectedId = this.selectedSpotId;
    this.selectedSpotId = selectedSpotId;
    if (this.pendingPopupId !== selectedSpotId) this.pendingPopupId = null;
    // Before any popup is closed: without its fade, it leaves the page and the focus with it.
    const losesFocus = this.spotMarkers.show(spots, selectedSpotId);
    if (selectedSpotId !== previousSelectedId) {
      if (selectedSpotId === null && this.isFlying) this.stopMoving(); // to a spot given up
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
    if (spot && panToSpot) {
      this.pendingFit = null; // the spot chosen last wins over the radius
      this.stopMoving();
    }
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
    const { clientWidth, clientHeight } = this.map.getContainer();
    return clientWidth > 0 && clientHeight > 0;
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
    drawSpotOutlines(this.polygonLayer, this.spotMarkers.spotsById.values(), {
      selectedSpotId: this.selectedSpotId,
      showsAll: this.map.getZoom() >= STREET_ZOOM,
      colors: this.colors,
    });
  }
}

/**
 * The map of the page, or a stand-in when Leaflet, loaded from a CDN, is missing.
 */
export function createMapController(containerId, options) {
  return typeof L === 'undefined' ? new MissingMap() : new PmrMapController(containerId, options);
}
