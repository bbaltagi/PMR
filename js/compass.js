/**
 * The compass button of the map: turns the map to the way the user faces, or back to north up.
 * The user can also turn the map with two fingers, which ends the following.
 */

import { HeadingSensors } from './heading-sensors.js';
import { prefersReducedMotion } from './motion.js';
import { bearingFromHeading, shortestAngleDelta, smoothHeading } from './orientation.js';
import { hideBannerShowing, showBanner } from './results-view.js';
import { announce, setButtonUnavailable, setPressedButtons } from './ui.js';

// A device that has a compass answers at once.
const SENSOR_TIMEOUT_MS = 1500;
// A smaller turn is the shaking of the fingers of a zoom.
const MANUAL_TURN_DEG = 10;
const NORTH_TOLERANCE_DEG = 1;
const BUTTON = '#btn-compass';
const LABELS = {
  orient: 'Orienter la carte dans le sens de déplacement',
  north: 'Remettre la carte nord en haut',
};
const MESSAGES = {
  on: 'Orientation dynamique activée',
  off: 'Carte orientée nord en haut',
  released: 'Orientation dynamique désactivée',
};
const WARNINGS = {
  denied:
    'Accès aux capteurs refusé : autorisez « Capteurs de mouvement » dans les paramètres du site (Android) ou « Mouvements et orientation » dans Safari (iPhone, en rouvrant l’onglet) pour orienter la carte avec la boussole. Vous pouvez toujours tourner la carte à deux doigts.',
  missing:
    'Aucune orientation reçue : cet appareil n’a pas de boussole compatible, ou l’accès « Capteurs de mouvement » est bloqué dans les paramètres du navigateur. Vous pouvez tourner la carte à deux doigts.',
  insecure:
    'La boussole automatique demande une connexion sécurisée (HTTPS) pour lire les capteurs du téléphone. Vous pouvez toujours tourner la carte à deux doigts.',
};

function warn(message) {
  showBanner({ type: 'warn', message });
}

/** The needle points to the north of the map: it takes the angle of the map. */
function pointNeedle(bearing) {
  document.querySelector('.compass-needle').style.transform = `rotate(${bearing}deg)`;
}

/**
 * iOS, and recent versions of Chrome, have a permission to ask for during a click. Only a refusal
 * counts: Chrome may answer 'prompt' and send the orientation all the same.
 */
async function askPermission() {
  const api = window.DeviceOrientationEvent;
  if (typeof api?.requestPermission !== 'function') return true;
  try {
    return (await api.requestPermission()) !== 'denied';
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
    this.map.onBearingChange((bearing, change) => this.followBearing(bearing, change));
    document.addEventListener('visibilitychange', () => this.refresh());
    window.addEventListener('resize', () => this.refresh()); // a wider window shows the map again
  }

  async toggle() {
    if (this.isAsking) return;
    // A map turned by hand goes back north up first, which needs no sensor.
    if (this.isOn || this.isTurned()) {
      this.turnOff();
      announce(this.liveRegion, MESSAGES.off);
      return;
    }
    // Strictly: a browser that does not say is not refused.
    if (window.isSecureContext === false) {
      warn(WARNINGS.insecure);
      return;
    }
    this.isAsking = true;
    setButtonUnavailable(this.button, true);
    const isAllowed = await askPermission(); // asks before its first pause, still within the click
    setButtonUnavailable(this.button, false);
    this.isAsking = false;
    if (isAllowed) this.setFollowing(true);
    else warn(WARNINGS.denied);
  }

  /** The choice of the user. Off, the map keeps its angle. */
  setFollowing(isOn) {
    this.isOn = isOn;
    this.press();
    this.refresh();
    if (!isOn) this.heading = null;
  }

  turnOff() {
    this.setFollowing(false);
    this.map.resetNorth();
  }

  press() {
    setPressedButtons(BUTTON, () => this.isOn);
    this.nameButton();
  }

  isTurned() {
    return Math.abs(shortestAngleDelta(0, this.map.getBearing())) >= NORTH_TOLERANCE_DEG;
  }

  /** Says what a click will do. */
  nameButton() {
    const name = !this.isOn && this.isTurned() ? LABELS.north : LABELS.orient;
    this.button.setAttribute('aria-label', name);
    this.button.title = name;
  }

  followBearing(bearing, { isFromUser }) {
    pointNeedle(bearing);
    if (isFromUser && this.isOn && this.isTurnedAway(bearing)) {
      this.setFollowing(false);
      announce(this.liveRegion, MESSAGES.released);
    }
    this.nameButton();
  }

  /** From the angle of the sensors, or from north up before their first reading. */
  isTurnedAway(bearing) {
    const followed = this.heading === null ? 0 : bearingFromHeading(this.heading);
    return Math.abs(shortestAngleDelta(followed, bearing)) >= MANUAL_TURN_DEG;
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
    warn(WARNINGS.missing);
  }

  turnTo(heading, { isSparse }) {
    if (this.heading === null) {
      clearTimeout(this.guardTimer);
      Object.values(WARNINGS).forEach(hideBannerShowing); // an earlier try had failed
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
