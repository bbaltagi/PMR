/**
 * Fits the popup of a spot between the controls that float over the map: measures them on the
 * page and gives the result to Leaflet, as options of the popup.
 */

import { popupLayout, popupSides } from './popup-layout.js';

// Around the content of the popup: the 1px Leaflet adds to its width and the two borders.
const POPUP_EDGES_PX = 3;

function isShown(element) {
  return window.getComputedStyle(element).visibility !== 'hidden';
}

/**
 * How far the controls cover the map from the top and from the bottom of the window.
 */
function measureReaches({ topControls, bottomControls }, mapTop) {
  const top = topControls.getBoundingClientRect();
  const bottom = bottomControls.getBoundingClientRect();
  return {
    topReach: isShown(topControls) ? Math.max(0, top.bottom - mapTop) : 0,
    // Fixed at the bottom of the window, where the map ends; not displayed on a large screen.
    bottomReach: bottom.height ? window.innerHeight - bottom.top : 0,
  };
}

/**
 * How far the zoom buttons cover the map from the side they are on.
 */
function measureSideReaches(zoomButtons, mapRect) {
  const { left, right, width } = zoomButtons.getBoundingClientRect();
  if (!width || !isShown(zoomButtons)) return { leftReach: 0, rightReach: 0 };
  const isOnLeft = left + right < mapRect.left + mapRect.right;
  return {
    leftReach: isOnLeft ? right - mapRect.left : 0,
    rightReach: isOnLeft ? 0 : mapRect.right - left,
  };
}

/** To call before Leaflet sizes the popup and moves the map to it. */
export function fitPopup(popup, { mapElement, zoomButtons, ...controls }) {
  const mapRect = mapElement.getBoundingClientRect();
  const { paddingTop, paddingBottom, maxContentHeight } = popupLayout({
    mapHeight: mapRect.height,
    ...measureReaches(controls, mapRect.top),
  });
  const { paddingLeft, paddingRight } = popupSides({
    mapWidth: mapRect.width,
    popupWidth: popup.options.maxWidth + POPUP_EDGES_PX,
    ...measureSideReaches(zoomButtons, mapRect),
  });
  Object.assign(popup.options, {
    maxHeight: maxContentHeight,
    autoPanPaddingTopLeft: [paddingLeft, paddingTop],
    autoPanPaddingBottomRight: [paddingRight, paddingBottom],
  });
}
