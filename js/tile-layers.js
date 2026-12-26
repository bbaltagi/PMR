/**
 * The background maps the user can choose from: where their tiles come from and how to credit them.
 */

export const TILE_LAYERS = {
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 20,
      maxNativeZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Données <a href="https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/" target="_blank" rel="noopener">Open Data Paris</a>',
    },
  },
  ign: {
    url: 'https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    options: {
      maxZoom: 20,
      maxNativeZoom: 19,
      attribution:
        '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN — Plan IGN</a> · Données <a href="https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/" target="_blank" rel="noopener">Open Data Paris</a>',
    },
  },
};
