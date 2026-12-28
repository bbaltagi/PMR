/**
 * The markers of the spots on the map: their pin, their place in the stack and their popup.
 */

import { connectCopyButtons } from './copy-buttons.js';
import { connectKeyboard, keepPopupFocus, labelPopup } from './popup-keyboard.js';
import { spotMarkerTitle, spotPinHtml, spotPopupHtml } from './templates.js';

// Stacking order of the markers, from bottom to top.
export const STACKING = { standard: 100, wide: 250, closest: 400, selected: 700, focused: 750, origin: 800 };
const SPOT_PIN_SIZE_PX = 34; // same size as .pmr-pin
const POPUP_WIDTH_PX = 290;

function createPinIcon(spot, { isSelected, isClosest }) {
  return L.divIcon({
    className: 'pmr-pin-wrapper',
    html: spotPinHtml(spot, isSelected, isClosest),
    iconSize: [SPOT_PIN_SIZE_PX, SPOT_PIN_SIZE_PX],
    iconAnchor: [SPOT_PIN_SIZE_PX / 2, SPOT_PIN_SIZE_PX], // the tip, at the bottom centre
    popupAnchor: [0, -SPOT_PIN_SIZE_PX],
  });
}

function stackingOrder(spot, { isSelected, isFocused, isClosest }) {
  // Above its neighbours, or they would hide its focus ring.
  if (isFocused) return STACKING.focused;
  if (isSelected) return STACKING.selected;
  if (isClosest) return STACKING.closest;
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
   * `layer` is the Leaflet group that holds the markers. `onPopupOpen` and `onPopupClose` receive
   * the id of the spot, however its popup was opened or closed; `onPopupContent` the popup that
   * is about to be sized; `onCopyAddress` the address its copy button asks for.
   */
  constructor(layer, { onPopupOpen, onPopupClose, onPopupContent, onCopyAddress }) {
    this.onCopyAddress = onCopyAddress;
    this.layer = layer;
    this.onPopupOpen = onPopupOpen;
    this.onPopupClose = onPopupClose;
    this.onPopupContent = onPopupContent;
    this.markersById = new Map();
    this.spotsById = new Map();
    this.selectedId = null;
    this.closestId = null;
  }

  /**
   * Shows the markers of `spots`, sorted by distance: the first one is singled out. The marker of a spot already shown is kept, not made again:
   * it keeps the focus, and its popup stays open. Returns whether the focus was on one of the
   * markers removed, or in its popup.
   */
  show(spots, selectedSpotId) {
    const losesFocus = this.removeExcept(spots);
    this.selectedId = selectedSpotId;
    const previousClosestId = this.closestId;
    this.closestId = spots[0]?.id ?? null;
    if (previousClosestId !== this.closestId) {
      this.redraw(previousClosestId);
      this.redraw(this.closestId);
    }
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

  /** Draws the pin and popup of a shown spot again, as it became or stopped being the closest. */
  redraw(spotId) {
    const marker = this.markersById.get(spotId);
    if (!marker) return; // it left the map with its search
    const spot = this.spotsById.get(spotId);
    this.drawPin(spot, marker, spotId === this.selectedId);
    const popup = marker.getPopup();
    const write = () => marker.setPopupContent(spotPopupHtml(spot, spotId === this.closestId));
    if (popup.isOpen()) keepPopupFocus(popup, write);
    else write();
  }

  drawPin(spot, marker, isSelected) {
    const isClosest = spot.id === this.closestId;
    marker.setIcon(createPinIcon(spot, { isSelected, isClosest }));
    const isFocused = marker.getElement() === document.activeElement;
    marker.setZIndexOffset(stackingOrder(spot, { isSelected, isFocused, isClosest }));
  }

  add(spot, isSelected) {
    const isClosest = spot.id === this.closestId;
    const marker = L.marker([spot.lat, spot.lon], {
      icon: createPinIcon(spot, { isSelected, isClosest }),
      zIndexOffset: stackingOrder(spot, { isSelected, isClosest }),
      title: spotMarkerTitle(spot),
    });

    marker.bindPopup(spotPopupHtml(spot, isClosest), {
      minWidth: POPUP_WIDTH_PX - 1, // Leaflet adds 1px
      maxWidth: POPUP_WIDTH_PX - 1,
    });
    const popup = marker.getPopup();
    // Fired before Leaflet sizes the popup and moves the map to it, however it was opened.
    popup.on('contentupdate', () => {
      labelPopup(popup, marker.options.title);
      connectCopyButtons(popup.getElement(), this.onCopyAddress);
      this.onPopupContent(popup);
    });

    marker.on('popupopen', () => this.onPopupOpen(spot.id));
    marker.on('popupclose', () => this.onPopupClose(spot.id));

    marker.addTo(this.layer);
    connectKeyboard(marker);
    this.restackOnFocus(spot, marker);
    this.markersById.set(spot.id, marker);
    this.spotsById.set(spot.id, spot);
  }

  restackOnFocus(spot, marker) {
    const element = marker.getElement();
    const restack = (isFocused) => {
      const isSelected = spot.id === this.selectedId;
      const isClosest = spot.id === this.closestId;
      marker.setZIndexOffset(stackingOrder(spot, { isSelected, isFocused, isClosest }));
    };
    element.addEventListener('focus', () => restack(true));
    element.addEventListener('blur', () => restack(false));
  }

  /**
   * Fits the popup of a spot again, if it is open: the room it was given may have changed.
   * `reveal` first brings the map back into a page that scrolls, as after a rotation.
   */
  refitPopup(spotId, { reveal }) {
    const marker = this.markersById.get(spotId);
    const popup = marker?.getPopup();
    if (!popup?.isOpen()) return;
    if (reveal) marker.getElement().closest('#map').scrollIntoView({ block: 'nearest' });
    keepPopupFocus(popup, () => popup.update());
  }

  highlight(spotId, isSelected) {
    const spot = this.spotsById.get(spotId);
    if (!spot) return;
    const marker = this.markersById.get(spotId);
    if (isSelected) this.selectedId = spotId;
    else if (this.selectedId === spotId) this.selectedId = null;
    this.drawPin(spot, marker, isSelected);
  }
}
