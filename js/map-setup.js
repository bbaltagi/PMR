/**
 * How the Leaflet map of the app is made.
 */

import { PARIS_CENTER } from './geo.js';
import { prefersReducedMotion } from './motion.js';

const INITIAL_ZOOM = 15;
const MIN_ZOOM = 11; // the whole city and its surroundings: the app has nothing to show farther out

/**
 * Leaflet ignores the setting of the system: its animations are turned off when the map is made,
 * and the glide that brings a popup into view, which has no option, is turned off at each move.
 */
export function createMap(containerId) {
  const animate = !prefersReducedMotion();
  const canRotate = typeof L.Map.prototype.setBearing === 'function';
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
    // Only the compass button turns the map (js/compass.js): the gestures of `leaflet-rotate`
    // would take over the right click of a search and the pinch of a zoom.
    rotate: canRotate,
    bearing: 0,
    rotateControl: false,
    compassBearing: false,
    touchRotate: false,
    touchPitch: false,
    pitchDrag: false,
    shiftKeyRotate: false,
  });

  const panBy = map.panBy.bind(map);
  map.panBy = (offset, options) =>
    panBy(offset, prefersReducedMotion() ? { ...options, animate: false } : options);
  return map;
}
