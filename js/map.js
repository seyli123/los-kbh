// The MapLibre map: my arrow, the mission blips and the waypoint line.
import { CATEGORIES, MAP } from './config.js';
import { distanceKm } from './geo.js';
import { icon } from './icons.js';
import { mapStyle } from './map-style.js';

const LIBRARY = {
  src: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js',
  integrity: 'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL',
};
// The strip of map between the header and the open card, in px.
const HEADER_HEIGHT = 115;
const CARD_GAP = 36;
const MIN_ROUTE_HEIGHT = 50;
const FAR_AWAY_KM = 30;

function loadLibrary() {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), {
      ...LIBRARY, crossOrigin: 'anonymous', onload: () => resolve(window.maplibregl), onerror: reject,
    });
    document.head.append(script);
  });
}

export async function createMap(container, { start, onBlip, onBackground }) {
  const maplibregl = await loadLibrary();
  const map = new maplibregl.Map({
    container,
    style: mapStyle,
    center: start ? [start.lng, start.lat] : MAP.fallbackCenter,
    zoom: MAP.zoom,
    minZoom: 9,
    maxZoom: 18,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  // OpenStreetMap's licence asks for a credit; fold it into the small (i) after a moment.
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  setTimeout(() => {
    const credit = container.querySelector('.maplibregl-ctrl-attrib');
    credit?.classList.remove('maplibregl-compact-show');
    credit?.removeAttribute('open');
  }, 5000);

  const blips = new Map(); // mission id -> { marker, element, look }
  let me = null;
  let meMarker = null;
  let selected = null;
  let cardHeight = 0;      // how much of the map the open card and tab bar cover
  let hasMoved = false;    // once I pan the map, stop recentring it for me

  map.on('dragstart', () => { hasMoved = true; });
  map.on('click', onBackground);

  const lngLat = (p) => [p.lng, p.lat];

  function drawWaypoint() {
    const features = me && selected ? [{
      type: 'Feature', properties: {},
      geometry: { type: 'LineString', coordinates: [lngLat(me), lngLat(selected)] },
    }] : [];
    map.getSource('waypoint')?.setData({ type: 'FeatureCollection', features });
  }
  map.on('load', drawWaypoint);

  // Show me and the blip together in the free strip above the card. On a very
  // short screen, or when I'm far away, just centre the blip in that strip.
  function frameSelected() {
    const height = container.clientHeight;
    const bottom = cardHeight + CARD_GAP;
    const free = height - HEADER_HEIGHT - bottom;
    if (me && free >= MIN_ROUTE_HEIGHT && distanceKm(me, selected) < FAR_AWAY_KM) {
      const bounds = new maplibregl.LngLatBounds(lngLat(me), lngLat(me)).extend(lngLat(selected));
      map.fitBounds(bounds, { padding: { top: HEADER_HEIGHT, bottom, left: 56, right: 56 }, maxZoom: 15, duration: 700 });
    } else {
      const stripCentre = HEADER_HEIGHT + free / 2;
      map.easeTo({ center: lngLat(selected), offset: [0, stripCentre - height / 2], duration: 600 });
    }
  }

  return {
    setMissions(missions) {
      // Keep the blips that look the same; a sync can move or recolour the others.
      const look = (m) => JSON.stringify([m.lat, m.lng, m.category, m.overdue, m.faded, m.title, m.dayLabel]);
      const looks = new Map(missions.map((m) => [m.id, look(m)]));
      for (const [id, blip] of blips) {
        if (looks.get(id) !== blip.look) { blip.marker.remove(); blips.delete(id); }
      }
      for (const m of missions) {
        if (blips.has(m.id)) continue;
        const { label, icon: iconName, color } = CATEGORIES[m.category];
        const element = document.createElement('button');
        element.type = 'button';
        element.className = ['blip', m.overdue && 'overdue', m.faded && 'faded', m.id === selected?.id && 'selected'].filter(Boolean).join(' ');
        element.style.setProperty('--color', color);
        element.setAttribute('aria-label', `${label}: ${[m.title, m.dayLabel].filter(Boolean).join(', ')}`);
        element.innerHTML = `<span class="blip-dot">${icon(iconName, m.faded ? 13 : 16, 2.4)}</span>`;
        if (m.dayLabel) {
          const day = Object.assign(document.createElement('span'), { className: 'blip-day', textContent: m.dayLabel });
          element.append(day);
        }
        element.addEventListener('click', (event) => { event.stopPropagation(); onBlip(m.id); });
        const marker = new maplibregl.Marker({ element }).setLngLat(lngLat(m)).addTo(map);
        blips.set(m.id, { marker, element, look: look(m) });
      }
    },

    select(mission, coveredHeight = 0) {
      selected = mission;
      cardHeight = coveredHeight;
      for (const [id, { element }] of blips) element.classList.toggle('selected', id === mission?.id);
      drawWaypoint();
      if (mission) frameSelected();
    },

    setMe(position) {
      const firstFix = !me;
      me = position;
      if (!meMarker) {
        const element = document.createElement('div');
        element.className = 'me';
        element.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 21l-8-4.5L4 21z" fill="#fff" stroke="#0d0a14" stroke-width="1.5" stroke-linejoin="round"/></svg>';
        meMarker = new maplibregl.Marker({ element, rotationAlignment: 'map' }).setLngLat(lngLat(me)).addTo(map);
        element.setAttribute('aria-label', 'You are here');
      }
      meMarker.setLngLat(lngLat(me));
      if (me.heading !== null) meMarker.setRotation(me.heading);
      drawWaypoint();
      if (firstFix && selected) frameSelected();
      else if (firstFix && !hasMoved) map.jumpTo({ center: lngLat(me) });
    },

    recenter() {
      hasMoved = false;
      map.easeTo({ center: me ? lngLat(me) : MAP.fallbackCenter, zoom: MAP.zoom, duration: 600 });
    },
  };
}
