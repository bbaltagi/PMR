const SIZE_DEBOUNCE_MS = 200; // Leaflet's own delay after a resize of the window
const POPUP_FADE_MS = 200; // a closed popup stays in the page until it has faded out, if it fades

/** An element of the map, as Leaflet puts it in the page: it can take the focus. */
function createMapElement(className, html = '') {
  const element = globalThis.document.createElement('div');
  element.className = className;
  element.innerHTML = html;
  globalThis.document.getElementById('map').append(element);
  return element;
}

/** The popup of a marker: its content, then its close button, as Leaflet orders them. */
function createPopupElement(html, onClose) {
  const element = createMapElement(
    'leaflet-popup',
    `<div class="leaflet-popup-content-wrapper"><div class="leaflet-popup-content">${html}</div></div>
    <a class="leaflet-popup-close-button" role="button" aria-label="Close popup" href="#close">×</a>`
  );
  element.querySelector('.leaflet-popup-close-button').addEventListener('click', (evt) => {
    evt.preventDefault();
    onClose();
  });
  return element;
}

/** As Leaflet does, a popup leaves the page at once, or once faded out; then it says so. */
function createPopup(marker, map, options, redraw) {
  const popup = {
    options: { ...options },
    handlers: {},
    getElement: () => popup.element,
    // As Leaflet does: the content is made again, then sized, then brought into view.
    update: () => redraw(popup),
    isOpen: () => marker.isPopupOpen,
    on: (event, handler) => {
      popup.handlers[event] = handler;
    },
    onRemove: () => {
      const { element } = popup;
      if (map.options.fadeAnimation === false) element.remove();
      else setTimeout(() => element.remove(), POPUP_FADE_MS);
      marker.fire('popupclose');
    },
  };
  return popup;
}

/**
 * Stand-in for the Leaflet map: remembers what it shows and lets a test act on it.
 */
export function createLeaflet({ withoutRotatePlugin = false } = {}) {
  let sizeTimer;
  let bearing = 0;
  const turns = []; // every angle the map was given
  let pansAtOnce = false;
  const layerGroups = [];
  const mapHandlers = {};
  const view = { lat: 48.86, lng: 2.34 };
  const moves = []; // every movement of the view asked to the map
  let isPanning = false;
  let isFlying = false;
  let pansDuringFlight = 0;
  let measuresWhileHidden = 0; // Leaflet would take the size of a hidden map for (0, 0)
  const observers = new Set();
  // As Leaflet does before a new movement: a flight stops where it is, without a word, and a
  // glide ends at once.
  const stopPan = () => {
    isFlying = false;
    if (!isPanning) return;
    isPanning = false;
    mapHandlers.moveend();
  };
  let zoomButtons; // made with the map, once the page is there
  let zoomOptions;
  let attribution; // the credits of the tiles, made with the map
  const openedPopups = []; // in order, with the options they were opened with
  const size = { width: 860, height: 768, hidden: false }; // all of it in the window of jsdom
  let zoom = 15;
  const goTo = ([lat, lng]) => Object.assign(view, { lat, lng });
  const container = {
    get clientWidth() {
      return size.hidden ? 0 : size.width;
    },
    get clientHeight() {
      return size.hidden ? 0 : size.height;
    },
    addEventListener: (...args) => globalThis.document.getElementById('map').addEventListener(...args),
    getBoundingClientRect: () =>
      size.hidden
        ? { top: 0, bottom: 0, height: 0, left: 0, right: 0, width: 0 }
        : { top: 0, bottom: size.height, height: size.height, left: 0, right: size.width, width: size.width },
  };

  const layer = (methods = {}) => {
    const self = {
      addTo: (parent) => {
        parent.children?.push(self);
        self.onAdd?.();
        return self;
      },
      ...methods,
    };
    return self;
  };

  const createLayerGroup = () => {
    const children = [];
    const removeLayer = (removed) => {
      children.splice(children.indexOf(removed), 1);
      removed.onRemove?.();
    };
    const clearLayers = () => [...children].forEach(removeLayer);
    const group = layer({ children, removeLayer, clearLayers });
    layerGroups.push(group);
    return group;
  };

  const map = {
    children: [],
    resizeCount: 0,
    on: (event, handler) => {
      mapHandlers[event] = handler;
    },
    getContainer: () => container,
    closePopup: () => {
      for (const marker of openedPopups) marker.closePopup();
    },
    getCenter: () => view,
    getZoom: () => zoom,
    // Close enough to the real one at the latitude of Paris.
    distance: (from, to) => {
      const [a, b] = [from, to].map((point) => (Array.isArray(point) ? point : [point.lat, point.lng]));
      return Math.hypot((b[0] - a[0]) * 111_200, (b[1] - a[1]) * 73_200);
    },
    removeLayer: (removed) => {
      map.children = map.children.filter((child) => child !== removed);
    },
    fitBounds: (bounds, options) => {
      if (size.hidden) measuresWhileHidden += 1;
      stopPan();
      moves.push({ method: 'fitBounds', animate: options.animate });
      if (!options.animate) mapHandlers.moveend(); // without an animation, at once
    },
    flyTo: (position) => {
      stopPan();
      goTo(position);
      isFlying = true;
      moves.push({ method: 'flyTo', animate: true });
    },
    setView: (center, zoom, options) => {
      stopPan();
      // Asked for the view it already shows, Leaflet moves nothing but still says it has moved.
      if (center === view) mapHandlers.moveend();
      else {
        goTo(center);
        moves.push({ method: 'setView', animate: options.animate });
      }
    },
    // Leaflet calls it by itself to bring a popup into view.
    panBy: (offset, options) => moves.push({ method: 'panBy', animate: options?.animate !== false }),
    // As Leaflet does when the new size differs from the one it knew: `moveend` comes first, at
    // once, unless it is asked to be delayed until the size stops changing.
    invalidateSize: ({ debounceMoveend = false } = {}) => {
      map.resizeCount += 1;
      if (size.hidden) measuresWhileHidden += 1;
      if (debounceMoveend) {
        clearTimeout(sizeTimer);
        sizeTimer = setTimeout(() => mapHandlers.moveend(), SIZE_DEBOUNCE_MS);
      } else mapHandlers.moveend();
      mapHandlers.resize?.();
    },
  };

  // What the plugin `leaflet-rotate` adds to the map. It turns at once, unless asked to glide.
  const turn = (degrees, animate = false) => {
    if (!map.options.rotate) return;
    bearing = ((degrees % 360) + 360) % 360;
    turns.push({ bearing, animate, whileHidden: size.hidden, duringFlight: isFlying });
    mapHandlers.rotate?.();
  };
  const rotation = {
    getBearing: () => bearing,
    setBearing: (degrees) => turn(degrees),
    resetNorth: ({ animate }) => turn(0, animate),
  };
  if (!withoutRotatePlugin) Object.assign(map, rotation);

  const createMarker = (position, options) => {
    const handlers = {};
    const marker = layer({
      title: options.title,
      options,
      isPopupOpen: false,
      bindPopup: (html, popupOptions) => {
        marker.popupHtml = html;
        marker.popup = createPopup(marker, map, popupOptions, (popup) => {
          popup.element.querySelector('.leaflet-popup-content').innerHTML = marker.popupHtml;
          popup.handlers.contentupdate?.();
        });
      },
      getPopup: () => marker.popup,
      on: (event, handler) => {
        handlers[event] = [...(handlers[event] ?? []), handler];
      },
      fire: (event) => handlers[event]?.forEach((handler) => handler()),
      // A click or a tap: Leaflet opens or closes the popup of the marker.
      click: () => {
        marker.togglePopup();
        marker.fire('click');
      },
      togglePopup: () => (marker.isPopupOpen ? marker.closePopup() : marker.openPopup()),
      setIcon: (icon) => {
        marker.icon = icon;
        if (marker.element) marker.element.innerHTML = icon.html; // Leaflet keeps the element
      },
      setPopupContent: (html) => {
        marker.popupHtml = html;
        if (marker.isPopupOpen) marker.popup.update();
      },
      setZIndexOffset: (offset) => {
        options.zIndexOffset = offset;
      },
      onAdd: () => {
        if (options.icon.className !== 'pmr-pin-wrapper') return;
        marker.element = createMapElement(options.icon.className, options.icon.html);
        marker.element.title = options.title;
        marker.element.tabIndex = 0;
        marker.element.setAttribute('role', 'button');
      },
      onRemove: () => {
        marker.element?.remove();
        marker.element = null;
        marker.closePopup();
      },
      getElement: () => marker.element,
      closePopup: () => {
        if (!marker.isPopupOpen) return;
        marker.popup.onRemove(map);
        marker.isPopupOpen = false;
      },
      openPopup: () => {
        map.closePopup();
        marker.isPopupOpen = true;
        marker.popup.element = createPopupElement(marker.popupHtml, marker.closePopup);
        openedPopups.push(marker);
        marker.popup.handlers.contentupdate?.(); // Leaflet fires it before sizing the popup
        if (pansAtOnce) {
          if (isFlying) pansDuringFlight += 1;
          mapHandlers.autopanstart();
          mapHandlers.moveend();
        }
        marker.fire('popupopen');
      },
    });
    marker.icon = options.icon;
    return marker;
  };

  const endMove = () => {
    isFlying = false;
    mapHandlers.moveend();
  };
  // A move of the user, about 1 km to the east.
  const drag = () => {
    stopPan();
    view.lng += 0.014;
    mapHandlers.moveend();
  };

  class ResizeObserver {
    constructor(callback) {
      this.callback = callback;
    }

    observe() {
      observers.add(this.callback);
    }
  }

  // Two fingers on the map: the plugin then turns it by itself, unless the gesture is off.
  const touchRotateTo = (degrees) => {
    if (!map.options.touchRotate) return;
    const { document, window } = globalThis;
    const event = Object.assign(new window.Event('touchstart', { bubbles: true }), { touches: [{}, {}] });
    document.getElementById('map').dispatchEvent(event);
    turn(degrees);
  };

  return {
    ResizeObserver,
    touchRotateTo,
    L: {
      Map: { prototype: withoutRotatePlugin ? {} : rotation },
      map: (id, options) => {
        map.options = options;
        attribution = globalThis.document.createElement('div');
        map.attributionControl = { getContainer: () => attribution };
        // Unless told not to, Leaflet follows the size of the window by itself.
        if (options.trackResize !== false) {
          globalThis.window.addEventListener('resize', () => map.invalidateSize({ debounceMoveend: true }));
        }
        return map;
      },
      control: {
        zoom: (options) => {
          zoomOptions = options;
          zoomButtons = globalThis.document.createElement('div');
          return layer({ getContainer: () => zoomButtons });
        },
      },
      tileLayer: (url, options) => layer({ tileHost: new URL(url).hostname, options }),
      circle: () => layer(),
      // Leaflet reads the shape at once, and throws on one it cannot draw.
      geoJSON: (shape) => {
        if (shape.type !== 'Feature') throw new Error('Invalid GeoJSON object.');
        return layer({ shape });
      },
      divIcon: (options) => options,
      latLng: () => ({ toBounds: () => ({}) }),
      layerGroup: createLayerGroup,
      marker: createMarker,
    },
    bearing: () => bearing,
    turns,
    spotMarkers: () =>
      layerGroups
        .flatMap((group) => group.children)
        .filter((child) => child.icon?.className === 'pmr-pin-wrapper'),
    originMarkers: () =>
      layerGroups
        .flatMap((group) => group.children)
        .filter((child) => child.icon?.className === 'origin-pin-wrapper'),
    moves,
    polygons: () => layerGroups.flatMap((group) => group.children).filter((child) => child.shape),
    zoomTo: (level) => {
      zoom = level;
      mapHandlers.zoomend();
    },
    options: () => map.options,
    autoPan: () => map.panBy([0, -40]),
    // With reduced motion, a popup opened out of view moves the map before `openPopup` returns.
    panPopupsAtOnce: () => {
      pansAtOnce = true;
    },
    openedPopups,
    startPan: () => {
      isPanning = true;
    },
    isPanning: () => isPanning,
    zoomButtons: () => zoomButtons,
    attribution: () => attribution,
    zoomOptions: () => zoomOptions,
    // A click on the map itself closes the open popup.
    click: () => map.closePopup(),
    endMove,
    drag,
    isFlying: () => isFlying,
    pansDuringFlight: () => pansDuringFlight,
    measuresWhileHidden: () => measuresWhileHidden,
    resizeMap: () => observers.forEach((callback) => callback()),
    autoPanStart: () => mapHandlers.autopanstart(),
    resizeWindow: () => globalThis.window.dispatchEvent(new globalThis.window.Event('resize')),
    setHidden: (hidden) => {
      size.hidden = hidden;
    },
    setWidth: (width) => {
      size.width = width;
    },
    setHeight: (height) => {
      size.height = height;
    },
    tileOptions: () => map.children.find((child) => child.tileHost).options,
    tileHosts: () => map.children.filter((child) => child.tileHost).map((child) => child.tileHost),
    resizeCount: () => map.resizeCount,
    move: () => {
      endMove(); // the first move comes from the app itself, which centres the map
      drag();
    },
    rightClick: (lat, lng) => mapHandlers.contextmenu({ latlng: { lat, lng } }),
  };
}
