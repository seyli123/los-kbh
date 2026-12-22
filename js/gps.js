// A trip with the GPS: where I am on the route, the next turn, when I left the route, a mission on the way, and going on after iOS
// closed the app. No screen and no map in here, so it can be tested: gps-screen.js shows it.
import { GPS } from './config.js';
import { distanceKm } from './geo.js';
import { read, remove, write } from './storage.js';

const RIDE_KEY = 'missions.ride.v1'; // the trip I'm on: { to, mode, route, via, along, at }. On this phone only
const SAVE_EVERY = 20000;            // ms
const TAKEN_M = 8;                   // a turn this close is behind me
const GOAL = 10;
const DEPART = 11;

/* ---------- The line ---------- */

const M = 111320; // metres in a degree of latitude
const metersBetween = ([lng1, lat1], [lng2, lat2]) => Math.hypot((lng2 - lng1) * M * Math.cos((lat1 * Math.PI) / 180), (lat2 - lat1) * M);

// Metres from the start, for every point of the line
export function measured(route) {
  const alongs = [0];
  for (let i = 1; i < route.line.length; i++) alongs.push(alongs[i - 1] + metersBetween(route.line[i - 1], route.line[i]));
  return { ...route, alongs, total: alongs.at(-1) };
}

export function bearingOf([lng1, lat1], [lng2, lat2]) {
  const degrees = (Math.atan2((lng2 - lng1) * Math.cos((lat1 * Math.PI) / 180), lat2 - lat1) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

// The nearest point of the line: { off, along, lng, lat, bearing }. `near` is where I was on it. A route can use one street twice,
// there and back, so a piece further on or behind me counts as a bit further away, and behind me more.
export function nearestOn({ line, alongs }, me, near = null) {
  const kx = M * Math.cos((me.lat * Math.PI) / 180);
  let best = null;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = [(line[i - 1][0] - me.lng) * kx, (line[i - 1][1] - me.lat) * M];
    const [dx, dy] = [(line[i][0] - line[i - 1][0]) * kx, (line[i][1] - line[i - 1][1]) * M];
    const part = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    const off = Math.hypot(ax + part * dx, ay + part * dy);
    const along = alongs[i - 1] + part * (alongs[i] - alongs[i - 1]);
    const score = near === null ? off : off + (along < near ? (near - along) * 0.15 : (along - near) * 0.03);
    if (!best || score < best.score) best = { score, off, along, i, part };
  }
  const { i, part } = best;
  const [a, b] = [line[i - 1], line[i]];
  return { off: best.off, along: best.along, lng: a[0] + part * (b[0] - a[0]), lat: a[1] + part * (b[1] - a[1]), bearing: bearingOf(a, b) };
}

// The point at so many metres from the start, for the demo's ride
export function pointAt({ line, alongs, total }, meters) {
  const along = Math.min(total, Math.max(0, meters));
  const i = Math.max(1, alongs.findIndex((a) => a >= along));
  const part = (along - alongs[i - 1]) / (alongs[i] - alongs[i - 1] || 1);
  const [a, b] = [line[i - 1], line[i]];
  return { lng: a[0] + part * (b[0] - a[0]), lat: a[1] + part * (b[1] - a[1]), heading: bearingOf(a, b) };
}

/* ---------- The next turn ---------- */

// The step I'm coming to: { type, name, meters }. The last one is the end.
export function nextTurn(route, along, isStopDone = false) {
  const turns = route.steps.filter((step) => step.type !== DEPART && !(isStopDone && step.isStop));
  const step = turns.find((s) => route.alongs[s.at] > along + (s.type === GOAL ? 0 : TAKEN_M)) || turns.at(-1) || { type: GOAL, name: '', at: route.line.length - 1 };
  return { ...step, meters: Math.max(0, route.alongs[step.at] - along) };
}

const TURNS = {
  0: ['turn-right', 'Left', true], 1: ['turn-right', 'Right'], 2: ['turn-sharp', 'Sharp left', true], 3: ['turn-sharp', 'Sharp right'],
  4: ['turn-slight', 'Slight left', true], 5: ['turn-slight', 'Slight right'], 6: ['turn-straight', 'Straight'], 7: ['turn-roundabout', 'Roundabout'],
  8: ['turn-roundabout', 'Leave the roundabout'], 9: ['turn-around', 'Turn around'], 12: ['turn-slight', 'Keep left', true], 13: ['turn-slight', 'Keep right'],
};
// { icon, isMirrored, text }: "Left on Hatgade"
export function turnText({ type, name, exit, isStop }, { place, stop } = {}) {
  if (type === GOAL) return { icon: 'flag', isMirrored: false, text: isStop ? `Stop: ${stop || 'on the way'}` : place || 'Your destination' };
  const [icon, words, isMirrored = false] = TURNS[type] || TURNS[6];
  return { icon, isMirrored, text: [type === 7 && exit ? `Roundabout, exit ${exit}` : words, name && `on ${name}`].filter(Boolean).join(' ') };
}

// Big and calm: "Now", "60 m", "250 m", "1.4 km"
export function farText(meters) {
  if (meters < 15) return 'Now';
  if (meters < 975) { const step = meters < 100 ? 10 : 50; return `${Math.max(step, Math.round(meters / step) * step)} m`; }
  return `${(meters / 1000).toFixed(meters < 9950 ? 1 : 0)} km`;
}

/* ---------- A mission on the way ---------- */

// The one closest to what is left of the route, or null: { mission, along }. `places` is placesToGo in arrival.js.
export function onTheWay(route, along, places, not = []) {
  const left = { line: [], alongs: [] };
  route.alongs.forEach((a, i) => { if (a >= along) { left.line.push(route.line[i]); left.alongs.push(a); } });
  if (left.line.length < 2) return null;
  return places.filter(({ mission }) => !not.includes(mission.id))
    .map(({ mission }) => ({ mission, ...nearestOn(left, mission) }))
    .filter(({ off }) => off <= GPS.stopM)
    .sort((a, b) => a.off - b.off)[0] || null;
}

/* ---------- The trip ---------- */

// `to` is { name, lat, lng, missionId, area }, `ask` is getRoute in routes.js, `places(me)` today's missions with a place.
// onChange() after everything that changed on the screen, onRoute() when there is another line to draw, onArrive(id) with a mission
// or null for the place itself.
export function createTrip({ to, mode, route, via = null, along = null, ask, places = () => [], onChange, onRoute = () => {}, onArrive, now = Date.now }) {
  const trip = { to, mode, via, route: measured(route), along, me: null, bearing: null, problem: null, isOver: false, isWeak: false, isAsking: false, stop: null };
  let off = 0;                  // good positions in a row that are too far from the line
  let bad = 0;                  // positions in a row that aren't exact
  let askedAt = -Infinity;
  let savedAt = -Infinity;
  let turnedAt = null;          // where I was when I last knew my direction
  const offered = [to.missionId, via?.id].filter(Boolean);
  const stopper = new AbortController();

  function save() {
    savedAt = now();
    const { alongs, total, ...plain } = trip.route;
    write(RIDE_KEY, { to, mode, via: trip.via, route: plain, along: trip.along, at: savedAt });
  }
  function take(next) {
    trip.route = measured(next);
    trip.along = trip.me ? nearestOn(trip.route, trip.me).along : 0;
    off = 0;
    save();
    onRoute();
  }

  // My direction: the iPhone knows it while I move. Otherwise from how I moved, and standing still, the last one stays.
  function turn(me) {
    const here = [me.lng, me.lat];
    turnedAt ||= here;
    if (Number.isFinite(me.heading)) { trip.bearing = me.heading; turnedAt = here; }
    else if (metersBetween(turnedAt, here) > 12) { trip.bearing = bearingOf(turnedAt, here); turnedAt = here; }
  }

  async function newRoute() {
    askedAt = now();
    trip.isAsking = true;
    trip.stop = null;
    onChange();
    try {
      const next = await ask(mode, trip.me, to, { via: trip.via, isNew: true, signal: stopper.signal });
      if (trip.isOver) return;
      trip.problem = null;
      take(next);
    } catch (error) {
      if (trip.isOver) return;
      trip.problem = error.code || 'server'; // the old line stays, and it tries again when I'm still away from it
    }
    trip.isAsking = false;
    onChange();
  }

  // One request for each: the same route is taken when I add it.
  async function offer({ mission, along: at }) {
    offered.push(mission.id);
    const old = trip.route;
    trip.isOffering = true;
    try {
      const next = await ask(mode, trip.me, to, { via: { id: mission.id, lat: mission.lat, lng: mission.lng }, signal: stopper.signal });
      const line = measured(next); // I've moved on since I asked
      const more = next.seconds * (1 - nearestOn(line, trip.me).along / (line.total || 1)) - trip.secondsLeft();
      if (!trip.isOver && trip.route === old) { trip.stop = { mission, route: next, along: at, minutes: Math.max(1, Math.round(more / 60)) }; onChange(); }
    } catch { /* then there is nothing to offer */ }
    trip.isOffering = false;
  }

  Object.assign(trip, {
    metersLeft: () => Math.max(0, trip.route.total - (trip.along || 0)),
    secondsLeft: () => trip.route.seconds * (trip.route.total ? trip.metersLeft() / trip.route.total : 0),
    next: () => nextTurn(trip.route, trip.along || 0, !trip.via),
    // Where the arrow is: on the line, unless I left it
    spot() { const { me } = trip; if (!me) return null; const on = nearestOn(trip.route, me, trip.along); return on.off <= 20 ? { lat: on.lat, lng: on.lng } : { lat: me.lat, lng: me.lng }; },

    fix(me) {
      if (trip.isOver) return;
      if (me.accuracy !== null && me.accuracy > GPS.accuracyM) {
        bad += 1;
        if (bad >= 3 && !trip.isWeak) { trip.isWeak = true; onChange(); }
        return;
      }
      bad = 0;
      trip.isWeak = false;
      trip.me = me;
      turn(me);
      const on = nearestOn(trip.route, me, trip.along);
      off = on.off > GPS.offRouteM ? off + 1 : 0;
      if (!off) { trip.along = on.along; if (trip.problem) trip.problem = null; }
      trip.bearing ??= on.bearing; // before I move: along the route

      const there = places(me).find(({ mission, isThere }) => isThere && mission.id === (trip.via ? trip.via.id : to.missionId));
      if (there) {
        const isEnd = !trip.via; // the stop goes first
        if (isEnd) trip.end(); else trip.via = null;
        onArrive(there.mission.id);
        if (isEnd) return;
        save();
      }
      // A mission that can't complete by itself today is a place like any other.
      if (!trip.via && distanceKm(me, to) * 1000 <= GPS.thereM) { trip.end(); onArrive(null); return; }
      // I went past the stop
      if (trip.via) { const stop = trip.route.steps.find((s) => s.isStop); if (!stop || trip.along > trip.route.alongs[stop.at] + 60) trip.via = null; }

      if (trip.stop && trip.along > trip.stop.along + 50) trip.stop = null;
      if (off >= GPS.offRouteFixes && !trip.isAsking && now() - askedAt >= GPS.newRouteMs) newRoute();
      else if (!off && !trip.stop && !trip.via && !trip.isOffering && !trip.isAsking && offered.length < GPS.mostStops + (to.missionId ? 1 : 0)) {
        const found = onTheWay(trip.route, trip.along, places(me), offered);
        if (found) offer(found);
      }
      if (now() - savedAt > SAVE_EVERY) save();
      onChange();
    },
    addStop() {
      if (!trip.stop) return;
      const { mission, route: next } = trip.stop;
      trip.stop = null;
      trip.via = { id: mission.id, lat: mission.lat, lng: mission.lng, title: mission.title };
      take(next);
      onChange();
    },
    skipStop() { trip.stop = null; onChange(); },
    end() { trip.isOver = true; stopper.abort(); remove(RIDE_KEY); },
  });
  save();
  return trip;
}

// The trip I was on when iOS closed the app, or null
export function unfinishedTrip(now = Date.now()) {
  const kept = read(RIDE_KEY);
  if (!kept) return null;
  if (now - kept.at < GPS.keepMinutes * 60000 && kept.route?.line?.length > 1 && kept.to) return kept;
  remove(RIDE_KEY);
  return null;
}
export const forgetTrip = () => remove(RIDE_KEY);
