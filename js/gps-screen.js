// The GPS on the screen: the map that turns with me, the next turn at the top, and what is left at the bottom. The trip itself
// is in gps.js. Everything that runs here stops with END.
import { GPS, ROUTES } from './config.js';
import { every } from './every.js';
import { createTrip, farText, measured, pointAt, turnText } from './gps.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { arrivalTime, getRoute, mapsLink, minutesText } from './routes.js';
import { distanceText } from './geo.js';

const app = document.querySelector('#app');
const screen = document.querySelector('#ride');
const svg = (...args) => raw(icon(...args));

const PROBLEMS = {
  offline: 'No connection for a new route', quota: 'Today’s free routes are used up', busy: 'Too many routes at once', key: 'The key for routes doesn’t work',
  'no-key': 'A new route needs a key', none: 'No new route from here', far: 'No new route from here', server: 'No answer for a new route',
};

let hooks = {};     // { map(), places(me), arrived(missionId, place), ended() }
let trip = null;
let isFollowing = true;
let shown = {};     // what each part shows now, so only what changed is drawn
let wake = null;
let stopDemo = () => {};

export const isRiding = () => Boolean(trip);
export function useGps(options) { hooks = options; }

/* ---------- Beginning and ending ---------- */

// `kept` is unfinishedTrip() in gps.js, or { to, mode, route }.
export function startGps({ to, mode, route, via = null, along = null }) {
  endGps();
  trip = createTrip({ to, mode, route, via, along, ask: getRoute, places: hooks.places, onChange: draw, onRoute: drawRoute, onArrive: arrive });
  isFollowing = true;
  shown = {};
  app.classList.add('gps-on');
  render(screen, html`
    <div class="ride-top"><div class="ride-turn" data-part="turn"></div><p class="ride-says" data-part="says" role="status"></p><div class="ride-stop" data-part="stop"></div></div>
    <button type="button" class="ride-center" data-ride="center">${svg('navigate', 17, 2.6)}Recentre</button>
    <div class="ride-me" aria-hidden="true"><svg width="62" height="62" viewBox="0 0 24 24"><path d="M12 2 20 21l-8-4.5L4 21z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg></div>
    <div class="ride-bottom">
      <div data-part="left"></div>
      <div class="ride-buttons">
        <a href="${mapsLink(to)}" target="_blank" rel="noreferrer">Open in Maps</a>
        <button type="button" class="ride-end" data-ride="end">End</button>
      </div>
    </div>`);
  screen.hidden = false;
  screen.querySelector('.ride-bottom').tabIndex = -1;
  screen.querySelector('.ride-bottom').focus({ preventScroll: true });
  drawRoute();
  draw();
  keepAwake();
  if (route.isDemo) rideDemo();
}
export function endGps() {
  if (!trip) return;
  if (!trip.isOver) trip.end();
  trip = null;
  stopDemo();
  stopDemo = () => {};
  wake?.release().catch(() => {});
  wake = null;
  app.classList.remove('gps-on', 'gps-panned');
  screen.hidden = true;
  render(screen, '');
  hooks.map()?.endRide();
  hooks.ended();
}
function arrive(missionId) {
  const { to } = trip;
  if (trip.isOver) endGps(); // it closes first, so what I get for it isn't under it
  hooks.arrived(missionId, to);
}

// Every new position while the GPS is on. The demo has its own.
export function rideFix(me) { if (trip && !trip.route.isDemo) trip.fix(me); }

// The demo rides by itself, so it works on the sofa.
function rideDemo() {
  let along = trip.along || 0;
  let line = trip.route;
  const step = () => {
    if (trip.route !== line) { line = trip.route; along = trip.along; } // with the stop
    along += (line.total / line.seconds) * GPS.demoSpeed;
    trip.fix({ ...pointAt(line, along), accuracy: 5 });
  };
  stopDemo = every(1000, step);
  trip.fix({ ...pointAt(measured(line), along), accuracy: 5 });
}

// iOS lets go of it whenever I leave the app, so it's asked for again when I'm back.
async function keepAwake() {
  if (!trip || wake || document.hidden || !navigator.wakeLock) return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!trip) { lock.release().catch(() => {}); return; } // ended meanwhile
    wake = lock;
    lock.addEventListener('release', () => { if (wake === lock) wake = null; });
  } catch { /* the battery is low. The GPS works, but the screen can go off. */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

/* ---------- Drawing ---------- */

function part(name, content) {
  if (shown[name] === content.value) return;
  shown[name] = content.value;
  render(screen.querySelector(`[data-part="${name}"]`), content);
}

function draw() {
  if (!trip) return;
  const { to, via, stop, mode, isWeak, isAsking, problem } = trip;
  const next = trip.next();
  const turn = turnText(next, { place: to.name, stop: via?.title });
  part('turn', html`<span class="ride-arrow ${turn.isMirrored && 'mirror'}">${svg(turn.icon, 46, 3.2)}</span>
    <p><b>${farText(next.meters)}</b><span>${turn.text}</span></p>`);
  const says = isAsking ? 'Finding a new route…' : problem ? PROBLEMS[problem] || PROBLEMS.server : isWeak ? 'Weak GPS signal' : !trip.me ? 'Looking for you…' : trip.route.isDemo ? 'Demo ride' : '';
  part('says', html`${says && html`<span>${says}</span>`}`);
  part('stop', html`${stop && html`<p><b>${stop.mission.title}</b> <span>· +${stop.minutes} min</span></p>
    <button type="button" class="ride-add" data-ride="add">Add stop</button><button type="button" class="ride-skip" data-ride="skip" aria-label="No, thanks">${svg('close', 18, 2.6)}</button>`}`);
  const seconds = trip.secondsLeft();
  part('left', html`<p class="ride-left"><b>${minutesText(seconds)}</b><span>${distanceText(trip.metersLeft())} · ${arrivalTime(seconds)}</span></p>
    <p class="ride-to">${svg(ROUTES.modes[mode].icon, 17, 2.4)}<span>${to.name}</span></p>`);
  follow();
}
function drawRoute() { if (trip) hooks.map()?.ride({ line: trip.route.line, to: trip.to }); }

// Where the arrow stands: low, but above the bottom panel. The map is moved so that I'm under it.
function arrowAt() {
  const { height } = screen.getBoundingClientRect();
  const free = height - screen.querySelector('.ride-bottom').offsetHeight - 12;
  return Math.round(Math.min(free - 52, Math.max(free * 0.78, 250)));
}
function follow() {
  const spot = trip.spot();
  screen.querySelector('.ride-me').hidden = !spot || !isFollowing || !hooks.map();
  if (!spot || !isFollowing) return;
  const y = arrowAt();
  screen.style.setProperty('--me', `${y}px`);
  hooks.map()?.follow({ ...spot, bearing: trip.bearing || 0, zoom: GPS.zoom[trip.mode], y, isDemo: trip.route.isDemo });
}
// The map came later, or the phone was turned
export function redrawRide() { drawRoute(); if (trip) follow(); }

// I moved the map myself
export function rideWasPanned() {
  if (!trip || !isFollowing) return;
  isFollowing = false;
  app.classList.add('gps-panned');
  screen.querySelector('.ride-me').hidden = true;
}

screen.addEventListener('click', (event) => {
  const action = event.target.closest('[data-ride]')?.dataset.ride;
  if (!trip || !action) return;
  if (action === 'end') endGps();
  else if (action === 'add') trip.addStop();
  else if (action === 'skip') trip.skipStop();
  else if (action === 'center') { isFollowing = true; app.classList.remove('gps-panned'); follow(); }
});
window.addEventListener('resize', () => { if (trip) follow(); });
