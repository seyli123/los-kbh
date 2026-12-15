// The CHARACTER tab: the portrait, my name with the stars, my cash, the five stats as rings, and
// today's moves.
import { cashRow } from './cash-screen.js';
import { advice, collect, dayOf, movesDone, stats, streakLevel, streakText } from './character.js';
import { CHARACTER, MAX_STARS, QUICK, SKIES, SLEEP_OPTIONS, STAGES, STATS } from './config.js'; // QUICK: the game's reward, not shown
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { imageOf, imagesReady } from './images.js';
import { currentTrip, loadLog, nextPlan } from './missions.js';
import { silhouette } from './silhouettes.js';
import { skyline } from './skies.js';
import { read, write } from './storage.js';
import { allDone, isDone } from './store.js';
import { skyNow } from './sun.js';
import { title } from './titles.js';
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

/* ---------- The rings ---------- */

// The circle is 100 long, so the value is the length of the colour.
function ring(name, s) {
  const { label, color } = STATS[name];
  const value = s[name] === null ? null : Math.round(s[name]);
  return html`
    <li style="--color:${color}">
      <div class="ring" data-stat="${name}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" ${raw(value === null ? '' : `aria-valuenow="${value}"`)}>
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="28.5"/>
          <circle class="ring-fill" cx="32" cy="32" r="28.5" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="${100 - (value ?? 0)}"/>
        </svg>
        <strong>${value ?? '–'}</strong>
      </div>
      <span class="ring-name" aria-hidden="true">${label}</span>
    </li>`;
}

/* ---------- Today's moves ---------- */

const doneMark = html`<span class="move-done" role="img" aria-label="Done">${svg('check', 16, 3)}</span>`;
// What it raises: "+5" next to Energy. Past the week's goal, the gym raises nothing.
const pillButton = (kind, label, gain) => html`<button type="button" class="move-pill" data-act="quick-${kind}"
  aria-label="${label}${gain > 0 && `, +${gain} ${STATS[kind === 'gym' ? 'fitness' : 'energy'].label}`}"><span>${gain > 0 ? `+${gain}` : 'Log it'}</span></button>`;
const quietButton = (action, text, label) => html`<button type="button" class="move-quiet" data-act="${action}" aria-label="${label}">${text}</button>`;

export const sleepOptions = () => html`<div class="sleep-options">
  ${SLEEP_OPTIONS.map(([hours, label]) => html`<button type="button" data-act="slept" data-hours="${hours}">${label}</button>`)}
</div>`;
let isChangingSleep = false;
export function changeSleep(on) { isChangingSleep = on; }

// One row: the stat it's for, a title, the line under it, what's on the right, and more below.
const move = (name, title, line, side, below) => html`
  <li class="move" style="--color:${STATS[name].color}">
    <span class="move-icon">${svg(STATS[name].icon, 20, 2.2)}</span>
    <div class="move-text"><h4>${title}</h4><p>${line}</p></div>
    <div class="move-side">${side}</div>
    ${below}
  </li>`;

function moves(s, missions) {
  const slept = getSlept();
  const isTapped = slept?.day === today() && slept.hours === s.hours;
  const lines = advice(s, { isTapped });
  const streak = !s.week.isPaused && streakText(s);
  const isAsking = !s.hours || isChangingSleep;
  const canEat = s.today.meals < CHARACTER.mealsADay && quickMission('meal');
  const plan = nextPlan(missions);
  return [
    move('fitness', 'Gym session', html`${lines.fitness}${streak && html` <span class="move-streak">${svg('flame', 13, 2.4)}${streak}</span>`}`,
      s.today.gym ? html`${quickAdded('gym') && quietButton('undo-gym', 'Undo', 'Undo gym session')}${doneMark}`
        : pillButton('gym', 'Hit the gym', s.week.count < CHARACTER.gymGoal ? CHARACTER.perGym : 0)),
    move('energy', 'Proper meal', lines.energy,
      html`${quickAdded('meal') && quietButton('undo-meal', 'Undo', 'Undo proper meal')}${canEat ? pillButton('meal', 'Ate a proper meal', CHARACTER.perMeal) : doneMark}`),
    move('sleep', 'Sleep', lines.sleep,
      html`${isTapped && !isAsking && quietButton('change-sleep', 'Change', 'Change hours of sleep')}${s.hours && doneMark}`,
      isAsking && sleepOptions()),
    move('hustle', 'Clock in', lines.hustle,
      s.today.worked ? doneMark : html`<span class="move-status">${s.today.off ? 'Off today' : '17:00'}</span>`),
    move('respect', 'Plan with a friend', plan ? `Next: ${plan.title}` : lines.respect,
      plan && html`<span class="move-status">${plan.day}</span>`),
  ];
}

let before = {}; // where the rings were, so they can move from there
let shownInfo = '';

export function renderCharacter({ level, missions }) {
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
        <div class="stars who-stars" role="img" aria-label="Wanted level ${level} of ${MAX_STARS}">
          ${Array.from({ length: MAX_STARS }, (_, i) => html`<span class="${i < level && 'on'}">${svg('star', 15, 2)}${svg('star', 15, 2)}</span>`)}
        </div>
      </div>
      ${glow > 0 && html`<span class="streak" data-glow="${glow}" aria-label="${streakText(s)} in a row">${svg('flame', 16, 2.4)}${s.streak} weeks</span>`}
    </div>
    ${cashRow()}
    <ul class="rings">${Object.keys(STATS).map((key) => ring(key, s))}</ul>
    <div class="moves-top"><h3>${title('todays-moves', 'Today’s moves', 'title-s inline')}</h3><span>${movesDone(s)} of 5 done</span></div>
    <ul class="moves">${moves(s, missions)}</ul>`;
  if (content.value === shownInfo) return;
  shownInfo = content.value;
  render(info, content);
  fitName();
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

