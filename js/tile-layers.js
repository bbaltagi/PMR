/**
 * The background maps the user can choose from: where their tiles come from and how to credit them.
 */

// The corners of a turned map need new tiles at once. Leaflet waits for the end of a move on a
// phone, and `leaflet-rotate` then ignores the rotation.
const updateWhenIdle = false;

export const TILE_LAYERS = {
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 20,
      maxNativeZoom: 19,
      updateWhenIdle,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL) · Données <a href="https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/" target="_blank" rel="noopener">Ville de Paris — Open Data Paris</a> (ODbL)',
    },
  },
  ign: {
    url: 'https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    options: {
      maxZoom: 20,
      maxNativeZoom: 19,
      updateWhenIdle,
      attribution:
        '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN — Plan IGN</a> (Licence Ouverte 2.0) · Données <a href="https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/" target="_blank" rel="noopener">Ville de Paris — Open Data Paris</a> (ODbL)',
    },
  },
};
