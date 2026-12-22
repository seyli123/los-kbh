// The sheet to choose a route, over the bottom of the map: where it goes, four ways to get there, and what else I can do
// with the place. The routes are in routes.js.
import { ROUTES } from './config.js';
import { distanceKm, distanceText } from './geo.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { arrivalTime, getRoute, hasRoutes, isDemoRoute, mapsLink, minutesText } from './routes.js';
import { swipeDown } from './swipe.js';
import { far, timeText } from './ways.js';

const app = document.querySelector('#app');
const sheet = document.querySelector('#route');
const svg = (...args) => raw(icon(...args));

// What went wrong, in plain words: [title, what to do, a button]. The first ones are about every way to go, so there is no
// use in asking for the others.
const PROBLEMS = {
  'no-location': { title: 'Where are you?', text: 'A route starts where you are, so the app needs your location.', action: 'locate', label: 'Use my location' },
  'no-key': { title: 'Routes need a free key', text: 'Make an account at openrouteservice, copy the key, and paste it in Settings → Map.', link: ['https://account.heigit.org/signup', 'Get a key'], action: 'settings', label: 'Open settings' },
  key: { title: 'The key doesn’t work', text: 'openrouteservice refused it. Copy it again from your account, and paste it in Settings → Map.', action: 'settings', label: 'Open settings' },
  quota: { title: 'Today’s free routes are used up', text: 'You get new ones within a day. Until then, Maps can take you there.' },
  busy: { title: 'Too many routes at once', text: 'Wait a minute, and try again.', action: 'retry', label: 'Try again' },
  offline: { title: 'No connection', text: 'A new route needs the internet.', action: 'retry', label: 'Try again' },
  server: { title: 'openrouteservice isn’t answering', text: 'Try again in a moment, or open it in Maps.', action: 'retry', label: 'Try again' },
  none: { title: 'No route found', text: 'Try another way to go, or open it in Maps.', isOnlyThis: true },
  far: { title: 'Too far for one route', text: 'Try another way to go, or open it in Maps.', isOnlyThis: true },
};

let hooks = {};   // { from(), way(place, mode), map(), make(place), locate(), settings(), start({ to, mode, route }), closed() }
let place = null; // where it goes: { name, area, lat, lng, missionId, isMine, icon, color }
let mode = 'bike';
let found = {};   // mode -> { route } or { problem }
let asking = null;

export const isRouteOpen = () => Boolean(place);
export function useRoutes(options) { hooks = options; }

export function openRoute(to) {
  stop();
  place = to;
  mode = hooks.way(place)?.mode || 'walk'; // how I get around there
  found = {};
  app.classList.add('route-open');
  sheet.inert = false;
  draw();
  sheet.scrollTop = 0;
  sheet.focus({ preventScroll: true });
  load();
}
export function closeRoute({ isStarting = false } = {}) {
  if (!isRouteOpen()) return;
  stop();
  place = null;
  sheet.inert = true;
  app.classList.remove('route-open');
  if (isStarting) return; // the GPS keeps the line
  hooks.map()?.showRoute(null);
  hooks.closed();
}
function stop() { asking?.abort(); asking = null; }

// The chosen way first, then the others for their times, one after the other.
async function load() {
  stop();
  const mine = new AbortController();
  asking = mine;
  const order = [mode, ...Object.keys(ROUTES.modes).filter((name) => name !== mode)].filter(hasRoutes);
  const from = hooks.from();
  for (const name of order) {
    if (found[name]?.route) continue;
    let answer;
    if (!from && !isDemoRoute(place)) answer = { problem: 'no-location' };
    else {
      try { answer = { route: await getRoute(name, from, place, { signal: mine.signal }) }; } catch (error) { answer = { problem: Object.hasOwn(PROBLEMS, error.code) ? error.code : 'server' }; }
    }
    if (asking !== mine) return;
    found[name] = answer;
    const isForAll = answer.problem && !PROBLEMS[answer.problem].isOnlyThis;
    if (isForAll) for (const other of order) found[other] ||= answer;
    draw();
    if (isForAll) break;
  }
  if (asking === mine) asking = null;
}

function choose(name) {
  mode = name;
  if (hasRoutes(name) && !found[name]) load(); // it isn't its turn yet
  draw();
}

/* ---------- Drawing ---------- */

const option = ([name, { label, icon: sign }]) => {
  const { route, problem } = found[name] || {};
  const guess = !hasRoutes(name) && hooks.way(place, name);
  const time = guess ? guess.minutes && timeText(guess) : route && minutesText(route.seconds);
  return html`<button type="button" class="route-option" data-mode="${name}" aria-pressed="${name === mode}" aria-label="${label}${time && `, ${time}`}">
    ${svg(sign, 22, 2.2)}<span>${label}</span><b>${time ? time.replace('about ', '') : problem || guess ? '–' : '…'}</b></button>`;
};

function draw() {
  if (!place) return;
  const from = hooks.from();
  const isGuess = !hasRoutes(mode);
  const guess = isGuess && hooks.way(place, mode);
  const { route, problem } = isGuess ? { problem: from ? null : 'no-location' } : found[mode] || {};
  const { note } = ROUTES.modes[mode];
  const trouble = PROBLEMS[problem];
  const focused = document.activeElement?.dataset?.mode;
  render(sheet, html`
    <div class="route-top">
      <span class="disc" style="--color:${place.color}">${svg(place.icon, 17, 2.4)}</span>
      <div class="route-where"><h2>${place.name}</h2><p>${[from && `${distanceText(distanceKm(from, place) * 1000)} away`, place.area].filter(Boolean).join(' · ')}</p></div>
      <button type="button" class="card-close" data-route="close" aria-label="Close">${svg('close', 19, 2.4)}</button>
    </div>
    <div class="route-options" role="group" aria-label="How to get there">${Object.entries(ROUTES.modes).map(option)}</div>
    ${trouble ? html`<div class="route-problem" role="status"><b>${trouble.title}</b><span>${trouble.text}</span>
        ${(trouble.action || trouble.link) && html`<p>
          ${trouble.link && html`<a href="${trouble.link[0]}" target="_blank" rel="noreferrer">${trouble.link[1]}</a>`}
          ${trouble.action && html`<button type="button" data-route="${trouble.action}">${trouble.label}</button>`}</p>`}</div>`
      : isGuess ? html`<p class="route-line">${guess?.minutes ? html`<b>${far(guess.meters)}</b> · ${timeText(guess)}` : 'Too far for an estimate'}</p>`
      : html`<p class="route-line">${route ? html`<b>${distanceText(route.meters)}</b> · arrive <b>${arrivalTime(route.seconds)}</b>${note && ` · ${note}`}` : 'Finding a route…'}</p>`}
    ${isGuess && html`<a class="next-go route-go" href="${mapsLink(place, mode)}" target="_blank" rel="noreferrer">Times in Maps</a>`}
    ${!trouble && !isGuess && html`<button type="button" class="next-go route-go" data-route="start" ${raw(route ? '' : 'disabled')}>${svg('navigate', 19, 2.4)}Start GPS</button>`}
    <div class="route-more">
      ${!isGuess && html`<a href="${mapsLink(place)}" target="_blank" rel="noreferrer">Open in Maps</a>`}
      ${!place.missionId && !place.isMine && html`<button type="button" data-route="make">${svg('plus', 16, 2.8)}Make it a mission</button>`}
    </div>`);
  if (focused) sheet.querySelector(`[data-mode="${focused}"]`)?.focus({ preventScroll: true });
  drawMap();
}
function drawMap() {
  const { route } = found[mode] || {};
  hooks.map()?.showRoute({ line: route?.line || null, to: place, covered: sheet.offsetHeight + 10, from: hooks.from() });
  app.style.setProperty('--sheet', `${sheet.offsetHeight}px`);
}
// After what went wrong, or with a key
export function retryRoute() {
  if (!isRouteOpen()) return;
  for (const name of Object.keys(found)) if (found[name].problem) delete found[name];
  draw();
  load();
}
// The map came later, or the sheet changed its height
export const redrawRoute = () => { if (isRouteOpen()) drawMap(); };

sheet.addEventListener('click', (event) => {
  const { mode: name, route: action } = event.target.closest('button')?.dataset || {};
  if (name) choose(name);
  else if (action === 'close') closeRoute();
  else if (action === 'make') hooks.make(place);
  else if (action === 'start') { const { route } = found[mode] || {}; if (route) hooks.start({ to: place, mode, route }); }
  else if (action === 'locate') hooks.locate();
  else if (action === 'settings') hooks.settings();
  else if (action === 'retry') retryRoute();
});
swipeDown(sheet, closeRoute);
