/**
 * The markers of the spots on the map: their pin, their place in the stack and their popup.
 */

import { formatPlaces } from './format.js';
import { spotPinHtml, spotPopupHtml } from './templates.js';

// Stacking order of the markers, from bottom to top.
export const STACKING = { standard: 100, wide: 250, selected: 700, origin: 800 };
const SPOT_PIN_SIZE_PX = 34; // same size as .pmr-pin
const POPUP_WIDTH_PX = 290;

function createPinIcon(spot, isSelected) {
  return L.divIcon({
    className: 'pmr-pin-wrapper',
    html: spotPinHtml(spot, isSelected),
    iconSize: [SPOT_PIN_SIZE_PX, SPOT_PIN_SIZE_PX],
    iconAnchor: [SPOT_PIN_SIZE_PX / 2, SPOT_PIN_SIZE_PX], // the tip, at the bottom centre
    popupAnchor: [0, -SPOT_PIN_SIZE_PX],
  });
}

function stackingOrder(spot, isSelected) {
  if (isSelected) return STACKING.selected;
  return spot.isWide ? STACKING.wide : STACKING.standard;
}

/** The focus is on the marker or in its popup, which stays in the page while it fades out. */
function holdsFocus(marker) {
  return [marker.getElement(), marker.getPopup().getElement()].some((element) =>
    element?.contains(document.activeElement)
  );
}

export class SpotMarkers {
  /**
   * `layer` is the Leaflet group that holds the markers. `onClick` receives the id of the spot
   * clicked, `onPopupContent` the popup that is about to be sized.
   */
  constructor(layer, { onClick, onPopupContent }) {
    this.layer = layer;
    this.onClick = onClick;
    this.onPopupContent = onPopupContent;
    this.markersById = new Map();
    this.spotsById = new Map();
  }

  /**
   * Shows the markers of `spots`. The marker of a spot already shown is kept, not made again:
   * it keeps the focus, and its popup stays open. Returns whether the focus was on one of the
   * markers removed, or in its popup.
   */
  show(spots, selectedSpotId) {
    const losesFocus = this.removeExcept(spots);
    for (const spot of spots) {
      if (!this.markersById.has(spot.id)) this.add(spot, spot.id === selectedSpotId);
    }
    return losesFocus;
  }

  removeExcept(spots) {
    // Compared as objects: another search brings new spots, even under known ids.
    const kept = new Set(spots);
    let hadFocus = false;
    for (const [id, spot] of this.spotsById) {
      if (kept.has(spot)) continue;
      const marker = this.markersById.get(id);
      hadFocus ||= holdsFocus(marker);
      this.layer.removeLayer(marker);
      this.markersById.delete(id);
      this.spotsById.delete(id);
    }
    return hadFocus;
  }

  add(spot, isSelected) {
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
    popup.on('contentupdate', () => this.onPopupContent(popup));

    marker.on('click', () => this.onClick(spot.id));

    marker.addTo(this.layer);
    this.markersById.set(spot.id, marker);
    this.spotsById.set(spot.id, spot);
  }

  highlight(spotId, isSelected) {
    const spot = this.spotsById.get(spotId);
    if (!spot) return;
    const marker = this.markersById.get(spotId);
    marker.setIcon(createPinIcon(spot, isSelected));
    marker.setZIndexOffset(stackingOrder(spot, isSelected));
  }
}
