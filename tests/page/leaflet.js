/**
 * Stand-in for the Leaflet map: remembers the markers and lets a test act on the map.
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
    on: (event, handler) => {
      mapHandlers[event] = handler;
    },
    getCenter: () => view,
    getZoom: () => 15,
    distance: () => 500, // always far enough to offer a search in the visible area
    removeLayer: () => {},
    fitBounds: () => {},
    flyTo: () => {},
    invalidateSize: () => {},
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
      tileLayer: () => layer(),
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
    move: () => {
      mapHandlers.moveend(); // the first move comes from the app itself, which centres the map
      mapHandlers.moveend();
    },
    rightClick: (lat, lng) => mapHandlers.contextmenu({ latlng: { lat, lng } }),
  };
}
