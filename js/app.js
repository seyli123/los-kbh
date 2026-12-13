import { CATEGORIES, MAX_STARS } from './config.js';
import { travelText, watchPosition } from './geo.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { createMap } from './map.js';
import {
  byChapter, countLeft, countdown, dayLabel, hasLocation, homeLookup, homeSpot, inSafehouse, isWanted, loadMissions,
  wantedLevel, whenWhere, whereIs,
} from './missions.js';
import { isLooking, lookUpMissing } from './places.js';
import { PROBLEMS, openSettings } from './settings-screen.js';
import { complete, drop, getCash, getLastPosition, isDone, openGame, saveLastPosition, undo } from './store.js';
import { getCached, getSettings, isLive, noteChange, sync } from './sync.js';

const $ = (selector) => document.querySelector(selector);
const app = $('#app');
const card = $('#card');
const banner = $('#banner');

const state = {
  tab: 'map',
  missions: [],
  selectedId: null, // a mission id, or SAFEHOUSE while its list is open
  fromSafehouse: false, // the open mission was picked from that list
  me: null,
  locationOff: false,
  syncing: false,
  syncProblem: null, // a key of PROBLEMS
  day: new Date().toDateString(),
};
let map = null;
const TAB_BAR_AND_GAP = 94; // matches --tabs + the card's 10px margin in style.css

const dollars = (n) => `$${n.toLocaleString('en-US')}`;
const svg = (...args) => raw(icon(...args));
// Grey on the map and in the list: not here yet, or a cold case that does no harm.
const isFaded = (m) => Boolean(m.upcoming) || (m.cold && !isWanted(m));
const find = (id) => state.missions.find((m) => m.id === id);
const SAFEHOUSE = 'safehouse';

/* ---------- Header and tabs ---------- */

const openCurrentGame = () => openGame(isLive() ? 'live' : 'demo');
openCurrentGame();
let shownCash = getCash();
let cashFrame = 0;

function renderHud() {
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const left = countLeft(state.missions);
  const onMap = state.tab === 'map';
  $('#hud-title').textContent = onMap ? 'KØBENHAVN' : "TODAY'S STORY";
  render($('#hud-sub'), onMap
    ? date
    : html`${date}<br><span class="left">${left} ${left === 1 ? 'mission' : 'missions'} left</span>`);

  const level = wantedLevel(state.missions);
  const stars = $('#stars');
  stars.setAttribute('aria-label', `Wanted level ${level} of ${MAX_STARS}`);
  render(stars, Array.from({ length: MAX_STARS }, (_, i) =>
    html`<span class="${i < level ? 'on' : ''}">${svg('star', 16, 2)}</span>`));

  for (const button of document.querySelectorAll('[data-tab-btn]')) {
    const tab = button.dataset.tabBtn;
    button.toggleAttribute('aria-current', tab === state.tab);
    render(button, tab === 'map'
      ? html`${svg('map', 20)}<span>Map</span>`
      : html`${svg('list', 20)}<span>Missions</span>${left > 0 && html`<b class="badge">${left}</b>`}`);
  }
  countCash();
}

// Roll the number towards the real total instead of snapping to it.
function countCash() {
  cancelAnimationFrame(cashFrame);
  const from = shownCash;
  const to = getCash();
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / 600));
    shownCash = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
    $('#cash').textContent = dollars(shownCash);
    if (t < 1 && from !== to) cashFrame = requestAnimationFrame(step);
  };
  step(start);
}

function setTab(tab) {
  if (tab === state.tab) {
    if (tab === 'map') { closeCard(); map?.recenter(); }
    else $('#missions-view').scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  state.tab = tab;
  app.dataset.tab = tab;
  // Going to the map with a card open keeps it, so the route shows up.
  const selected = find(state.selectedId);
  if (tab === 'missions' || (selected && !blipOf(selected))) closeCard();
  renderHud();
}

/* ---------- Missions tab ---------- */

function renderStory() {
  const chapters = byChapter(state.missions).map((chapter) => html`
    <section class="chapter ${chapter.id}">
      <h2>${chapter.label}</h2>
      <ul>${chapter.missions.map(row)}</ul>
    </section>`);
  const problem = !state.syncing && state.syncProblem;
  render($('#story'), html`
    ${problem && html`<p class="notice">${PROBLEMS[problem]}${lastSync() && ` Showing the list from ${lastSync()}.`}</p>`}
    ${chapters.length ? chapters : html`<p class="empty">${state.syncing && !getCached() ? 'Asking around…' : 'No missions. Lay low.'}</p>`}
    <div class="story-end">
      <span>${!isLive() ? 'Demo missions' : state.syncing ? 'Syncing…' : lastSync() ? `Synced ${lastSync()}` : 'Not synced yet'}</span>
      <button type="button" data-settings>${svg('gear', 18)}Settings</button>
    </div>`);
}

// "14:02" today, "Sun 14:02" before that
function lastSync() {
  const at = isLive() && getCached()?.at;
  if (!at) return null;
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', ...(!today && { weekday: 'short' }) }).replace(',', '');
}

function row(m) {
  const done = isDone(m.id);
  const category = CATEGORIES[m.category];
  return html`
    <li class="row ${done && 'done'} ${isWanted(m) && 'overdue'} ${isFaded(m) && 'faded'} ${m.upcoming && 'upcoming'}" style="--color:${category.color}">
      <button type="button" class="row-main" data-open="${m.id}">
        <span class="disc">${svg(category.icon, 20, 2.2)}</span>
        <span class="row-text">
          <span class="row-title">${m.title}</span>
          ${m.upcoming && html`<span class="row-when row-day">${countdown(m)}</span>`}
          <span class="row-when">${whenWhere(m)}</span>
        </span>
        ${!m.upcoming && html`<span class="row-reward">+${dollars(m.reward)}</span>`}
      </button>
      ${!m.upcoming && html`<button type="button" class="row-check" data-toggle="${m.id}" aria-pressed="${done}"
              aria-label="${done ? 'Undo' : 'Complete'}: ${m.title}"><span>${svg('check', 16, 3)}</span></button>`}
    </li>`;
}

/* ---------- Detail card ---------- */

function gettingThere(m) {
  if (!hasLocation(m)) {
    if (!m.address) return m.category === 'plans' ? 'Not known yet' : 'From anywhere';
    return isLooking(m.address) ? 'Finding the place…' : 'Not on the map';
  }
  if (state.locationOff) return 'Location is off';
  return state.me ? travelText(state.me, m) : 'Finding you…';
}

function refreshTravel() {
  const selected = find(state.selectedId);
  if (selected) $('#travel').textContent = gettingThere(selected);
}

function openCard(id) {
  if (id === SAFEHOUSE) { openSafehouse(); return; }
  const m = find(id);
  if (!m) return;
  // Opened from the safehouse's list, or drawn again: there is a way back.
  state.fromSafehouse = state.selectedId === SAFEHOUSE || (state.selectedId === id && state.fromSafehouse);
  state.selectedId = id;
  const done = isDone(id);
  const category = CATEGORIES[m.category];
  card.style.setProperty('--color', category.color);
  render(card, html`
    <div class="card-top">
      ${state.fromSafehouse && html`<button type="button" class="card-back" data-open="${SAFEHOUSE}" aria-label="Back to the safehouse">${svg('back', 20, 2.4)}</button>`}
      <span class="disc">${svg(category.icon, 18, 2.4)}</span>
      <span class="card-category">${category.label}</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    <h2 class="card-title">${m.title}</h2>
    ${m.upcoming && html`<p class="card-countdown">${countdown(m)}</p>`}
    <p class="card-when ${isWanted(m) && 'overdue'}">${whenWhere(m)}</p>
    <div class="card-facts">
      <div><span>Cost</span><strong>${m.cost || 'Unknown'}</strong></div>
      <div><span>Getting there</span><strong id="travel">${gettingThere(m)}</strong></div>
    </div>
    ${(m.place || m.tip) && html`<div class="card-info">
      ${m.place && m.place !== whereIs(m) && html`<p class="card-place">${m.place}</p>`}
      ${m.tip && html`<p class="card-tip">${m.tip}</p>`}
    </div>`}
    ${!m.upcoming && html`<button type="button" class="card-action ${done && 'undo'}" data-toggle="${id}">
      ${done ? 'Undo mission' : 'Complete mission'} · ${done ? '−' : '+'}${dollars(m.reward)}
    </button>`}
    ${m.cold && !done && html`<button type="button" class="card-drop" data-drop="${id}">Drop it</button>`}`);
  showCard();
}

function showCard() {
  card.inert = false;
  app.classList.add('card-open');
  showRoute();
}

// The missions that need no trip, at home.
function openSafehouse() {
  if (!homeSpot()) { closeCard(); return; }
  state.selectedId = SAFEHOUSE;
  state.fromSafehouse = false;
  renderSafehouse();
  showCard();
}

function renderSafehouse() {
  const missions = inSafehouse(state.missions);
  const left = countLeft(missions);
  const { color, icon: house, label } = CATEGORIES.home;
  const scrolled = card.querySelector('.card-list')?.scrollTop || 0;
  card.style.setProperty('--color', color);
  render(card, html`
    <div class="card-top">
      <span class="disc">${svg(house, 18, 2.4)}</span>
      <span class="card-category">${label}</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    <h2 class="card-title">${left ? `${left} ${left === 1 ? 'mission' : 'missions'} at home` : 'All quiet at home'}</h2>
    ${missions.length > 0 && html`<ul class="card-list">${missions.map(row)}</ul>`}`);
  const list = card.querySelector('.card-list');
  if (list) list.scrollTop = scrolled;
}

// The blip a mission belongs to: its own, or the safehouse.
function blipOf(m) {
  if (hasLocation(m)) return m;
  const home = m.atHome && homeSpot();
  return home ? { ...home, id: SAFEHOUSE } : null;
}

function showRoute() {
  const m = find(state.selectedId);
  const blip = state.selectedId === SAFEHOUSE ? blipOf({ atHome: true }) : m && !isDone(m.id) ? blipOf(m) : null;
  map?.select(blip, card.offsetHeight + TAB_BAR_AND_GAP);
}

function closeCard() {
  if (state.selectedId === null) return;
  state.selectedId = null;
  state.fromSafehouse = false;
  card.inert = true;
  app.classList.remove('card-open');
  map?.select(null);
}

/* ---------- Completing ---------- */

function toggle(id) {
  const m = find(id);
  if (!m || m.upcoming) return;
  const wasDone = isDone(id);
  const inList = state.selectedId === SAFEHOUSE || state.fromSafehouse;
  // A reminder that is also in the calendar or an email has to be marked as completed too.
  const reminders = m.ids.filter((other) => other !== id && other.startsWith('reminder-') && !isDone(other));
  // Two browsers can have finished it under different ids, so undo all of them.
  const changed = wasDone ? m.ids.filter(isDone) : [id, ...reminders];
  if (wasDone) changed.forEach(undo);
  else { complete(m); reminders.forEach((other) => complete({ id: other, reward: 0 })); }
  afterChange(changed, inList);
  if (wasDone) hideBanner(); else showBanner('Mission passed', m.title, `+${dollars(m.reward)}`);
}

// Only for cold cases: no cash, and it's gone.
function dropCase(id) {
  const m = find(id);
  if (!m?.cold || isDone(id)) return;
  const inList = state.fromSafehouse;
  const ids = m.ids.filter((other) => other === id || other.startsWith('reminder-'));
  ids.forEach(drop);
  state.missions = state.missions.filter((other) => other !== m);
  afterChange(ids, inList);
  showBanner('Case dropped', m.title);
}

function afterChange(ids, inList) {
  if (isLive()) {
    ids.forEach(noteChange);
    syncNow(); // a sync that is already running takes it along
  }
  // Stay in the safehouse while there is more to do.
  if (inList && countLeft(inSafehouse(state.missions))) openSafehouse(); else closeCard();
  renderHud();
  renderStory();
  syncBlips();
}

function syncBlips() {
  const blips = state.missions.filter((m) => hasLocation(m) && !isDone(m.id))
    .map((m) => ({ ...m, overdue: isWanted(m), faded: isFaded(m), ...(m.upcoming && { dayLabel: dayLabel(m) }) }));
  const home = blipOf({ atHome: true });
  if (home) {
    const left = inSafehouse(state.missions);
    blips.push({ ...home, category: 'home', title: `${countLeft(left)} at home`, overdue: left.some(isWanted) });
  }
  map?.setMissions(blips);
}

let bannerTimer = 0;
function showBanner(headline, title, cash) {
  clearTimeout(bannerTimer);
  render(banner, html`
    <div class="banner-in">
      <strong>${headline}</strong>
      <span class="banner-title">${title}</span>
      ${cash && html`<span class="banner-cash">${cash}</span>`}
    </div>`);
  banner.classList.add('show');
  bannerTimer = setTimeout(hideBanner, 2000);
}
function hideBanner() {
  clearTimeout(bannerTimer);
  banner.classList.remove('show');
}

/* ---------- Syncing ---------- */

function showMissions() {
  const today = new Date().toDateString();
  state.missions = loadMissions();
  if (state.day !== today) closeCard(); // an upcoming one can be a normal one now
  state.day = today;
  if (state.selectedId === SAFEHOUSE && homeSpot()) renderSafehouse();
  else if (state.selectedId !== null && !find(state.selectedId)) closeCard();
  renderHud();
  renderStory();
  syncBlips();
  findPlaces();
}

// Adds blips as the answers come in, about one a second.
function findPlaces() {
  const addresses = () => [homeLookup(), ...state.missions.filter((m) => !isDone(m.id)).map((m) => m.address)].filter(Boolean);
  const isOnMap = (m) => Boolean(m) && hasLocation(m);
  lookUpMissing(addresses, (address) => {
    const before = isOnMap(find(state.selectedId));
    showMissions();
    const selected = find(state.selectedId);
    // The open card gets its area and route as soon as its place is found.
    if (selected?.address === address && isOnMap(selected) && !before) openCard(selected.id);
    else refreshTravel();
  }).then(refreshTravel);
}

async function syncNow() {
  if (!isLive() || state.syncing) return;
  state.syncing = true;
  renderStory();
  try {
    await sync();
    state.syncProblem = null;
  } catch (error) {
    if (!error.code) console.error(error);
    state.syncProblem = Object.hasOwn(PROBLEMS, error.code) ? error.code : 'server';
  }
  state.syncing = false;
  showMissions();
}

async function changeSettings() {
  const changed = await openSettings();
  if (!changed) return;
  closeCard();
  state.syncProblem = null;
  openCurrentGame();
  showMissions();
  syncNow(); // sends a new home address
}

// The app can stay open for days on a phone. Sync every time I come back to it, because I
// may have finished something in the other browser.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !getSettings()) return;
  if (state.day !== new Date().toDateString()) showMissions();
  syncNow();
});
window.addEventListener('online', syncNow);

/* ---------- Start ---------- */

app.addEventListener('click', (event) => {
  const target = event.target.closest('[data-tab-btn], [data-open], [data-toggle], [data-drop], [data-close], [data-settings], #scrim');
  if (!target) return;
  const { tabBtn, open, toggle: toggleId, drop: dropId } = target.dataset;
  if (tabBtn) setTab(tabBtn);
  else if (open) openCard(open);
  else if (toggleId) toggle(toggleId);
  else if (dropId) dropCase(dropId);
  else if ('settings' in target.dataset) changeSettings();
  else closeCard();
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeCard(); });

function startLocation() {
  watchPosition((position) => {
    state.me = position;
    state.locationOff = false;
    saveLastPosition(position);
    map?.setMe(position);
    refreshTravel();
  }, (error) => {
    // A timeout just means the fix is slow; only a refusal (or no GPS) is "off".
    if (!error || error.code === error.PERMISSION_DENIED) state.locationOff = true;
    refreshTravel();
  });
}

async function start() {
  const firstRun = !getSettings();
  if (firstRun) {
    renderHud();
    await openSettings({ firstRun: true });
    openCurrentGame();
  }
  showMissions();
  startLocation();
  if (!firstRun) syncNow(); // connecting has just done that

  // The map is the heavy part; the rest of the app works without it.
  try {
    map = await createMap($('#map'), {
      start: getLastPosition(),
      onBlip: openCard,
      onBackground: closeCard,
    });
  } catch (error) {
    console.error('The map could not load', error);
    return;
  }
  syncBlips();
  if (state.me) map.setMe(state.me);
  if (state.selectedId !== null) showRoute();
}

start();
