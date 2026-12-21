// The "Payments cleared" card: the payment missions that finished by themselves while I was away, see
// clearByPurchase_ and recordClears_ in Code.gs. Once, all of them on one card, and never again after NICE.
import { howCleared } from './cash-screen.js';
import { getStats } from './character-screen.js';
import { CHARACTER, STATS } from './config.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { kr, originalOf } from './money.js';
import { read, write } from './storage.js';
import { skipButton } from './queue.js';
import { title } from './titles.js';
import { getCached, isLive } from './sync.js';
import { getLog, getWallet } from './wallet.js';

const SEEN_KEY = 'missions.cleared.v1'; // the ids I have seen, in this browser
const KEEP = 200;
const box = document.querySelector('#cleared');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (...args) => raw(icon(...args));

export const isClearedOpen = () => !box.hidden;
const gainOf = (entry) => (entry.late ? CHARACTER.perLatePay : CHARACTER.perPay);
const respectText = (n) => `+${n} ${STATS.respect.label}`;

// What I haven't seen yet. The first time, everything from before counts as seen: a new browser doesn't
// tell what I knew already.
export function unseenClears() {
  if (!isLive() || !getCached()) return []; // before the first sync, everything would count as seen
  const all = getLog().filter((entry) => entry.kind === 'clear' && !entry.undone);
  const seen = read(SEEN_KEY);
  if (!Array.isArray(seen)) { write(SEEN_KEY, all.map((entry) => entry.id).slice(-KEEP)); return []; }
  return all.filter((entry) => !seen.includes(entry.id));
}

let shown = [];
const row = (entry) => html`
  <li>
    <span class="cleared-check">${svg('check', 16, 3)}</span>
    <div class="cleared-text"><strong>${entry.name}</strong><span>${howCleared(entry)}</span></div>
    <div class="cleared-side">
      ${entry.amount > 0 && html`<span class="minus">−${kr(entry.amount, { exact: true })}</span>${originalOf(entry) && html`<span class="original">${originalOf(entry)}</span>`}`}
      <span class="respect">${respectText(gainOf(entry))}</span>
    </div>
  </li>`;

export function showCleared(clears, { canSkip = false } = {}) {
  shown = clears;
  const { spendable, isLow } = getWallet();
  const respect = Math.round(getStats().respect);
  const gain = clears.reduce((sum, entry) => sum + gainOf(entry), 0);
  const from = Math.max(CHARACTER.lowest, respect - gain);
  const cost = clears.reduce((sum, entry) => sum + entry.amount, 0);
  render(box, html`
    <div class="cleared-in" style="--respect:${STATS.respect.color}">
      <p class="cleared-away">While you were away</p>
      <h2 id="cleared-title">${title('payments-cleared', 'Payments cleared', 'title-xl')}</h2>
      <ul class="cleared-list">${clears.map(row)}</ul>
      <p class="cleared-total">${cost > 0 && html`<span class="minus">−${kr(cost)}</span> · `}<span class="respect">${respectText(gain)}</span></p>
      <div class="cleared-now">
        <div class="cleared-cash"><span>Spendable now</span><strong class="${isLow && 'low'}">${spendable === null ? '– kr' : kr(spendable)}</strong></div>
        <div class="ring" role="meter" aria-label="${STATS.respect.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${respect}">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="28.5"/>
            <circle class="ring-fill" cx="32" cy="32" r="28.5" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="${100 - respect}"/>
          </svg>
          <strong>${respect}</strong>
        </div>
      </div>
      <button type="button" class="button primary cleared-nice" data-act="cleared-nice">Nice</button>
      ${canSkip && skipButton}
    </div>`);
  box.hidden = false;
  box.scrollTop = 0;
  box.querySelector('.cleared-nice').focus({ preventScroll: true });
  if (reducedMotion.matches || from === respect) return;
  // The ring and its number go up after the card is in.
  const options = { duration: 1100, delay: 450, easing: 'cubic-bezier(.2, .9, .25, 1)', fill: 'backwards' };
  box.querySelector('.ring-fill').animate({ strokeDashoffset: [100 - from, 100 - respect] }, options);
  const number = box.querySelector('.ring strong');
  const start = performance.now() + options.delay;
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / options.duration));
    number.textContent = Math.round(from + (respect - from) * (1 - (1 - t) ** 3));
    if (t < 1 && !box.hidden) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// NICE: never these again. Without `isSeen` (SKIP ALL) they come back.
export function closeCleared({ isSeen = true } = {}) {
  if (box.hidden) return;
  const seen = read(SEEN_KEY) || [];
  if (isSeen) write(SEEN_KEY, [...seen, ...shown.map((entry) => entry.id).filter((id) => !seen.includes(id))].slice(-KEEP));
  shown = [];
  box.hidden = true;
  box.replaceChildren();
}
