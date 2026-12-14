// Finishing a mission by being there. My position is only compared here, on the phone. It never goes to
// the script or anywhere else.
import { dayOf } from './character.js';
import { ARRIVAL } from './config.js';
import { distanceKm } from './geo.js';
import { hasLocation, isDueToday, isLocked } from './missions.js';
import { read, write } from './storage.js';
import { isDone } from './store.js';

const SKIP_KEY = 'missions.notByItself.v1'; // what I undid today: { day, ids }

const skipped = () => { const saved = read(SKIP_KEY); return saved?.day === dayOf(new Date()) ? saved.ids : []; };
export const dontCompleteAgain = (ids) => write(SKIP_KEY, { day: dayOf(new Date()), ids: [...new Set([...skipped(), ...ids])] });

// The open missions of today that have a place, the nearest first: [{ mission, meters }]
export function placesToGo(missions, me, now = new Date()) {
  if (!me) return [];
  return missions
    .filter((m) => hasLocation(m) && !m.upcoming && !isDone(m.id) && !isLocked(m, now) && isDueToday(m))
    .map((mission) => ({ mission, meters: distanceKm(me, mission) * 1000 }))
    .sort((a, b) => a.meters - b.meters);
}

// The iPhone can be off by kilometres, with Precise Location turned off. Then nobody knows.
export const isPrecise = (me) => Boolean(me) && (me.accuracy ?? 0) <= ARRIVAL.nearM;

// The mission I'm at, or null
export function arrivedAt(places, me) {
  if (!isPrecise(me)) return null;
  const not = skipped();
  return places.find(({ mission, meters }) => meters <= ARRIVAL.nearM && !mission.ids.some((id) => not.includes(id)))?.mission || null;
}

export function gpsText(places, me) {
  const [nearest] = places;
  if (!isPrecise(me)) return 'GPS on · not precise';
  if (!nearest) return 'GPS on';
  const { meters } = nearest;
  return `GPS on · ${meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`} away`;
}
