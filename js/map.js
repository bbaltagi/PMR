/**
 * Interactive OpenStreetMap (Leaflet) map controller for PMR Paris.
 * Renders user/search center, search radius, custom PMR markers,
 * exact curb polygons (geo_shape), and navigation popups.
 */

import { formatDistance, formatWalkTime } from './api.js';

const WHEELCHAIR_SVG = `
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12.5" cy="4.5" r="2.2"/>
    <path d="M11 8.5h3.8a1.1 1.1 0 0 1 0 2.2h-2.3l.5 2.5h4.2a1.3 1.3 0 0 1 1.2.8l1.4 3.4a1.15 1.15 0 1 1-2.1.9l-1.1-2.7h-4.7a1.3 1.3 0 0 1-1.25-1.02L9.7 9.9a1.25 1.25 0 0 1 1.3-1.4Z"/>
    <path d="M9.1 11.9a5.4 5.4 0 1 0 6.7 6.8 1.15 1.15 0 1 0-2.16-.78 3.1 3.1 0 1 1-3.85-3.85 1.15 1.15 0 1 0-.69-2.17Z"/>
  </svg>
`;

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

export function buildNavigationLinks(spot) {
  const lat = spot.lat.toFixed(6);
  const lon = spot.lon.toFixed(6);
  return {
    waze: `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`,
    gmaps: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`,
    apple: `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`,
    osm: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`,
  };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(spot, isSelected) {
  const wideClass = spot.isWide ? 'pmr-pin--wide' : '';
  const selectedClass = isSelected ? 'pmr-pin--selected' : '';
  const countBadge =
    spot.places > 1 ? `<span class="pmr-pin-count" title="${spot.places} places">${spot.places}</span>` : '';

  return L.divIcon({
    className: 'pmr-pin-wrapper',
    html: `<div class="pmr-pin ${wideClass} ${selectedClass}">${WHEELCHAIR_SVG}${countBadge}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
}

function createPopupHtml(spot) {
  const nav = buildNavigationLinks(spot);
  const placesLabel = spot.places > 1 ? `${spot.places} places` : '1 place';
  const dimText =
    spot.lengthM && spot.widthM
      ? `${spot.lengthM.toFixed(1).replace('.', ',')} m × ${spot.widthM.toFixed(1).replace('.', ',')} m`
      : null;

  const metaParts = [spot.typsta, spot.locsta, dimText].filter(Boolean);

  return `
    <div class="popup-card">
      <div class="popup-header">
        <h3 class="popup-title">${escapeHtml(spot.addressLine)}</h3>
        <p class="popup-subtitle">${escapeHtml(spot.arrondissementLabel)} · <strong>${escapeHtml(formatDistance(spot.distanceMeters))}</strong> (${escapeHtml(formatWalkTime(spot.distanceMeters))})</p>
      </div>
      <div class="popup-badges">
        <span class="badge badge--places">${escapeHtml(placesLabel)}</span>
        <span class="badge ${spot.isWide ? 'badge--wide' : 'badge--standard'}">${spot.isWide ? 'Élargie' : 'Standard'}</span>
        <span class="badge ${spot.isCompliant ? 'badge--ok' : 'badge--warn'}">${spot.isCompliant ? 'Signalisation conforme' : escapeHtml(spot.confsign)}</span>
      </div>
      <p class="popup-meta">${escapeHtml(metaParts.join(' · '))}</p>
      <div class="popup-actions">
        <a class="nav-btn nav-btn--waze" href="${nav.waze}" target="_blank" rel="noopener">Waze</a>
        <a class="nav-btn nav-btn--gmaps" href="${nav.gmaps}" target="_blank" rel="noopener">Google Maps</a>
        <a class="nav-btn" href="${nav.apple}" target="_blank" rel="noopener">Plans</a>
        <a class="nav-btn" href="${nav.osm}" target="_blank" rel="noopener">OpenStreetMap</a>
      </div>
    </div>
  `;
}

export class PmrMapController {
  constructor(containerId, { onSelectSpot, onMapMovedAway, onMapClickSearch }) {
    this.onSelectSpot = onSelectSpot;
    this.onMapMovedAway = onMapMovedAway;
    this.onMapClickSearch = onMapClickSearch;

    this.map = L.map(containerId, {
      center: [48.8566, 2.3522],
      zoom: 15,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(this.map);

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

    this.markersById = new Map();
    this.spotsById = new Map();
    this.selectedSpotId = null;
    this.lastOrigin = null;
    this.suppressMoveEvent = false;

    this.map.on('moveend', () => {
      if (this.suppressMoveEvent) {
        this.suppressMoveEvent = false;
        return;
      }
      if (!this.lastOrigin) return;
      const center = this.map.getCenter();
      const movedMeters = this.map.distance(
        [this.lastOrigin.lat, this.lastOrigin.lon],
        [center.lat, center.lng]
      );
      if (movedMeters > 160) {
        this.onMapMovedAway?.({ lat: center.lat, lon: center.lng });
      }
    });

    // Long-press / right-click on map to search that exact location
    this.map.on('contextmenu', (evt) => {
      this.onMapClickSearch?.({ lat: evt.latlng.lat, lon: evt.latlng.lng });
    });

    // Show curb polygons automatically when zoomed in close
    this.map.on('zoomend', () => {
      this.renderVisiblePolygons();
    });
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
    setTimeout(() => this.map.invalidateSize(), 60);
  }

  setOrigin(lat, lon, radiusMeters, isGps = false, fitToRadius = true) {
    this.lastOrigin = { lat, lon, radiusMeters, isGps };
    this.originLayer.clearLayers();
    this.radiusLayer.clearLayers();

    const circle = L.circle([lat, lon], {
      radius: radiusMeters,
      color: isGps ? '#0C54B8' : '#ea580c',
      weight: 1.5,
      opacity: 0.55,
      fillColor: isGps ? '#0C54B8' : '#ea580c',
      fillOpacity: 0.06,
      dashArray: '6 6',
      interactive: false,
    });
    circle.addTo(this.radiusLayer);

    const originIcon = L.divIcon({
      className: 'origin-pin-wrapper',
      html: `<div class="origin-pin ${isGps ? '' : 'origin-pin--manual'}"><span class="origin-pin-pulse"></span><span class="origin-pin-core"></span></div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    const originMarker = L.marker([lat, lon], {
      icon: originIcon,
      zIndexOffset: 800,
      title: isGps ? 'Votre position GPS' : 'Point de recherche',
    });
    originMarker.addTo(this.originLayer);

    if (fitToRadius) {
      this.suppressMoveEvent = true;
      const bounds = L.latLng(lat, lon).toBounds(radiusMeters * 2);
      this.map.fitBounds(bounds, {
        padding: [36, 36],
        maxZoom: radiusMeters <= 250 ? 17 : radiusMeters <= 500 ? 16 : 15,
        animate: true,
      });
    }
  }

  renderSpots(spots, selectedSpotId = null) {
    this.markersLayer.clearLayers();
    this.markersById.clear();
    this.spotsById.clear();
    this.selectedSpotId = selectedSpotId;

    for (const spot of spots) {
      this.spotsById.set(spot.id, spot);
      const isSelected = spot.id === selectedSpotId;
      const marker = L.marker([spot.lat, spot.lon], {
        icon: createPinIcon(spot, isSelected),
        zIndexOffset: isSelected ? 700 : spot.isWide ? 250 : 100,
        title: `${spot.addressLine} (${spot.places} place${spot.places > 1 ? 's' : ''})`,
      });

      marker.bindPopup(createPopupHtml(spot), {
        maxWidth: 310,
        autoPanPadding: [24, 24],
      });

      marker.on('click', () => {
        this.onSelectSpot?.(spot.id, { fromMap: true });
      });

      marker.addTo(this.markersLayer);
      this.markersById.set(spot.id, marker);
    }

    this.renderVisiblePolygons();
  }

  selectSpot(spotId, { panToSpot = true, openPopup = true } = {}) {
    const prevId = this.selectedSpotId;
    this.selectedSpotId = spotId;

    if (prevId && this.markersById.has(prevId)) {
      const prevSpot = this.spotsById.get(prevId);
      const prevMarker = this.markersById.get(prevId);
      if (prevSpot && prevMarker) {
        prevMarker.setIcon(createPinIcon(prevSpot, false));
        prevMarker.setZIndexOffset(prevSpot.isWide ? 250 : 100);
      }
    }

    const spot = this.spotsById.get(spotId);
    const marker = this.markersById.get(spotId);
    if (!spot || !marker) {
      this.renderVisiblePolygons();
      return;
    }

    marker.setIcon(createPinIcon(spot, true));
    marker.setZIndexOffset(750);

    if (panToSpot) {
      this.suppressMoveEvent = true;
      const targetZoom = Math.max(this.map.getZoom(), 17);
      this.map.flyTo([spot.lat, spot.lon], targetZoom, {
        duration: 0.45,
      });
    }

    if (openPopup) {
      marker.openPopup();
    }

    this.renderVisiblePolygons();
  }

  renderVisiblePolygons() {
    this.polygonLayer.clearLayers();
    const zoom = this.map.getZoom();

    for (const spot of this.spotsById.values()) {
      const isSelected = spot.id === this.selectedSpotId;
      if (!spot.geoShape || (!isSelected && zoom < 17)) continue;

      const color = spot.isWide ? '#117E71' : '#0C54B8';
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
