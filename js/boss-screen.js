// The daily boss on the screen: its card at the top of the Missions tab and as a sheet from the map, and
// BOSS DEFEATED. The rules are in boss.js; app.js decides when each shows.
import { clock, leftText, whyText } from './boss.js';
import { BOSS, CHARACTER } from './config.js';
import { canPlay, playHit } from './effects.js';
import { html, raw, render } from './html.js';
import { skullSvg } from './icons.js';
import { sunset } from './sunset.js';

// Only our own colours go in here
export const skull = (size, colour = 'currentColor', className = 'skull') => raw(skullSvg(colour, size, className));
const skullPath = (colour) => skullSvg(colour, null, null, true);

const sky = (n, height, sun) => sunset(n, { className: 'boss-sky', height, sun, ground: '#12040c', palette: 'danger', inside: skullPath('#2a0612') });
// BOSS DEFEATED: the page has the sky, and the bone-white skull is in front of the sun
const bigSun = () => sunset('defeated', { className: 'boss-sky', height: 300, sun: 150, ground: '#12040c', palette: 'danger', clear: true });

// The card (N1). `money` is the amount of a payment ("642 kr"), `star` whether beating it takes a star off now.
// As a sheet (`sheet`: { where, travel }), it has the place and the way there, and its button finishes it;
// in the list, the button opens the sheet, like tapping a row.
export function bossCard({ boss, mission: m, money = null, star = false, sheet = null, now = Date.now() }) {
  const { gone, left } = clock(now, boss.date);
  return html`
    <article class="boss-card ${sheet && 'is-sheet'}">
      <div class="boss-head">
        ${sky(sheet ? 'boss-sheet' : 'boss-list', 100, 50)}
        <span class="boss-pill boss-tag">${skull(14, '#ff3b47')}Today’s boss</span>
        <span class="boss-pill boss-ends">Ends ${BOSS.until}</span>
      </div>
      <div class="boss-body">
        <h3 class="boss-title">${m.title}</h3>
        <p class="boss-why">${whyText(boss, m)}</p>
        ${sheet && html`<div class="card-facts boss-facts">
          <div><span>Where</span><strong>${sheet.where}</strong></div>
          <div><span>Getting there</span><strong id="travel">${sheet.travel}</strong></div>
        </div>`}
        <p class="boss-reward">
          ${money && html`<span class="boss-amount">${money}</span>`}
          <span class="boss-respect">+${CHARACTER.perBoss} Respect</span>
          ${star && html`<span class="boss-star">−1 ★</span>`}
        </p>
        <div class="boss-time"><span>Time’s ticking</span><span data-boss-left>${leftText(left)}</span></div>
        <div class="boss-bar" role="progressbar" aria-label="Time gone until ${BOSS.until}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(gone * 100)}">
          <i data-boss-bar style="--gone:${gone.toFixed(3)}"></i>
        </div>
        ${sheet ? html`<button type="button" class="boss-go" data-toggle="${m.id}">Take it down</button>`
    : html`<button type="button" class="boss-go" data-open="${m.id}">Take it down</button>`}
      </div>
    </article>`;
}

// "QUIET STREETS · no boss today", at the top of the list
export const quietStreets = () => html`<p class="quiet-streets">Quiet streets · <span>no boss today</span></p>`;

// "BOSS IN TOWN", under COPENHAGEN on the map
export const bossInTown = () => html`<span class="boss-in-town">${skull(13, '#ff3b47')}Boss in town</span>`;

// The bar and the time left go on while the card is open
export function tickBoss(root, boss, now = Date.now()) {
  const { gone, left } = clock(now, boss.date);
  for (const text of root.querySelectorAll('[data-boss-left]')) text.textContent = leftText(left);
  for (const bar of root.querySelectorAll('[data-boss-bar]')) {
    bar.style.setProperty('--gone', gone.toFixed(3));
    bar.parentElement.setAttribute('aria-valuenow', Math.round(gone * 100));
  }
}

/* ---------- BOSS DEFEATED (N3) ---------- */

const box = document.querySelector('#boss-defeated');
let onClosed = null;
let openedAt = 0;
const SHUT_AFTER = 500; // ms, so the tap that beat it can't close it too

export const isDefeatedOpen = () => !box.hidden;

// `title` and `at` of the mission, `record` "5 bosses down this month · 3-day streak", `star` whether a star came off
export function openDefeated({ title, at, record, star }, { closed } = {}) {
  onClosed = closed || null;
  const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  render(box, html`
    <div class="defeated-in">
      ${bigSun()}
      <div class="defeated-art" aria-hidden="true">
        ${skull(150, '#ffe2d0', 'defeated-skull')}
        <span class="defeated-slash"></span>
      </div>
      <p class="defeated-kicker">${title} · ${time}</p>
      <h2 id="defeated-title" class="defeated-title">Boss<br>defeated</h2>
      <div class="defeated-chips">
        <span class="defeated-chip respect">+${CHARACTER.perBoss} Respect</span>
        ${star && html`<span class="defeated-chip star">−1 ★</span>`}
      </div>
      <p class="defeated-record">${record}</p>
      <p class="defeated-hint">Tap to close</p>
    </div>`);
  box.hidden = false;
  openedAt = performance.now();
  box.focus({ preventScroll: true });
  if (canPlay()) playHit();
}

export function closeDefeated() {
  if (box.hidden) return;
  box.hidden = true;
  render(box, '');
  const closed = onClosed;
  onClosed = null;
  closed?.();
}

box.addEventListener('click', () => { if (performance.now() - openedAt > SHUT_AFTER) closeDefeated(); });
box.addEventListener('keydown', (event) => {
  if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); closeDefeated(); }
});
