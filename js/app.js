import { changeSleep, getStats, myDays, quickAdded, quickMission, renderCharacter, resetPortrait, showSky, sleepOptions, stageLabel, today as characterDay } from './character-screen.js';
import { addDays, mealSlot } from './character.js';
import { bossIds, bossNow, pardonOf, record, recordText } from './boss.js';
import { bossCard, isDefeatedOpen, openDefeated, quietStreets, skull, tickBoss } from './boss-screen.js';
import { arrivedAt, dontCompleteAgain, gpsText, placesToGo } from './arrival.js';
import { SKIPPED, askAmount, askBills, askChoice, askFriends, askPaydayHit, celebrate, closeCash, closePrompt, isAsking, isCashOpen, landedSalary, openCash, refreshCash, resetCash, toggleComing } from './cash-screen.js';
import { closeCleared, isClearedOpen, showCleared, unseenClears } from './cleared.js';
import { TITLES, title } from './titles.js'; // a chapter with an image of its id shows that
import { ARRIVAL, ASK_SLEEP_FROM, CATEGORIES, CHARACTER, LOOKUP, MAX_STARS, ROUTES, STATS, STAT_OF } from './config.js';
import { fold } from './abroad.js';
import { watchPosition } from './geo.js';
import { hidePayday, isPaydayOpen } from './effects.js';
import { every } from './every.js';
import { heistBadge, closeBoard, closeMoment, isBoardOpen, isMomentOpen, nextMoment, openBoard, openMoment, refreshBoard } from './heist-screen.js';
import { prepId } from './heist.js';
import { closeShark, closeSharkMoment, isSharkMomentOpen, isSharkOpen, nextSharkMoment, openShark, openSharkId, openSharkMoment, refreshShark, sharkMomentKey } from './shark-screen.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { cutOutImages, forgetImages, loadImages, syncImages } from './images.js';
import { clashOf, decide, dueNow, loadInvites, seenKey, skip, undecide } from './invites.js';
import { createMap } from './map.js';
import { unfinishedTrip, forgetTrip } from './gps.js';
import { endGps, isRiding, redrawRide, rideFix, rideWasPanned, startGps, useGps } from './gps-screen.js';
import { firstUpcoming, isEarly, kickerOf, leaveAtText, leaveInText, leavingFirst, minutesToLeave, nextMissions, shortTitle } from './next.js';
import { frontId, hideUndo, nextHeight, offerUndo, renderNext, useNextCard } from './next-card.js';
import { keptRoute, mapsLink, minutesText } from './routes.js';
import { isMakeOpen, askMission, closeMake } from './made-screen.js';
import { closeRoute, isRouteOpen, openRoute, redrawRoute, retryRoute, useRoutes } from './route-screen.js';
import { closeSearch, isSearchOpen, openSearch, placeOf, useSearch } from './search-screen.js';
import { closeOffers, isOffersOpen, openOffers } from './offers.js';
import { continueRecap, dueWeek, keepRecap, lastRecap, lastWeek, mondayOf, noteStars, olderRecap, pastRecaps, recapOf, starsOf } from './recap.js';
import { closeRecap, isRecapOpen, openRecap } from './recap-screen.js';
import { createQueue } from './queue.js';
import { comeBack, onRadio, pauseRadio, startRadio, watchRadio } from './radio.js';
import { isEvening } from './safehouse.js';
import { isSafehouseOpen, openSaveGame, recoverNight, useSafehouse } from './safehouse-screen.js';
import { isRecording } from './night.js';
import { openTapes } from './tapes-screen.js';
import { isWheelOpen, renderRadio } from './radio-screen.js';
import { finishLogin } from './spotify.js';
import {
  byChapter, canWait, countdown, countLeft, currentTrip, dayLabel, hasLocation, homeLookup, homeSpot, iconOf, inOffice, inSafehouse, isLate, isLocked, leaveText, loadBoss, loadMissions, lookupOf, mapLine, mapTitle, moneyOf, nextShift, noticeOffice, officeLookup, officeSpot, opensAt, tripCities, tripAt, tripOn, wantedLevel, whenWhere, whereIs,
} from './missions.js';
import { choosePlace, findPlace, isLooking, lookUpMissing } from './places.js';
import { openSettings, refreshSettings, syncedText } from './settings-screen.js';
import { TROUBLE, notice, pill } from './status.js';
import { read, remove, write } from './storage.js';
import { sampleMissions } from './sample-data.js';
import { allDone, complete, drop, getLastPosition, isDone, isPayment, kindOf, openGame, saveLastPosition, undo } from './store.js';
import { swipeDown } from './swipe.js';
import { getCached, getSettings, isLive, noteChange, setSlept, sync } from './sync.js';
import { checkForUpdate, switchVersion, takePlace, watchForUpdates } from './update.js';
import { heat, isBustedDue } from './wanted.js';
import { chooseWay, longWay, shortWay, timeText, wayForMission, wayForTrip, wayTo } from './ways.js';
import { closeBusted, isBustedOpen, openBusted, showLights, wantedCard } from './wanted-screen.js';
import { addSalary, addToTake, correctOwed, correctTake, fundHeist, getBillAsks, getHeistNow, getHeists, getLog, getPaydayAsk, getSharkNow, getWallet, hitShark, isHit, isMoot, noteBill, noteFriend, notePaid, notePrep, noteSent, payInstalment, paymentOf, payPromise, sayOnPayday, setBalance, setVault, stepOf, takeDifference, undoEntry, undoHit } from './wallet.js';
import { isFriend, kr } from './money.js';
import { askKey, askLater, dontAsk, getFriendAsks } from './friends.js';

const $ = (selector) => document.querySelector(selector);
const app = $('#app');
const card = $('#card');
const banner = $('#banner');
const settings = $('#settings');
const arrival = $('#arrival');

const state = {
  tab: 'map',
  missions: [],
  trip: null,       // see currentTrip
  nextId: null,     // the mission I swiped to on the card at the bottom of the map, while its blip is selected
  selectedId: null, // a mission id, or SAFEHOUSE, OFFICE, LOCATION or SLEEP while that card is open
  from: null,       // SAFEHOUSE or OFFICE, when the open mission was picked from that list
  me: null,
  mapAt: opensAt(getLastPosition()), // where the map opened, for its title. null is Copenhagen
  meIsFresh: false, // a position from since I opened the app or came back to it
  locationOff: false,
  locationHelpSeen: false, // then the pill has made its point
  mapFailed: false,
  offline: navigator.onLine === false,
  syncing: false,
  slow: false,       // syncing for more than a few seconds
  ready: false,      // the first sync since I opened the app is over, so it's known what there is to show
  syncProblem: null, // a key of TROUBLE
  updateReady: false,
  day: new Date().toDateString(),
};
let map = null;
const TAB_BAR = 84;         // matches --tabs in style.css
const TAB_BAR_AND_GAP = 96; // and the card's 12px margin
const SLOW_AFTER = 8000;
const BANNER_TIME = 2200;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// For what CSS can't do: parts that stay on the screen, or that were just drawn again.
const animate = (element, frames, options) => { if (element && !reducedMotion.matches) element.animate(frames, options); };

const svg = (...args) => raw(icon(...args));
// Grey on the map and in the list: not here yet, or a cold case that does no harm.
const isFaded = (m) => Boolean(m.upcoming) || (m.cold && !isLate(m));
const find = (id) => state.missions.find((m) => m.id === id);
const SAFEHOUSE = 'safehouse';
const OFFICE = 'office';
const LOCATION = 'location-help';
const SLEEP = 'sleep';
const OFFERS = 'offers '; // the "?" on the map, with the place after it
const ASKED_KEY = 'missions.askedSleep.v1'; // the last day with the sleep card
const ASKED_SALARY_KEY = 'missions.askedSalary.v1'; // the last payday with the question
const LOCATION_KEY = 'missions.location.v1'; // 'yes' or 'no', once I've read why the app wants it

/* ---------- Header and tabs ---------- */

const openCurrentGame = () => openGame(isLive() ? 'live' : 'demo');
openCurrentGame();

// Copenhagen's image, or the name of the city I'm in. A long one gets smaller, so it never touches the cash, which can
// change its width too. 6 px for the outline and the shadow.
const city = $('#city');
function renderMapTitle() {
  const name = mapTitle(state.mapAt, state.trip);
  $('#hud-title img[data-for="map"]').hidden = Boolean(name);
  city.hidden = !name;
  city.firstElementChild.textContent = name || '';
  fitCity();
}
function fitCity() {
  const text = city.firstElementChild;
  text.style.fontSize = '';
  const room = city.clientWidth - 6;
  const { width } = text.getBoundingClientRect();
  if (room > 0 && width > room) text.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(text).fontSize) * (room / width) * 2) / 2}px`;
}
new ResizeObserver(fitCity).observe(city);
document.fonts?.load('34px Anton').then(fitCity, () => {});

function renderHud() {
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const left = countLeft(state.missions);
  render($('#hud-sub'), state.tab === 'map' ? mapLine(state.trip, left)
    : state.tab === 'character' ? html`Body: ${stageLabel()}`
    : html`${date}<br><span class="left">${left} ${left === 1 ? 'mission' : 'missions'} left</span>`);

  const level = starLevel();
  showStars(level);
  showLights(level);
  if (!isLive() || getCached()) noteStars(new Date(), level, overduePayments(mondayOf(characterDay())));

  for (const button of document.querySelectorAll('[data-tab-btn]')) {
    const tab = button.dataset.tabBtn;
    button.toggleAttribute('aria-current', tab === state.tab);
    // On the map itself, another tap does something else
    if (tab === 'map' && state.tab === 'map') button.setAttribute('aria-label', 'Map. Shows me and the next mission. Tap again to zoom in on me');
    else button.removeAttribute('aria-label');
    const [sign, label] = { map: ['map', 'Map'], missions: ['list', 'Missions'], character: ['user', 'Character'] }[tab];
    render(button, html`${svg(sign, 20)}<span>${label}</span>${tab === 'missions' && left > 0 && html`<b class="badge">${left}</b>`}`);
  }
  if (state.tab === 'character') renderCharacter({ level, missions: state.missions, wanted: wantedPart(level) });
  refreshCash({ synced: lastSync() });
  refreshBoard();
  refreshShark();
  renderMapTitle();
  renderPill();
  refreshNext();
}

// "TRIP · Lisbon · 18–22 Dec", in the list above the missions. The map has it in the line under the title.
const tripStrip = (trip) => html`<p class="trip"><b>TRIP</b> · ${trip.label}</p>`;

// The stars stay the same elements, so each one can fill in or fade out after the one before.
let shownLevel = 0;
function showStars(level) {
  const stars = $('#stars');
  if (!stars.children.length) {
    render(stars, Array.from({ length: MAX_STARS }, () => html`<span>${svg('star', 16, 2)}${svg('star', 16, 2)}</span>`));
    stars.getBoundingClientRect(); // so that the first ones fill in too
  }
  stars.setAttribute('aria-label', `Wanted level ${level} of ${MAX_STARS}`);
  if (level === shownLevel) return;
  [...stars.children].forEach((star, i) => {
    const order = level > shownLevel ? i - shownLevel : shownLevel - 1 - i;
    star.style.setProperty('--wait', `${Math.max(0, order) * 110}ms`);
    star.classList.toggle('on', i < level);
  });
  shownLevel = level;
}

function setTab(tab) {
  closeRoute();
  if (isRiding()) return;
  if (tab === state.tab) {
    if (tab === 'map') centre({ canZoom: true });
    else $(`#${tab}-view`).scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  state.tab = tab;
  app.dataset.tab = tab;
  watchRadio(tab === 'character');
  // Going to the map with a card open keeps it, so the route shows up.
  const selected = find(state.selectedId);
  if (tab !== 'map' || (selected && !blipOf(selected))) closeCard();
  renderHud();
  renderStory();
}

/* ---------- The pill under the header ---------- */

function situation() {
  return {
    ...state,
    problem: state.syncProblem,
    listTime: lastSync(),
    oldKey: isLive() && getCached()?.oldKey,
    locationOff: state.locationOff && !state.locationHelpSeen && state.selectedId !== LOCATION,
  };
}
const hasList = () => !isLive() || Boolean(getCached());

let shownPill = '';
function renderPill() {
  const says = getSettings() && pill(situation());
  const element = $('#pill');
  element.classList.toggle('show', Boolean(says));
  showCovered();
  const key = JSON.stringify(says);
  if (!says || key === shownPill) { if (!says) shownPill = ''; return; } // it keeps its text while it fades out
  shownPill = key;
  const text = html`<span>${says.text}</span>${says.label && html`<b>${says.label}</b>`}`;
  render(element, says.action ? html`<button type="button" data-act="${says.action}">${text}</button>` : html`<p>${text}</p>`);
}

function act(action, { step, shark, entry, payday, to } = {}) {
  if (action === 'retry') syncNow();
  else if (action === 'settings') changeSettings({ at: 'connection' }); // the key
  else if (action === 'radio-settings') changeSettings({ at: 'radio' });
  else if (action === 'map') loadMap();
  else if (action === 'location') openLocationCard();
  else if (action === 'locate') {
    write(LOCATION_KEY, 'yes');
    Object.assign(state, { locationOff: false, locationHelpSeen: false }); // the pill comes back if it's still off
    closeCard();
    startLocation();
  }
  else if (action === 'update') update({ tapped: true });
  else if (action === 'quick-gym' || action === 'quick-meal') quickAdd(action.slice(6));
  else if (action === 'undo-gym' || action === 'undo-meal') {
    const id = quickAdded(action.slice(5));
    if (id) { undo(id); afterChange([id]); }
  }
  else if (action === 'change-sleep') { changeSleep(true); renderHud(); }
  else if (action === 'safehouse') openSaveGame();
  else if (action === 'tapes') openTapes();
  else if (action === 'cash') openCash({ synced: lastSync() });
  else if (action === 'cash-close') closeCash();
  else if (action === 'cash-free') toggleComing({ synced: lastSync() });
  else if (action === 'cash-salary') enterAmount('salary');
  else if (action === 'cash-balance') enterAmount('balance');
  else if (action === 'cash-friends') enterFriend();
  else if (action === 'cash-vault') enterAmount('vault');
  else if (action === 'cash-undo') undoLast(getWallet().latest);
  else if (action === 'prompt-close') closePrompt();
  else if (action === 'heist') openBoard();
  else if (action === 'heist-close') closeBoard();
  else if (action === 'heist-plan') changeSettings({ at: 'heists' });
  else if (action === 'heist-add') enterTake('extra');
  else if (action === 'heist-correct') enterTake('take');
  else if (action === 'heist-fund') enterTake('cut');
  else if (action === 'heist-undo') undoLast(getHeistNow()?.latest);
  else if (action === 'heist-step') tickStep(step);
  else if (action === 'shark') openShark(shark);
  else if (action === 'shark-close') closeShark();
  else if (action === 'shark-hit') enterHit();
  else if (action === 'shark-correct') enterOwed();
  else if (action === 'shark-pay') payShark(entry);
  else if (action === 'shark-undo' || action === 'shark-failed') unhit(entry);
  else if (action === 'shark-not-now') notThisMonth(shark, payday);
  else if (action === 'shark-moment-close') closeSharkMoment();
  else if (action === 'shark-next') { closeSharkMoment(); closeShark(); if (to === 'heist') openBoard(); else openShark(shark); }
  else if (action === 'arrival-undo') undoArrival();
  else if (action === 'cleared-nice') closeCleared();
  else if (action === 'skip-all') { queue.skipAll(); renderHud(); }
  else if (action === 'last-recap') showLastRecap();
}

/* ---------- My real cash, see cash-screen.js ---------- */

const isScreenOpen = () => isCashOpen() || isBoardOpen() || isSharkOpen();

async function enterAmount(kind, options) {
  const amount = await askAmount(kind, options);
  if (amount === null) return;
  ({ salary: addSalary, balance: setBalance, vault: setVault })[kind](amount);
  afterCash();
}

// Money from or to a friend that no notification told about
async function enterFriend() {
  const kind = await askChoice({
    title: 'Friends', text: 'Money that didn’t come in by itself.',
    buttons: [{ label: 'Got money', value: 'got' }, { label: 'Sent money', value: 'sent' }, { label: 'Not now', value: null }],
  });
  const answer = kind && await askAmount(kind);
  if (!answer) return;
  noteFriend(kind, answer.amount, answer.note.slice(0, 40).trim());
  afterCash();
}
// When it finished a reminder ("Check that 345 kr arrived"), that one is open again
function unfriend(id) {
  const entry = getLog().find((e) => e.id === id);
  if (!entry || entry.undone) return;
  undoEntry(id);
  if (entry.kind !== 'got' || !entry.mission) { afterCash(); return; }
  const ids = (find(entry.mission)?.ids || [entry.mission]).filter(isDone);
  ids.forEach(undo);
  afterChange(ids);
  showMissions();
}
// After finishing a mission about paying a friend, see friends.js
function answerFriend(id, takeIt) {
  const ask = getFriendAsks()[id];
  dontAsk([id]);
  if (!ask || !takeIt) return;
  noteSent({ id, amount: ask.amount, name: ask.name });
  afterCash();
}

// Which monthly payment a purchase was, or "no", also as Undo: then both count again.
function answerBill(id, bill) {
  noteBill(id, bill);
  afterCash();
}
function afterCash() {
  if (isLive()) syncNow();
  showMissions(); // a monthly payment can be back on the list
}

/* ---------- Heists, see heist.js and heist-screen.js ---------- */

// Puts something in the take, corrects it, or funds a payday that has no transfer of its own.
async function enterTake(kind) {
  const now = getHeistNow();
  if (!now) return;
  // From the banner of a salary that came early, the payday is still to come.
  const payday = now.toFund || now.next;
  hidePayday();
  const answer = await askAmount(kind, { value: { take: now.take, cut: now.heist.cut || null }[kind] ?? null });
  if (answer === null) return;
  if (kind === 'extra') addToTake(answer.amount, answer.note);
  else if (kind === 'take') { if (!await correct(answer)) return; }
  else if (payday) fundHeist(payday, answer);
  afterCash();
}

// Whether the difference also goes back to what I can spend, or comes off it. Without a balance there is nothing to move.
async function correct(amount) {
  const difference = takeDifference(amount);
  if (!difference) return false;
  let cash = false;
  if (getWallet().spendable !== null) {
    const sum = kr(Math.abs(difference), { exact: true });
    const fix = { label: 'No, just fix the number', value: 'fix' };
    const choice = await askChoice(difference < 0
      ? { title: `Put ${sum} back in spendable?`, text: `The take becomes ${kr(amount, { exact: true })}.`, buttons: [{ label: 'Yes, put it back', value: 'cash' }, fix] }
      : { title: `Take ${sum} from spendable?`, text: `The take becomes ${kr(amount, { exact: true })}.`, buttons: [fix, { label: 'Yes', value: 'cash' }] });
    if (choice === null) return false;
    cash = choice === 'cash';
  }
  correctTake(difference, { cash });
  return true;
}

/* ---------- Loan sharks, see shark.js and shark-screen.js ---------- */

// HIT HIM: an amount, today. What I said on payday is there already.
async function enterHit() {
  const id = openSharkId();
  const now = getSharkNow(id);
  if (!now?.left) return;
  const amount = await askAmount('hit', { value: now.waiting[0]?.amount ?? null });
  if (amount === null) return;
  finishShark(hitShark(id, amount));
}
async function enterOwed() {
  const id = openSharkId();
  const amount = await askAmount('owed', { value: getSharkNow(id)?.left ?? null });
  if (amount === null) return;
  correctOwed(id, amount);
  afterCash();
}
const payShark = (entry) => finishShark(payInstalment(entry));
// A hit that has a mission of its own finishes that one too. DIRECT HIT comes from the queue.
function finishShark(entry) {
  if (!entry) return;
  const m = find(entry);
  if (!m || m.upcoming || isDone(entry)) { afterCash(); goOn(); return; }
  complete(m);
  afterChange([entry]);
  showMissions();
  goOn();
}
// Both the money and his health come back, and the mission about it is open again.
function unhit(entry) {
  const ids = undoHit(entry).filter(isDone);
  ids.forEach(undo);
  if (ids.length) { afterChange(ids); showMissions(); } else afterCash();
  goOn(); // so it's a new hit when I pay it again
}
function notThisMonth(id, payday) {
  const { from, to } = sayOnPayday(id, payday, 0);
  afterCash();
  showBanner('Not this month', !from || !to ? 'The heat is off' : from === to ? `Still ${to}` : `${from} → ${to}`);
}
async function askSharkOnPayday({ canSkip }) {
  const { shark, payday, amount } = getPaydayAsk();
  const said = await askPaydayHit({ name: shark.name, amount, canSkip });
  if (said === null || said === SKIPPED) return;
  if (!said) { notThisMonth(shark.id, payday); return; }
  sayOnPayday(shark.id, payday, said);
  afterCash();
  showBanner('Hit planned', `${shark.name} · ${kr(said, { exact: true })}`, null, 'Pay him within 3 days, and tap Hit him');
}

// A step on the board is a mission, also when it isn't on the list yet.
function tickStep(id) {
  const step = stepOf(id);
  if (!step || step.done) return; // the demo's done one stays
  const m = find(id);
  if (step.isDone) { unstep(id); return; }
  if (isDone(id)) undo(id); // I dropped it when it was a cold case
  else if (m && !m.upcoming) { toggle(id); return; }
  const mission = { ...(m || { category: 'other', reward: CATEGORIES.other.reward, payment: Boolean(step.estimate) }), id, overdue: Boolean(step.due) && step.due < characterDay() };
  const statsBefore = getStats();
  complete(mission);
  notePrep(step);
  afterChange([id]);
  showMissions();
  showBanner('Mission passed', step.title, raisedStat(mission, statsBefore));
}
// Open again, and what it cost is out of the take. The script doesn't finish it by itself again.
function unstep(id) {
  for (const entry of getLog()) if (!entry.undone && entry.mission === id) undoEntry(entry.id);
  undo(id);
  hideBanner();
  afterChange([id]);
  showMissions();
}

// One that I pay myself is a mission too, also when it isn't on the list yet.
function pay(id) {
  const payment = getWallet().payments.find((p) => p.id === id);
  if (!payment) return;
  if (payment.isShark) { if (payment.isDone) unhit(id); else payShark(id); return; }
  if (payment.isDone) { unpay(id); return; }
  if (find(id) && !find(id).upcoming && !isDone(id)) { toggle(id); return; }
  const mission = { id, category: 'bill', reward: CATEGORIES.bill.reward, payment: true, overdue: payment.isLate };
  const statsBefore = getStats();
  complete(mission);
  notePaid(payment);
  afterChange([id]);
  showMissions();
  showBanner('Mission passed', payment.name, raisedStat(mission, statsBefore));
}
function unpay(id) {
  undoEntry(id);
  undo(id);
  hideBanner();
  afterChange([id]);
  showMissions();
}

// "Last change … · Undo", on the Cash screen and on the heist board
function undoLast(latest) {
  if (!latest) return;
  if (latest.kind === 'paid') { unpay(latest.id); return; }
  if (latest.kind === 'clear') { unclear(latest.id); return; }
  if (latest.kind === 'prep') { unstep(latest.mission); return; }
  if (isFriend(latest)) { unfriend(latest.id); return; }
  if (isHit(latest)) { unhit(latest.id); return; }
  undoEntry(latest.id);
  afterCash();
}

// A payment mission that finished by itself: it's open again, and its money comes back. The script doesn't
// finish it by itself again.
function unclear(id) {
  const entry = getLog().find((e) => e.id === id);
  if (!entry || entry.undone) return;
  if (entry.mission.startsWith('heist-')) { unstep(entry.mission); return; }
  undoEntry(id);
  undo(entry.mission);
  afterChange([entry.mission]);
  showMissions();
}
const clearOf = (m) => getLog().find((e) => e.kind === 'clear' && !e.undone && m.ids.includes(e.mission));

/* ---------- The weekly recap, see recap.js and recap-screen.js ---------- */

function showRecap({ canSkip }) {
  const monday = dueWeek();
  const older = olderRecap(monday);
  const recap = older || weekRecap(monday);
  if (!older) keepRecap(recap);
  openRecap(recap, { continued: () => { continueRecap(monday); renderHud(); }, canSkip });
}

// Again, from the Character tab. The demo makes one of last week the first time.
function showLastRecap() {
  let recap = lastRecap();
  if (!recap && !isLive()) {
    recap = { ...weekRecap(lastWeek(new Date())), continued: true };
    keepRecap(recap);
  }
  if (recap) openRecap(recap, { continued: renderHud });
}

// Payments that are overdue now, and were before the Sunday of the week that begins on `monday`
const overduePayments = (monday) => state.missions
  .filter((m) => isLate(m) && isPayment(m) && !isDone(m.id) && m.dueDate && m.dueDate < addDays(monday, 6)).length;

function weekRecap(monday) {
  const sent = (isLive() ? getCached() : sampleMissions()) || {};
  const { days } = myDays();
  return recapOf({
    monday, days, week: starsOf(monday, sent.weeks), starsNow: starLevel(), overdueNow: overduePayments(monday),
    entries: getLog(), heists: getHeists(), past: pastRecaps(),
  });
}

/* ---------- The daily boss, see boss.js and boss-screen.js ---------- */

const BOSS_SEEN_KEYS = { demo: 'missions.bossSeen.demo.v1', live: 'missions.bossSeen.v1' }; // the last day BOSS DEFEATED showed
const bossSeenKey = () => BOSS_SEEN_KEYS[isLive() ? 'live' : 'demo'];
const bossState = () => bossNow({ boss: loadBoss(), done: allDone(), missions: state.missions });
const activeBoss = () => { const boss = bossState(); return boss.kind === 'active' ? boss : null; };
const isBeaten = (m) => { const boss = bossState(); return boss.kind === 'beaten' && bossIds(boss.boss).some((id) => m.ids.includes(id)); };
// The wanted level: one star less for the rest of the day I beat the boss
const starLevel = () => Math.max(0, wantedLevel(state.missions) - pardonOf(bossState()));
// Whether beating it takes a star off: only when there is one besides its own
const takesStar = (m) => wantedLevel(state.missions.filter((other) => other !== m && !isDone(other.id))) > 0;

// At the top of the list: the boss, or "Quiet streets"
function bossTop() {
  const boss = bossState();
  if (boss.kind === 'quiet') return quietStreets();
  if (boss.kind !== 'active') return false;
  return bossCard({ ...boss, money: moneyOf(boss.mission), star: takesStar(boss.mission) });
}

// The same card as a sheet, from the map or the list, with the place and the way there
function renderBossSheet(boss) {
  const m = boss.mission;
  card.style.setProperty('--color', '#ff3b47');
  render(card, html`
    <div class="card-top">
      ${state.from && html`<button type="button" class="card-back" data-open="${state.from}" aria-label="Back to the ${state.from}">${svg('back', 20, 2.4)}</button>`}
      <span class="card-category boss-category">${skull(16, '#ff3b47')}Boss</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    ${bossCard({ ...boss, money: moneyOf(m), star: takesStar(m), sheet: { where: m.place || m.area, way: wayPart(m, 'Take it down') } })}`);
}

function showBossDefeated() {
  const boss = bossState();
  write(bossSeenKey(), boss.boss.date);
  hideBanner();
  hideArrival();
  closeCard();
  const ids = bossIds(boss.boss);
  const m = state.missions.find((other) => other.ids.some((id) => ids.includes(id)));
  openDefeated({
    title: m?.title || 'Today’s boss', at: boss.at, record: recordText(record(myDays().days, characterDay())),
    star: wantedLevel(state.missions) > 0,
  });
}

// At 22:00 it's over: the card, the skull and the line under the title go. The clock on the card goes on.
let bossKind = null;
function refreshBoss() {
  const boss = bossState();
  if (boss.kind !== bossKind) {
    bossKind = boss.kind;
    if (state.selectedId !== null && find(state.selectedId)) openCard(state.selectedId);
    renderHud();
    renderStory();
    syncBlips();
  } else if (boss.kind === 'active') tickBoss(document, boss.boss);
}

/* ---------- The heat, see wanted.js and wanted-screen.js ---------- */

function wantedPart(level) {
  const boss = activeBoss()?.mission;
  return wantedCard({ level, heat: heat(state.missions), boss: boss?.id, star: Boolean(boss) && takesStar(boss) });
}

const BUSTED_SEEN_KEYS = { demo: 'missions.bustedSeen.demo.v1', live: 'missions.bustedSeen.v1' }; // the last day it showed
const bustedKey = () => BUSTED_SEEN_KEYS[isLive() ? 'live' : 'demo'];

/* ---------- Invites, see invites.js and offers.js ---------- */

// With `comesBack`, skipping them is only until I open the app again.
const openInvites = (list, { comesBack = false } = {}) => {
  closeCard();
  openOffers(list, { decide: decideInvite, undo: undoInvite, details: offerDetails, skip: comesBack ? null : skip, comesBack });
};

function decideInvite(invite, status) {
  const token = decide(invite, status);
  afterInvite();
  return token;
}
function undoInvite(token) {
  undecide(token);
  afterInvite();
}
function afterInvite() {
  showMissions(); // one I'm in on is a plan now, on the list and the map
  if (isLive()) syncNow();
}

// The lines of a job offer card: when, where and how far, and what it clashes with.
function offerDetails(invite) {
  const spot = offerSpot(invite);
  const from = startingFrom();
  const words = /^When: “(.+)”$/.exec(invite.tip || '')?.[1];
  const day = !invite.date ? 'No day yet' : invite.date === characterDay() ? 'Today' : countdown({ dueDate: invite.date });
  const sent = (isLive() ? getCached() : sampleMissions()) || {};
  return {
    when: [day, invite.time, words && `“${words}”`].filter(Boolean).join(' · '),
    where: invite.place || 'No place yet',
    travel: spot && from ? shortWay(wayTo({ from, spot, trip: tripAt(spot, invite.date) })) : null,
    clash: clashOf(invite, { missions: state.missions.filter((m) => !isDone(m.id)), trips: sent.trips || [], shifts: sent.shifts || null }),
  };
}
// Where it is on the map, if anybody knows
const offerSpot = (invite) => (hasLocation(invite) ? invite : invite.address ? findPlace(lookupOf(invite, invite.date)) : null);

// On payday, or the first time I open the app after it. Once; after that, it's on the Cash screen.
async function askSalary({ canSkip }) {
  const { last } = getWallet();
  const amount = await askAmount('salary', { focus: false, canSkip });
  if (amount === SKIPPED) return;
  write(ASKED_SALARY_KEY, last);
  if (amount === null) return;
  addSalary(amount);
  afterCash();
}

/* ---------- What shows when I open the app, see queue.js ---------- */

const canAsk = () => isFree() && !isScreenOpen();
const queue = createQueue([
  {
    // The salary that I just entered, here or in another browser
    id: 'payday', quiet: true, due: () => (landedSalary() ? [`payday-${landedSalary().id}`] : []), isOpen: isPaydayOpen, close: hidePayday,
    canShow: () => !document.hidden && !isAsking() && !isOnTop() && !isToasting() && !isRiding(), show: celebrate,
  },
  {
    id: 'salary', isOpen: () => state.askingSalary, close: () => closePrompt(SKIPPED), canShow: canAsk,
    due() {
      const { salaryDue, last } = getWallet();
      return isLive() && salaryDue && read(ASKED_SALARY_KEY) !== last ? [`salary-${last}`] : [];
    },
    show(_, options) { state.askingSalary = true; askSalary(options).finally(() => { state.askingSalary = false; }); },
  },
  {
    // "Hit him with 800 kr?", once my salary is in: payday goes to a loan shark first
    id: 'shark-payday', isOpen: () => state.askingHit, close: () => closePrompt(SKIPPED), canShow: canAsk,
    due() { const ask = isLive() && !getWallet().salaryDue && getPaydayAsk(); return ask ? [`payday-hit-${ask.shark.id}-${ask.payday}`] : []; },
    show(_, options) { state.askingHit = true; askSharkOnPayday(options).finally(() => { state.askingHit = false; goOn(); }); },
  },
  {
    // A purchase that can be a monthly payment. Before what shows my cash, because the answer changes it
    id: 'bills', due: () => getBillAsks().map(({ buy }) => `bill-${buy.id}`), isOpen: () => state.askingBill, close: () => closePrompt(SKIPPED), canShow: canAsk,
    show(keys, options) {
      state.askingBill = true;
      askBills(getBillAsks().filter(({ buy }) => keys.includes(`bill-${buy.id}`)), { ...options, answered: answerBill }).finally(() => { state.askingBill = false; goOn(); });
    },
  },
  {
    // What finished by itself while I was away
    id: 'cleared', due: () => unseenClears().map((entry) => entry.id), isOpen: isClearedOpen, close: () => closeCleared({ isSeen: false }), canShow: canAsk,
    show: (keys, options) => showCleared(unseenClears().filter((entry) => keys.includes(entry.id)), options),
  },
  {
    // With five stars, once a day, also when I skip it. After "Payments cleared", because that can take stars off
    id: 'busted', due: () => (isBustedDue(starLevel(), read(bustedKey()), characterDay()) ? [`busted-${characterDay()}`] : []),
    isOpen: isBustedOpen, close: closeBusted, skip: () => write(bustedKey(), characterDay()), canShow: canAsk,
    show(_, options) { write(bustedKey(), characterDay()); openBusted(heat(state.missions), options); },
  },
  {
    // The first time I open the app after Sunday at 20:00, or later: last week's. CONTINUE, and it never shows again
    id: 'recap', isOpen: isRecapOpen, close: () => closeRecap({ isSeen: false }), canShow: canAsk, show: (_, options) => showRecap(options),
    due() {
      const monday = (!isLive() || getCached()?.log) && dueWeek(); // without a log there is nothing to tell yet
      return monday ? [`recap-${monday}`] : [];
    },
  },
  {
    // DIRECT HIT, and DEBT FREE after the last one. Also over his board
    id: 'shark', isOpen: isSharkMomentOpen, close: () => closeSharkMoment({ isSeen: false }), canShow: () => isFree() && (!isCashOpen() || isSharkOpen()) && !isBoardOpen(),
    due() { const moment = nextSharkMoment(); return moment ? [sharkMomentKey(moment)] : []; },
    show: (_, options) => openSharkMoment(nextSharkMoment(), options),
  },
  {
    // TARGET HIT, HEIST COMPLETE or HEIST OVER. Also over the board, because that's where the take changes
    id: 'heist', isOpen: isMomentOpen, close: () => closeMoment({ isSeen: false }), canShow: () => isFree() && (!isCashOpen() || isBoardOpen()),
    due() { const moment = nextMoment(); return moment ? [`${moment.kind}-${moment.heist.id}`] : []; },
    show: (_, options) => openMoment(nextMoment(), options),
  },
  {
    // New invites, and a maybe whose time has come
    id: 'offers', due: () => dueNow().map(seenKey), isOpen: isOffersOpen, close: closeOffers, canShow: canAsk,
    show: (keys, { canSkip }) => openInvites(dueNow().filter((invite) => keys.includes(seenKey(invite))), { comesBack: canSkip }),
  },
  // Not from opening the app, so these wait until the others are done. The boss: once a day, when a payment, another
  // browser or being there beat it
  { id: 'boss', after: true, due: () => (isBossUnseen() ? [`boss-${bossState().boss.date}-${bossState().at}`] : []), isOpen: isDefeatedOpen, canShow: canAsk, show: showBossDefeated },
  {
    // I finished a mission about paying a friend: does it still have to come off my cash?
    id: 'friend', after: true, due: () => (isLive() ? Object.entries(getFriendAsks()).map(([id, ask]) => askKey(id, ask)) : []), isOpen: () => state.askingFriend, canShow: canAsk,
    show(keys) {
      state.askingFriend = true;
      askFriends(Object.entries(getFriendAsks()).filter(([id, ask]) => keys.includes(askKey(id, ask))), answerFriend).finally(() => { state.askingFriend = false; goOn(); });
    },
  },
  { id: 'sleep', after: true, due: () => (isSleepUnknown() ? [`sleep-${characterDay()}`] : []), isOpen: () => state.selectedId === SLEEP, canShow: canAsk, show: askSleep },
]);
const isOnTop = () => isClearedOpen() || isBustedOpen() || isRecapOpen() || isMomentOpen() || isSharkMomentOpen() || isOffersOpen() || isDefeatedOpen();
const isToasting = () => [banner, arrival].some((element) => element.classList.contains('show'));
const isBossUnseen = () => { const boss = bossState(); return boss.kind === 'beaten' && read(bossSeenKey()) !== boss.boss.date; };

// Whenever something closes, or can be due. Not at once: the tap that closed it can be opening something else.
let goOnTimer = 0;
function goOn() {
  if (goOnTimer) return;
  goOnTimer = setTimeout(() => {
    goOnTimer = 0;
    if (!getSettings() || document.hidden) return;
    if (state.ready) queue.next();
    noticeArrival();
  }, 0);
}
new MutationObserver(goOn).observe(app, { attributes: true, attributeFilter: ['class'] });
for (const element of app.querySelectorAll(':scope > [role="dialog"], #banner, #arrival, #payday')) {
  new MutationObserver(goOn).observe(element, { attributes: true, attributeFilter: ['hidden', 'class'] });
}

/* ---------- The safehouse, see safehouse-screen.js ---------- */

// During the night nothing else asks anything, the map doesn't follow me and the radio doesn't ask Spotify. Once it's
// over, its hours are my sleep, like a tap, and the script keeps them over Apple Health. Then the morning, and after
// CONTINUE the questions that waited.
useSafehouse({
  started() {
    closeCard();
    stopLocation();
    pauseRadio(true);
  },
  ended(night, sleep) {
    if (sleep) setSlept(sleep.day, sleep.hours, 'rec');
    changeSleep(false);
    if (read(LOCATION_KEY) === 'yes') startLocation();
    pauseRadio(false);
    renderHud();
    syncNow();
  },
});

/* ---------- Missions tab ---------- */

let shownStory = '';
function renderStory() {
  const boss = activeBoss();
  // While it's the boss, its card at the top takes the place of its row
  const chapters = byChapter(state.missions.filter((m) => m !== boss?.mission)).map((chapter) => html`
    <section class="chapter ${chapter.id}">
      <h2>${TITLES[chapter.id] ? title(chapter.id, chapter.label, 'title-s') : chapter.label}</h2>
      <ul>${chapter.missions.map(row)}</ul>
    </section>`);
  const problem = isLive() && notice(situation());
  const content = html`
    ${bossTop()}
    ${state.trip && tripStrip(state.trip)}
    ${problem && html`<div class="notice">
      <p>${problem.text}</p>
      ${problem.label && html`<button type="button" ${raw(problem.action ? `data-act="${problem.action}"` : 'disabled')}>${problem.label}</button>`}
    </div>`}
    ${emptyState()}
    ${chapters}
    <div class="story-end">
      <span data-synced>${syncStatus()}</span>
      <button type="button" data-settings>${svg('gear', 18)}Settings</button>
    </div>`;
  // A sync mostly brings the same list. Leave it alone then, or a tap could get lost.
  if (content.value === shownStory) return;
  shownStory = content.value;
  render($('#story'), content);
}

function emptyState() {
  if (!hasList()) return html`<div class="empty"><p>${state.syncing ? 'Asking around…' : 'Nothing from the script yet'}</p></div>`;
  if (countLeft(state.missions)) return false;
  const passed = state.missions.some((m) => !m.upcoming);
  return html`<div class="empty">
    <span>${svg('glass', 26, 2)}</span>
    <strong>No missions. Lay low.</strong>
    <p>${passed ? 'Everything is done for today.' : 'Nothing to do today.'}</p>
  </div>`;
}

function syncStatus() {
  if (!isLive()) return 'Demo missions';
  if (state.syncing) return state.slow ? 'Still trying…' : 'Syncing…';
  return syncedText();
}

// "3 min ago" goes on counting
function refreshSynced() {
  if (!isLive()) return;
  if (!state.syncing) renderStory();
  // At 17:00, "Clock in" can be finished.
  const locked = card.querySelector('.locked');
  if (locked && find(state.selectedId) && !isLocked(find(state.selectedId))) openCard(state.selectedId);
  refreshSettings();
}
const refreshSky = () => { if (state.tab === 'character') showSky(); };
// At 11:00, 15:00, 22:00 and midnight the meal changes, and Energy with it.
// At 20:00 the safehouse's card comes, and at 04:00 it goes.
const mealTimeNow = () => `${characterDay()} ${mealSlot(new Date())} ${isEvening()}`;
let mealTime = mealTimeNow();
function refreshMeal() {
  const now = mealTimeNow();
  if (now !== mealTime) { mealTime = now; renderHud(); }
}
// Only while the app is in front. goOn: a maybe comes back at 10:00 and the weekly recap at 20:00 on Sunday, also
// while the app is open.
function refreshAll() {
  if (!getSettings()) return;
  refreshBoss();
  refreshSynced();
  refreshSky();
  refreshMeal();
  refreshTravel(); // the minutes until I have to leave
  goOn();
}
every(15000, refreshAll);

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
    <li class="row ${done && 'done'} ${isLate(m) && 'overdue'} ${isFaded(m) && 'faded'} ${m.upcoming && 'upcoming'}" style="--color:${category.color}">
      <button type="button" class="row-main" data-open="${m.id}">
        <span class="disc">${svg(iconOf(m), 20, 2.2)}${m.heist && heistBadge()}</span>
        <span class="row-text">
          <span class="row-title">${m.title}</span>
          ${m.upcoming && html`<span class="row-when row-day">${countdown(m)}</span>`}
          <span class="row-when">${whenWhere(m)}</span>
          ${canWait(m, state.trip) && html`<span class="row-wait">After your trip</span>`}
        </span>
      </button>
      ${!m.upcoming && html`<button type="button" class="row-check" data-toggle="${m.id}" aria-pressed="${done}"
              aria-label="${done ? 'Undo' : 'Complete'}: ${m.title}" ${raw(isLocked(m) ? 'disabled' : '')}><span>${isLocked(m) ? svg('lock', 14, 2.4) : svg('check', 16, 3)}</span></button>`}
    </li>`;
}

/* ---------- Detail card ---------- */

// The line about getting there: { text, canChange }, or null when there is nothing to say.
function gettingThere(m) {
  const spot = spotOf(m);
  if (!spot) {
    if (m.travel?.departs && !m.address) return { text: m.place ? 'Not on the map' : 'Not known yet' };
    if (m.shift) return { text: 'You’re home' };
    return m.address && !isLooking(m.lookup) ? { text: 'Not on the map' } : null; // while looking, wayPart says so
  }
  if (m.place === 'Online') return { text: 'From anywhere' };
  const way = wayToMission(m, { from: state.locationOff ? null : state.me });
  const words = longWay(way);
  const { icon: sign, by } = ROUTES.modes[way.mode] || {};
  if (words) return { text: words, sign, canChange: way.minutes !== 0 };
  const missing = state.locationOff ? 'location is off' : 'finding you…';
  return { text: by ? `${capital(by)} · ${missing}` : capital(missing), sign, canChange: true };
}
const capital = (text) => text[0].toUpperCase() + text.slice(1);

// That line, and under it the four ways to go: when I tap the line, and once on a trip until I've said how I get around there.
let choosing = null; // { id, isTrip }: the mission I opened it for, and if it's for the whole trip
let shownTravel = '';
function travelPart(m) {
  const line = gettingThere(m);
  const content = !line ? html`` : !line.canChange || isDone(m.id) ? html`<p class="card-travel">${line.text}</p>` : travelChoice(m, line);
  shownTravel = content.value;
  return content;
}
function travelChoice(m, { text, sign }) {
  const isOpen = choosing?.id === m.id;
  const trip = tripAt(spotOf(m), m.dueDate);
  const isAsking = !isOpen && Boolean(trip) && isTripNow(trip) && !wayForTrip(trip) && !wayForMission(m.ids);
  const { mode } = wayToMission(m);
  const { extra, why } = ROUTES.modes[mode] || {};
  const option = ([name, { label, icon: mark }]) => {
    const way = wayToMission(m, { mode: name });
    const time = way.minutes ? timeText(way) : null;
    return html`<button type="button" class="route-option" data-way="${name}" ${raw(isAsking ? '' : `aria-pressed="${name === mode}"`)} aria-label="${label}${time && `, ${time}`}">
      ${svg(mark, 20, 2.2)}<span>${label}</span>${startingFrom() && html`<b>${way.minutes ? minutesText(way.minutes * 60) : '–'}</b>`}</button>`;
  };
  return html`
    <button type="button" class="card-travel" data-ways="${isOpen ? 'close' : 'open'}" aria-expanded="${isOpen}" aria-label="Getting there: ${text}. Change how">
      ${sign && svg(sign, 17, 2.3)}<span>${text}</span>${svg('back', 15, 2.8)}</button>
    ${(isOpen || isAsking) && html`<div class="card-ways" role="group" aria-label="How to get there">
      ${isAsking && html`<p class="card-ask">How do you get around in ${trip.place}?</p>`}
      ${isOpen && trip && html`<div class="ways-for">${[['mission', 'This mission', !choosing.isTrip], ['trip', 'Whole trip', choosing.isTrip]].map(([name, label, isOn]) => html`<button type="button" data-ways="${name}" aria-pressed="${isOn}">${label}</button>`)}</div>`}
      <div class="route-options">${Object.entries(ROUTES.modes).map(option)}</div>
      ${isOpen && extra && !m.leave && html`<p class="ways-note">You leave ${extra} min earlier ${why}.</p>`}
    </div>`}`;
}
const isTripNow = (trip) => trip.from <= characterDay();
// Only when something changed, so a tap isn't lost
function refreshTravelPart(m) {
  const box = $('#card-travel');
  const before = shownTravel;
  const content = box && travelPart(m);
  if (!box || content.value === before) return;
  const { way, ways } = box.contains(document.activeElement) ? document.activeElement.dataset : {};
  render(box, content);
  if (way || ways) (box.querySelector(way ? `[data-way="${way}"]` : `[data-ways="${ways}"]`) || box.querySelector('[data-ways]') || card).focus({ preventScroll: true });
}
function changeWays(what) {
  const m = find(state.selectedId);
  if (!m) return;
  choosing = what === 'close' ? null : { id: m.id, isTrip: what === 'trip' };
  refreshTravelPart(m);
}
// The answer to the question is for the whole trip
function chooseMyWay(mode) {
  const m = find(state.selectedId);
  if (!m) return;
  const isOpen = choosing?.id === m.id;
  chooseWay(mode, { ids: m.ids, trip: !isOpen || choosing.isTrip ? tripAt(spotOf(m), m.dueDate) : null });
  choosing = null;
  showMissions(); // a flight's time depends on it
  refreshTravel();
  measureCard();
  showRoute(); // the card is lower now
  (card.querySelector('[data-ways]') || card).focus({ preventScroll: true });
}

const departure = (m) => [`Departs ${m.leave.departs}`, whereIs(m) || m.place].filter(Boolean).join(' · ');

// The place under the buttons has the city in it already: "Musikbox, 1 Rue Exemple, 69001 Lyon"
const saysWhere = (m) => Boolean(m.place && m.area) && m.place !== m.area && ` ${fold(m.place)} `.includes(` ${fold(m.area)} `);

// The boxes on the card
function facts(m) {
  return [['Flight', m.travel?.departs && m.travel.number], ['Destination', m.travel?.departs && m.travel.to], ['Cost', m.cost]].filter(([, value]) => value);
}

function refreshTravel() {
  const selected = find(state.selectedId);
  if (selected) refreshTravelPart(selected);
  const leave = selected && $('#leave-at');
  if (leave) { leave.textContent = leaveLine(selected); leave.hidden = !leave.textContent; }
  refreshWay(selected);
  refreshNext();
}

// How I get to a mission, see ways.js. With `mode`: what it would be that way.
function wayToMission(m, { mode = null, from = startingFrom() } = {}) {
  const spot = spotOf(m);
  return wayTo({ from, spot, mode, ids: m.ids, trip: tripAt(spot, m.dueDate), isRide: Boolean(m.travel?.departs), isFlight: Boolean(m.leave) });
}
// "Leave at 17:48", or for a flight when to leave home
const minutesOf = (m) => minutesToLeave(m, { way: wayToMission(m) });
// Without a position I'm at home, but not on a trip: then nobody knows how far it is.
const startingFrom = () => state.me || (state.trip?.isNow ? null : homeSpot());
const leaveLine = (m) => (m.upcoming || isDone(m.id) ? '' : m.leave ? leaveText(m) : leaveAtText(minutesOf(m)) || '');

// What I came for, at the top of a mission's card: when to leave, START GPS, and under it Done and Open in Maps. Without a place there
// is "Find the place" instead, except for what is done at home, on the phone or online.
let shownWay = '';
function wayPart(m, doneLabel = 'Done') {
  const buttons = wayButtons(m, doneLabel);
  const leave = leaveLine(m);
  shownWay = buttons.value;
  return html`
    <div id="card-travel">${travelPart(m)}</div>
    ${!isDone(m.id) && html`<p class="card-leave" id="leave-at" ${raw(leave ? '' : 'hidden')}>${leave}</p>`}
    <div id="card-way" data-done="${doneLabel}">${buttons}</div>`;
}
// The place is found or not, or the time has come: only when the buttons change
function refreshWay(m) {
  const box = $('#card-way');
  const buttons = m && box && wayButtons(m, box.dataset.done);
  if (!buttons || buttons.value === shownWay) return;
  const hadFocus = box.contains(document.activeElement);
  shownWay = buttons.value;
  render(box, buttons);
  if (hadFocus) card.focus({ preventScroll: true });
}
const canFind = (m) => !spotOf(m) && !m.anywhere && !m.atOffice && !m.shift;
function wayButtons(m, doneLabel) {
  const spot = spotOf(m);
  if (isDone(m.id)) return html`<button type="button" class="card-action undo" data-toggle="${m.id}">Undo mission</button>`;
  const done = m.upcoming ? null : isLocked(m) ? html`<button type="button" class="card-action locked" disabled>${svg('lock', 16, 2.4)}${spot ? `After ${m.shift.to}` : `Can be completed after ${m.shift.to}`}</button>`
    : html`<button type="button" class="card-action ${(spot || isEarly(m)) && 'quiet'}" data-toggle="${m.id}">${svg('check', 18, 3)}${doneLabel}</button>`;
  return html`
    ${spot && html`<button type="button" class="next-go card-go" data-go="${m.id}">${svg('navigate', 20, 2.4)}Start GPS</button>`}
    ${canFind(m) && (m.address && isLooking(m.lookup) ? html`<p class="card-finding" role="status">Finding the place…</p>`
    : html`<button type="button" class="${isEarly(m) ? 'next-go card-go' : 'card-action quiet card-find'}" data-find="${m.id}">${svg('search', 19, 2.4)}Find the place</button>`)}
    ${(done || spot) && html`<div class="card-pair">${done}${spot && html`<a class="card-action quiet" href="${mapsLink(spot, wayToMission(m).mode)}" target="_blank" rel="noreferrer">Open in Maps</a>`}</div>`}`;
}

function openCard(id) {
  if (isRiding()) return;
  closeRoute(); // never two at once
  if (isPlace(id)) { openPlace(id); return; }
  if (id.startsWith(OFFERS)) { openInvites(loadInvites().filter((invite) => offerBlipId(invite) === id)); return; }
  if (id === LOCATION) { openLocationCard(); return; }
  const m = find(id);
  if (!m) return;
  // Opened from the list of the safehouse or the office, or drawn again: there is a way back.
  state.from = isPlace(state.selectedId) ? state.selectedId : state.selectedId === id ? state.from : null;
  const swapped = state.selectedId !== null && state.selectedId !== id;
  state.selectedId = id;
  if (swapped) choosing = null;
  const boss = activeBoss();
  if (boss?.mission === m) { renderBossSheet(boss); showCard(swapped); return; }
  const done = isDone(id);
  const category = CATEGORIES[m.category];
  card.style.setProperty('--color', category.color);
  render(card, html`
    <div class="card-top">
      ${state.from && html`<button type="button" class="card-back" data-open="${state.from}" aria-label="Back to the ${state.from}">${svg('back', 20, 2.4)}</button>`}
      <span class="disc">${svg(iconOf(m), 18, 2.4)}</span>
      <span class="card-category">${category.label}</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    <h2 class="card-title">${m.title}</h2>
    ${m.upcoming && html`<p class="card-countdown">${countdown(m)}</p>`}
    ${m.leave && (m.upcoming || done) && html`<p class="card-countdown">${leaveText(m)}</p>`}
    <p class="card-when ${isLate(m) && 'overdue'}">${m.leave ? departure(m) : whenWhere(saysWhere(m) ? { ...m, area: null } : m)}</p>
    ${wayPart(m)}
    ${m.via && html`<p class="card-via">${m.via}</p>`}
    ${m.heist && html`<button type="button" class="card-heist" data-act="heist">${svg('mask', 15, 2.4)}Prep for ${m.heist}</button>`}
    ${m.shark && html`<button type="button" class="card-heist" data-act="shark" data-shark="${m.shark.id}">${svg('fin', 15, 2.4)}Open his board</button>`}
    ${canWait(m, state.trip) && html`<p class="card-wait">This can wait until after your trip.</p>`}
    ${facts(m).length > 0 && html`<div class="card-facts">${facts(m).map(([name, value]) => html`<div><span>${name}</span><strong>${value}</strong></div>`)}</div>`}
    ${(m.place || m.tip) && html`<div class="card-info">
      ${m.place && m.place !== whereIs(m) && html`<p class="card-place">${m.place}</p>`}
      ${m.tip && html`<p class="card-tip">${m.tip}</p>`}
    </div>`}
    ${m.isChosen && !done && html`<button type="button" class="card-drop" data-find="${id}">Change the place</button>`}
    ${m.shark?.kind === 'hit' && !done && html`<button type="button" class="card-drop" data-act="shark-not-now" data-shark="${m.shark.id}" data-payday="${m.shark.payday}">Not this month</button>`}
    ${(m.cold || isMade(m)) && !done && html`<button type="button" class="card-drop" data-drop="${id}">Drop it</button>`}`);
  showCard(swapped);
}

// `swapped`: the card was already open with something else in it.
function showCard(swapped) {
  card.scrollTop = 0; // on a small phone it can scroll
  if (swapped) {
    for (const part of card.children) animate(part, { opacity: [0, 1], translate: ['0 10px', '0 0'] }, { duration: 260, easing: 'ease-out' });
  }
  card.inert = false;
  app.classList.add('card-open');
  if (!card.contains(document.activeElement)) card.focus({ preventScroll: true });
  measureCard();
  showRoute();
}
// The search button and the (i) stand above the open card. On a small phone there may be no room for them.
function measureCard() {
  if (state.selectedId === null) return;
  const height = card.offsetHeight;
  app.style.setProperty('--card-height', `${height}px`);
  const free = app.clientHeight - TAB_BAR_AND_GAP - height - headerHeight();
  app.classList.toggle('cramped', free < 80); // the search button, with its space
  app.classList.toggle('no-map', free < 60);   // a blip would be behind the title
}
new ResizeObserver(measureCard).observe(card);

// The safehouse and the office: one blip, with a list of the missions there.
const isPlace = (id) => id === SAFEHOUSE || id === OFFICE;
const listOf = (id) => (id === OFFICE ? inOffice : inSafehouse)(state.missions);
const placeBlip = (id) => (id === OFFICE ? officeBlip() : homeBlip());

function homeBlip() {
  const spot = homeSpot();
  const there = listOf(SAFEHOUSE);
  return spot ? { ...spot, id: SAFEHOUSE, isHome: true, category: 'home', icon: CATEGORIES.home.icon, title: `${countLeft(there)} at the safehouse`, overdue: there.some(isLate), ...nextDay(there) } : null;
}

// The office is always on the map, muted when there is nothing to do. With only "Clock in", that
// mission's own blip takes its place.
function officeBlip() {
  const spot = officeSpot();
  const there = listOf(OFFICE);
  if (!spot || (there.length === 1 && there[0].shift)) return null;
  const left = countLeft(there);
  return { ...spot, id: OFFICE, category: 'work', icon: CATEGORIES.work.icon, title: left ? `${left} at the office` : 'Office', landmark: !left, overdue: there.some(isLate), ...nextDay(there) };
}
// When everything there is still to come: the first day
const nextDay = (there) => (there.length && there.every((m) => m.upcoming) ? { dayLabel: dayLabel(there[0]) } : {});

function openPlace(id) {
  if (!placeBlip(id)) { closeCard(); return; }
  const swapped = state.selectedId !== null && state.selectedId !== id;
  state.selectedId = id;
  state.from = null;
  renderPlace(id);
  showCard(swapped);
}

function renderPlace(id) {
  const isOffice = id === OFFICE;
  const missions = listOf(id);
  const left = countLeft(missions);
  const { color, icon: sign, label } = CATEGORIES[isOffice ? 'work' : 'home'];
  const next = isOffice && nextShift(state.missions);
  const where = isOffice ? 'at the office' : 'at the safehouse';
  const scrolled = card.querySelector('.card-list')?.scrollTop || 0;
  card.style.setProperty('--color', color);
  render(card, html`
    <div class="card-top">
      <span class="disc">${svg(sign, 18, 2.4)}</span>
      ${isOffice ? html`<p class="card-line"><b>Office</b>${next && ` · ${next}`}</p>` : html`<span class="card-category">${label}</span>`}
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    ${(!isOffice || missions.length > 0) && html`<h2 class="card-title">${left ? `${left} ${left === 1 ? 'mission' : 'missions'} ${where}` : `All quiet ${where}`}</h2>`}
    ${missions.length > 0 && html`<ul class="card-list">${missions.map(row)}</ul>`}`);
  const list = card.querySelector('.card-list');
  if (list) list.scrollTop = scrolled;
}

// The iPhone asks only once, so first say why.
const openLocationCard = () => (read(LOCATION_KEY) === 'yes' ? openLocationHelp() : explainLocation());
function explainLocation() {
  if (!read(LOCATION_KEY)) write(LOCATION_KEY, 'no');
  state.selectedId = LOCATION;
  state.from = null;
  state.locationOff = true; // until I say yes
  card.style.setProperty('--color', 'var(--pink)');
  render(card, html`
    <div class="card-top">
      <span class="disc">${svg('target', 18, 2.4)}</span>
      <span class="card-category">Location</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    <h2 class="card-title">Finish missions by being there</h2>
    <p class="card-tip">With your location, the app shows you on the map. When you come within ${ARRIVAL.nearM} m of one of today’s missions, it completes by itself, and you can undo that.</p>
    <p class="card-tip">Your script never gets your location. The place search only gets it to about a kilometre, and openrouteservice gets where a route begins.</p>
    <button type="button" class="card-action" data-act="locate">Use my location</button>
    <button type="button" class="card-drop" data-close>Not now</button>`);
  showCard();
  renderPill();
}

function openLocationHelp() {
  state.selectedId = LOCATION;
  state.from = null;
  state.locationHelpSeen = true;
  card.style.setProperty('--color', 'var(--pink)');
  render(card, html`
    <div class="card-top">
      <span class="disc">${svg('map', 18, 2.4)}</span>
      <span class="card-category">Location</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    <h2 class="card-title">Find yourself on the map</h2>
    <ol class="card-steps">
      <li>Open the iPhone’s Settings → Privacy &amp; Security → Location Services, and turn it on.</li>
      <li>Further down that list, set Missions to “While Using the App”. Not there? Then it’s Safari Websites.</li>
      <li>Close Missions, open it again, and choose Allow.</li>
    </ol>
    <button type="button" class="card-action" data-act="locate">Try again</button>`);
  showCard();
  renderPill();
}

// Nothing is open or on its way over the screen, so something can be asked.
const isClear = () => state.selectedId === null && settings.hidden && !isAsking() && !isOnTop() && !isWheelOpen() && !isSearchOpen()
  && !isRouteOpen() && !isMakeOpen() && !isRiding()   && !isSafehouseOpen() && !isRecording() && !isPaydayOpen() && !isToasting();
const isFree = () => isClear() && !document.hidden;

// When Apple Health hasn't told by 10:00. Once a day; after that, it's in today's moves.
const isSleepUnknown = () => isLive() && !state.syncing && new Date().getHours() >= ASK_SLEEP_FROM && read(ASKED_KEY) !== characterDay() && !getStats().hours;
function askSleep() {
  write(ASKED_KEY, characterDay());
  state.selectedId = SLEEP;
  state.from = null;
  card.style.setProperty('--color', STATS.sleep.color);
  render(card, html`
    <div class="card-top">
      <span class="disc">${svg('moon', 18, 2.4)}</span>
      <span class="card-category">Sleep</span>
      <button type="button" class="card-close" data-close aria-label="Close">${svg('close', 18, 2.4)}</button>
    </div>
    <h2 class="card-title">How’d you sleep?</h2>
    <p class="card-when">Pick the hours you slept last night.</p>
    ${sleepOptions()}`);
  showCard();
}

function slept(hours) {
  setSlept(characterDay(), hours);
  changeSleep(false);
  if (state.selectedId === SLEEP) closeCard();
  renderHud();
  syncNow();
}

// The blip a mission belongs to: its own, the first one at the same place, the office or the safehouse.
function blipOf(m) {
  if (m.atOffice || (m.shift && hasLocation(m))) return officeBlip() || m;
  if (hasLocation(m)) return (m.upcoming && shownBlips.find((blip) => spotKey(blip) === spotKey(m))) || m;
  return m.atHome ? homeBlip() : null;
}

function showRoute() {
  state.nextId = null; // the open card's blip takes over
  const m = find(state.selectedId);
  const blip = isPlace(state.selectedId) ? placeBlip(state.selectedId) : m && !isDone(m.id) && spotOf(m) ? blipOf(m) : null; // without a place, the map stays where it is
  map?.select(blip, card.offsetHeight + TAB_BAR_AND_GAP);
}

function closeCard() {
  if (state.selectedId === null) return;
  const hadFocus = card.contains(document.activeElement);
  state.selectedId = null;
  state.from = null;
  choosing = null;
  card.inert = true;
  app.classList.remove('card-open');
  if (hadFocus && state.tab === 'map') $('#next .next-open')?.focus({ preventScroll: true });
  map?.select(null);
  renderPill();
}

/* ---------- Completing ---------- */

// `arrived`: it finishes by itself, because I'm there.
function toggle(id, { arrived = false } = {}) {
  const m = find(id);
  if (!m || m.upcoming || isLocked(m)) return;
  const wasDone = isDone(id);
  const statsBefore = getStats();
  const from = isPlace(state.selectedId) ? state.selectedId : state.from;
  // A reminder that is also in the calendar or an email has to be marked as completed too.
  const reminders = m.ids.filter((other) => other !== id && other.startsWith('reminder-') && !isDone(other));
  // Two browsers can have finished it under different ids, so undo all of them.
  const changed = wasDone ? m.ids.filter(isDone) : [id, ...reminders];
  const payment = m.ids.map(paymentOf).find(Boolean);
  const step = m.ids.map(stepOf).find(Boolean);
  const clear = wasDone && clearOf(m);
  const sent = wasDone && getLog().find((e) => e.kind === 'sent' && !e.undone && m.ids.includes(e.mission));
  const isBoss = !wasDone && activeBoss()?.mission === m;
  const wasBeaten = wasDone && isBeaten(m);
  if (wasDone) { changed.forEach(undo); dontCompleteAgain(m.ids); if (payment) undoEntry(payment.id); if (clear) undoEntry(clear.id); if (step) undoEntry(prepId(step.mission)); dontAsk(m.ids); if (sent) undoEntry(sent.id); if (m.shark) undoHit(m.id); }
  else { if (m.friend && !payment && !step && getWallet().spendable !== null) askLater(m); if (payment) notePaid(payment); if (step) notePrep(step); if (m.shark) (m.shark.kind === 'hit' ? payPromise(m) : payInstalment(m.id)); complete(m); reminders.forEach((other) => complete({ id: other, reward: 0 })); }
  afterChange(changed, from);
  for (const button of app.querySelectorAll(`.row-check[data-toggle="${CSS.escape(id)}"] span`)) {
    animate(button, { scale: [0.6, 1.25, 1] }, { duration: 340, easing: 'ease-out' });
  }
  if (wasBeaten && !isBeaten(m)) remove(bossSeenKey()); // beaten again, it shows again
  if (wasDone) { hideBanner(); hideArrival(); hideUndo(); }
  // Instead of MISSION PASSED, also when I arrived. After what still has to show from opening the app
  else if (isBoss && isBeaten(m) && !isRiding()) { if (queue.isWaiting()) goOn(); else showBossDefeated(); }
  else if (m.shark) goOn(); // DIRECT HIT instead
  else if (arrived) showArrival(m, raisedStat(m, statsBefore));
  else showBanner('Mission passed', m.title, raisedStat(m, statsBefore));
}

// What finishing this did for my character: "+6 Respect". Missions don't pay cash any more. A second
// gym mission on one day, or a fourth meal, doesn't raise anything.
function raisedStat(m, statsBefore) {
  const name = STAT_OF[kindOf(m)];
  if (!name) return null;
  const after = getStats();
  // Before 11:00 breakfast keeps Energy at 50, so a meal is worth what it adds by the evening.
  const gain = name === 'energy' ? (after.today.meals.length - statsBefore.today.meals.length) * CHARACTER.perMeal
    : Math.round((after[name] - statsBefore[name]) * 10) / 10;
  if (gain > 0) return { name, text: `+${gain} ${STATS[name].label}` };
  return statsBefore[name] >= 100 ? { name, text: `${STATS[name].label} is full` } : null;
}

// The gym and the meal in today's moves
function quickAdd(kind) {
  // If it's on today's list, finish that one, so it isn't waiting there any more.
  const planned = kind === 'gym' && state.missions.find((m) => m.category === 'gym' && !m.upcoming && !m.cold && !isDone(m.id));
  if (planned) { toggle(planned.id); return; }
  const mission = quickMission(kind);
  if (!mission) return;
  const statsBefore = getStats();
  complete(mission);
  afterChange([mission.id]);
  const meal = kind === 'meal' && mission.id.split('-').at(-1);
  showBanner(kind === 'gym' ? 'Good session' : 'Well fed', meal ? meal[0].toUpperCase() + meal.slice(1) : 'Gym', raisedStat(mission, statsBefore));
}

// Only for cold cases, and what I made on the map: no cash, and it's gone.
const isMade = (m) => m?.source === 'made';
function dropCase(id) {
  const m = find(id);
  if (!(m?.cold || isMade(m)) || isDone(id)) return;
  const { from } = state;
  const ids = m.ids.filter((other) => other === id || other.startsWith('reminder-'));
  ids.forEach(drop);
  state.missions = state.missions.filter((other) => other !== m);
  afterChange(ids, from);
  showBanner(m.cold ? 'Case dropped' : 'Mission dropped', m.title);
}

// `from` is the list I did it in, if any.
function afterChange(ids, from) {
  if (isLive()) {
    ids.forEach(noteChange);
    syncNow(); // a sync that is already running takes it along
  }
  // Stay in the list while there is more to do.
  if (from && countLeft(listOf(from))) openPlace(from); else closeCard();
  renderHud();
  renderStory();
  syncBlips();
}

/* ---------- The next mission, on the map. See next.js and next-card.js ---------- */

// Where a mission is on the map, or null
const spotOf = (m) => (m.atOffice ? officeSpot() : hasLocation(m) ? m : null);

function refreshNext({ toFirst = false } = {}) {
  const boss = activeBoss()?.mission || null;
  const { list, leaving } = leavingFirst(nextMissions(state.missions, boss), minutesOf);
  const cards = list.map((m, i) => {
    const spot = spotOf(m);
    return {
      id: m.id, title: m.title, short: shortTitle(m.title, state.trip), icon: iconOf(m), color: CATEGORIES[m.category].color, isBoss: m === boss, isLate: isLate(m), isLocked: isLocked(m), canGo: Boolean(spot),
      kicker: kickerOf(m, { isFirst: i === 0, isBoss: m === boss }), leave: m === leaving && spot ? leaveInText(minutesOf(m)) : null,
      where: placeName(m) || (spot ? '' : CATEGORIES[m.category].label), travel: shortWay(wayToMission(m), { isBrief: true }),
    };
  });
  renderNext({ cards, low: firstUpcoming(state.missions), isKnown: Boolean(getSettings()) && hasList(), toFirst });
  if (state.nextId && state.nextId !== frontId()) leaveNext();
  const [first] = list;
  const spot = first && spotOf(first);
  map?.setNext(spot ? { id: blipOf(first).id, lat: spot.lat, lng: spot.lng, name: placeName(first) || first.title } : null);
  showTrail(leaving);
}
const placeName = (m) => (m.place || m.area || '').split(',')[0];
// The way to the one I have to leave for, if I have a route already. Not while another one is in front.
function showTrail(m) {
  const spot = m && (!state.nextId || state.nextId === m.id) && spotOf(m);
  const route = spot && keptRoute(spot, startingFrom(), wayToMission(m).mode);
  map?.setTrail(route ? { id: blipOf(m).id, line: route.line } : null);
}
function leaveNext() {
  if (state.nextId === null) return;
  state.nextId = null;
  map?.select(null);
}
// Swiping to a mission selects its blip. The map stays where it is for one without a place.
function selectNext(id) {
  const m = find(id);
  if (!m || state.selectedId !== null) return;
  state.nextId = id;
  map?.select(spotOf(m) ? blipOf(m) : null, nextHeight() + TAB_BAR);
  refreshNext();
}
// MAP while I'm on the map: me and the next mission, then close on me, and back
function centre(options) {
  closeCard();
  leaveNext();
  refreshNext({ toFirst: true });
  map?.recenter(options);
}
// The same as ticking it in the list
function finishNext(id) {
  const m = find(id);
  if (!m) return;
  toggle(id);
  if (isDone(id)) offerUndo(id, m.title);
}
useNextCard({
  select: selectNext, open: openCard, done: finishNext, undo: (id) => { if (isDone(id)) toggle(id); }, gps: goTo,
  covers: showCovered,
});
// What the map can't use: the header, and the card with the tab bar
const headerHeight = () => $('.hud').offsetTop + $('.hud').offsetHeight;
function showCovered() {
  const line = $('#pill.show'); // a blip under it couldn't be read or tapped
  map?.setCovered(TAB_BAR + nextHeight(), line && state.tab === 'map' ? line.offsetTop + line.offsetHeight - 6 : headerHeight());
}

/* ---------- Searching a place, see search.js ---------- */

function myPlaces() {
  const home = homeSpot();
  const office = officeSpot();
  const today = nextMissions(state.missions).filter((m) => !m.cold && !m.shift && hasLocation(m));
  return [
    home && placeOf('home', home, { name: 'Safehouse', type: 'Home', area: home.area }),
    office && placeOf('work', office, { name: 'Office', type: 'Work', area: office.area }),
    ...today.map((m) => placeOf(m.category, m, { name: m.title, icon: iconOf(m), type: m.time || CATEGORIES[m.category].label, area: (m.place || '').split(',')[0] || m.area, missionId: m.id })),
  ].filter(Boolean);
}
useSearch({ mine: myPlaces, near: () => state.me || opensAt(getLastPosition()) || LOOKUP.center, from: () => state.me, choose: showWay });

// "Find the place": the search, with the name of the place in it. What I choose is the mission's place on this phone.
function findPlaceOf(id) {
  const m = find(id);
  if (!m) return;
  const trip = m.dueDate && tripOn(m.dueDate);
  openSearch({
    text: m.address || m.isChosen ? placeName(m) : '', title: m.title, near: trip && findPlace(`\n${trip.place}`), back: card,
    choose: (place) => { choosePlace(m.id, place); showMissions(); openCard(m.id); },
  });
}

/* ---------- The way to a place, see route-screen.js ---------- */

function showWay(place) {
  closeCard();
  leaveNext();
  if (state.tab !== 'map') setTab('map');
  openRoute(place);
}
// To a mission: `spot` is the office for one that is there.
function goTo(id) {
  const m = find(id);
  const spot = m && spotOf(m);
  if (!spot) return;
  showWay(placeOf(m.category, spot, { name: m.title, icon: iconOf(m), area: (m.place || '').split(',')[0] || m.area, missionId: m.id }));
}
async function makeMission(place) {
  const made = await askMission(place);
  if (!made) return;
  closeRoute();
  showMissions();
  if (isLive()) syncNow();
  const m = find(made.id);
  showBanner('Mission added', m?.title || place.name, null, m ? (m.upcoming ? countdown(m) : null) : `Shows up on ${countdown({ dueDate: addDays(made.date, -7) })}`);
}
useRoutes({
  from: () => state.me, map: () => map, make: makeMission,
  way: (place, mode) => { const m = place.missionId && find(place.missionId); return m ? wayToMission(m, { mode, from: state.me }) : wayTo({ from: state.me, spot: place, mode, trip: tripAt(place) }); },
  locate: () => { closeRoute(); openLocationCard(); },
  settings: () => changeSettings({ at: 'map' }),
  start: startTrip,
  closed: () => { map?.recenter(); refreshNext(); goOn(); }, // with the times of the routes
});

/* ---------- The GPS, see gps.js and gps-screen.js ---------- */

const RIDE_INFO_KEY = 'missions.rideInfo.v1'; // I've read what it can't do

async function startTrip(options) {
  if (!read(RIDE_INFO_KEY)) {
    const answer = await askChoice({
      title: 'Before you ride', text: 'Set it before you go, and don’t tap while you’re moving. Keep the app open and the screen on: an iPhone web app can’t navigate with the screen locked.',
      buttons: [{ label: 'Got it, start', value: 'start' }, { label: 'Not now', value: null }],
    });
    if (answer !== 'start') return;
    write(RIDE_INFO_KEY, true);
  }
  closeRoute({ isStarting: true });
  hideUndo();
  startGps(options);
  if (state.me && state.meIsFresh) rideFix(state.me);
  if (read(LOCATION_KEY) === 'yes') startLocation(); // now with only new positions
}
// After iOS closed the app on the way
async function offerTrip() {
  const kept = unfinishedTrip();
  if (!kept) return;
  if (kept.route.isDemo && isLive()) { forgetTrip(); return; } // I connected my own missions since
  const answer = await askChoice({ title: 'Go on with your trip?', text: `You were on your way to ${kept.to.name}.`, buttons: [{ label: 'Continue', value: 'go' }, { label: 'End it', value: 'end' }] });
  if (answer !== 'go') { forgetTrip(); goOn(); return; }
  if (state.tab !== 'map') setTab('map');
  closeCard();
  startTrip(kept);
}
useGps({
  map: () => map,
  // Riding past a mission doesn't finish it: only where I'm going, and a stop I added.
  places: (me) => { const all = placesToGo(state.missions, me).filter(({ mission }) => !mission.shift); return all.map((place) => ({ ...place, isThere: arrivedAt([place], me) === place.mission })); },
  arrived: (id, place) => { if (id) toggle(id, { arrived: true }); else showBanner('You’re there', place.name); },
  ended: () => {
    if (read(LOCATION_KEY) === 'yes' && !document.hidden) startLocation(); // as before
    map?.recenter();
    showMissions();
    goOn();
  },
});

let shownBlips = [];
const spotKey = ({ lat, lng }) => `${lat.toFixed(4)} ${lng.toFixed(4)}`;
function syncBlips() {
  const places = [homeBlip(), officeBlip()].filter(Boolean);
  const hasOffice = places.some((blip) => blip.id === OFFICE);
  const onMap = state.missions.filter((m) => hasLocation(m) && !isDone(m.id) && !(m.shift && hasOffice));
  // Of what is still to come at one place, only the first. Nothing if there is something today.
  const taken = new Set(onMap.filter((m) => !m.upcoming).map(spotKey));
  const upcoming = byChapter(onMap.filter((m) => m.upcoming)).flatMap((chapter) => chapter.missions)
    .filter((m) => !taken.has(spotKey(m)) && taken.add(spotKey(m)));
  const boss = activeBoss()?.mission;
  shownBlips = [...onMap.filter((m) => !m.upcoming), ...upcoming]
    .map((m) => (m === boss ? bossBlip(m, m)
      : { ...m, icon: iconOf(m), overdue: isLate(m), faded: isFaded(m), ...(m.upcoming && { dayLabel: dayLabel(m) }) }))
    .concat(places, offerBlips());
  // A boss without a place sits on the safehouse, on its other corner
  const home = homeSpot();
  if (boss && !hasLocation(boss) && home) shownBlips.push(bossBlip(boss, home, true));
  map?.setMissions(shownBlips);
  showReach();
  refreshNext();
}

// The boss's skull, at its place or the safehouse's
const bossBlip = (m, { lat, lng }, beside = false) => ({ ...m, lat, lng, boss: true, beside, icon: iconOf(m), overdue: false, faded: false });

// Invites I haven't decided: a grey "?" at their place, or at the safehouse without one. One per place.
const offerBlipId = (invite) => { const spot = offerSpot(invite) || homeSpot(); return spot ? `${OFFERS}${spotKey(spot)}` : null; };
function offerBlips() {
  const blips = new Map();
  for (const invite of loadInvites()) {
    const id = offerBlipId(invite);
    if (!id) continue;
    const spot = offerSpot(invite) || homeSpot();
    const count = (blips.get(id)?.count || 0) + 1;
    blips.set(id, { id, lat: spot.lat, lng: spot.lng, category: 'plans', icon: 'question', invite: true, beside: !offerSpot(invite), count,
      title: count === 1 ? `Job offer from ${invite.from}` : `${count} job offers` });
  }
  return [...blips.values()];
}

/* ---------- Being there, see arrival.js ---------- */

// The chip and the circle on the map. Returns the places, or null without a position.
function showReach() {
  const isOn = state.meIsFresh && !state.locationOff;
  const isOff = state.locationOff && Boolean(getSettings());
  const places = isOn ? placesToGo(state.missions, state.me) : [];
  map?.setReach(places[0]?.mission || null);
  $('#gps').textContent = isOn || isOff ? gpsText(places, state.me, { isOff }) : '';
  return isOn ? places : null;
}

// After every position, and whenever the list changes or something can have closed.
function noticeArrival() {
  const places = showReach();
  if (!places || document.hidden || queue.isWaiting() || isRiding()) return;
  const there = arrivedAt(places, state.me);
  // With its own card open I'm on my way to it. Another card, or a question, can be finished first.
  const isOpen = there && state.selectedId === there.id && settings.hidden && !isAsking() && !arrival.classList.contains('show') && !banner.classList.contains('show');
  if (there && getSettings() && (isFree() || isOpen)) toggle(there.id, { arrived: true });
}

let arrivalTimer = 0;
let arrivalId = null;
function showArrival(m, stat) {
  clearTimeout(arrivalTimer);
  arrivalId = m.id;
  render(arrival, html`
    <div class="arrival-in">
      <h2 class="arrival-head">${title('mission-complete', 'Mission complete', 'title-xl')}</h2>
      <strong>${m.title}</strong>
      ${stat && html`<p class="arrival-reward" style="--color:${STATS[stat.name].color}">${stat.text}</p>`}
      <p class="arrival-why">Auto-completed because you’re here. <button type="button" data-act="arrival-undo">Undo</button></p>
      <span class="arrival-time" style="--time:${ARRIVAL.undoSeconds}s" aria-hidden="true"></span>
    </div>`);
  arrival.classList.add('show');
  arrival.inert = false;
  arrivalTimer = setTimeout(hideArrival, ARRIVAL.undoSeconds * 1000);
}
function hideArrival() {
  clearTimeout(arrivalTimer);
  arrivalId = null;
  arrival.classList.remove('show');
  arrival.inert = true;
}
function undoArrival() {
  const id = arrivalId;
  hideArrival();
  if (id && isDone(id)) toggle(id);
}

let bannerTimer = 0;
function showBanner(headline, title, stat, note = null) {
  clearTimeout(bannerTimer);
  render(banner, html`
    <div class="banner-in">
      <strong>${headline}</strong>
      <span class="banner-title">${title}</span>
      ${stat && html`<span class="banner-stat" style="--color:${STATS[stat.name].color}">${svg(STATS[stat.name].icon, 18, 2.4)}${stat.text}</span>`}
      ${note && html`<span class="banner-note">${note}</span>`}
    </div>`);
  banner.classList.add('show');
  bannerTimer = setTimeout(hideBanner, BANNER_TIME);
}
function hideBanner() {
  clearTimeout(bannerTimer);
  banner.classList.remove('show');
}

/* ---------- Syncing ---------- */

function showMissions() {
  const today = new Date().toDateString();
  state.missions = loadMissions().filter((m) => !isMoot(m));
  state.trip = currentTrip();
  if (state.day !== today) closeCard(); // an upcoming one can be a normal one now
  state.day = today;
  if (isPlace(state.selectedId) && placeBlip(state.selectedId)) renderPlace(state.selectedId);
  else if (state.selectedId !== null && ![LOCATION, SLEEP].includes(state.selectedId) && !find(state.selectedId)) closeCard();
  renderHud();
  renderStory();
  syncBlips();
  openThere();
  findPlaces();
  noticeArrival();
}

// Adds blips as the answers come in, about one a second.
function findPlaces() {
  const addresses = () => [...tripCities(), homeLookup(), officeLookup(), ...state.missions.filter((m) => !isDone(m.id)).map((m) => (hasLocation(m) ? null : m.lookup)),
    ...loadInvites().map((invite) => lookupOf(invite, invite.date))].filter(Boolean);
  lookUpMissing(addresses, (address) => {
    refreshSettings();
    showMissions();
    const selected = find(state.selectedId);
    // The open card gets its area and route as soon as its place is found, or "Find the place" when it isn't.
    if (selected && selected.lookup === address) openCard(selected.id);
    else refreshTravel();
  }).then(() => { refreshTravel(); refreshSettings(); });
}

async function syncNow() {
  if (!isLive() || state.syncing) return;
  state.syncing = true;
  renderStory();
  renderPill();
  refreshSettings();
  const slowTimer = setTimeout(() => { state.slow = true; renderStory(); renderPill(); }, SLOW_AFTER);
  try {
    const result = await sync();
    state.syncProblem = null;
    syncImages(result || {}).then((changed) => { if (changed) renderHud(); })
      .catch((error) => console.warn('Could not sync the images yet', error));
  } catch (error) {
    if (!error.code) console.error(error);
    state.syncProblem = Object.hasOwn(TROUBLE, error.code) ? error.code : 'server';
  }
  clearTimeout(slowTimer);
  state.syncing = false;
  state.slow = false;
  showMissions();
  refreshSettings();
  state.ready = true;
  goOn();
}

// What only this file knows, for the menu
const settingsNow = () => ({ problem: state.offline ? 'offline' : state.syncProblem, syncing: state.syncing });
// Saved on a page, and the settings stay open: the new address is looked up, and everything is sent.
function settingsSaved() {
  showMissions();
  syncNow();
}
async function changeSettings(options) {
  const changed = await openSettings({ ...options, now: settingsNow, onSaved: settingsSaved });
  startRadio(); // Spotify, or its stations, may have changed
  retryRoute(); // with the key for the routes
  if (!changed) return;
  closeCard();
  if (!getSettings()?.url) await forgetImages(); // I forgot the connection
  resetPortrait();
  resetCash();
  state.syncProblem = null;
  openCurrentGame();
  openedNow();
  showMissions();
  syncNow(); // sends a new home address
}

// I opened the app, or came back to it: what I skipped can show again. My own missions wait for the sync.
function openedNow() {
  queue.begin();
  state.ready = !isLive();
  goOn();
}

// The app can stay open for days on a phone. Sync every time I come back to it, because I
// may have finished something in the other browser.
document.addEventListener('visibilitychange', () => {
  state.meIsFresh = false; // I can be somewhere else by now
  app.classList.toggle('behind', document.hidden); // every animation waits, see style.css
  if (document.hidden) { closeSearch(); hiddenAt = Date.now(); if (!isRecording()) stopLocation(); return; }
  if (!getSettings()) return;
  forgetOldPosition();
  openedNow();
  if (read(LOCATION_KEY) === 'yes' && !isRecording()) startLocation();
  refreshBoss();
  refreshSky();
  refreshMeal();
  if (state.day !== new Date().toDateString()) showMissions();
  syncNow();
  checkForUpdate();
});
window.addEventListener('online', () => {
  state.offline = false;
  renderHud();
  renderStory();
  syncNow();
  if (state.mapFailed) loadMap(); else map?.retryStreets();
});
window.addEventListener('offline', () => {
  state.offline = true;
  renderHud();
  renderStory();
});

/* ---------- New versions ---------- */

let lastTouch = 0;
for (const type of ['pointerdown', 'pointermove']) {
  document.addEventListener(type, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
}
const isBusy = () => !isClear() || isScreenOpen() || Date.now() - lastTouch < 1500;

// Switches by itself as soon as I'm not in the middle of something. Until then, there's a pill.
function offerUpdate() {
  if (state.updateReady) return;
  if (!isBusy()) { update(); return; }
  state.updateReady = true;
  renderPill();
  const stop = every(500, () => {
    if (isBusy()) return;
    stop();
    update();
  });
}

function update(options) {
  switchVersion({ tab: state.tab, scroll: $(`#${state.tab}-view`).scrollTop, skipped: queue.save() }, options);
}

/* ---------- Start ---------- */

app.addEventListener('click', (event) => {
  const target = event.target.closest('[data-tab-btn], [data-open], [data-go], [data-find], [data-way], [data-ways], [data-toggle], [data-drop], [data-act], [data-pay], [data-unclear], [data-unbill], [data-unfriend], [data-close], [data-settings], #scrim');
  if (!target) return;
  const { tabBtn, open, go, find: toFind, toggle: toggleId, drop: dropId, act: action, pay: payId, unclear: clearId, hours } = target.dataset;
  if (tabBtn) setTab(tabBtn);
  else if (open) openCard(open);
  else if (go) goTo(go);
  else if (toFind) findPlaceOf(toFind);
  else if (target.dataset.way) chooseMyWay(target.dataset.way);
  else if (target.dataset.ways) changeWays(target.dataset.ways);
  // On the map, Undo stays there for a moment. An undo in the card itself doesn't need one.
  else if (toggleId) { if (state.tab === 'map' && target.closest('#card')) finishNext(toggleId); else toggle(toggleId); }
  else if (dropId) dropCase(dropId);
  else if (action === 'slept') slept(Number(hours));
  else if (payId) pay(payId);
  else if (clearId) unclear(clearId);
  else if (target.dataset.unfriend) unfriend(target.dataset.unfriend);
  else if (target.dataset.unbill) answerBill(target.dataset.unbill, 'no');
  else if (action) act(action, target.dataset);
  else if ('settings' in target.dataset) changeSettings({ at: target.dataset.settings || null }); // a page, or the menu
  else closeCard();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !settings.hidden) return;
  if (isOffersOpen() || isRecapOpen() || isWheelOpen() || isSearchOpen() || isSafehouseOpen()) return; // offers.js, recap-screen.js, radio-screen.js and the safehouse have their own
  if (isBustedOpen()) closeBusted(); else if (isClearedOpen()) closeCleared(); else if (isAsking()) closePrompt(); else if (isMakeOpen()) closeMake(); else if (isRiding()) endGps(); else if (isRouteOpen()) closeRoute(); else if (isMomentOpen()) closeMoment(); else if (isSharkMomentOpen()) closeSharkMoment(); else if (isSharkOpen()) closeShark(); else if (isBoardOpen()) closeBoard(); else if (isCashOpen()) closeCash(); else closeCard();
});
swipeDown(card, closeCard);
// Scrolled, the header folds into the slim bar with the stats (character-screen.js, style.css).
$('#character-view').addEventListener('scroll', ({ target }) => { app.classList.toggle('scrolled', target.scrollTop > 60); }, { passive: true });

let stopLocation = () => {};
function startLocation() {
  stopLocation();
  stopLocation = watchPosition((position) => {
    state.me = position;
    state.meIsFresh = !document.hidden;
    if (state.locationOff) { state.locationOff = false; renderPill(); }
    saveLastPosition(position);
    map?.setMe(position);
    rideFix(position);
    if (noticeOffice(position)) showMissions(); else noticeArrival();
    refreshTravel();
  }, (error) => {
    // A timeout just means the fix is slow; only a refusal (or no GPS) is "off".
    if (!error || error.code === error.PERMISSION_DENIED) { state.locationOff = true; renderPill(); noticeArrival(); }
    refreshTravel();
  }, { isRiding: isRiding() });
}

// Back after a while on a trip, and the last position isn't there: I may have landed since. So it waits for a new one, like after opening.
const JOURNEY = 30 * 60000; // ms
let hiddenAt = Date.now();
function forgetOldPosition() {
  if (!state.me || isRiding() || Date.now() - hiddenAt < JOURNEY || opensAt(state.me) === state.me) return;
  state.me = null;
  map?.forgetMe();
  openThere();
}

// Until there is a position: the trip's city, as soon as a sync or a lookup says which one and where it is
function openThere() {
  if (state.me) return;
  state.mapAt = opensAt(getLastPosition());
  map?.setStart(state.mapAt);
  renderMapTitle();
}

// The map is the heavy part; the rest of the app works without it.
let mapIsLoading = false;
async function loadMap() {
  if (map || mapIsLoading) return;
  mapIsLoading = true;
  state.mapFailed = false;
  renderPill();
  try {
    $('#map').replaceChildren(); // what a failed try left behind
    map = await createMap($('#map'), {
      start: opensAt(getLastPosition()),
      onBlip: openCard,
      onBackground: closeCard,
      onPan: rideWasPanned,
      onOpen: (spot) => { state.mapAt = spot; renderMapTitle(); },
    });
  } catch (error) {
    console.error('The map could not load', error);
    state.mapFailed = true;
  }
  mapIsLoading = false;
  renderPill();
  if (!map) return;
  showCovered();
  syncBlips();
  openThere();
  if (state.me) map.setMe(state.me);
  if (state.selectedId !== null) showRoute();
  redrawRoute();
  redrawRide();
  noticeArrival();
}

// See index.html. Not before they're here, or the screen would wait for them after all.
function showFonts() {
  const fonts = $('#fonts');
  const show = () => { fonts.media = 'all'; };
  if (fonts.sheet) show(); else fonts.addEventListener('load', show, { once: true });
}

async function start() {
  showFonts();
  // Back from Spotify's login, with ?code= in the address
  const spotify = finishLogin().catch(() => false);
  onRadio(renderRadio);
  renderRadio();
  watchForUpdates(offerUpdate);
  loadImages().then(() => { renderHud(); return cutOutImages(); }).then((changed) => { if (changed) renderHud(); });
  const firstRun = !getSettings();
  if (firstRun) {
    renderHud();
    await openSettings({ firstRun: true });
    openCurrentGame();
    resetCash();
  }
  const place = takePlace(); // after switching to a new version
  queue.restore(place?.skipped);
  if (['missions', 'character'].includes(place?.tab)) setTab(place.tab);
  showMissions();
  if (place) $(`#${state.tab}-view`).scrollTop = place.scroll;
  if (read(LOCATION_KEY) === 'yes') startLocation();
  else if (read(LOCATION_KEY) === 'no') { state.locationOff = true; renderPill(); }
  else explainLocation();
  if (!firstRun) offerTrip();
  recoverNight(); // a night that the app didn't see end
  if (!firstRun) syncNow(); // connecting has just done that
  if (!isLive() || firstRun) { state.ready = true; goOn(); } // the demo has no sync to wait for
  loadMap();
  const connected = await spotify;
  startRadio();
  comeBack(); // iOS can restart the app while I'm in Spotify
  if (connected !== null && !firstRun) {
    setTab('character');
    changeSettings({ at: 'radio', says: connected ? '' : 'Spotify didn’t connect. Check the Client ID and the Redirect URI, and try again.' });
  }
}

start();
