/**
 * The buttons that copy an address, in the list and in the popups of the map.
 */

/** Connects those inside `container`. Safe to call again on the same buttons. */
export function connectCopyButtons(container, onCopyAddress) {
  container.querySelectorAll('button[data-copy-address]').forEach((button) => {
    button.onclick = () => onCopyAddress(button.dataset.copyAddress);
  });
}
