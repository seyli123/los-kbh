// The CHARACTER tab: the portrait, my name with the cash and the stars, and the five stats.
import { advice, collect, dayOf, stats, streakLevel } from './character.js';
import { CHARACTER, MAX_STARS, QUICK, SLEEP_OPTIONS, STAGES, STATS } from './config.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { currentTrip, loadLog } from './missions.js';
import { imageOf } from './portraits.js';
import { silhouette } from './silhouettes.js';
import { read, write } from './storage.js';
import { allDone, isDone } from './store.js';
import { getMine, getSlept, isLive } from './sync.js';

const STAGE_KEY = 'missions.stage.v1'; // the body I saw last, so a new one fades in
const FADE = 1200;
const svg = (...args) => raw(icon(...args));
const portrait = document.querySelector('#portrait');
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

let shown = null; // what's in the top layer

function layerOf(stage) {
  const layer = document.createElement('div');
  layer.className = 'portrait-layer';
  const image = imageOf(stage);
  if (image) {
    const picture = new Image();
    picture.alt = '';
    picture.src = image;
    layer.append(picture);
  } else {
    render(layer, raw(silhouette(stage)));
  }
  return layer;
}

function showStage(stage) {
  const key = `${stage} ${imageOf(stage)?.length || 0} ${imageOf(stage)?.slice(-40) || ''}`;
  if (key === shown) return;
  const isFirst = shown === null;
  shown = key;
  const before = [...portrait.children];
  const layer = layerOf(stage);
  portrait.append(layer);
  portrait.setAttribute('aria-label', `Your character: ${STAGES.find((s) => s.id === stage).label}`);
  const clear = () => before.forEach((old) => old.remove());
  if (isFirst || reducedMotion.matches) clear();
  else layer.animate({ opacity: [0, 1] }, { duration: FADE, easing: 'ease-in-out' }).finished.then(clear, clear);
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

// After switching between the demo and my own game
export function resetPortrait() {
  portrait.replaceChildren();
  shown = null;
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
  showPortrait(s.stage);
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

