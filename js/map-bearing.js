/**
 * The angle of the map. Turning comes from the `leaflet-rotate` plugin, loaded from a CDN like
 * Leaflet: without it, the map stays north up.
 */

import { prefersReducedMotion } from './motion.js';

const RESET_DURATION_S = 0.45;

export class MapBearing {
  /**
   * `isDisplayed` and `isFlying` tell when the map cannot turn yet. `onChange` receives every
   * angle the map takes, those of an animation included.
   */
  constructor(map, { isDisplayed, isFlying, onChange }) {
    this.map = map;
    this.isDisplayed = isDisplayed;
    this.isFlying = isFlying;
    this.pending = null; // angle asked for while the map could not turn
    this.canRotate = typeof map.setBearing === 'function';
    if (this.canRotate) map.on('rotate', () => onChange?.(map.getBearing()));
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
    this.map.setBearing(degrees);
  }

  resetNorth() {
    this.pending = null;
    if (!this.canRotate) return;
    // Also stops an animation under way.
    if (prefersReducedMotion() || !this.isDisplayed() || this.map.getBearing() === 0) {
      this.map.setBearing(0);
    } else this.map.resetNorth({ animate: true, duration: RESET_DURATION_S });
  }
}
