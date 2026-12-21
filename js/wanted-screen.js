// The wanted level on the screen: the police lights, the WANTED card on the Character tab (P1), and BUSTED (P2).
// What's in them is in wanted.js; app.js decides when BUSTED shows.
import { MAX_STARS, WANTED } from './config.js';
import { canPlay, playSiren, wakeSound } from './effects.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { countText, hasLights, isWantedCard, nextText, reasonText, surplusText, waitingText } from './wanted.js';

const svg = (...args) => raw(icon(...args));
const lights = document.querySelector('#police');
const box = document.querySelector('#busted');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Over everything and on every tab, but never in the way of a tap. CSS does the rest: stronger on BUSTED, steady
// with Reduce Motion, and off during a night in the safehouse.
export function showLights(level) {
  lights.hidden = !hasLights(level);
}

/* ---------- WANTED ---------- */

const chevron = html`<span class="wanted-go">${svg('back', 16, 2.6)}</span>`;
const row = (h, side) => html`
  <li><button type="button" class="wanted-row ${h.why}" data-open="${h.mission.id}">
    ${side === 'before' && html`<span class="wanted-stars" role="img" aria-label="${h.stars} ${h.stars === 1 ? 'star' : 'stars'}">${'★'.repeat(h.stars)}</span>`}
    <span class="wanted-text"><strong>${h.mission.title}</strong><small>${reasonText(h)}</small></span>
    ${side === 'after' && html`<span class="wanted-off">−${h.stars} ★</span>`}
    ${chevron}
  </button></li>`;
const rows = (list, side) => html`<ul class="wanted-rows">${list.slice(0, WANTED.mostRows).map((h) => row(h, side))}</ul>
  ${list.length > WANTED.mostRows && html`<p class="wanted-more">and ${list.length - WANTED.mostRows} more on your missions list</p>`}`;

// `boss` is the id of today's boss while it can be beaten, `star` whether that takes a star off besides its own
export function wantedCard({ level, heat, boss = null, star = false }) {
  if (!isWantedCard(level)) return false;
  const { list, waiting, nextIn } = heat;
  return html`
    <section class="wanted-card" aria-labelledby="wanted-title">
      <div class="wanted-top"><h3 id="wanted-title">Wanted</h3><span>Heat rising</span></div>
      <p class="wanted-line">${countText(heat)}</p>
      ${rows(list, 'before')}
      ${waiting && html`<ul class="wanted-rows"><li><button type="button" class="wanted-row waiting" data-open="${waiting.mission.id}">
        <span class="wanted-stars" aria-hidden="true">☆</span>
        <span class="wanted-text"><strong>${waiting.mission.title}</strong><small>${waitingText(waiting)}</small></span>
        ${chevron}
      </button></li></ul>`}
      ${(boss || nextIn !== null) && html`<div class="wanted-chips">
        ${boss && html`<button type="button" class="wanted-chip boss" data-open="${boss}">Beat today’s boss${star && ' · −1 ★'}</button>`}
        ${nextIn !== null && html`<span class="wanted-chip next">${nextText(nextIn)}</span>`}
      </div>`}
    </section>`;
}

/* ---------- BUSTED ---------- */

const SHUT_AFTER = 500; // ms, so a tap that was on its way can't close it
const LATE_TAP = 4000; // a tap this soon after it opened still plays the siren
let onClosed = null;
let openedAt = 0;

export const isBustedOpen = () => !box.hidden;

export function openBusted(heat, { closed } = {}) {
  onClosed = closed || null;
  const surplus = surplusText(heat);
  render(box, html`
    <div class="busted-in">
      <button type="button" class="busted-close" data-busted-close aria-label="Close">${svg('close', 20, 2.4)}</button>
      <div class="busted-stars" role="img" aria-label="Wanted level ${MAX_STARS} of ${MAX_STARS}">${Array.from({ length: MAX_STARS }, () => svg('star', 34, 2))}</div>
      <h2 id="busted-title" class="busted-title">Busted</h2>
      <p class="busted-line">Five stars. Time to clear your name.</p>
      <section class="busted-card">
        <h3>To lose the heat</h3>
        ${rows(heat.list, 'after')}
        ${surplus && html`<p class="wanted-more">${surplus}</p>`}
      </section>
      <button type="button" class="busted-go" data-open="${heat.list[0].mission.id}">Clear my name</button>
    </div>`);
  box.hidden = false;
  box.scrollTop = 0;
  openedAt = performance.now();
  box.focus({ preventScroll: true });
  if (canPlay()) playSiren();
}

// `isOver`: I closed it, so the next question can come. Not when it opened a mission.
export function closeBusted(isOver = true) {
  if (box.hidden) return;
  box.hidden = true;
  render(box, '');
  const closed = onClosed;
  onClosed = null;
  if (isOver) closed?.();
}

box.addEventListener('click', (event) => {
  if (performance.now() - openedAt < SHUT_AFTER) { event.stopPropagation(); return; }
  if (event.target.closest('[data-open]')) closeBusted(false); // and app.js opens the mission
  else if (event.target.closest('[data-busted-close]') || !event.target.closest('.busted-card')) closeBusted();
});
box.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { event.stopPropagation(); closeBusted(); }
});
// iOS lets a page make sound only after a tap. It mostly opens before any, so the first tap soon after plays it,
// unless that tap closed it.
box.addEventListener('pointerdown', () => {
  if (canPlay() || reducedMotion.matches || performance.now() - openedAt > LATE_TAP) return;
  wakeSound()?.then(() => { if (isBustedOpen()) playSiren(); });
});
