// The MapLibre map: my arrow, the mission blips and the waypoint line.
import { ARRIVAL, CATEGORIES, MAP } from './config.js';
import { distanceKm } from './geo.js';
import { icon, skullSvg } from './icons.js';
import { mapStyle } from './map-style.js';

const LIBRARY = {
  src: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js',
  integrity: 'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL',
};
const LIBRARY_STYLE = {
  href: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.css',
  integrity: 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK',
};
// Next to OpenStreetMap's, which comes with the streets
const ROUTE_CREDIT = 'Routes © <a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">openrouteservice.org by HeiGIT</a>';
const LOAD_TIMEOUT = 20000;
// The strip of map between the header and the open card, in px.
const HEADER_HEIGHT = 91;
const CARD_GAP = 36;
const MIN_ZOOM = 9;
const MIN_ROUTE_HEIGHT = 70;
const FAR_AWAY_KM = 30;
const POP_GAP = 45;      // ms between two blips popping in
const LEAVE_TIME = 260;  // ms, matches blip-out in style.css

// Both at once, so the app itself never waits for them. Can be called again after it failed.
async function loadLibrary() {
  const add = (tag, attributes, place) => new Promise((resolve, reject) => {
    const element = Object.assign(document.createElement(tag), { ...attributes, crossOrigin: 'anonymous' });
    const fail = () => {
      clearTimeout(timer);
      element.remove();
      reject(new Error(`Could not load ${attributes.src || attributes.href}`));
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT);
    element.onerror = fail;
    element.onload = () => { clearTimeout(timer); resolve(); };
    place(element);
  });
  // Before our own stylesheet, which changes a few things in it.
  const ours = document.querySelector('link[href$="css/style.css"]');
  await Promise.all([
    window.maplibregl || add('script', LIBRARY, (element) => document.head.append(element)),
    add('link', { rel: 'stylesheet', ...LIBRARY_STYLE }, (element) => ours.before(element)),
  ]);
  return window.maplibregl;
}

// `onOpen(spot)`: it now opens there instead of on `start`, with null for Copenhagen. Not when I pan it.
// `onPan()`: I moved the map myself.
export async function createMap(container, { start, onBlip, onBackground, onOpen, onPan = () => {} }) {
  const maplibregl = await loadLibrary();
  const map = new maplibregl.Map({
    container,
    style: mapStyle,
    center: start ? [start.lng, start.lat] : MAP.fallbackCenter,
    zoom: start ? start.zoom ?? MAP.zoom : MAP.fallbackZoom,
    minZoom: Math.min(MIN_ZOOM, start?.zoom ?? MIN_ZOOM),
    maxZoom: 18,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  // OpenStreetMap's licence asks for a credit; fold it into the small (i) after a moment.
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: ROUTE_CREDIT }), 'bottom-left');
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
  let covered = 0;         // and the next mission's card with the tab bar, when nothing is selected
  let top = HEADER_HEIGHT; // the header, with the search under it
  let goal = null;         // where the route on the map goes: { line, to, covered, from }
  let pin = null;          // its marker, when it's a place without a blip
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let hasMoved = false;    // once I pan the map, stop recentring it for me
  let next = null;         // the next mission: { id, lat, lng, name }, its blip and the place under it. Null without a place
  let trail = null;        // a route I have already, to the mission I have to leave for: { id, line }
  let isClose = false;     // the second tap on the recentre button: zoomed in on me
  let wasCentred = false;  // the first tap, and I haven't moved the map since
  let isRiding = false;

  map.on('dragstart', () => { hasMoved = true; wasCentred = isClose = false; onPan(); });
  map.on('zoomstart', ({ originalEvent }) => { if (originalEvent) { hasMoved = true; wasCentred = isClose = false; onPan(); } });
  map.on('move', standBesideHome);
  map.on('click', onBackground);

  const lngLat = (p) => [p.lng, p.lat];
  const opensOn = () => (me || start ? lngLat(me || start) : MAP.fallbackCenter);

  function drawWaypoint() {
    const features = me && selected && !goal && selected.id !== trail?.id ? [{
      type: 'Feature', properties: {},
      geometry: { type: 'LineString', coordinates: [lngLat(me), lngLat(selected)] },
    }] : [];
    map.getSource('waypoint')?.setData({ type: 'FeatureCollection', features });
  }
  map.on('style.load', drawWaypoint); // 'load' waits for the streets, which never come offline

  function drawRoute() {
    const line = goal ? goal.line : trail?.line;
    const features = line ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] : [];
    map.getSource('route')?.setData({ type: 'FeatureCollection', features });
  }
  map.on('style.load', drawRoute);
  function drawPin() {
    pin?.remove();
    pin = null;
    if (!goal || goal.to.missionId) return;
    const element = document.createElement('div');
    element.className = 'route-pin';
    element.innerHTML = '<svg width="38" height="46" viewBox="0 0 38 46" aria-hidden="true"><path d="M19 44C13 35 4 28 4 18a15 15 0 0 1 30 0c0 10-9 17-15 26z" fill="#ff2e88" stroke="#000" stroke-width="2.5"/><circle cx="19" cy="18" r="6" fill="#fff" stroke="#000" stroke-width="2"/></svg>';
    pin = new maplibregl.Marker({ element, anchor: 'bottom' }).setLngLat(lngLat(goal.to)).addTo(map);
  }
  function show(next) {
    const isPinned = goal && next && goal.to === next.to;
    goal = next;
    if (!isPinned) drawPin();
    for (const [id, { element }] of blips) element.classList.toggle('selected', id === (goal ? goal.to.missionId : selected?.id));
    drawRoute();
    drawWaypoint();
  }

  // All of the route, or me and the place, above the sheet
  function frameRoute() {
    const points = goal.line || [goal.from && lngLat(goal.from), lngLat(goal.to)].filter(Boolean);
    const bounds = points.reduce((all, point) => all.extend(point), new maplibregl.LngLatBounds(points[0], points[0]));
    const top = HEADER_HEIGHT + 14;
    const room = container.clientHeight - top - goal.covered;
    const gap = Math.min(28, Math.max(6, room / 8)); // half an arrow, or less on a small phone
    map.fitBounds(bounds, { padding: { top: top + gap, bottom: goal.covered + gap, left: 44, right: 44 }, maxZoom: 16, duration: 600 });
  }

  // The dashed circle around the nearest mission: inside it, the mission finishes by itself.
  let reach = null;
  function drawReach() {
    const north = ARRIVAL.nearM / 111320; // metres in a degree
    const east = reach && north / Math.cos((reach.lat * Math.PI) / 180);
    const features = reach ? [{
      type: 'Feature', properties: {},
      geometry: { type: 'Polygon', coordinates: [Array.from({ length: 65 }, (_, i) => {
        const angle = ((i % 64) / 64) * 2 * Math.PI;
        return [reach.lng + east * Math.sin(angle), reach.lat + north * Math.cos(angle)];
      })] },
    }] : [];
    map.getSource('reach')?.setData({ type: 'FeatureCollection', features });
  }
  map.on('style.load', drawReach);

  // The middle of what I can see of the map, between the header and `bottom`, from the middle of the whole map
  const middle = (bottom) => [0, (top - bottom) / 2];

  // The first view, and the first tap on the recentre button: me and the next mission together. When that is far away or has no
  // place, my neighbourhood.
  function frameHome(duration = 0) {
    const from = me || start;
    const padding = { top: top + 30, bottom: covered + 40, left: 74, right: 82 }; // the place under the blip, and the round buttons
    const hasRoom = container.clientHeight - padding.top - padding.bottom >= MIN_ROUTE_HEIGHT;
    if (isClose && me) map.easeTo({ center: lngLat(me), offset: middle(covered), zoom: MAP.meZoom, duration });
    else if (from && next && hasRoom && distanceKm(from, next) <= MAP.togetherKm) {
      map.fitBounds(new maplibregl.LngLatBounds(lngLat(from), lngLat(from)).extend(lngLat(next)), { padding, maxZoom: 16, duration });
    } else map.easeTo({ center: opensOn(), offset: middle(covered), zoom: from ? from.zoom ?? MAP.zoom : MAP.fallbackZoom, duration });
  }
  const isFree = () => !hasMoved && !selected && !goal;

  // The next mission's place, under its blip
  function drawName() {
    for (const [id, { element }] of blips) {
      const old = element.querySelector('.blip-name');
      const name = id === next?.id ? next.name : '';
      if ((old?.textContent || '') === name) continue;
      old?.remove();
      if (name) element.append(Object.assign(document.createElement('span'), { className: 'blip-name', textContent: name }));
    }
  }

  // At home my arrow would be under the blip of my home, so it stands next to it.
  let beside = '0 0';
  function standBesideHome() {
    if (!meMarker) return;
    const home = isRiding ? null : [...blips.values()].find((blip) => blip.home)?.home;
    const [a, b] = home ? [map.project(lngLat(me)), map.project(lngLat(home))] : [];
    const offset = home && Math.hypot(a.x - b.x, a.y - b.y) < 34 ? [Math.round(b.x - a.x + 37), Math.round(b.y - a.y + 9)] : [0, 0];
    if (offset.join(' ') === beside) return;
    beside = offset.join(' ');
    meMarker.setOffset(offset);
  }

  // Show me and the blip together in the free strip above the card. On a very
  // short screen, or when I'm far away, just centre the blip in that strip.
  function frameSelected() {
    const height = container.clientHeight;
    const bottom = cardHeight + CARD_GAP;
    const free = height - top - bottom;
    if (me && free >= MIN_ROUTE_HEIGHT && distanceKm(me, selected) < FAR_AWAY_KM) {
      const bounds = new maplibregl.LngLatBounds(lngLat(me), lngLat(me)).extend(lngLat(selected));
      map.fitBounds(bounds, { padding: { top: top + 34, bottom, left: 56, right: 94 }, maxZoom: 15, duration: 700 });
    } else {
      map.easeTo({ center: lngLat(selected), offset: middle(bottom), duration: 600 });
    }
  }

  // Streets that couldn't load don't come back by themselves.
  let streetsMissing = false;
  map.on('error', ({ error, sourceId }) => {
    if (sourceId) streetsMissing = true; else console.error(error);
  });

  // It shrinks away, but it's no longer in `blips`, so the same mission can come back.
  function leave({ marker, element }) {
    element.classList.add('leaving');
    element.inert = true;
    setTimeout(() => marker.remove(), LEAVE_TIME);
  }

  return {
    retryStreets() {
      if (!streetsMissing) return;
      streetsMissing = false;
      map.getSource('osm')?.setUrl(mapStyle.sources.osm.url);
    },

    setMissions(missions) {
      // Keep the blips that look the same; a sync can move or recolour the others.
      const look = (m) => JSON.stringify([m.lat, m.lng, m.category, m.icon, m.overdue, m.faded, m.landmark, m.invite, m.beside, m.boss, Boolean(m.heist), m.title, m.dayLabel]);
      const looks = new Map(missions.map((m) => [m.id, look(m)]));
      const before = new Set(blips.keys());
      for (const [id, blip] of blips) {
        if (looks.get(id) === blip.look) continue;
        if (looks.has(id)) blip.marker.remove(); else leave(blip);
        blips.delete(id);
      }
      let popped = 0;
      for (const m of missions) {
        if (blips.has(m.id)) continue;
        const { label, color } = CATEGORIES[m.category];
        const element = document.createElement('button');
        element.type = 'button';
        element.className = ['blip', m.overdue && 'overdue', m.faded && 'faded', m.landmark && 'landmark', m.invite && 'invite', m.beside && 'beside', m.boss && 'boss', m.id === (goal ? goal.to.missionId : selected?.id) && 'selected'].filter(Boolean).join(' ');
        element.style.setProperty('--color', color);
        if (!before.has(m.id)) { // one that only changed its look doesn't pop in again
          element.classList.add('new');
          element.style.setProperty('--wait', `${Math.min(popped, 12) * POP_GAP}ms`);
          popped += 1;
        }
        element.setAttribute('aria-label', m.invite ? m.title : m.boss ? `Today’s boss: ${m.title}` : `${label}: ${[m.title, m.dayLabel].filter(Boolean).join(', ')}`);
        // The boss: a skull in a black disc, with the danger zone around it
        if (m.boss) element.innerHTML = `<span class="boss-zone"></span><span class="blip-dot">${skullSvg('#ff3b47')}</span>`;
        else element.innerHTML = `<span class="blip-dot">${icon(m.icon, m.faded ? 13 : 16, 2.4)}</span>`;
        if (m.heist && !m.boss) { // a small mask on its corner
          const badge = document.createElement('span');
          badge.className = 'heist-badge';
          badge.innerHTML = `${icon('mask', 11, 2.6)}`;
          element.append(badge);
        }
        if (m.dayLabel) {
          const day = Object.assign(document.createElement('span'), { className: 'blip-day', textContent: m.dayLabel });
          element.append(day);
        }
        element.addEventListener('click', (event) => { event.stopPropagation(); onBlip(m.id); });
        const marker = new maplibregl.Marker({ element }).setLngLat(lngLat(m)).addTo(map);
        blips.set(m.id, { marker, element, look: look(m), home: m.isHome ? { lat: m.lat, lng: m.lng } : null });
      }
      drawName();
      standBesideHome();
    },

    // The next mission's card came, went or changed its height. The map stays where I moved it.
    setCovered(height, header) {
      if (height === covered && header === top) return;
      covered = height;
      top = header;
      if (isFree()) frameHome();
    },

    // Where to open until there is a position. The trip's city can come a moment later.
    setStart(spot) {
      if (start?.lat === spot?.lat && start?.lng === spot?.lng && start?.zoom === spot?.zoom) return;
      start = spot;
      if (me) return;
      map.setMinZoom(Math.min(MIN_ZOOM, start?.zoom ?? MIN_ZOOM));
      if (isFree()) frameHome();
    },

    setNext(mission) {
      const isSame = next?.id === mission?.id && next?.lat === mission?.lat && next?.lng === mission?.lng;
      next = mission;
      drawName();
      if (!isSame && isFree()) frameHome(me ? 600 : 0);
    },
    setTrail(route) {
      if (trail?.line === route?.line && trail?.id === route?.id) return;
      trail = route;
      drawRoute();
      drawWaypoint();
    },

    select(mission, coveredHeight = 0) {
      selected = mission;
      if (mission) wasCentred = isClose = false;
      cardHeight = coveredHeight;
      for (const [id, { element }] of blips) element.classList.toggle('selected', id === mission?.id);
      drawWaypoint();
      if (mission) frameSelected();
    },

    // The route to choose, or null. `from` is for when there is no line.
    showRoute(next) {
      const isSame = goal && next && goal.to === next.to && goal.line === next.line && goal.covered === next.covered;
      if (isSame || (!goal && !next)) return;
      show(next);
      if (goal) { hasMoved = true; wasCentred = false; frameRoute(); }
    },

    // The GPS: its line, without moving the map
    ride({ line, to }) { hasMoved = true; isRiding = true; standBesideHome(); show({ line, to, covered: 0 }); },
    // Me at `y` pixels from the top, with my direction up. The next position comes in about a second, so until then it glides there.
    follow({ lat, lng, bearing, zoom, y }) {
      const offset = [0, y - container.clientHeight / 2];
      map.easeTo({ center: [lng, lat], bearing, zoom, offset, duration: still.matches ? 0 : 1000, easing: (t) => t });
    },
    endRide() {
      isRiding = false;
      show(null);
      map.stop();
      map.jumpTo({ bearing: 0 });
    },

    setReach(spot) {
      if (reach?.lat === spot?.lat && reach?.lng === spot?.lng) return;
      reach = spot && { lat: spot.lat, lng: spot.lng };
      drawReach();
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
      standBesideHome();
      if (goal) return;
      if (firstFix && selected) frameSelected();
      else if (firstFix && !hasMoved) { frameHome(); onOpen(me); }
    },

    // A position from before a journey says nothing any more
    forgetMe() {
      meMarker?.remove();
      meMarker = me = null;
      beside = '0 0';
      hasMoved = wasCentred = isClose = false;
      drawWaypoint();
      if (isFree()) frameHome();
    },

    // Me and the next mission. With `canZoom`, the recentre button: a second tap zooms in on me, and a third one goes back.
    recenter({ canZoom = false } = {}) {
      hasMoved = false;
      isClose = canZoom && wasCentred && !isClose && Boolean(me);
      wasCentred = canZoom;
      onOpen(me || start);
      frameHome(still.matches ? 0 : 600);
    },
  };
}
