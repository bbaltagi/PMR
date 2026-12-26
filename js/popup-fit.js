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
 * The part of the map that the window shows, and how far the controls cover it from its top and
 * from its bottom. A page too short for its text scrolls, and takes part of the map with it.
 */
function measureReaches({ topControls, bottomControls }, mapRect) {
  const visibleTop = Math.max(mapRect.top, 0);
  const visibleBottom = Math.min(mapRect.bottom, window.innerHeight);
  const reachesFromBottom = bottomControls.map((control) => {
    const { top, height } = control.getBoundingClientRect();
    // A control that is not displayed has no height.
    return height && isShown(control) ? visibleBottom - top : 0;
  });
  return {
    hiddenTop: visibleTop - mapRect.top,
    hiddenBottom: Math.max(0, mapRect.bottom - visibleBottom),
    topReach: isShown(topControls)
      ? Math.max(0, topControls.getBoundingClientRect().bottom - visibleTop)
      : 0,
    bottomReach: Math.max(0, ...reachesFromBottom),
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
    ...measureReaches(controls, mapRect),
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
