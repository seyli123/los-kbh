// The small card at the bottom of the map: the next mission, the others after it by swiping, or LAY LOW. When it's time to leave it's
// bigger. A tap opens the mission's own card (app.js). The order is in next.js; app.js says what's on each and what the buttons do.
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { sunset } from './sunset.js';

const app = document.querySelector('#app');
const box = document.querySelector('#next');
const toast = document.querySelector('#next-undo');
const svg = (...args) => raw(icon(...args));
const SETTLED = 140;     // ms without scrolling: the swipe is over
const UNDO_TIME = 5000;
const SMALLEST = 18;     // px of a long title on one line. Longer than that, it gets two lines
const ON_TWO = [17, 15]; // px then, and what still doesn't fit is cut off
const METRO = / by metro$/; // no room for it on a small phone, and "about" says it too
const still = matchMedia('(prefers-reduced-motion: reduce)');

let hooks = {};          // { select(id), open(id), done(id), undo(id), gps(id), covers() }
let shown = '';
let waiting = null;      // what to draw once a swipe is over
let current = 0;         // which card is in front
let ids = [];
let timer = 0;
let height = 0;          // of the card in front, with the space around it

export function useNextCard(options) { hooks = options; }
// What the card in front covers above the tab bar, in px
export const nextHeight = () => height;

// `cards` are { id, icon, color, kicker, isBoss, isLate, title, short, where, travel, leave, canGo, isLocked }. With `leave` ("Leave in 12 min") it's a
// bigger card. Without any: `low`, what LAY LOW says ({ title, day } of the first upcoming one, or null). `isKnown`: false before the
// first list, then there is no card. `toFirst`: back to the first one, also when another was in front.
export function renderNext(options) {
  const { cards, low, isKnown, toFirst = false } = options;
  const content = !isKnown ? html`` : cards.length ? html`<div class="next-list">${cards.map(card)}</div>` : layLow(low);
  if (timer && content.value !== shown) { waiting = options; return; } // not under my finger
  waiting = null;
  if (content.value !== shown) {
    shown = content.value;
    const before = ids[current];
    const focused = box.contains(document.activeElement) ? document.activeElement.className : '';
    const old = front()?.offsetHeight;
    ids = isKnown ? cards.map((c) => c.id) : [];
    render(box, content);
    // The one I swiped to stays in front, and otherwise the next mission is
    current = current > 0 ? Math.max(0, ids.indexOf(before)) : 0;
    fitTitles();
    goTo(current);
    if (focused) front()?.querySelector(`[class="${focused}"]`)?.focus({ preventScroll: true });
    grow(old);
  }
  // The minutes count down without drawing the card again
  for (const c of cards) {
    const text = c.leave && [...box.querySelectorAll('[data-next-leave]')].find((element) => element.dataset.nextLeave === c.id);
    if (text && text.textContent !== c.leave) text.textContent = c.leave;
  }
  if (toFirst && current > 0) { current = 0; goTo(0); }
  measure();
}
export const frontId = () => ids[current] ?? null;

const card = (c) => html`
  <article class="next-card ${c.isBoss && 'boss'} ${c.leave && 'soon'} ${c.isLate && 'late'}">
    <button type="button" class="next-open" data-next-open="${c.id}" aria-haspopup="dialog">
      <span class="disc" style="--color:${c.color}">${svg(c.icon, 20, 2.3)}</span>
      <span class="next-text">
        ${c.leave && html`<b class="next-leave" data-next-leave="${c.id}"></b>`}
        <span class="next-top">${c.kicker}</span>
        <span class="next-title"><span>${c.short}</span></span>
        <span class="next-line"><span>${c.where}</span>${c.travel && html`<b>${c.where && ' · '}${c.travel.replace(METRO, '')}${METRO.test(c.travel) && html`<i>${METRO.exec(c.travel)[0]}</i>`}</b>`}</span>
      </span>
    </button>
    ${c.leave ? html`<button type="button" class="next-go wide" data-next-go="${c.id}">${svg('navigate', 19, 2.4)}Start GPS</button>`
    : c.isLocked ? html`<button type="button" class="next-round lock" disabled aria-label="Can’t be done yet: ${c.title}">${svg('lock', 20, 2.4)}</button>`
    : c.canGo ? html`<button type="button" class="next-round next-go" data-next-go="${c.id}" aria-label="Start GPS to ${c.title}">${svg('navigate', 22, 2.4)}</button>`
    : html`<button type="button" class="next-round next-done" data-next-done="${c.id}" aria-label="Done: ${c.title}">${svg('check', 24, 3.2)}</button>`}
  </article>`;

const layLow = (next) => html`
  <article class="next-card low">
    <div class="low-top">${sunset('low', { className: 'low-sky', palette: 'heist', ground: '#170822', height: 300, sun: 105, palms: 1.7, city: false })}</div>
    <div class="next-text">
      <h2 class="next-title"><span>Lay low</span></h2>
      <p class="low-line">Nothing left today.</p>
      ${next && html`<p class="next-line"><span>Next: ${next.title}</span><b> · ${next.day}</b></p>`}
    </div>
  </article>`;

// It rises to its new height, for when it's time to leave
function grow(old) {
  const element = front();
  const more = element && old ? element.offsetHeight - old : 0;
  if (more > 8 && !still.matches) element.animate({ translate: [`0 ${more}px`, '0 0'] }, { duration: 380, easing: 'cubic-bezier(.2, .9, .25, 1)' });
}

// A long title gets smaller, then two lines, and what still doesn't fit is cut off. The card keeps its height.
function fitTitles() {
  for (const title of box.querySelectorAll('.next-title')) {
    const text = title.firstElementChild;
    text.style.fontSize = '';
    title.classList.remove('two', 'cut');
    const room = title.clientWidth - 5; // the outline and the shadow
    const width = text.scrollWidth;
    if (room <= 0 || width <= room) continue;
    const size = Math.floor(parseFloat(getComputedStyle(text).fontSize) * (room / width) * 2) / 2;
    if (size >= SMALLEST) { text.style.fontSize = `${size}px`; continue; }
    title.classList.add('two');
    const fits = ON_TWO.some((px) => { text.style.fontSize = `${px}px`; return text.scrollHeight <= title.clientHeight + 1; });
    title.classList.toggle('cut', !fits);
  }
}
document.fonts?.load('23px Anton').then(fitTitles, () => {});

/* ---------- Swiping: the list scrolls by itself, and stops at a card ---------- */

const list = () => box.querySelector('.next-list');
const front = () => list()?.children[current] || box.querySelector('.low');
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
    measure();
    if (isOther) hooks.select(ids[now]);
    if (waiting) renderNext(waiting);
  }, SETTLED);
}, { capture: true, passive: true });

// How much of the map it covers, for the camera, the round buttons, the chip and the (i)
const AROUND = 16; // px above and below it
function measure() {
  const element = front();
  if (element && !element.offsetHeight) return; // not shown, during a trip with the GPS
  const now = element ? element.offsetHeight + AROUND : 0;
  if (now === height) return;
  height = now;
  app.style.setProperty('--next', `${height}px`);
  hooks.covers?.();
}
new ResizeObserver(() => { fitTitles(); goTo(current); measure(); }).observe(box);

/* ---------- The buttons, and Undo for a moment ---------- */

box.addEventListener('click', (event) => {
  const { nextGo, nextDone, nextOpen } = event.target.closest('button')?.dataset || {};
  if (nextGo) hooks.gps(nextGo);
  if (nextDone) hooks.done(nextDone);
  if (nextOpen) hooks.open(nextOpen);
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
