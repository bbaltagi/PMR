/**
 * The compass button of the map: turns the map to the way the user faces, or back to north up.
 */

import { HeadingSensors } from './heading-sensors.js';
import { prefersReducedMotion } from './motion.js';
import { bearingFromHeading, smoothHeading } from './orientation.js';
import { notify } from './results-view.js';
import { announce, setButtonUnavailable, setPressedButtons } from './ui.js';

// A device that has a compass answers at once.
const SENSOR_TIMEOUT_MS = 1500;
const BUTTON = '#btn-compass';
const MESSAGES = {
  on: 'Orientation dynamique activée',
  off: 'Carte orientée nord en haut',
  denied: 'Autorisation d’orientation refusée. La carte reste orientée nord en haut.',
  missing: 'Capteur d’orientation indisponible sur cet appareil.',
  insecure: 'L’orientation demande une connexion sécurisée (HTTPS). La carte reste nord en haut.',
};

/** The needle points to the north of the map: it takes the angle of the map. */
export function pointNeedle(bearing) {
  document.querySelector('.compass-needle').style.transform = `rotate(${bearing}deg)`;
}

/**
 * iOS, and recent versions of Chrome, only give the orientation once allowed, and only ask during
 * a click. `true` asks for the magnetometer too, without which there is no north.
 */
async function askPermission() {
  const api = window.DeviceOrientationEvent;
  if (typeof api?.requestPermission !== 'function') return true;
  try {
    return (await api.requestPermission(true)) === 'granted';
  } catch {
    return false; // the caller tells the user
  }
}

class Compass {
  constructor(mapController) {
    this.map = mapController;
    this.button = document.querySelector(BUTTON);
    this.liveRegion = document.getElementById('sr-live');
    this.sensors = new HeadingSensors((heading, options) => this.turnTo(heading, options));
    this.isOn = false; // the choice of the user, kept while the sensors are suspended
    this.isAsking = false;
    this.heading = null; // the one the map shows
    this.guardTimer = null;
  }

  connect() {
    this.button.hidden = !this.map.canRotate;
    if (this.button.hidden) return;
    this.button.addEventListener('click', () => this.toggle());
    document.addEventListener('visibilitychange', () => this.refresh());
    window.addEventListener('resize', () => this.refresh()); // a wider window shows the map again
  }

  async toggle() {
    if (this.isAsking) return;
    if (this.isOn) {
      this.turnOff();
      announce(this.liveRegion, MESSAGES.off);
      return;
    }
    // Strictly: a browser that does not say is not refused.
    if (window.isSecureContext === false) {
      notify(MESSAGES.insecure);
      return;
    }
    this.isAsking = true;
    setButtonUnavailable(this.button, true);
    const isAllowed = await askPermission(); // asks before its first pause, still within the click
    setButtonUnavailable(this.button, false);
    this.isAsking = false;
    if (isAllowed) this.turnOn();
    else notify(MESSAGES.denied);
  }

  turnOn() {
    this.isOn = true;
    this.press();
    this.refresh();
  }

  turnOff() {
    this.isOn = false;
    this.press();
    this.refresh();
    this.heading = null;
    this.map.resetNorth();
  }

  press() {
    setPressedButtons(BUTTON, () => this.isOn);
  }

  /** The sensors only run for a map on screen: they drain the battery. */
  refresh() {
    if (!this.isOn || document.hidden || !this.map.isDisplayed()) {
      clearTimeout(this.guardTimer);
      this.sensors.stop();
      return;
    }
    if (this.sensors.isListening) return; // or a resize would start the wait again
    this.sensors.start();
    if (this.heading === null) this.guardTimer = setTimeout(() => this.giveUp(), SENSOR_TIMEOUT_MS);
  }

  giveUp() {
    this.turnOff();
    notify(MESSAGES.missing);
  }

  turnTo(heading, { isSparse }) {
    if (this.heading === null) {
      clearTimeout(this.guardTimer);
      announce(this.liveRegion, MESSAGES.on);
    }
    this.heading = smoothHeading(this.heading, heading, {
      reducedMotion: prefersReducedMotion(),
      // A part of the way at each of rare readings would leave the map behind.
      ...(isSparse && { factor: 1 }),
    });
    this.map.setBearing(bearingFromHeading(this.heading));
  }

  /** To call once the app has a GPS position: its course can then be followed. */
  followGps() {
    this.sensors.followGps();
  }
}

export function connectCompass(mapController) {
  const compass = new Compass(mapController);
  compass.connect();
  return compass;
}
