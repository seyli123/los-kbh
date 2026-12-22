// The CHARACTER tab: the portrait, my name with the stars, my cash, the five stats as rings, and
// today's moves.
import { cashRow } from './cash-screen.js';
import { advice, collect, dayOf, mealSlot, movesDone, stats, streakLevel, streakText } from './character.js';
import { CHARACTER, MAX_STARS, QUICK, SKIES, SLEEP_OPTIONS, STAGES, STATS } from './config.js'; // QUICK: the game's reward, not shown
import { floatAmounts } from './effects.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { imageOf, imagesReady } from './images.js';
import { bossDay } from './boss.js';
import { currentTrip, loadBoss, loadLog, nextPlan } from './missions.js';
import { heistStrip } from './heist-screen.js';
import { sharkCards } from './shark-screen.js';
import { getHitDays } from './wallet.js';
import { silhouette } from './silhouettes.js';
import { skyline } from './skies.js';
import { lastRecap } from './recap.js';
import { lastNight, safehouseCard } from './safehouse-screen.js';
import { read, write } from './storage.js';
import { allDone, isDone } from './store.js';
import { skyNow } from './sun.js';
import { title } from './titles.js';
import { getMine, getSlept, isLive } from './sync.js';
import { hasLights } from './wanted.js';

const STAGE_KEY = 'missions.stage.v1'; // the body I saw last, so a new one fades in
const FADE = 1200;
const SKY_KEY = 'missions.sky.v1'; // the skyline I saw last, the same way
const SKY_FADE = 4000;
const svg = (...args) => raw(icon(...args));
const portrait = document.querySelector('#portrait');
const figure = document.querySelector('#figure');
const sky = document.querySelector('#sky');
const info = document.querySelector('#character');
const more = document.querySelector('#character-more');
const hudRings = document.querySelector('#hud-rings'); // the stats in the slim header // under the radio card: the heist, the safehouse in the evening, today's moves and the recap link
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const today = () => dayOf(new Date());

// The days of my character, with today's boss: { since, days, known }
export const myDays = () => collect({ log: loadLog(), done: allDone(), slept: getSlept(), today: today(), boss: bossDay(loadBoss(), allDone()), hits: getHitDays() });
export function getStats() {
  return stats({ ...myDays(), today: today(), trip: currentTrip(), now: new Date() });
}

/* ---------- The quick buttons ---------- */

// A meal is "meal-2026-12-19-lunch": the meal of the time I log it. Only while that one isn't eaten yet, also
// not by a meal mission, and not after dinner time.
export const quickMission = (kind) => {
  const { meals, slot } = getStats().today;
  const id = kind === 'gym' ? `gym-${today()}` : slot && !meals.includes(slot) && `meal-${today()}-${slot}`;
  return id && !isDone(id) ? { id, category: kind, reward: QUICK[kind] } : null;
};
// The one to undo: today's gym, or the meal of now that I added here. After dinner time, the last one.
// Also the "meal-2026-12-19-1" of the version before.
export function quickAdded(kind) {
  if (kind === 'gym') return isDone(`gym-${today()}`) ? `gym-${today()}` : undefined;
  const slot = mealSlot(new Date());
  return Object.entries(allDone()).filter(([id, d]) => id.startsWith(`meal-${today()}-`) && (!slot || mealSlot(d.at) === slot))
    .sort(([, a], [, b]) => a.at.localeCompare(b.at)).at(-1)?.[0];
}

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

/* ---------- The rings ---------- */

// The circle is 100 long, so the value is the length of the colour.
// Energy is orange when it's low, like my cash.
// Sleep opens the night tapes, once there is a recorded night.
// Without a value yet (Sleep before I said), "–" in a faint ring, in the same row.
function ringValue(name, s) {
  const value = s[name] === null ? null : Math.round(s[name]);
  return { value, color: name === 'energy' && value !== null && value <= CHARACTER.lowEnergy ? 'var(--money-low)' : STATS[name].color };
}
function ring(name, s) {
  const { label } = STATS[name];
  const { value, color } = ringValue(name, s);
  const meter = html`
      <div class="ring" data-stat="${name}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" ${raw(value === null ? '' : `aria-valuenow="${value}"`)}>
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="28.5"/>
          <circle class="ring-fill" cx="32" cy="32" r="28.5" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="${100 - (value ?? 0)}"/>
        </svg>
        <strong>${value ?? '–'}</strong>
      </div>
      <span class="ring-name" aria-hidden="true">${label}</span>`;
  const tapes = name === 'sleep' && lastNight();
  return html`
    <li style="--color:${color}" class="${value === null && 'no-value'}">
      ${tapes ? html`<button type="button" class="ring-button" data-act="tapes" aria-label="${label}${value !== null && ` ${value}`}, night tapes">${meter}</button>` : meter}
    </li>`;
}

// The same, small, in the header once I've scrolled: the ring and its number
function miniRing(name, s) {
  const { value, color } = ringValue(name, s);
  return html`<span class="mini-ring ${value === null && 'no-value'}" style="--color:${color}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/>
      <circle class="ring-fill" cx="12" cy="12" r="10.5" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="${100 - (value ?? 0)}"/></svg>
    <b>${value ?? '–'}</b>
  </span>`;
}

/* ---------- Today's moves ---------- */

const doneMark = html`<span class="move-done" role="img" aria-label="Done">${svg('check', 16, 3)}</span>`;
// What it raises: "Lunch +25" for Energy. Past the week's goal, the gym raises nothing.
const pillButton = (kind, label, gain, text = '') => html`<button type="button" class="move-pill" data-act="quick-${kind}"
  aria-label="${label}${gain > 0 && `, +${gain} ${STATS[kind === 'gym' ? 'fitness' : 'energy'].label}`}"><span>${text && `${text} `}${gain > 0 ? `+${gain}` : 'Log it'}</span></button>`;
const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
const quietButton = (action, text, label) => html`<button type="button" class="move-quiet" data-act="${action}" aria-label="${label}">${text}</button>`;

export const sleepOptions = () => html`<div class="sleep-options">
  ${SLEEP_OPTIONS.map(([hours, label]) => html`<button type="button" data-act="slept" data-hours="${hours}">${label}</button>`)}
</div>`;
let isChangingSleep = false;
export function changeSleep(on) { isChangingSleep = on; }

// One row: the stat it's for, a title, the line under it, what's on the right, and more below. With `open`
// ({ act, label }), the icon and the words are one button: the Sleep row opens Save & sleep at any hour.
const move = (name, title, line, side, below, open = null) => {
  const main = html`<span class="move-icon">${svg(STATS[name].icon, 20, 2.2)}</span>
    <div class="move-text"><h4>${title}${open && html` <span class="move-go">${svg('back', 14, 2.6)}</span>`}</h4><p>${line}</p></div>`;
  return html`
  <li class="move" style="--color:${STATS[name].color}">
    ${open ? html`<button type="button" class="move-open" data-act="${open.act}" aria-label="${open.label}">${main}</button>` : main}
    <div class="move-side">${side}</div>
    ${below}
  </li>`;
};

function moves(s, missions) {
  const slept = getSlept();
  const isTapped = slept?.day === today() && slept.hours === s.hours && slept.from !== 'rec';
  const night = lastNight();
  const hasTapes = night?.day === today();
  const lines = advice(s, { isTapped });
  const streak = !s.week.isPaused && streakText(s);
  const isAsking = !s.hours || isChangingSleep;
  const { meals, slot } = s.today;
  const canEat = quickMission('meal');
  const meal = slot && MEAL_NAMES[slot];
  const ate = quickAdded('meal');
  const plan = nextPlan(missions);
  return [
    move('fitness', 'Gym session', html`${lines.fitness}${streak && html` <span class="move-streak">${svg('flame', 13, 2.4)}${streak}</span>`}`,
      s.today.gym ? html`${quickAdded('gym') && quietButton('undo-gym', 'Undo', 'Undo gym session')}${doneMark}`
        : pillButton('gym', 'Hit the gym', s.week.count < CHARACTER.gymGoal ? CHARACTER.perGym : 0)),
    move('energy', 'Proper meal', lines.energy,
      canEat ? pillButton('meal', `Ate ${meal.toLowerCase()}`, CHARACTER.perMeal, meal)
        : html`${ate && quietButton('undo-meal', 'Undo', `Undo ${MEAL_NAMES[mealSlot(allDone()[ate].at)]?.toLowerCase() || 'meal'}`)}${meals.length ? doneMark : html`<span class="move-status">Closed</span>`}`),
    move('sleep', 'Sleep', lines.sleep,
      html`${hasTapes && quietButton('tapes', 'Tapes', 'Night tapes')}${isTapped && !isAsking && quietButton('change-sleep', 'Change', 'Change hours of sleep')}${s.hours && doneMark}`,
      isAsking && sleepOptions(), { act: 'safehouse', label: 'Sleep: save and sleep, set the alarm' }),
    move('hustle', 'Clock in', lines.hustle,
      s.today.worked ? doneMark : html`<span class="move-status">${s.today.off ? 'Off today' : '17:00'}</span>`),
    move('respect', 'Plan with a friend', plan ? `Next: ${plan.title}` : lines.respect,
      plan && html`<span class="move-status">${plan.day}</span>`),
  ];
}

// "Last recap · Week 51", to see the weekly recap again. The demo makes one of last week.
function recapLink() {
  const recap = lastRecap();
  if (!recap && isLive()) return '';
  return html`<button type="button" class="recap-link" data-act="last-recap">Last recap${recap && ` · Week ${recap.number}`}</button>`;
}

let before = {}; // where the rings were, so they can move from there
let shownInfo = '';
let shownSlot = null; // today and the meal of then, to see when one of its times passed

// `wanted` is the WANTED card, or false
export function renderCharacter({ level, missions, wanted }) {
  const s = getStats();
  if (imagesReady()) showPortrait(s.stage); // or the drawing would show first
  showSky();
  const glow = streakLevel(s.streak);
  portrait.dataset.glow = glow;
  const name = (isLive() && getMine('name')) || 'Player One';
  const nameImage = isLive() && imageOf('name'); // or the text
  const content = html`
    <div class="who">
      <div class="who-tag">
        <h2 style="--letters:${[...name].length}">${nameImage ? html`<img class="name-image" src="${nameImage}" alt="${name}">` : html`<span class="name-text">${name}</span>`}</h2>
        <div class="stars who-stars ${hasLights(level) && 'hot'}" role="img" aria-label="Wanted level ${level} of ${MAX_STARS}">
          ${Array.from({ length: MAX_STARS }, (_, i) => html`<span class="${i < level && 'on'}">${svg('star', 15, 2)}${svg('star', 15, 2)}</span>`)}
        </div>
      </div>
      ${glow > 0 && html`<span class="streak" data-glow="${glow}" aria-label="${streakText(s)} in a row">${svg('flame', 16, 2.4)}${s.streak} weeks</span>`}
    </div>
    ${wanted}
    ${cashRow()}
    <ul class="rings">${Object.keys(STATS).map((key) => ring(key, s))}</ul>`;
  const below = html`
    ${sharkCards('tab') || heistStrip()}
    ${safehouseCard()}
    <div class="moves-top"><h3>${title('todays-moves', 'Today’s moves', 'title-s inline')}</h3><span>${movesDone(s)} of 5 done</span></div>
    <ul class="moves">${moves(s, missions)}</ul>
    ${recapLink()}`;
  const mini = html`${Object.keys(STATS).map((key) => miniRing(key, s))}`;
  if (content.value + below.value + mini.value === shownInfo) return;
  shownInfo = content.value + below.value + mini.value;
  render(info, content);
  render(more, below);
  render(hudRings, mini);
  fitName();
  // At 11:00 without breakfast, Energy drops: "−25" rises from its ring.
  const mealTime = `${today()} ${s.today.slot}`;
  const isCutoff = shownSlot && shownSlot !== mealTime && shownSlot.startsWith(today());
  if (isCutoff && Math.round(s.energy) < (before.energy ?? 0)) {
    floatAmounts(info.querySelector('[data-stat="energy"]'), [Math.round(s.energy) - before.energy], (n) => n);
  }
  shownSlot = mealTime;
  for (const key of Object.keys(STATS)) {
    const value = Math.round(s[key] ?? 0);
    const from = before[key] ?? 0;
    const fill = info.querySelector(`[data-stat="${key}"] .ring-fill`);
    if (!reducedMotion.matches && from !== value) fill.animate({ strokeDashoffset: [100 - from, 100 - value] }, { duration: 900, easing: 'cubic-bezier(.2, .9, .25, 1)' });
    before[key] = value;
  }
}

// The name as text is exactly as wide as the stars, like the image. CSS guesses the size from the number of
// letters; this measures it, once it has a width (the tab can be hidden) and again when Anton has loaded.
// Twice, because text doesn't grow exactly with its size, and then a scale for the rest: some browsers draw text
// only at whole sizes, so it would be up to a few pixels off.
const nameSize = new ResizeObserver(() => fitName(false));
function fitName(observe = true) {
  const text = info.querySelector('.name-text');
  if (observe) {
    nameSize.disconnect();
    if (text) nameSize.observe(text.parentElement);
  }
  const width = text?.parentElement.clientWidth;
  if (!width) return;
  text.style.fontSize = '';
  text.style.scale = '';
  for (let i = 0; i < 2; i++) {
    const now = text.getBoundingClientRect().width;
    if (now) text.style.fontSize = `${parseFloat(getComputedStyle(text).fontSize) * width / now}px`;
  }
  const now = text.getBoundingClientRect().width;
  if (now && Math.abs(now - width) > 0.5) text.style.scale = `${width / now} 1`;
}
document.fonts?.load('16px Anton').then(() => fitName(false), () => {});

export const stageLabel = () => STAGES.find((stage) => stage.id === getStats().stage).label;

