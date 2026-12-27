/**
 * Which way the user faces, and the angle that turns the map that way. All angles are in degrees,
 * clockwise: a heading of 0 is north, 90 is east.
 */

// Slower than this, the course given by the GPS is mostly noise.
export const MIN_GPS_HEADING_SPEED_MPS = 1.5;

// Each reading moves the map a part of the way, and tiny differences are trembling.
const USUAL_SMOOTHING = { factor: 0.25, minStepDeg: 0.8 };
// Without small movements: the map only jumps, for a change that is worth it.
const REDUCED_SMOOTHING = { factor: 1, minStepDeg: 5 };

export function normalizeDegrees(degrees) {
  return ((degrees % 360) + 360) % 360;
}

/** Shortest signed turn from one angle to another, in [-180, 180). */
export function shortestAngleDelta(fromDeg, toDeg) {
  return normalizeDegrees(toDeg - fromDeg + 180) - 180;
}

/**
 * Heading of the top of the screen, from an orientation event of the device, or `null` when the
 * event does not say where north is. `screenAngle` is how far the screen is turned.
 */
export function headingFromDeviceOrientation(event, screenAngle = 0, { isAbsoluteEvent = false } = {}) {
  const angle = Number.isFinite(screenAngle) ? screenAngle : 0;
  // iOS. A negative value means that the compass is not calibrated.
  if (Number.isFinite(event?.webkitCompassHeading) && event.webkitCompassHeading >= 0) {
    return normalizeDegrees(event.webkitCompassHeading + angle);
  }
  // W3C: `alpha` turns counterclockwise, and only an absolute one starts from north.
  if ((isAbsoluteEvent || event?.absolute === true) && Number.isFinite(event?.alpha)) {
    return normalizeDegrees(360 - event.alpha + angle);
  }
  return null;
}

/**
 * Course over the ground, or `null` when not moving fast enough. The way the screen is turned
 * plays no part in it.
 */
export function headingFromGps(coords) {
  const isMoving = Number.isFinite(coords?.speed) && coords.speed >= MIN_GPS_HEADING_SPEED_MPS;
  if (!isMoving || !Number.isFinite(coords.heading) || coords.heading < 0) return null;
  return normalizeDegrees(coords.heading);
}

/** In a moving car, the GPS is more reliable than the magnetometer. */
export function chooseHeading({ compassHeading, gpsHeading, isGpsFresh }) {
  return isGpsFresh && gpsHeading !== null ? gpsHeading : compassHeading;
}

/**
 * Next heading to show: a part of the shortest turn towards the target, or the previous one when
 * the difference is too small to matter.
 */
export function smoothHeading(
  previousHeading,
  targetHeading,
  {
    reducedMotion = false,
    factor = (reducedMotion ? REDUCED_SMOOTHING : USUAL_SMOOTHING).factor,
    minStepDeg = (reducedMotion ? REDUCED_SMOOTHING : USUAL_SMOOTHING).minStepDeg,
  } = {}
) {
  if (previousHeading === null) return normalizeDegrees(targetHeading);
  const delta = shortestAngleDelta(previousHeading, targetHeading);
  if (Math.abs(delta) < minStepDeg) return previousHeading;
  return normalizeDegrees(previousHeading + delta * factor);
}

/**
 * Bearing that puts the heading at the top of the map. Leaflet turns the map clockwise: to face
 * east, north goes to the left. The compass needle, which points north, takes the same angle.
 */
export function bearingFromHeading(heading) {
  return normalizeDegrees(360 - heading);
}
