/**
 * Where the search starts from on the map: its pin, and the disc of the search radius.
 */

import { STACKING } from './spot-markers.js';
import { originPinHtml } from './templates.js';

const ORIGIN_PIN_SIZE_PX = 22; // same size as .origin-pin

function createOriginIcon(isGps) {
  return L.divIcon({
    className: 'origin-pin-wrapper',
    html: originPinHtml(isGps),
    iconSize: [ORIGIN_PIN_SIZE_PX, ORIGIN_PIN_SIZE_PX],
    iconAnchor: [ORIGIN_PIN_SIZE_PX / 2, ORIGIN_PIN_SIZE_PX / 2],
  });
}

/**
 * Replaces the origin of a search: the disc in `radiusLayer`, the pin in `originLayer`.
 * `colors` holds the `primary` and `manualOrigin` colors.
 */
export function drawSearchOrigin(
  { radiusLayer, originLayer },
  { lat, lon, isGps },
  { radiusMeters, colors }
) {
  originLayer.clearLayers();
  radiusLayer.clearLayers();

  const color = isGps ? colors.primary : colors.manualOrigin;
  L.circle([lat, lon], {
    radius: radiusMeters,
    color,
    weight: 1.5,
    opacity: 0.55,
    fillColor: color,
    fillOpacity: 0.06,
    dashArray: '6 6',
    interactive: false,
  }).addTo(radiusLayer);

  L.marker([lat, lon], {
    icon: createOriginIcon(isGps),
    zIndexOffset: STACKING.origin,
    // It only shows a place: neither a button for screen readers nor a stop for the keyboard.
    interactive: false,
    keyboard: false,
  }).addTo(originLayer);
}
