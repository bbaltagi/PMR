/**
 * Stand-in for the Leaflet map: remembers what it shows and lets a test act on it.
 */
export function createLeaflet() {
  const layerGroups = [];
  const mapHandlers = {};
  const view = { lat: 48.86, lng: 2.34 };

  const layer = (methods = {}) => {
    const self = {
      addTo: (parent) => {
        parent.children?.push(self);
        return self;
      },
      ...methods,
    };
    return self;
  };

  const createLayerGroup = () => {
    const children = [];
    const group = layer({ children, clearLayers: () => children.splice(0) });
    layerGroups.push(group);
    return group;
  };

  const map = {
    children: [],
    resizeCount: 0,
    on: (event, handler) => {
      mapHandlers[event] = handler;
    },
    getCenter: () => view,
    getZoom: () => 15,
    distance: () => 500, // always far enough to offer a search in the visible area
    removeLayer: (removed) => {
      map.children = map.children.filter((child) => child !== removed);
    },
    fitBounds: () => {},
    flyTo: () => {},
    invalidateSize: () => {
      map.resizeCount += 1;
    },
  };

  const createMarker = (position, options) => {
    const marker = layer({
      title: options.title,
      isPopupOpen: false,
      bindPopup: (html) => {
        marker.popupHtml = html;
      },
      on: (event, handler) => {
        marker[event] = handler;
      },
      setIcon: (icon) => {
        marker.icon = icon;
      },
      setZIndexOffset: () => {},
      openPopup: () => {
        marker.isPopupOpen = true;
      },
    });
    marker.icon = options.icon;
    return marker;
  };

  return {
    L: {
      map: () => map,
      control: { zoom: () => layer() },
      tileLayer: (url) => layer({ tileHost: new URL(url).hostname }),
      circle: () => layer(),
      geoJSON: () => layer(),
      divIcon: (options) => options,
      latLng: () => ({ toBounds: () => ({}) }),
      layerGroup: createLayerGroup,
      marker: createMarker,
    },
    spotMarkers: () =>
      layerGroups
        .flatMap((group) => group.children)
        .filter((child) => child.icon?.className === 'pmr-pin-wrapper'),
    tileHosts: () => map.children.filter((child) => child.tileHost).map((child) => child.tileHost),
    resizeCount: () => map.resizeCount,
    move: () => {
      mapHandlers.moveend(); // the first move comes from the app itself, which centres the map
      mapHandlers.moveend();
    },
    rightClick: (lat, lng) => mapHandlers.contextmenu({ latlng: { lat, lng } }),
  };
}
