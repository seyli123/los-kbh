// How I get around: at home by bike, and on a trip the way I said for that trip. One mission can have its own. Everything that shows
// a travel time or when to leave asks here. What I chose stays on this phone.
import { fold } from './abroad.js';
import { ROUTES, TRAVEL } from './config.js';
import { distanceKm, distanceText, travelMinutes } from './geo.js';
import { keptRoute, minutesText } from './routes.js';
import { read, remove, write } from './storage.js';

const WAYS_KEY = 'missions.ways.v1'; // { trips: { "lisbon 2026-03-04": 'walk' }, missions: { id: 'car' } }
const KEEP = 100;

const saved = () => ({ trips: {}, missions: {}, ...read(WAYS_KEY) });
const known = (mode) => (Object.hasOwn(ROUTES.modes, mode ?? '') ? mode : null);
const keyOf = (trip) => `${fold(trip.place)} ${trip.from}`;

export const forgetWays = () => remove(WAYS_KEY);
export const wayForTrip = (trip) => known(saved().trips[keyOf(trip)]);
export const wayForMission = (ids) => { const { missions } = saved(); return ids.map((id) => known(missions[id])).find(Boolean) || null; };

// For one mission (`ids`: all it is known under), or with `trip` for all of that trip. Then this mission goes along with the others again.
export function chooseWay(mode, { ids, trip = null }) {
  const { trips, missions } = saved();
  for (const id of ids) delete missions[id];
  if (trip) { delete trips[keyOf(trip)]; trips[keyOf(trip)] = mode; } else missions[ids[0]] = mode;
  const newest = (list) => Object.fromEntries(Object.entries(list).slice(-KEEP));
  write(WAYS_KEY, { trips: newest(trips), missions: newest(missions) });
}

// Which way it is, or null when that depends on how far it is and nobody knows. `trip` is the trip it's on, `isRide` a flight, train or bus.
function wayOf({ ids, trip, isRide }, km) {
  const own = ids && wayForMission(ids);
  if (own) return own;
  const usual = trip ? wayForTrip(trip) : isRide ? 'transit' : 'bike';
  if (km === null) return usual;
  if (usual) return km < TRAVEL.walkUnderKm ? 'walk' : usual;
  return km < TRAVEL.walkTripKm ? 'walk' : 'car';
}

// The way from `from` to `spot`: { mode, meters, minutes, leave }. `minutes` is null when it's too far, and 0 when I'm there. `leave` is
// how long before I have to go: with parking a car, and more room for the metro. With `mode`, for that one. A route I have already
// counts, instead of the estimate.
export function wayTo({ from, spot, mode: asked = null, isFlight = false, ...about }) {
  if (!spot) return null;
  const km = from ? distanceKm(from, spot) * TRAVEL.detour : null;
  const mode = asked || wayOf(about, km);
  if (km === null) return { mode, meters: null, minutes: null, leave: null };
  const route = keptRoute(spot, from, mode);
  const meters = route ? route.meters : Math.round(km * 100) * 10;
  const minutes = km < TRAVEL.hereKm ? 0 : route ? Math.max(1, Math.round(route.seconds / 60)) : travelMinutes(from, spot, mode);
  // A flight has 2 hours of room already
  const extra = mode === 'transit' && isFlight ? 0 : ROUTES.modes[mode].extra || 0;
  return { mode, meters, minutes, leave: minutes ? minutes + extra : minutes };
}

/* ---------- Words ---------- */

export const far = (meters) => distanceText(meters).replace('.0 km', ' km');
// "12 min", or "about 22 min" for what is only a guess
export const timeText = ({ mode, minutes }) => `${ROUTES.modes[mode].isGuess ? 'about ' : ''}${minutesText(minutes * 60)}`;
// "12 min by car"
export function shortWay(way, { isBrief = false } = {}) {
  const { by, brief = by } = ROUTES.modes[way?.mode] || {};
  if (!way || way.meters === null) return null;
  if (way.minutes === 0) return 'You’re here';
  return way.minutes === null ? `${far(way.meters)} away` : `${timeText(way)} ${isBrief ? brief : by}`;
}
// "4 km · 12 min by car"
export const longWay = (way) => (way?.minutes ? `${far(way.meters)} · ${shortWay(way)}` : shortWay(way));
