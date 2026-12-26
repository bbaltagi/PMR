/**
 * The outlines of the spots on the road: their curb polygons from the open data (`geo_shape`).
 */

function drawOutline(layer, spot, { isSelected, colors }) {
  const color = spot.isWide ? colors.wide : colors.primary;
  try {
    L.geoJSON(spot.geoShape, {
      style: {
        color,
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: isSelected ? 0.36 : 0.22,
      },
      interactive: false,
    }).addTo(layer);
  } catch {
    // A malformed shape in the open data only costs its own outline: the spot keeps its marker,
    // and the error must not reach the search, which would report the service as unreachable.
  }
}

/**
 * Replaces the outlines of `layer`: the one of the selected spot, and with `showsAll` those of
 * all the spots. `colors` holds the `primary` and `wide` colors.
 */
export function drawSpotOutlines(layer, spots, { selectedSpotId, showsAll, colors }) {
  layer.clearLayers();

  for (const spot of spots) {
    const isSelected = spot.id === selectedSpotId;
    if (!spot.geoShape || (!isSelected && !showsAll)) continue;

    drawOutline(layer, spot, { isSelected, colors });
  }
}
