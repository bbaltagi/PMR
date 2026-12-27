import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MIN_GPS_HEADING_SPEED_MPS,
  bearingFromHeading,
  chooseHeading,
  headingFromDeviceOrientation,
  headingFromGps,
  normalizeDegrees,
  shortestAngleDelta,
  smoothHeading,
} from '../js/orientation.js';

describe('normalizeDegrees', () => {
  const cases = [
    [0, 0],
    [360, 0],
    [725, 5],
    [-90, 270],
    [-360, 0],
  ];
  for (const [degrees, expected] of cases) {
    test(`brings ${degrees} to ${expected}`, () => {
      assert.equal(normalizeDegrees(degrees), expected);
    });
  }
});

describe('shortestAngleDelta', () => {
  const cases = [
    [10, 30, 20],
    [359, 1, 2],
    [1, 359, -2],
    [0, 180, -180],
    [720, -90, -90],
  ];
  for (const [from, to, expected] of cases) {
    test(`turns ${expected} degrees from ${from} to ${to}`, () => {
      assert.equal(shortestAngleDelta(from, to), expected);
    });
  }
});

describe('headingFromDeviceOrientation on iOS', () => {
  const screens = [
    [0, 90],
    [90, 180],
    [180, 270],
    [270, 0],
    [-90, 0],
  ];
  for (const [screenAngle, expected] of screens) {
    test(`heads ${expected} for a compass at 90 on a screen turned by ${screenAngle}`, () => {
      assert.equal(headingFromDeviceOrientation({ webkitCompassHeading: 90 }, screenAngle), expected);
    });
  }

  test('prefers the compass heading to a relative alpha', () => {
    const event = { webkitCompassHeading: 45, alpha: 200, absolute: false };
    assert.equal(headingFromDeviceOrientation(event), 45);
  });

  test('gives nothing while the compass is not calibrated', () => {
    assert.equal(headingFromDeviceOrientation({ webkitCompassHeading: -1, alpha: 10 }), null);
  });

  test('ignores a screen angle that is not a number', () => {
    assert.equal(headingFromDeviceOrientation({ webkitCompassHeading: 12 }, undefined), 12);
    assert.equal(headingFromDeviceOrientation({ webkitCompassHeading: 12 }, NaN), 12);
  });
});

describe('headingFromDeviceOrientation with an absolute alpha', () => {
  test('turns the counterclockwise alpha into a clockwise heading', () => {
    assert.equal(headingFromDeviceOrientation({ alpha: 90, absolute: true }), 270);
    assert.equal(headingFromDeviceOrientation({ alpha: 0, absolute: true }), 0);
  });

  test('adds the angle of the screen', () => {
    assert.equal(headingFromDeviceOrientation({ alpha: 270, absolute: true }, 90), 180);
  });

  test('trusts the alpha of an absolute event', () => {
    assert.equal(headingFromDeviceOrientation({ alpha: 90 }, 0, { isAbsoluteEvent: true }), 270);
  });

  const useless = {
    'the relative alpha of a computer': { alpha: 90, absolute: false },
    'an event without any angle': { alpha: null, beta: null, absolute: true },
    'no event': undefined,
  };
  for (const [name, event] of Object.entries(useless)) {
    test(`gives nothing for ${name}`, () => {
      assert.equal(headingFromDeviceOrientation(event), null);
    });
  }
});

describe('headingFromGps', () => {
  test('gives the course of a moving device', () => {
    assert.equal(headingFromGps({ heading: 125, speed: 8 }), 125);
    assert.equal(headingFromGps({ heading: 360, speed: MIN_GPS_HEADING_SPEED_MPS }), 0);
  });

  const useless = {
    'a device at walking pace or slower': { heading: 125, speed: 1.4 },
    'a still device, whose course is NaN': { heading: NaN, speed: 0 },
    'a device without a speed': { heading: 125, speed: null },
    'a device without a course': { heading: null, speed: 8 },
    'no position': undefined,
  };
  for (const [name, coords] of Object.entries(useless)) {
    test(`gives nothing for ${name}`, () => {
      assert.equal(headingFromGps(coords), null);
    });
  }
});

describe('chooseHeading', () => {
  const readings = { compassHeading: 10, gpsHeading: 200 };

  test('follows a fresh GPS course rather than the compass', () => {
    assert.equal(chooseHeading({ ...readings, isGpsFresh: true }), 200);
  });

  test('returns to the compass once the GPS course is old', () => {
    assert.equal(chooseHeading({ ...readings, isGpsFresh: false }), 10);
  });

  test('keeps the compass when the GPS has no course', () => {
    assert.equal(chooseHeading({ compassHeading: 10, gpsHeading: null, isGpsFresh: true }), 10);
  });
});

describe('smoothHeading', () => {
  test('takes the first heading as it is', () => {
    assert.equal(smoothHeading(null, 370), 10);
  });

  test('goes a part of the way to the target', () => {
    assert.equal(smoothHeading(100, 140), 110);
  });

  test('crosses north clockwise without a full turn', () => {
    assert.equal(smoothHeading(359, 3), 0);
  });

  test('crosses north counterclockwise without a full turn', () => {
    assert.equal(smoothHeading(1, 357), 0);
  });

  test('does not tremble for a difference under the dead zone', () => {
    assert.equal(smoothHeading(100, 100.5), 100);
    assert.equal(smoothHeading(359.8, 0.2), 359.8);
  });

  test('jumps to the target, and only for a real turn, with reduced motion', () => {
    const options = { reducedMotion: true };
    assert.equal(smoothHeading(100, 104, options), 100);
    assert.equal(smoothHeading(100, 140, options), 140);
  });

  test('takes the whole way when asked to', () => {
    assert.equal(smoothHeading(10, 90, { factor: 1 }), 90);
  });
});

describe('bearingFromHeading', () => {
  const cases = [
    [0, 0],
    [90, 270],
    [180, 180],
    [270, 90],
  ];
  for (const [heading, bearing] of cases) {
    test(`turns the map by ${bearing} for a heading of ${heading}`, () => {
      assert.equal(bearingFromHeading(heading), bearing);
    });
  }
});
