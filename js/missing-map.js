/**
 * Takes the place of the map controller (js/map.js) when the map library did not load:
 * the search and the list keep working, and every request made to the map is ignored.
 */
export class MissingMap {
  isAvailable = false;
  canRotate = false;

  setOrigin() {}

  renderSpots() {}

  selectSpot() {}

  setTileStyle() {}

  invalidateSize() {}

  isDisplayed() {
    return false;
  }

  getBearing() {
    return 0;
  }

  setBearing() {}

  resetNorth() {}
}
