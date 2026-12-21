// The card at the bottom of the map: the next mission, the others after it by swiping, or LAY LOW. The order is in
// next.js; app.js says what's on each card and what the buttons do.
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { sunset } from './sunset.js';

const app = document.querySelector('#app');
const box = document.querySelector('#next');
const toast = document.querySelector('#next-undo');
const svg = (...args) => raw(icon(...args));
const SETTLED = 140;     // ms without scrolling: the swipe is over
const UNDO_TIME = 5000;
const SMALLEST = 18;     // px of a long title; longer than that, it gets a second line

let hooks = {};          // { select(id), done(id), undo(id), gps(id), covers(height) }
let shown = '';
let waiting = null;      // what to draw once a swipe is over
let current = 0;         // which card is in front
let ids = [];
let timer = 0;

export function useNextCard(options) { hooks = options; }

// `cards` are { id, kicker, isBoss, leave, title, time, place, travel, canGo, isLocked }. Without any: `low`, what LAY LOW
// says ({ title, day } of the first upcoming one, or null). `isKnown`: false before the first list, then there is no card.
export function renderNext({ cards, low, isKnown }) {
  const content = !isKnown ? html`` : cards.length ? html`<div class="next-list">${cards.map(card)}</div>` : layLow(low);
  if (content.value === shown) { waiting = null; return; }
  if (timer) { waiting = { cards, low, isKnown }; return; } // not under my finger
  shown = content.value;
  const before = ids[current];
  ids = isKnown ? cards.map((c) => c.id) : [];
  render(box, content);
  // The same mission stays in front. When it's gone, the first one is.
  current = Math.max(0, ids.indexOf(before));
  fitTitles();
  goTo(current);
}

const card = (c) => html`
  <article class="next-card ${c.isBoss && 'boss'}" data-next="${c.id}">
    <p class="next-top"><span>${c.kicker}</span>${c.leave && html`<b>${c.leave}</b>`}</p>
    <h2 class="next-title"><span>${c.title}</span></h2>
    <p class="next-line"><span>${[c.time, c.place].filter(Boolean).join(' · ')}</span>${c.travel && html`<b>${(c.time || c.place) && ' · '}${c.travel}</b>`}</p>
    <div class="next-buttons">
      ${c.canGo && html`<button type="button" class="next-go" data-next-go="${c.id}">${svg('navigate', 18, 2.4)}Start GPS</button>`}
      <button type="button" class="next-done ${!c.canGo && 'wide'}" data-next-done="${c.id}" ${raw(c.isLocked ? 'disabled' : '')} aria-label="Done: ${c.title}">${c.isLocked ? svg('lock', 16, 2.6) : svg('check', 18, 3)}Done</button>
    </div>
  </article>`;

const layLow = (next) => html`
  <article class="next-card low">
    <div class="low-top">${sunset('low', { className: 'low-sky', palette: 'heist', ground: '#170822', height: 78, sun: 40, palms: 0.62, city: false })}</div>
    <h2 class="next-title"><span>Lay low</span></h2>
    <p class="low-line">Nothing left today.</p>
    ${next && html`<p class="next-line"><span>Next: ${next.title}</span><b> · ${next.day}</b></p>`}
  </article>`;

// A long title gets smaller, down to SMALLEST, and only then a second line.
function fitTitles() {
  for (const title of box.querySelectorAll('.next-title')) {
    const text = title.firstElementChild;
    text.style.fontSize = '';
    title.classList.remove('two');
    const room = title.clientWidth - 4; // the outline and the shadow
    const width = text.getBoundingClientRect().width;
    if (!room || width <= room) continue;
    const size = Math.floor(parseFloat(getComputedStyle(text).fontSize) * (room / width) * 2) / 2;
    text.style.fontSize = `${Math.max(SMALLEST, size)}px`;
    title.classList.toggle('two', size < SMALLEST);
  }
}
document.fonts?.load('31px Anton').then(fitTitles, () => {});

/* ---------- Swiping: the list scrolls by itself, and stops at a card ---------- */

const list = () => box.querySelector('.next-list');
const step = () => { const [a, b] = list()?.children || []; return b ? b.offsetLeft - a.offsetLeft : 0; };
function goTo(i) {
  const element = list();
  if (element) element.scrollLeft = i * step();
}
box.addEventListener('scroll', () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = 0;
    const wide = step();
    const now = wide ? Math.min(ids.length - 1, Math.max(0, Math.round(list().scrollLeft / wide))) : 0;
    const isOther = now !== current;
    current = now;
    if (isOther) hooks.select(ids[now]);
    if (waiting) renderNext(waiting);
  }, SETTLED);
}, { capture: true, passive: true });

// How much of the map it covers, for the camera, the chip and the (i)
new ResizeObserver(() => {
  const height = box.offsetHeight;
  app.style.setProperty('--next', `${height}px`);
  fitTitles();
  hooks.covers?.(height);
}).observe(box);

/* ---------- The buttons, and Undo for a moment ---------- */

box.addEventListener('click', (event) => {
  const { nextGo, nextDone } = event.target.closest('button')?.dataset || {};
  if (nextGo) hooks.gps(nextGo);
  if (nextDone) hooks.done(nextDone);
});

let undoTimer = 0;
let undoId = null;
export function offerUndo(id, title) {
  clearTimeout(undoTimer);
  undoId = id;
  render(toast, html`
    <div class="offer-undo-in">
      <p><b>Done</b><span>${title}</span></p>
      <button type="button">Undo</button>
      <span class="offer-undo-time" style="--time:${UNDO_TIME}ms" aria-hidden="true"></span>
    </div>`);
  toast.classList.add('show');
  toast.inert = false;
  undoTimer = setTimeout(hideUndo, UNDO_TIME);
}
export function hideUndo() {
  clearTimeout(undoTimer);
  undoId = null;
  toast.classList.remove('show');
  toast.inert = true;
}
toast.addEventListener('click', (event) => {
  const id = undoId;
  if (!id || !event.target.closest('button')) return;
  hideUndo();
  hooks.undo(id);
});
