// The safehouse on the screen: the card on the Character tab in the evening, Save & sleep (the save game menu), night
// mode, and MISSION PASSED in the morning. The rules are in safehouse.js, the recording in night.js, and app.js
// decides what the hours do in the game (`hooks`).
import { SAFEHOUSE, SENSITIVITY, SLEEP_SOUNDS, STATS, WAKE_TONES } from './config.js';
import { canPlay, hush, playJingle, wakeSound } from './effects.js';
import { every } from './every.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { allNights, deleteNight, persistOnce, saveNight } from './night-db.js';
import { canRecord, endNight, isRecording, nightNow, onNight, restartMic, startNight, tapForSound, toggleSound } from './night.js';
import {
  asleepText, canGoOn, clockOf, cutOff, getChoices, hoursText, isEvening, isOld, morningOf, pausedText, plannedMinutes, setChoices, sleepOf, step,
} from './safehouse.js';
import { read, remove, write } from './storage.js';
import { sunset } from './sunset.js';
import { closeTapes, isTapesOpen, openTapes } from './tapes-screen.js';
import { title } from './titles.js';
import { armAlarm, playSound, stopSound, startTone, stopTone } from './tones.js';

const $ = (selector) => document.querySelector(selector);
const saveBox = $('#safehouse');
const nightBox = $('#night');
const morningBox = $('#morning');
const svg = (...args) => raw(icon(...args));
// A filled play triangle, like the radio's
export const playMark = (size) => raw(`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z"/></svg>`);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const LAST_KEY = 'missions.lastNight.v1'; // { id, day, hours, sounds }: the last night that ended, for the Sleep row

// From app.js: started(), and ended(night) once a night is over
let hooks = {};
export const useSafehouse = (given) => { hooks = given; };
export const isSafehouseOpen = () => [saveBox, nightBox, morningBox].some((box) => !box.hidden) || isTapesOpen();
export const lastNight = () => read(LAST_KEY);
export const forgetLastNight = () => remove(LAST_KEY);

/* ---------- The card on the Character tab ---------- */

export function safehouseCard(now = new Date()) {
  if (!isEvening(now) || isRecording()) return '';
  const { bedtime, wakeFrom, wakeTo } = getChoices();
  return html`<section class="sh-card" aria-labelledby="sh-card-title">
    <div class="sh-card-top">
      <span class="sh-blip">${svg('house', 22, 2.2)}</span>
      <div class="sh-card-name"><p class="sh-kicker">Tonight’s mission</p><h3 id="sh-card-title" class="sh-name">Safehouse</h3></div>
      <span class="sh-bedtime" aria-label="Bedtime ${bedtime}">${bedtime}</span>
    </div>
    <p class="sh-line">Get back to the <b>safehouse</b> and sleep. Alarm ${wakeFrom} – ${wakeTo}.</p>
    <button type="button" class="sh-go" data-act="safehouse"><span>Save &amp; sleep</span></button>
  </section>`;
}

/* ---------- Save & sleep ---------- */

let draft = null;    // what the menu shows, saved as I change it
let selected = 'bedtime';
let previewTimer = 0;

// The 24-hour dial: midnight at the top, the moon at bedtime, the sun at the start of the wake window
const minutesOf = (clock) => { const [h, m] = clock.split(':').map(Number); return h * 60 + m; };
function dial(c) {
  const at = (clock, r) => {
    const a = (minutesOf(clock) / 1440) * 2 * Math.PI;
    return [120 + r * Math.sin(a), 120 - r * Math.cos(a)].map((n) => n.toFixed(1));
  };
  const planned = plannedMinutes(c);
  const [x1, y1] = at(c.bedtime, 96);
  const [x2, y2] = at(c.wakeFrom, 96);
  const ticks = Array.from({ length: 24 }, (_, h) => {
    const big = h % 6 === 0;
    const clock = `${String(h).padStart(2, '0')}:00`;
    const [a, b] = at(clock, big ? 68 : 72);
    const [x, y] = at(clock, 78);
    return `<path d="M${a} ${b}L${x} ${y}" stroke-width="${big ? 3 : 1.6}"/>`;
  }).join('');
  const labels = [['0', '00:00'], ['6', '06:00'], ['12', '12:00'], ['18', '18:00']]
    .map(([text, clock]) => { const [x, y] = at(clock, 58); return `<text x="${x}" y="${y}">${text}</text>`; }).join('');
  const [mx, my] = at(c.bedtime, 96);
  const [sx, sy] = at(c.wakeFrom, 96);
  const mark = (x, y, name, color) => `<g transform="translate(${x} ${y})"><circle r="13" fill="#1a1328"/><svg x="-8" y="-8" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${icon(name).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></g>`;
  return raw(`<svg class="sh-dial-svg" viewBox="0 0 240 240" aria-hidden="true">
    <defs><linearGradient id="sh-arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f7dff"/><stop offset="1" stop-color="#a9c8ff"/></linearGradient></defs>
    <circle cx="120" cy="120" r="117" fill="#1d1628" stroke="#3a2f52" stroke-width="2"/>
    <circle cx="120" cy="120" r="96" fill="none" stroke="#2b2342" stroke-width="17"/>
    ${planned ? `<path d="M${x1} ${y1}A96 96 0 ${planned > 720 ? 1 : 0} 1 ${x2} ${y2}" fill="none" stroke="url(#sh-arc)" stroke-width="17" stroke-linecap="round"/>` : ''}
    <circle cx="120" cy="120" r="84" fill="#120d1c"/>
    <g stroke="#f5f0ff" stroke-linecap="round" opacity=".85">${ticks}</g>
    <g class="sh-dial-hours" fill="#f5f0ff">${labels}</g>
    ${mark(mx, my, 'moon', '#ffd23d')}${mark(sx, sy, 'sun', '#ffd23d')}
  </svg>
  <div class="sh-dial-mid"><strong>${hoursText(planned)}</strong><span>planned sleep</span></div>`);
}

const picker = (name, label, list, value) => html`<div class="pause-row ${selected === name && 'on'}" data-row="${name}">
  <span id="pick-${name}">${label}</span>
  <span class="pick" role="group" aria-labelledby="pick-${name}">
    <button type="button" data-pick="${name}" data-by="-1" aria-label="Previous">‹</button>
    <b aria-live="polite">${list[value]}</b>
    <button type="button" data-pick="${name}" data-by="1" aria-label="Next">›</button>
  </span>
</div>`;
// A clock that can be changed: the iPhone's own wheel opens from the field over it
const time = (name, label, value) => html`<label class="time"><span data-shows="${name}">${value}</span><input type="time" data-time="${name}" value="${value}" aria-label="${label}"></label>`;
const menu = (c) => html`
  <div class="pause-row ${selected === 'bedtime' && 'on'}" data-row="bedtime"><span>Bedtime</span>${time('bedtime', 'Bedtime', c.bedtime)}</div>
  <div class="pause-row ${selected === 'wake' && 'on'}" data-row="wake"><span>Wake window</span>
    <span class="pair">${time('wakeFrom', 'Wake window from', c.wakeFrom)}<i>–</i>${time('wakeTo', 'Wake window until', c.wakeTo)}</span></div>
  ${picker('sensitivity', 'Record noise', SENSITIVITY, c.sensitivity)}
  ${picker('sound', 'Sleep sound', SLEEP_SOUNDS, c.sound)}
  ${picker('tone', 'Wake-up tone', WAKE_TONES, c.tone)}`;

const PRINT = 'Plug the phone in. The screen stays on but goes black.';
export function openSaveGame() {
  draft = getChoices();
  selected = 'bedtime';
  render(saveBox, html`
    <div class="sh-scene">${sunset('safehouse', { className: 'sh-sky', height: 346, sun: 98, ground: '#0d0a14', palette: 'vice', rise: 40, palms: true })}</div>
    <div class="sh-top">
      <button type="button" class="sh-back" data-sh="close" aria-label="Back">${svg('back', 26, 2.8)}</button>
      <h2 id="safehouse-title" class="sh-title">Safehouse</h2>
    </div>
    <div class="sh-in">
      <div class="sh-dial" data-dial>${dial(draft)}</div>
      <p class="sh-objective">Go to the <b class="pink">safehouse</b> and get some <b class="teal">rest</b>.</p>
      <div class="pause-menu">
        <h3 class="pause-head">Save game</h3>
        <div data-menu>${menu(draft)}</div>
      </div>
    </div>
    <div class="sh-foot">
      <button type="button" class="sh-go big" data-sh="sleep"><span>Save &amp; sleep</span></button>
      <p class="sh-print" data-print role="status">${PRINT}</p>
      <p class="sh-print small">The alarm only rings while the app is open. Recordings stay on this phone.</p>
    </div>
    <div class="letterbox top" aria-hidden="true"></div>
    <div class="letterbox bottom" aria-hidden="true"></div>`);
  saveBox.hidden = false;
  saveBox.focus({ preventScroll: true });
  saveBox.parentElement.scrollTop = 0; // #app never scrolls, but a tap on a button at the bottom can make it
  if (!reducedMotion.matches) { saveBox.classList.remove('play'); void saveBox.offsetWidth; saveBox.classList.add('play'); }
}

function closeSaveGame() {
  stopPreview();
  saveBox.hidden = true;
  saveBox.parentElement.scrollTop = 0;
  saveBox.classList.remove('play');
  saveBox.replaceChildren();
}

function choose(change) {
  Object.assign(draft, change);
  setChoices(change);
  render(saveBox.querySelector('[data-dial]'), dial(draft));
}
function select(row) {
  selected = row;
  for (const element of saveBox.querySelectorAll('[data-row]')) element.classList.toggle('on', element.dataset.row === row);
}

// A few seconds of the sound or the tone I just picked
function preview(name, value) {
  stopPreview();
  if (name === 'tone') startTone(value, { preview: true });
  else if (name === 'sound' && value !== 'off') {
    playSound(value, { minutes: 0 });
    previewTimer = setTimeout(() => stopSound({ fade: true }), 3500);
  }
}
function stopPreview() {
  clearTimeout(previewTimer);
  stopTone();
  if (!isRecording()) stopSound();
}

async function saveAndSleep(button) {
  stopPreview();
  const say = (text) => { saveBox.querySelector('[data-print]').textContent = text; };
  if (!canRecord()) { say('This browser can’t record. Tap your hours in Today’s moves instead.'); return; }
  button.disabled = true;
  wakeSound(); // so the morning's jingle can play: iOS wants a tap first
  armAlarm(getChoices().tone); // still in the tap: the alarm's <audio> element, muted all night
  try {
    await startNight(getChoices());
  } catch (error) {
    console.warn('No microphone', error?.name);
    say('No microphone. Allow it when the iPhone asks, then try again.');
    button.disabled = false;
    return;
  }
  persistOnce();
  closeSaveGame();
  openNightMode();
  hooks.started?.();
}

saveBox.addEventListener('click', (event) => {
  const target = event.target.closest('[data-sh], [data-pick], [data-row]');
  if (!target) return;
  if (target.dataset.sh === 'close') { closeSaveGame(); return; }
  if (target.dataset.sh === 'sleep') { saveAndSleep(target); return; }
  const name = target.dataset.pick;
  if (name) {
    const lists = { sensitivity: SENSITIVITY, sound: SLEEP_SOUNDS, tone: WAKE_TONES };
    const value = step(lists[name], draft[name], Number(target.dataset.by));
    choose({ [name]: value });
    target.closest('.pick').querySelector('b').textContent = lists[name][value];
    select(name);
    if (name !== 'sensitivity') preview(name, value);
    return;
  }
  select(target.dataset.row);
});
saveBox.addEventListener('focusin', ({ target }) => { const row = target.closest('[data-row]'); if (row) select(row.dataset.row); });
saveBox.addEventListener('change', ({ target }) => {
  const name = target.dataset.time;
  if (!name || !/^\d\d:\d\d/.test(target.value)) return;
  const value = target.value.slice(0, 5);
  choose({ [name]: value });
  saveBox.querySelector(`[data-shows="${name}"]`).textContent = value;
});
saveBox.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); closeSaveGame(); } });

/* ---------- Night mode ---------- */

let endArmed = 0;
let lastPaint = 0;
const pad = (n) => String(n).padStart(2, '0');
const windowText = (window) => (window ? `Alarm ${clockOf(window.from)} – ${clockOf(window.to)}` : 'No alarm');
// The level bar: −80 dBFS on the left, 0 on the right
const across = (db) => `${Math.min(100, Math.max(0, ((db + 80) / 80) * 100)).toFixed(1)}%`;

function openNightMode() {
  const night = nightNow();
  render(nightBox, html`
    <div class="nm-in" data-nm="in">
      <div class="nm-top"><span class="nm-rec"><i></i>REC · SAFEHOUSE</span><span data-nm="code"></span></div>
      <div class="nm-clock"><strong data-nm="clock"></strong><p>${windowText(night?.window)}</p></div>
      <div class="nm-mid">
        <p data-nm="count">0 sounds caught</p>
        <div class="nm-meter" role="img" aria-label="Room level and the trigger line"><span data-nm="level"></span><i data-nm="line"></i></div>
      </div>
      <button type="button" class="nm-warn" data-nm-do="mic" hidden>The microphone stopped. Tap here to turn it back on.</button>
      <button type="button" class="nm-tap" data-nm-do="tap" hidden>Tap anywhere for sound</button>
      <p class="nm-listen"><span data-nm="state">Listening</span><span class="spinner" aria-hidden="true"></span></p>
      ${getChoices().debug && html`<p class="nm-debug" data-nm="debug" aria-hidden="true"></p>`}
      <div class="nm-buttons">
        <button type="button" data-nm-do="sound">Sound on</button>
        <button type="button" data-nm-do="end">End night</button>
      </div>
      <button type="button" class="sh-go big nm-awake" data-nm-do="awake"><span>I’m awake</span></button>
    </div>`);
  nightBox.classList.remove('ringing', 'paused');
  nightBox.hidden = false;
  nightBox.focus({ preventScroll: true });
  nightBox.parentElement.scrollTop = 0; // #app never scrolls, but a tap on a button at the bottom can make it
  endArmed = 0;
  startClock();
}

// The time, every second, and the screen moves a few pixels every minute so nothing burns in
function paintClock() {
  if (nightBox.hidden) return;
  const now = new Date();
  const code = nightBox.querySelector('[data-nm="code"]');
  const clock = nightBox.querySelector('[data-nm="clock"]');
  if (!code) return;
  code.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  clock.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const minute = now.getHours() * 60 + now.getMinutes();
  nightBox.querySelector('[data-nm="in"]').style.translate = `${((minute * 7) % 9) - 4}px ${((minute * 5) % 11) - 5}px`;
}

let stopClock = () => {};
function startClock() {
  stopClock();
  paintClock();
  stopClock = every(1000, paintClock);
}

const STATES = { warm: 'Learning the room', idle: 'Listening', event: 'Catching a sound' };
onNight((status) => {
  if (nightBox.hidden) return;
  const now = performance.now();
  if (now - lastPaint < 200 && !status.ringing) return;
  lastPaint = now;
  const part = (name) => nightBox.querySelector(`[data-nm="${name}"]`);
  if (!part('count')) return;
  part('count').textContent = `${status.sounds} ${status.sounds === 1 ? 'sound' : 'sounds'} caught`;
  part('level').style.width = across(status.level);
  part('line').style.left = across(status.threshold);
  part('state').textContent = status.ringing ? 'Alarm' : STATES[status.state] || 'Listening';
  nightBox.querySelector('[data-nm-do="mic"]').hidden = status.trouble !== 'mic';
  nightBox.querySelector('[data-nm-do="sound"]').textContent = status.sound ? 'Sound off' : 'Sound on';
  nightBox.querySelector('[data-nm-do="tap"]').hidden = !status.silent;
  const a = status.audio;
  if (part('debug') && a) part('debug').textContent = `session ${a.session} · context ${a.context} · audio ${a.audio} · tone ${a.tone}`;
  nightBox.classList.toggle('ringing', status.ringing);
});

async function finish() {
  if (nightBox.classList.contains('ending')) return;
  nightBox.classList.add('ending');
  wakeSound();
  const night = await endNight();
  nightBox.classList.remove('ending');
  closeNight();
  if (night) ended(night);
}
function closeNight() {
  stopClock();
  nightBox.hidden = true;
  nightBox.parentElement.scrollTop = 0;
  nightBox.classList.remove('ringing', 'paused');
  nightBox.replaceChildren();
}

nightBox.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-nm-do]');
  const action = target?.dataset.nmDo;
  // Anywhere on the screen while nothing can be heard, I'M AWAKE too
  const tap = nightBox.querySelector('[data-nm-do="tap"]');
  if (tap && !tap.hidden) { tapForSound(); tap.hidden = true; }
  if (action === 'sound') toggleSound();
  else if (action === 'awake') finish();
  else if (action === 'mic') { if (!await restartMic()) target.textContent = 'Still no microphone. Tap to try again.'; }
  else if (action === 'end') {
    // Twice, so a hand in the dark can't end the night
    if (performance.now() - endArmed < 3000) { finish(); return; }
    endArmed = performance.now();
    target.textContent = 'Tap again to end';
    setTimeout(() => { if (target.isConnected) target.textContent = 'End night'; }, 3000);
  }
  else if (action === 'resume') resume(target);
  else if (action === 'stop') {
    const night = cutOff(pausedNight);
    await saveNight(night);
    closeNight();
    ended(night);
  }
});

/* ---------- A night the app didn't see end ---------- */

let pausedNight = null;
// When the app opens. Old nights go, and one that is still open goes on or ends.
export async function recoverNight() {
  if (isRecording()) return;
  let nights;
  try { nights = await allNights(); } catch { return; }
  const now = Date.now();
  const { keepDays } = getChoices();
  for (const old of nights.filter((night) => isOld(night, keepDays, now))) deleteNight(old.id).catch(() => {});
  const open = nights.find((night) => night.status === 'open');
  if (!open) return;
  if (canGoOn(open, now) && !open.rungAt) { openPaused(open); return; }
  const night = cutOff(open);
  await saveNight(night);
  ended(night);
}

function openPaused(night) {
  pausedNight = night;
  render(nightBox, html`
    <div class="nm-in" data-nm="in">
      <div class="nm-top"><span class="nm-rec paused"><i></i>PAUSED · SAFEHOUSE</span><span data-nm="code"></span></div>
      <div class="nm-clock"><strong data-nm="clock"></strong><p>${windowText(night.window)}</p></div>
      <p class="nm-paused">The app closed at ${clockOf(night.lastSeen || night.start)}. Pick the night up again?</p>
      <div class="nm-buttons">
        <button type="button" data-nm-do="stop">End the night</button>
        <button type="button" class="on" data-nm-do="resume">Pick it up</button>
      </div>
    </div>`);
  nightBox.classList.add('paused');
  nightBox.hidden = false;
  startClock();
}

async function resume(button) {
  button.disabled = true;
  wakeSound();
  armAlarm(getChoices().tone);
  try {
    await startNight(getChoices(), pausedNight);
  } catch {
    button.disabled = false;
    button.textContent = 'No microphone. Try again';
    return;
  }
  pausedNight = null;
  openNightMode();
  hooks.started?.();
}

/* ---------- The morning ---------- */

let shownNight = null;
function ended(night) {
  const sleep = sleepOf(night);
  if (sleep) write(LAST_KEY, { id: night.id, ...sleep, sounds: night.sounds });
  hooks.ended?.(night, sleep);
  openMorning(night);
}

// One line of the list, with dots up to the value
const line = (label, value, className = '', style = '') => html`<div class="mo-row"><dt>${label}</dt><i aria-hidden="true"></i><dd class="${className}" style="${style}">${value}</dd></div>`;

const replayButton = () => html`<button type="button" class="mo-replay" data-mo="replay"><span>${playMark(16)} Replay the night</span></button>`;

// Under an hour, mostly a mistake: only how long it was and its tapes, nothing won or lost
const cancelledPart = (night, m) => html`
      <div class="mo-band"><h2 id="morning-title" class="mo-cancelled">Night cancelled</h2></div>
      <dl class="mo-list">${line('Time', asleepText(m.hours))}</dl>
      <p class="mo-note">${night.cut && `The app closed at ${clockOf(night.end)}. `}Under ${SAFEHOUSE.minHours} hour, so it doesn’t count as a night.</p>
      ${night.sounds > 0 && replayButton()}`;

const passedPart = (night, m, paused) => html`
      <div class="mo-band">
        <h2 id="morning-title">${title('mission-passed', 'Mission passed', 'mo-title-image')}</h2>
        <p class="mo-gain" style="--color:${STATS.sleep.color}">Sleep +${m.score}</p>
      </div>
      <dl class="mo-list">
        ${line('Time asleep', asleepText(m.hours), m.hours >= SAFEHOUSE.goalHours ? 'ok' : '')}
        ${line('Woke up', html`${m.woke}${m.inWindow && html` <span aria-label="inside the window">✓</span>`}`, m.inWindow ? 'ok' : '')}
        ${line('Sounds caught', m.sounds)}
        <button type="button" class="mo-row mo-more" data-mo="objectives" aria-expanded="false"><dt>Objectives</dt><i aria-hidden="true"></i><dd>${m.passed} / ${m.objectives.length}</dd></button>
        <ul class="mo-objectives" hidden>${m.objectives.map((o) => html`<li class="${o.passed && 'ok'}"><span>${o.passed ? '✓' : '–'}</span>${o.label}</li>`)}</ul>
        ${line('Medal', m.medal.label, 'medal', `--medal:${m.medal.color}`)}
      </dl>
      ${paused && html`<p class="mo-note">${paused}</p>`}
      ${night.sounds > 0 ? replayButton() : html`<p class="mo-note">No tapes: nothing was loud enough to keep.</p>`}`;

function openMorning(night) {
  shownNight = night;
  const m = morningOf(night);
  render(morningBox, html`
    <div class="mo-scene">${sunset('morning', { className: 'mo-sky', height: 736, sun: 70, ground: '#0d0a14', palette: 'sunrise', rise: 300, palms: true })}</div>
    <div class="mo-in">
      ${m.counts ? passedPart(night, m, pausedText(night)) : cancelledPart(night, m)}
      <button type="button" class="sh-go big" data-mo="continue"><span>Continue</span></button>
    </div>`);
  morningBox.hidden = false;
  morningBox.scrollTop = 0;
  morningBox.focus({ preventScroll: true });
  morningBox.parentElement.scrollTop = 0; // #app never scrolls, but a tap on a button at the bottom can make it
  if (reducedMotion.matches) return;
  morningBox.classList.remove('play');
  void morningBox.offsetWidth;
  morningBox.classList.add('play');
  if (m.counts && canPlay()) playJingle();
}

export function closeMorning() {
  if (morningBox.hidden) return;
  closeTapes();
  hush();
  morningBox.hidden = true;
  morningBox.parentElement.scrollTop = 0;
  morningBox.classList.remove('play');
  morningBox.replaceChildren();
  shownNight = null;
}

morningBox.addEventListener('click', ({ target }) => {
  const button = target.closest('[data-mo]');
  if (!button) return;
  if (button.dataset.mo === 'continue') closeMorning();
  else if (button.dataset.mo === 'replay') openTapes(shownNight.id);
  else if (button.dataset.mo === 'objectives') {
    const list = morningBox.querySelector('.mo-objectives');
    list.hidden = !list.hidden;
    button.setAttribute('aria-expanded', String(!list.hidden));
  }
});
morningBox.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !isTapesOpen()) { event.stopPropagation(); closeMorning(); } });
