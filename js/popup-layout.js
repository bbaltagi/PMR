/**
 * Room left to the popup of a spot on the map, between the controls that float over it.
 * All lengths are in pixels.
 */

const CONTROLS_GAP_PX = 8; // between a popup and the controls it must not touch
const MIN_MARGIN_PX = 24; // at the bottom and on the sides
// The border, the tip and the margin below the tip, which Leaflet adds around the content.
const POPUP_FRAME_PX = 42;
export const MIN_CONTENT_HEIGHT_PX = 120; // enough for the close button, the address and the distance

/**
 * `hiddenTop` and `hiddenBottom` are the parts of the map out of the window, where the popup never
 * goes. `topReach` and `bottomReach` are how far the controls cover the rest from its edges.
 * On a map too short for everything, the room at the bottom goes first, then the room at the top:
 * a popup entirely on screen matters more than what floats over it.
 */
export function popupLayout({ mapHeight, hiddenTop = 0, hiddenBottom = 0, topReach, bottomReach }) {
  const visibleHeight = mapHeight - hiddenTop - hiddenBottom;
  const highestContent = visibleHeight - POPUP_FRAME_PX - MIN_CONTENT_HEIGHT_PX;
  const paddingTop = Math.max(0, Math.min(topReach + CONTROLS_GAP_PX, highestContent));
  const room = visibleHeight - paddingTop - POPUP_FRAME_PX;
  const wantedBottom = Math.max(MIN_MARGIN_PX, bottomReach + CONTROLS_GAP_PX);
  const paddingBottom = Math.max(0, Math.min(wantedBottom, room - MIN_CONTENT_HEIGHT_PX));
  const maxContentHeight = Math.max(MIN_CONTENT_HEIGHT_PX, room - paddingBottom);
  return {
    paddingTop: hiddenTop + paddingTop,
    paddingBottom: hiddenBottom + paddingBottom,
    maxContentHeight,
  };
}

/**
 * `leftReach` and `rightReach` are how far a control covers the map from each side. The popup
 * moves beside it, unless the map is too narrow for both, and is centred on one too narrow for
 * the usual margins.
 */
export function popupSides({ mapWidth, popupWidth, leftReach, rightReach }) {
  const beside = (reach) => Math.max(MIN_MARGIN_PX, reach + CONTROLS_GAP_PX);
  const paddingLeft = beside(leftReach);
  const paddingRight = beside(rightReach);
  if (paddingLeft + popupWidth + paddingRight <= mapWidth) return { paddingLeft, paddingRight };
  const margin = Math.max(0, Math.min(MIN_MARGIN_PX, Math.floor((mapWidth - popupWidth) / 2)));
  return { paddingLeft: margin, paddingRight: margin };
}
