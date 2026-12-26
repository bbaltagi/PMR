/**
 * Interactive OpenStreetMap (Leaflet) map controller for PMR Paris.
 * Renders user/search center, search radius, custom PMR markers,
 * exact curb polygons (geo_shape), and spot popups.
 */

import { formatPlaces } from './format.js';
import { PARIS_CENTER } from './geo.js';
import { prefersReducedMotion } from './motion.js';
import { fitPopup } from './popup-fit.js';
import { originPinHtml, spotPinHtml, spotPopupHtml } from './templates.js';

// Stacking order of the markers, from bottom to top.
const STACKING = { standard: 100, wide: 250, selected: 700, origin: 800 };
const FIT_PADDING_PX = 36; // keeps the radius away from the edges of the map
const PAN_DURATION_S = 0.45;
const STREET_ZOOM = 17; // close enough to see the outline of a spot on the road
const INITIAL_ZOOM = 15;
// The closest zoom used to fit a radius, depending on its size.
const FIT_MAX_ZOOM = { upTo250m: 17, upTo500m: 16, wider: 15 };
const SPOT_PIN_SIZE_PX = 34; // same size as .pmr-pin
const ORIGIN_PIN_SIZE_PX = 22; // same size as .origin-pin
const MOVED_AWAY_METERS = 160; // farther than this, offer to search the visible area
const POPUP_WIDTH_PX = 290;
const LAYOUT_DELAY_MS = 60; // lets the map become visible before measuring it

const TILE_LAYERS = {
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 20,
      maxNativeZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Données <a href="https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/" target="_blank" rel="noopener">Open Data Paris</a>',
    },
  },
  ign: {
    url: 'https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    options: {
      maxZoom: 20,
      maxNativeZoom: 19,
      attribution:
        '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN — Plan IGN</a> · Données <a href="https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/" target="_blank" rel="noopener">Open Data Paris</a>',
    },
  },
};

/**
 * Leaflet draws the shapes itself: it needs the colors of the style sheet as plain values.
 */
function readColor(name) {
  return window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function createPinIcon(spot, isSelected) {
  return L.divIcon({
    className: 'pmr-pin-wrapper',
    html: spotPinHtml(spot, isSelected),
    iconSize: [SPOT_PIN_SIZE_PX, SPOT_PIN_SIZE_PX],
    iconAnchor: [SPOT_PIN_SIZE_PX / 2, SPOT_PIN_SIZE_PX], // the tip, at the bottom centre
    popupAnchor: [0, -SPOT_PIN_SIZE_PX],
  });
}

function createOriginIcon(isGps) {
  return L.divIcon({
    className: 'origin-pin-wrapper',
    html: originPinHtml(isGps),
    iconSize: [ORIGIN_PIN_SIZE_PX, ORIGIN_PIN_SIZE_PX],
    iconAnchor: [ORIGIN_PIN_SIZE_PX / 2, ORIGIN_PIN_SIZE_PX / 2],
  });
}

function stackingOrder(spot, isSelected) {
  if (isSelected) return STACKING.selected;
  return spot.isWide ? STACKING.wide : STACKING.standard;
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

export class PmrMapController {
  /** `controls` are the elements floating over the map: `topControls` and `bottomControls`. */
  constructor(containerId, { controls, onSelectSpot, onMapMovedAway, onMapClickSearch }) {
    this.controls = controls;
    this.onSelectSpot = onSelectSpot;
    this.onMapMovedAway = onMapMovedAway;
    this.onMapClickSearch = onMapClickSearch;

    this.map = createMap(containerId);

    this.zoomControl = L.control.zoom({ position: 'bottomright' }).addTo(this.map);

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
    this.markersById = new Map();
    this.spotsById = new Map();
    this.selectedSpotId = null;
    this.lastOrigin = null;
    this.suppressMoveEvent = false;
    this.isAdjusting = false;
    this.pendingPopupId = null; // spot whose popup waits for the map to be still and displayed

    this.listenToMap();
  }

  listenToMap() {
    this.map.on('moveend', () => {
      // Neither a move the app asked for nor an adjustment of its own is the user looking elsewhere.
      const isFromUser = !this.suppressMoveEvent && !this.isAdjusting;
      this.suppressMoveEvent = false;
      if (isFromUser) this.offerIfMovedAway();
      this.showPendingPopup();
    });
    // Leaflet moves the map by itself to bring a popup into view.
    this.map.on('autopanstart', () => {
      this.suppressMoveEvent = true;
    });
    // A wider window may bring back a map that was hidden.
    this.map.on('resize', () => this.showPendingPopup());

    // Long-press / right-click on map to search that exact location
    this.map.on('contextmenu', (evt) => {
      this.onMapClickSearch?.({ lat: evt.latlng.lat, lon: evt.latlng.lng });
    });

    // Show curb polygons automatically when zoomed in close
    this.map.on('zoomend', () => {
      this.renderVisiblePolygons();
    });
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
    setTimeout(() => {
      this.adjustView(() => this.map.invalidateSize());
      this.showPendingPopup(); // Leaflet tells nothing when the size has not changed
    }, LAYOUT_DELAY_MS);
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
    this.markersLayer.clearLayers();
    this.markersById.clear();
    this.spotsById.clear();
    this.selectedSpotId = selectedSpotId;
    if (this.pendingPopupId !== selectedSpotId) this.pendingPopupId = null;

    for (const spot of spots) {
      this.spotsById.set(spot.id, spot);
      const isSelected = spot.id === selectedSpotId;
      const marker = L.marker([spot.lat, spot.lon], {
        icon: createPinIcon(spot, isSelected),
        zIndexOffset: stackingOrder(spot, isSelected),
        title: `${spot.addressLine} (${formatPlaces(spot.places)})`,
      });

      marker.bindPopup(spotPopupHtml(spot), {
        minWidth: POPUP_WIDTH_PX - 1, // Leaflet adds 1px
        maxWidth: POPUP_WIDTH_PX - 1,
      });
      const popup = marker.getPopup();
      // Fired before Leaflet sizes the popup and moves the map to it, however it was opened.
      popup.on('contentupdate', () =>
        fitPopup(popup, {
          ...this.controls,
          mapElement: this.map.getContainer(),
          zoomButtons: this.zoomControl.getContainer(),
        })
      );

      marker.on('click', () => {
        this.onSelectSpot?.(spot.id, { fromMap: true });
      });

      marker.addTo(this.markersLayer);
      this.markersById.set(spot.id, marker);
    }

    this.renderVisiblePolygons();
  }

  selectSpot(spotId, { panToSpot, openPopup }) {
    this.highlightMarker(this.selectedSpotId, false);
    this.selectedSpotId = spotId;
    this.highlightMarker(spotId, true);

    const spot = this.spotsById.get(spotId);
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
    if (!this.pendingPopupId || !this.isDisplayed()) return;
    const marker = this.markersById.get(this.pendingPopupId);
    this.pendingPopupId = null;
    marker?.openPopup();
  }

  moveTo(position, zoom) {
    // Without an animation on a hidden map, which would otherwise still run when it shows.
    if (prefersReducedMotion() || !this.isDisplayed()) this.map.setView(position, zoom, { animate: false });
    else this.map.flyTo(position, zoom, { duration: PAN_DURATION_S });
  }

  highlightMarker(spotId, isSelected) {
    const spot = this.spotsById.get(spotId);
    if (!spot) return;
    const marker = this.markersById.get(spotId);
    marker.setIcon(createPinIcon(spot, isSelected));
    marker.setZIndexOffset(stackingOrder(spot, isSelected));
  }

  renderVisiblePolygons() {
    this.polygonLayer.clearLayers();
    const zoom = this.map.getZoom();

    for (const spot of this.spotsById.values()) {
      const isSelected = spot.id === this.selectedSpotId;
      if (!spot.geoShape || (!isSelected && zoom < STREET_ZOOM)) continue;

      const color = spot.isWide ? this.colors.wide : this.colors.primary;
      L.geoJSON(spot.geoShape, {
        style: {
          color,
          weight: isSelected ? 3 : 2,
          fillColor: color,
          fillOpacity: isSelected ? 0.36 : 0.22,
        },
        interactive: false,
      }).addTo(this.polygonLayer);
    }
  }
}
