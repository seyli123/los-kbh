// A route for the sheet and the GPS: the demo's own, one from a moment ago, or a new one from openrouteservice (routing.js).
// { mode, meters, seconds, line: [[lng, lat]], steps: [{ type, at, name }] }. `at` is where the step begins in the line.
import { ROUTES } from './config.js';
import { DEMO_ROUTES } from './demo-route.js';
import { distanceKm } from './geo.js';
import { askRoute, RouteError } from './routing.js';
import { read, write } from './storage.js';
import { isLive } from './sync.js';

const MODE_KEY = 'missions.routeMode.v1';
const WALK_KMH = 4.8;

/* ---------- The way I went the last time ---------- */

export const lastMode = () => (Object.hasOwn(ROUTES.modes, read(MODE_KEY)) ? read(MODE_KEY) : 'bike');
export const setLastMode = (mode) => write(MODE_KEY, mode);

/* ---------- The demo's route ---------- */

const [endLng, endLat] = DEMO_ROUTES.bike.line.at(-1);
export const DEMO_START = { lng: DEMO_ROUTES.bike.line[0][0], lat: DEMO_ROUTES.bike.line[0][1] };
// Its haircut has a ready-made route, from its safehouse
export const isDemoRoute = (to) => !isLive() && distanceKm(to, { lat: endLat, lng: endLng }) < 0.03;
function demoRoute(mode, via) {
  if (via && mode === 'car') throw new RouteError('none'); // the ready-made detour is for a bike and on foot
  const { meters, seconds, line, steps } = mode === 'car' ? DEMO_ROUTES.car : via ? DEMO_ROUTES.stop : DEMO_ROUTES.bike;
  const turns = steps.map(([type, at, name]) => ({ type, at, name }));
  if (via && mode !== 'car') { // a mission of the demo next to that line
    const far = ([x, y]) => distanceKm({ lat: y, lng: x }, via);
    const at = line.reduce((best, point, i) => (far(point) < far(line[best]) ? i : best), 0);
    turns.splice(turns.findIndex((step) => step.at >= at), 0, { type: 10, at, name: '', isStop: true });
  }
  return {
    mode, meters, line, isDemo: true, steps: turns, seconds: mode === 'walk' ? Math.round(meters / (WALK_KMH / 3.6)) : seconds,
  };
}

/* ---------- Asking, or not again ---------- */

const kept = new Map(); // only while the app is open
const keyOf = (mode, to, via) => [mode, to, via].map((p) => (p?.lat ? `${p.lat},${p.lng}` : p || '')).join(' ');

function reusable(key, from, now) {
  const old = kept.get(key);
  if (!old || now - old.at > ROUTES.reuseMinutes * 60000 || distanceKm(old.from, from) * 1000 > ROUTES.reuseMeters) return null;
  return old.route;
}

// Throws a RouteError. `via` is a stop on the way. `isNew`: not one from before, because I left it.
export async function getRoute(mode, from, to, { via = null, isNew = false, signal } = {}) {
  if (isDemoRoute(to)) return demoRoute(mode, via);
  const key = keyOf(mode, to, via);
  const old = !isNew && reusable(key, from, Date.now());
  if (old) return old;
  const route = await askRoute(mode, [from, via, to].filter(Boolean), signal);
  kept.set(key, { at: Date.now(), from: { lat: from.lat, lng: from.lng }, route });
  return route;
}
export const forgetRoutes = () => kept.clear();
// One that I have already, to draw before I leave, or null. It never asks for one.
export function keptRoute(to, from) {
  const isNear = (start) => Boolean(from) && distanceKm(start, from) * 1000 <= ROUTES.showMeters;
  if (isDemoRoute(to)) return isNear(DEMO_START) ? demoRoute(lastMode()) : null;
  const modes = [lastMode(), ...Object.keys(ROUTES.modes)];
  return modes.map((mode) => kept.get(keyOf(mode, to))).find((old) => old && isNear(old.from))?.route || null;
}

/* ---------- Words ---------- */

// "6 min", "1 h 05"
export function minutesText(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}
export const arrivalTime = (seconds, now = Date.now()) => new Date(now + seconds * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
// Apple Maps, with only where I'm going
export const mapsLink = ({ lat, lng }) => `https://maps.apple.com/?daddr=${Number(lat)},${Number(lng)}`;
