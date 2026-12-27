/**
 * Stand-ins for what tells a device where it faces, and whether its page is on screen.
 */

const ORIENTATION_TYPES = ['deviceorientation', 'deviceorientationabsolute'];

/** Which orientation events the page is still listening to. */
function watchOrientationListeners(window) {
  const listeners = new Set();
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  window.addEventListener = (type, listener, options) => {
    if (ORIENTATION_TYPES.includes(type)) listeners.add(type);
    add(type, listener, options);
  };
  window.removeEventListener = (type, listener, options) => {
    listeners.delete(type);
    remove(type, listener, options);
  };
  return () => [...listeners].sort();
}

/**
 * `orientationPermission` makes the browser ask for it, as iOS does: 'granted' | 'denied' |
 * 'prompt' (Chrome) | 'error', or 'pending' until `answerPermission`. `screenAngle` gives the screen an orientation.
 */
function addBrowserFeatures(window, { orientationPermission, screenAngle, secureContext }) {
  const permission = { calls: 0, answer: null };
  if (orientationPermission) {
    window.DeviceOrientationEvent = {
      requestPermission: (...args) => {
        permission.calls += 1;
        permission.args = args;
        if (orientationPermission === 'error') return Promise.reject(new TypeError('Not allowed'));
        if (orientationPermission !== 'pending') return Promise.resolve(orientationPermission);
        return new Promise((resolve) => {
          permission.answer = resolve;
        });
      },
    };
  }
  let screen = null;
  if (screenAngle !== undefined) {
    screen = Object.assign(new window.EventTarget(), { angle: screenAngle });
    Object.defineProperty(window.screen, 'orientation', { value: screen });
  }
  if (secureContext !== undefined) window.isSecureContext = secureContext;
  return { permission, screen };
}

export function createSensors(window, options) {
  const listening = watchOrientationListeners(window);
  const { permission, screen } = addBrowserFeatures(window, options);
  if (options.absoluteEvents) window.ondeviceorientationabsolute = null;
  let isHidden = false;
  Object.defineProperty(window.document, 'hidden', { get: () => isHidden });

  return {
    listening,
    permission,
    orient: (values, type = 'deviceorientation') => {
      window.dispatchEvent(Object.assign(new window.Event(type), values));
    },
    turnScreen: (angle) => {
      screen.angle = angle;
      screen.dispatchEvent(new window.Event('change'));
    },
    setPageHidden: (hidden) => {
      isHidden = hidden;
      window.document.dispatchEvent(new window.Event('visibilitychange'));
    },
  };
}
