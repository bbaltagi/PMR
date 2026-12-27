/**
 * Listens to the compass of the device and to the GPS, and reports the heading to follow.
 */

import { chooseHeading, headingFromDeviceOrientation, headingFromGps } from './orientation.js';

const GPS_FRESH_MS = 5000; // past this, the last course no longer says which way the user goes
const GPS_OPTIONS = { enableHighAccuracy: true, maximumAge: 1000 };

/** Old versions of iOS only have `window.orientation`. */
function screenAngle() {
  return window.screen?.orientation?.angle ?? window.orientation ?? 0;
}

export class HeadingSensors {
  /**
   * `onHeading` receives each heading, with `isSparse` when readings are far apart: without a
   * compass, only the GPS gives one, about once a second.
   */
  constructor(onHeading) {
    this.onHeading = onHeading;
    this.isListening = false;
    this.isGpsAllowed = false; // the app got a position: no need to ask the browser
    this.watchId = null;
    this.gpsTimer = null;
    this.clearReadings();
    this.onAbsolute = (event) => this.readCompass(event, { isAbsoluteEvent: true });
    this.onOrientation = (event) => {
      // Both events of a browser that has the absolute one would report twice.
      if (!this.hasAbsolute) this.readCompass(event);
    };
    this.onScreenTurn = () => this.readScreen();
  }

  clearReadings() {
    this.lastEvent = null; // the last one that gave a heading
    this.compassHeading = null;
    this.gpsHeading = null; // only while fresh
    this.hasAbsolute = false;
    this.isAbsoluteEvent = false;
  }

  start() {
    if (this.isListening) return;
    this.isListening = true;
    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', this.onAbsolute);
    }
    window.addEventListener('deviceorientation', this.onOrientation);
    window.screen?.orientation?.addEventListener?.('change', this.onScreenTurn);
    this.followGpsIfAllowed();
  }

  stop() {
    if (!this.isListening) return;
    this.isListening = false;
    window.removeEventListener('deviceorientationabsolute', this.onAbsolute);
    window.removeEventListener('deviceorientation', this.onOrientation);
    window.screen?.orientation?.removeEventListener?.('change', this.onScreenTurn);
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    clearTimeout(this.gpsTimer);
    this.clearReadings();
  }

  readCompass(event, { isAbsoluteEvent = false } = {}) {
    const heading = headingFromDeviceOrientation(event, screenAngle(), { isAbsoluteEvent });
    if (heading === null) return;
    this.lastEvent = event;
    this.isAbsoluteEvent = isAbsoluteEvent;
    this.hasAbsolute ||= isAbsoluteEvent;
    this.compassHeading = heading;
    this.report();
  }

  /** A turned screen changes the heading of the same reading, and may not send another. */
  readScreen() {
    if (this.lastEvent) this.readCompass(this.lastEvent, { isAbsoluteEvent: this.isAbsoluteEvent });
  }

  async followGpsIfAllowed() {
    if (!this.isGpsAllowed) {
      // Following the course must not open a permission prompt of its own.
      const permission = await navigator.permissions
        ?.query({ name: 'geolocation' })
        .catch(() => null); // a browser that cannot tell: wait for a position of the app
      if (permission?.state !== 'granted') return;
    }
    this.watchGps();
  }

  /** The app just got a position: the user allows it. */
  followGps() {
    this.isGpsAllowed = true;
    if (this.isListening) this.watchGps();
  }

  watchGps() {
    if (!this.isListening || this.watchId !== null || !navigator.geolocation?.watchPosition) return;
    this.watchId = navigator.geolocation.watchPosition(
      ({ coords }) => this.readGps(coords),
      // Only a help to the compass: the guard of js/compass.js reports a map that cannot turn.
      () => {},
      GPS_OPTIONS
    );
  }

  readGps(coords) {
    const heading = headingFromGps(coords);
    if (heading === null) return; // the last course stays until it is too old
    this.gpsHeading = heading;
    clearTimeout(this.gpsTimer);
    this.gpsTimer = setTimeout(() => {
      this.gpsHeading = null;
      this.report();
    }, GPS_FRESH_MS);
    this.report();
  }

  report() {
    const { compassHeading, gpsHeading } = this;
    const heading = chooseHeading({ compassHeading, gpsHeading, isGpsFresh: gpsHeading !== null });
    if (heading !== null) this.onHeading(heading, { isSparse: compassHeading === null });
  }
}
