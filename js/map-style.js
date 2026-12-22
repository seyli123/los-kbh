// A small MapLibre style on OpenFreeMap's OpenMapTiles data: only water, parks,
// buildings, rails, roads, and the names of streets and districts. No shops.
import { MAP } from './config.js';

const c = MAP.colors;
const classIn = (...names) => ['match', ['get', 'class'], names, true, false];
const width = (z11, z14, z18) => ['interpolate', ['exponential', 1.5], ['zoom'], 11, z11, 14, z14, 18, z18];

// The names along the streets: light, with a dark edge, so they can be read on the dark roads
const names = (id, classes, minzoom, size) => ({
  id, type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom, filter: classIn(...classes),
  layout: {
    'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 13, size, 17, size + 3], 'text-letter-spacing': 0.02, 'text-padding': 6, 'text-max-angle': 35,
  },
  paint: { 'text-color': c.street, 'text-halo-color': c.land, 'text-halo-width': 1.8 },
});

const fill = (id, layer, color, filter, extra = {}) => ({
  id, type: 'fill', source: 'osm', 'source-layer': layer,
  ...(filter && { filter }), paint: { 'fill-color': color }, ...extra,
});
const road = (id, classes, lineWidth, extra = {}) => ({
  id, type: 'line', source: 'osm', 'source-layer': 'transportation',
  filter: ['all', classIn(...classes), ['!=', ['get', 'brunnel'], 'tunnel']],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': c.road, 'line-width': lineWidth, ...extra.paint },
  ...(extra.minzoom && { minzoom: extra.minzoom }),
});

export const mapStyle = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    waypoint: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    route: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    reach: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    fill('wood', 'landcover', c.park, classIn('wood', 'grass')),
    fill('park', 'park', c.park),
    fill('cemetery', 'landuse', c.park, classIn('cemetery')),
    fill('water', 'water', c.water, ['!=', ['get', 'brunnel'], 'tunnel']),
    { id: 'waterway', type: 'line', source: 'osm', 'source-layer': 'waterway',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: { 'line-color': c.water, 'line-width': width(1, 2, 8) } },
    fill('building', 'building', c.building, null, { minzoom: 13.5 }),
    road('rail', ['rail', 'transit'], width(0.6, 1, 2), { paint: { 'line-opacity': 0.7 } }),
    road('path', ['path', 'pedestrian'], width(0.2, 0.7, 4), { minzoom: 13.5, paint: { 'line-opacity': 0.6 } }),
    road('minor', ['minor', 'service', 'track'], width(0.3, 1.5, 12), { minzoom: 11.5, paint: { 'line-opacity': 0.8 } }),
    road('major', ['tertiary', 'secondary', 'primary', 'trunk'], width(1.2, 4, 22)),
    road('motorway', ['motorway'], width(2, 5, 26)),
    { id: 'reach-area', type: 'fill', source: 'reach', paint: { 'fill-color': c.reach, 'fill-opacity': 0.07 } },
    { id: 'reach', type: 'line', source: 'reach',
      paint: { 'line-color': c.reach, 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [3, 2.4] } },
    { id: 'route-edge', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.routeEdge, 'line-width': width(8, 9, 22) } },
    { id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.route, 'line-width': width(4.5, 5.5, 15) } },
    { id: 'waypoint-glow', type: 'line', source: 'waypoint',
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': c.waypoint, 'line-width': 12, 'line-opacity': 0.22, 'line-blur': 8 } },
    { id: 'waypoint', type: 'line', source: 'waypoint',
      paint: { 'line-color': c.waypoint, 'line-width': 4, 'line-dasharray': [2, 1.4] } },
    names('minor-names', ['minor', 'service', 'pedestrian', 'path', 'track'], 14.4, 11),
    names('major-names', ['tertiary', 'secondary', 'primary', 'trunk', 'motorway'], 12.8, 12),
    { id: 'district', type: 'symbol', source: 'osm', 'source-layer': 'place',
      minzoom: 10, maxzoom: 16, filter: classIn('suburb', 'quarter', 'borough'),
      layout: {
        'text-field': ['coalesce', ['get', 'name:da'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'], 'text-size': 10, 'text-transform': 'uppercase',
        'text-letter-spacing': 0.18, 'text-max-width': 8, 'text-padding': 12,
      },
      paint: { 'text-color': c.label, 'text-halo-color': c.land, 'text-halo-width': 1.4 } },
  ],
};
