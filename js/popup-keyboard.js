/**
 * The keyboard on a marker and in its popup, and the focus between the two: Leaflet only opens
 * a popup with Enter, leaves the focus behind, and hears Escape only while the map has it.
 */

const ACTIVATION_KEYS = ['Enter', ' '];
const CLOSE_BUTTON = '.leaflet-popup-close-button';
const CONTENT = '.leaflet-popup-content-wrapper';

/** Names what Leaflet puts around the content of a popup. `name` is the name of its marker. */
export function labelPopup(popup, name) {
  const element = popup.getElement();
  const button = element.querySelector(CLOSE_BUTTON);
  button.setAttribute('aria-label', 'Fermer la fiche');
  button.title = 'Fermer la fiche';
  const content = element.querySelector(CONTENT);
  content.tabIndex = -1; // where the focus goes when the keyboard opens the popup
  content.setAttribute('role', 'group');
  content.setAttribute('aria-label', name);
}

function closeWithEscape(marker, evt) {
  if (evt.key !== 'Escape' || !marker.getPopup().isOpen()) return;
  evt.preventDefault();
  marker.closePopup();
}

/**
 * Runs `activate` for Enter or Space, once however long the key is held. Their default action
 * is prevented: it would scroll the page, or reach what the focus moves to.
 */
function onActivation(evt, activate) {
  if (!ACTIVATION_KEYS.includes(evt.key)) return;
  evt.preventDefault();
  if (!evt.repeat) activate();
}

function toggleFromKeyboard(marker) {
  marker.togglePopup();
  const popup = marker.getPopup();
  // Straight to the popup: in the page, it comes after all the other markers.
  if (popup.isOpen()) popup.getElement().querySelector(CONTENT).focus({ preventScroll: true });
}

/** A popup that closes with the focus inside gives it back to its marker, if still on the map. */
function returnFocusOnClose(marker) {
  const popup = marker.getPopup();
  const remove = popup.onRemove;
  popup.onRemove = (map) => {
    // Read first: without its fade, the popup leaves the page at once.
    const hadFocus = popup.getElement().contains(document.activeElement);
    remove.call(popup, map);
    if (hadFocus) marker.getElement()?.focus({ preventScroll: true });
  };
}

/** To call once the marker, with its popup bound, is on the map. */
export function connectKeyboard(marker) {
  const onMarkerKey = (evt) => {
    closeWithEscape(marker, evt);
    onActivation(evt, () => toggleFromKeyboard(marker));
  };
  const onPopupKey = (evt) => {
    closeWithEscape(marker, evt);
    if (evt.target.matches(CLOSE_BUTTON)) onActivation(evt, () => evt.target.click());
  };
  marker.getElement().addEventListener('keydown', onMarkerKey);
  // Made at its first opening, the element of a popup is then kept: it is connected only once.
  marker.on('popupopen', () => marker.getPopup().getElement().addEventListener('keydown', onPopupKey));
  returnFocusOnClose(marker);
}

/**
 * Runs `update`, for which Leaflet makes the content of the popup again: the focus goes back to
 * the control that had it.
 */
export function keepPopupFocus(popup, update) {
  const controls = () => [...popup.getElement().querySelectorAll('a, button')];
  const position = controls().indexOf(document.activeElement);
  update();
  if (position >= 0) controls()[position]?.focus({ preventScroll: true });
}
