// The CHARACTER tab: the portrait, my name with the cash and the stars, and the five stats.
import { advice, collect, dayOf, stats, streakLevel } from './character.js';
import { CHARACTER, MAX_STARS, QUICK, SKIES, SLEEP_OPTIONS, STAGES, STATS } from './config.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { imageOf, imagesReady } from './images.js';
import { currentTrip, loadLog } from './missions.js';
import { silhouette } from './silhouettes.js';
import { skyline } from './skies.js';
import { read, write } from './storage.js';
import { allDone, isDone } from './store.js';
import { skyNow } from './sun.js';
import { getMine, getSlept, isLive } from './sync.js';

const STAGE_KEY = 'missions.stage.v1'; // the body I saw last, so a new one fades in
const FADE = 1200;
const SKY_KEY = 'missions.sky.v1'; // the skyline I saw last, the same way
const SKY_FADE = 4000;
const svg = (...args) => raw(icon(...args));
const portrait = document.querySelector('#portrait');
const figure = document.querySelector('#figure');
const sky = document.querySelector('#sky');
const info = document.querySelector('#character');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const today = () => dayOf(new Date());

export function getStats() {
  return stats({ ...collect({ log: loadLog(), done: allDone(), slept: getSlept(), today: today() }), today: today(), trip: currentTrip() });
}

/* ---------- The quick buttons ---------- */

const mealIds = () => Array.from({ length: CHARACTER.mealsADay }, (_, i) => `meal-${today()}-${i + 1}`);
export const quickMission = (kind) => {
  const id = kind === 'gym' ? `gym-${today()}` : mealIds().find((meal) => !isDone(meal));
  return id ? { id, category: kind, reward: QUICK[kind] } : null;
};
// The last one I added today, to undo it
export const quickAdded = (kind) => (kind === 'gym' ? [`gym-${today()}`] : mealIds()).findLast(isDone);

/* ---------- The portrait ---------- */

// Puts the image, or the drawing until there is one, on top, and takes the one before away.
function fadeTo(box, image, drawing, duration) {
  const before = [...box.children];
  const layer = document.createElement('div');
  layer.className = 'layer';
  let ready = Promise.resolve();
  if (image) {
    const picture = new Image();
    picture.alt = '';
    picture.src = image;
    ready = picture.decode().catch(() => {});
    layer.append(picture);
  } else {
    render(layer, raw(drawing));
  }
  box.append(layer);
  const clear = () => before.forEach((old) => old.remove());
  if (!before.length || reducedMotion.matches) { clear(); return; }
  layer.style.opacity = 0; // not before a big image can be drawn
  ready.then(() => {
    layer.style.opacity = '';
    const options = { duration, easing: 'ease-in-out' };
    // A character is see-through, so the old one has to fade too. Behind a sky that would be black.
    if (box === figure) before.forEach((old) => old.animate({ opacity: [1, 0] }, { ...options, fill: 'forwards' }));
    layer.animate({ opacity: [0, 1] }, options).finished.then(clear, clear);
  });
}

let shown = null; // the character on top
function showStage(stage) {
  const key = `${stage} ${imageOf(stage)}`;
  if (key === shown) return;
  shown = key;
  portrait.setAttribute('aria-label', `Your character: ${STAGES.find((s) => s.id === stage).label}`);
  fadeTo(figure, imageOf(stage), silhouette(stage), FADE);
}

function showPortrait(stage) {
  // The demo is somebody else.
  if (!isLive()) { showStage(stage); return; }
  const last = read(STAGE_KEY);
  if (shown === null && last && last !== stage && STAGES.some((s) => s.id === last)) {
    showStage(last);
    setTimeout(() => showStage(stage), 500);
  } else {
    showStage(stage);
  }
  write(STAGE_KEY, stage);
}

let shownSky = null;
function putSky(id) {
  const key = `${id} ${imageOf(id)}`;
  if (key === shownSky) return;
  shownSky = key;
  fadeTo(sky, imageOf(id), skyline(id), SKY_FADE);
}
// The part of the day in Copenhagen. Starts with the one I saw last, and goes from there.
export function showSky() {
  if (!imagesReady()) return;
  const now = skyNow();
  const last = read(SKY_KEY);
  if (shownSky === null && last !== now && SKIES.some((s) => s.id === last) && !reducedMotion.matches) {
    putSky(last);
    setTimeout(() => putSky(skyNow()), 500);
  } else {
    putSky(now);
  }
  write(SKY_KEY, now);
}

// After switching between the demo and my own game
export function resetPortrait() {
  figure.replaceChildren();
  sky.replaceChildren();
  shown = null;
  shownSky = null;
}

/* ---------- The stats ---------- */

const weeks = (n) => `${n} perfect ${n === 1 ? 'week' : 'weeks'}`;

function gymExtra(s) {
  const added = quickAdded('gym');
  return html`
    <div class="stat-week">
      <span>Gym this week: <b>${s.week.count}/${s.week.goal}</b></span>
      <span class="pips" aria-hidden="true">${Array.from({ length: s.week.goal }, (_, i) => html`<i class="${i < s.week.count && 'on'}"></i>`)}</span>
      ${s.streak > 0 && html`<span class="stat-streak">${svg('flame', 14, 2.4)}${weeks(s.streak)}${s.streak > 1 && ' in a row'}</span>`}
    </div>
    ${s.today.gym
      ? html`<div class="stat-actions"><span class="stat-done">${svg('check', 16, 3)}Today counts</span>${added && undoButton('gym')}</div>`
      : html`<div class="stat-actions"><button type="button" data-act="quick-gym">${svg('plus', 16, 2.6)}Hit the gym</button></div>`}`;
}
const undoButton = (kind) => html`<button type="button" class="quiet" data-act="undo-${kind}">Undo</button>`;

const mealExtra = (s) => html`<div class="stat-actions">
  ${s.today.meals < CHARACTER.mealsADay && quickMission('meal') && html`<button type="button" data-act="quick-meal">${svg('plus', 16, 2.6)}Ate a proper meal</button>`}
  ${quickAdded('meal') && undoButton('meal')}
</div>`;

export const sleepOptions = () => html`<div class="sleep-options">
  ${SLEEP_OPTIONS.map(([hours, label]) => html`<button type="button" data-act="slept" data-hours="${hours}">${label}</button>`)}
</div>`;
let isChangingSleep = false;
export function changeSleep(on) { isChangingSleep = on; }
function sleepExtra(s) {
  const slept = getSlept();
  const isMine = slept?.day === today() && slept.hours === s.hours;
  if (!s.hours || isChangingSleep) return sleepOptions();
  return isMine && html`<div class="stat-actions"><button type="button" class="quiet" data-act="change-sleep">Change</button></div>`;
}

function stat(name, s, line) {
  const { label, icon: sign, color } = STATS[name];
  const value = s[name] === null ? null : Math.round(s[name]);
  const extra = { fitness: gymExtra, energy: mealExtra, sleep: sleepExtra }[name]?.(s);
  return html`
    <li class="stat ${value === null && 'unknown'}" data-stat="${name}" style="--color:${color}">
      <div class="stat-top">${svg(sign, 18, 2.4)}<h3>${label}</h3><strong>${value ?? '–'}</strong></div>
      <div class="bar" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" ${raw(value === null ? '' : `aria-valuenow="${value}"`)}><i style="width:${value ?? 0}%"></i></div>
      <p>${line}</p>
      ${extra}
    </li>`;
}

let before = {}; // where the bars were, so they can move from there
let shownInfo = '';

export function renderCharacter({ cash, level }) {
  const s = getStats();
  if (imagesReady()) showPortrait(s.stage); // or the drawing would show first
  showSky();
  const glow = streakLevel(s.streak);
  portrait.dataset.glow = glow;
  const name = (isLive() && getMine('name')) || 'Player One';
  const lines = advice(s);
  const content = html`
    <div class="who">
      <h2>${name}</h2>
      ${glow > 0 && html`<span class="streak" data-glow="${glow}" aria-label="${weeks(s.streak)} in a row">${svg('flame', 16, 2.4)}${s.streak} weeks</span>`}
    </div>
    <div class="who-game">
      <span class="cash">${cash}</span>
      <span class="stars" role="img" aria-label="Wanted level ${level} of ${MAX_STARS}">
        ${Array.from({ length: MAX_STARS }, (_, i) => html`<span class="${i < level && 'on'}">${svg('star', 18, 2)}${svg('star', 18, 2)}</span>`)}
      </span>
    </div>
    <ul class="stats">${Object.keys(STATS).map((key) => stat(key, s, lines[key]))}</ul>`;
  if (content.value === shownInfo) return;
  shownInfo = content.value;
  render(info, content);
  for (const key of Object.keys(STATS)) {
    const value = Math.round(s[key] ?? 0);
    const bar = info.querySelector(`[data-stat="${key}"] .bar i`);
    if (!reducedMotion.matches && (before[key] ?? 0) !== value) bar.animate({ width: [`${before[key] ?? 0}%`, `${value}%`] }, { duration: 900, easing: 'cubic-bezier(.2, .9, .25, 1)' });
    before[key] = value;
  }
}

export const stageLabel = () => STAGES.find((stage) => stage.id === getStats().stage).label;

