/**
 * The angle of the map. Turning comes from the `leaflet-rotate` plugin, loaded from a CDN like
 * Leaflet: without it, the map stays north up.
 */

import { prefersReducedMotion } from './motion.js';

const RESET_DURATION_S = 0.45;

export class MapBearing {
  /** `isDisplayed` and `isFlying` tell when the map cannot turn yet. */
  constructor(map, { isDisplayed, isFlying }) {
    this.map = map;
    this.isDisplayed = isDisplayed;
    this.isFlying = isFlying;
    this.pending = null; // angle asked for while the map could not turn
    this.listener = null;
    this.isSetting = false; // the app is giving the map an angle
    this.isGliding = false; // on the way back north
    this.canRotate = typeof map.setBearing === 'function';
    if (!this.canRotate) return;
    map.on('rotate', () => this.report());
    // Two fingers stop the glide: what the map does next is theirs.
    map.getContainer().addEventListener(
      'touchstart',
      (evt) => {
        if (evt.touches.length > 1) this.isGliding = false;
      },
      { passive: true }
    );
  }

  /**
   * `listener` receives every angle the map takes, those of an animation included, with
   * `isFromUser` when the user turned the map.
   */
  onChange(listener) {
    this.listener = listener;
  }

  report() {
    const bearing = this.map.getBearing();
    const isFromUser = !this.isSetting && !this.isGliding;
    if (bearing === 0) this.isGliding = false; // arrived
    // An angle still waiting would undo the gesture.
    if (isFromUser) this.pending = null;
    this.listener?.(bearing, { isFromUser });
  }

  turnAtOnce(degrees) {
    this.isGliding = false; // also stops an animation under way
    this.isSetting = true;
    this.map.setBearing(degrees);
    this.isSetting = false;
  }

  get() {
    return this.canRotate ? this.map.getBearing() : 0;
  }

  set(degrees) {
    if (!this.canRotate) return;
    this.pending = degrees;
    this.applyPending();
  }

  /**
   * Turning measures the map, which has no size while hidden, and would disturb a flight: to call
   * again once the map is shown or has arrived.
   */
  applyPending() {
    if (this.pending === null || !this.isDisplayed() || this.isFlying()) return;
    const degrees = this.pending;
    this.pending = null;
    this.turnAtOnce(degrees);
  }

  resetNorth() {
    this.pending = null;
    if (!this.canRotate) return;
    if (prefersReducedMotion() || !this.isDisplayed() || this.map.getBearing() === 0) {
      this.turnAtOnce(0);
    } else {
      this.isGliding = true;
      this.map.resetNorth({ animate: true, duration: RESET_DURATION_S });
    }
  }
}
