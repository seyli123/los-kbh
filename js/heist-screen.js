// Heists on the screen: the board, its card on the Cash screen, the strip on the Character tab, and the big moments
// (TARGET HIT, HEIST COMPLETE, HEIST OVER). The sums are in heist.js; app.js does what the buttons say.
import { canPlay, hush, playJingle } from './effects.js';
import { momentOf, takeWorth } from './heist.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { amountOf, kr, nameOf } from './money.js';
import { skipButton } from './queue.js';
import { read, write } from './storage.js';
import { sunset } from './sunset.js';
import { getCached, isLive } from './sync.js';
import { cutOnPayday, getAlive, getHeistNow, getHeists, getLog, needsCorrectionScript, needsHeistScript } from './wallet.js';

const board = document.querySelector('#heist');
const box = document.querySelector('#heist-moment');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (...args) => raw(icon(...args));

const sky = (n, height, sun, more) => sunset(n, { className: 'heist-sky', palette: 'heist', ground: '#170822', height, sun, palms: true, ...more });
const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const plain = (n) => kr(n).replace(' kr', '');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const heistBadge = () => html`<span class="heist-badge" aria-hidden="true">${svg('mask', 12, 2.6)}</span>`;

// The bar of the take. The ticks are where it should be on each payday.
function bar(now, { ticks = false } = {}) {
  return html`<div class="heist-bar" role="progressbar" aria-label="The take" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, now.percent)}">
      <span data-heist-fill style="width:${(now.part * 100).toFixed(2)}%"></span>
      ${ticks && now.ticks.filter((tick) => tick.at < 0.995).map((tick) => html`<i style="left:${(tick.at * 100).toFixed(2)}%"></i>`)}
    </div>
    ${ticks && now.ticks.length > 0 && html`<div class="heist-months" aria-hidden="true">${now.ticks.map((tick) => tick.label && html`<span class="${tick.passed && 'passed'} ${tick.at > 0.95 && 'last'}" style="left:${(tick.at * 100).toFixed(2)}%">${tick.label}</span>`)}</div>`}`;
}

const status = (now) => (now.isPaused ? html`<span class="heist-chip starts">Paused · ${getAlive()[0]?.name} first</span>` : now.startsOn ? html`<span class="heist-chip starts">Starts ${dayText(now.startsOn)}</span>` : now.onTrack ? html`<span class="heist-chip ok">On track</span>` : html`<span class="heist-chip behind">Behind · ${kr(now.short)} short</span>`);

/* ---------- On the Cash screen and the Character tab ---------- */

export function heistCard() {
  const now = getHeistNow();
  if (!now) {
    return html`<section class="cash-card heist-card empty">
      <h2>Heists</h2>
      <p class="cash-line">Save for something big, one payday at a time.</p>
      <div class="cash-buttons"><button type="button" class="button" data-act="heist">Open the heist board</button></div>
    </section>`;
  }
  return html`<button type="button" class="cash-card heist-card" data-act="heist" aria-label="Heist: ${now.heist.name}, ${now.percent}%. Open the heist board">
    <span class="heist-card-top"><span class="heist-card-kicker">${svg('mask', 16, 2.4)}Heists</span><span>${plural(now.daysLeft, 'day')} left</span></span>
    <strong class="heist-card-name">${now.heist.name}</strong>
    <span class="heist-sum"><b>${plain(now.take)}</b> / ${kr(now.heist.target)}</span>
    ${bar(now)}
  </button>`;
}

export function heistStrip() {
  const now = getHeistNow();
  if (!now) return '';
  const { nextStep } = now;
  return html`<button type="button" class="heist-strip" data-act="heist" aria-label="Heist: ${now.heist.name}, ${kr(now.take)} of ${kr(now.heist.target)}. Open the heist board">
    <span class="heist-strip-head">${sky('strip', 46, 30, { palms: 0.4, city: false })}<span class="heist-strip-name">${now.heist.name}</span><span class="heist-strip-days">${plural(now.daysLeft, 'day')}</span></span>
    <span class="heist-strip-body">
      <span class="heist-sum"><b>${plain(now.take)}</b> / ${kr(now.heist.target)}</span>
      ${bar(now)}
      <span class="heist-strip-next">${nextStep ? `Next: ${nextStep.title}${nextStep.due ? ` · before ${dayText(nextStep.due)}` : ''}` : now.steps.length ? 'All prep is done' : now.next ? `Next cut on ${dayText(now.next)}` : 'No cuts left'}</span>
    </span>
  </button>`;
}

/* ---------- The board ---------- */

export const isBoardOpen = () => !board.hidden;
let shown = '';
let shownPart = 0;

export function openBoard() {
  board.hidden = false;
  shown = '';
  shownPart = 0;
  refreshBoard();
  board.scrollTop = 0;
  board.focus({ preventScroll: true });
}
export function closeBoard() {
  board.hidden = true;
  board.replaceChildren();
  shown = '';
}

// Under a step: when it's done, or its day, and where the money comes from
function stepLine(step) {
  const money = step.estimate ? (step.pocket ? 'from the savings pocket' : step.isDone ? 'counted in the take' : 'counts for the take') : '';
  const when = step.isDone ? 'Done' : step.due ? `Before ${dayText(step.due)}` : 'Any time';
  return [when, money].filter(Boolean).join(' · ');
}
const stepRow = (step) => html`<li><button type="button" class="heist-step ${step.isDone && 'done'}" data-act="heist-step" data-step="${step.mission}" aria-pressed="${step.isDone}">
    <span class="heist-box">${step.isDone && svg('check', 16, 3.4)}</span>
    <span class="heist-step-text"><strong>${step.title}</strong><span>${stepLine(step)}</span></span>
    ${step.paid ? html`<span class="heist-cost paid">−${kr(step.paid)}</span>` : step.estimate && html`<span class="heist-cost">≈ ${kr(step.estimate)}</span>`}
  </button></li>`;

// What the last change did to the take, and to my cash when a correction moved some
function lastLine(entry) {
  const worth = takeWorth(entry);
  const moved = entry.cash && ` · ${kr(Math.abs(worth), { exact: true })} ${worth < 0 ? 'back in' : 'from'} spendable`;
  return html`<div class="cash-last heist-last"><p>Last change: ${nameOf(entry)} · ${worth ? `${worth > 0 ? '+' : ''}${kr(worth, { exact: true })}` : amountOf(entry)}${moved}</p>
    <button type="button" class="move-quiet" data-act="heist-undo" aria-label="Undo: ${nameOf(entry)}">Undo</button></div>`;
}

function archive(heists) {
  const over = heists.filter((h) => h.over).reverse();
  return over.length > 0 && html`<h2 class="heist-more">Archive</h2>
    <ul class="heist-list">${over.map((h) => html`<li><span>${h.name}</span><strong class="${h.over.kind}">${kr(h.over.take)}</strong><small>${h.over.kind === 'complete' ? 'Complete' : 'Over'} · ${dayText(h.over.day)}</small></li>`)}</ul>`;
}

export function refreshBoard() {
  if (board.hidden) return;
  const heists = getHeists();
  const now = getHeistNow();
  const queue = heists.filter((h) => !h.over).slice(1);
  const content = html`
    <div class="heist-head">
      ${sky('board', 230, 88)}
      <button type="button" class="heist-back" data-act="heist-close" aria-label="Back">${svg('back', 24, 2.6)}</button>
      <p class="heist-kicker">Heist · ${now ? '1 active' : 'none active'}${queue.length > 0 && ` · ${queue.length} queued`}</p>
      <h1 id="heist-title" class="heist-name">${now ? now.heist.name : 'No heist yet'}</h1>
    </div>
    <div class="heist-in">
      ${needsHeistScript() && html`<p class="cash-note">Your script doesn’t know about heists yet, so this is only on this phone. Paste the newest Code.gs and deploy it as a new version.</p>`}
      ${needsCorrectionScript() && html`<p class="cash-note">The cash of your correction is only on this phone until you paste the newest Code.gs and deploy it as a new version.</p>`}
      <section class="heist-panel">${now ? panel(now) : html`
        <p class="heist-empty">Pick something big, a target and a deadline. Every payday puts a cut in the take, and the prep steps become missions.</p>
        ${isLive() ? html`<button type="button" class="heist-go" data-act="heist-plan">Plan a heist</button>` : html`<p class="heist-empty">Connect your script to plan one.</p>`}`}
      </section>
      ${now?.latest && lastLine(now.latest)}
      ${queue.length > 0 && html`<h2 class="heist-more">Next up</h2><ul class="heist-list">${queue.map((h) => html`<li><span>${h.name}</span><strong>${kr(h.target)}</strong><small>Before ${dayText(h.deadline)}</small></li>`)}</ul>`}
      ${archive(heists)}
    </div>
    ${now && html`<div class="heist-buttons">
      <button type="button" class="heist-correct" data-act="heist-correct">Correct it</button>
      <button type="button" class="heist-go" data-act="heist-add">+ Add to the take</button>
    </div>`}`;
  if (content.value === shown) return;
  shown = content.value;
  const { scrollTop } = board;
  render(board, content);
  board.scrollTop = scrollTop;
  const part = now?.part || 0;
  if (!reducedMotion.matches && part !== shownPart) {
    board.querySelector('[data-heist-fill]')?.animate({ width: [`${shownPart * 100}%`, `${part * 100}%`] }, { duration: 900, easing: 'cubic-bezier(.2, .9, .25, 1)' });
  }
  shownPart = part;
}

const panel = (now) => html`
  <div class="heist-take">
    <div><h2>The take</h2><p><strong>${plain(now.take)}</strong> <span>/ ${kr(now.heist.target)}</span></p></div>
    <div class="heist-days"><strong>${now.daysLeft}</strong><span>${now.daysLeft === 1 ? 'Day' : 'Days'} left</span></div>
  </div>
  ${bar(now, { ticks: true })}
  <div class="heist-chips">
    ${now.isHit ? html`<span class="heist-chip ok">Target hit</span>`
    : html`${now.next && now.heist.cut > 0 && !now.isPaused && html`<span class="heist-chip cut">Next cut · ${kr(now.heist.cut)} on ${dayText(now.next)}</span>`}${status(now)}`}
    ${now.toFund && html`<button type="button" class="heist-chip fund" data-act="heist-fund">Fund the heist</button>`}
  </div>
  ${now.steps.length > 0 && html`<h2 class="heist-prep">Prep · ${now.done} of ${now.steps.length}</h2><ul class="heist-steps">${now.steps.map(stepRow)}</ul>`}`;

/* ---------- PAYDAY ---------- */

// The heist's part of the banner, for showPayday in effects.js, or null
export function paydayText(salary) {
  const cut = cutOnPayday(salary);
  if (!cut) return null;
  const owner = `${cut.name}’s cut`;
  if (cut.canFund) return { line: `${owner} is waiting`, canFund: true };
  return { line: `${owner} +${plain(cut.amount)}${cut.on ? ` on ${dayText(cut.on)}` : ''}`, after: `Spendable after the cut: ${kr(cut.after)}` };
}

/* ---------- The big moments ---------- */

const SEEN_KEYS = { demo: 'missions.heistSeen.demo.v1', live: 'missions.heistSeen.v1' }; // { hit: [ids], over: [ids] }
const SHUT_AFTER = 500; // ms, so the tap that did it can't close it too
const seenKey = () => SEEN_KEYS[isLive() ? 'live' : 'demo'];
let seenAfter = null; // for SEEN_KEYS, once I closed it
let openedAt = 0;

export const isMomentOpen = () => !box.hidden;

// The one to show now: { kind, heist, seen }, or null. The first time, it only remembers what was there already, so ask
// after every sync, or the first TARGET HIT would count as an old one.
export function nextMoment() {
  if (isLive() && !Array.isArray(getCached()?.heists)) return null;
  const { moment, seen } = momentOf({ heists: getHeists(), entries: getLog(), seen: read(seenKey()) });
  if (moment) return { ...moment, seen };
  if (!read(seenKey())) write(seenKey(), seen);
  return null;
}

const WORDS = {
  hit: { title: html`Target<br>hit`, kicker: 'The take is in' },
  complete: { title: html`Heist<br>complete`, kicker: 'Everybody got out' },
  over: { title: html`Heist<br>over`, kicker: 'Time’s up. What you saved is yours' },
};
export function openMoment({ kind, heist, seen }, { canSkip = false } = {}) {
  seenAfter = seen;
  const { title, kicker } = WORDS[kind];
  const { over } = heist;
  const take = over ? over.take : getHeistNow()?.take ?? heist.target;
  render(box, html`
    <div class="moment-in">
      ${kind !== 'hit' && sky('moment', 400, 118, { clear: true })}
      <p class="moment-kicker">${heist.name}</p>
      <h2 id="moment-title" class="moment-title">${title}</h2>
      <p class="moment-sub">${kicker}</p>
      <div class="moment-card">
        <div><span>${kind === 'over' ? 'Saved' : 'The take'}</span><strong class="take">${kr(take)}</strong></div>
        ${over && over.of > 0 && html`<div><span>Prep steps</span><strong>${over.steps} / ${over.of}</strong></div>`}
        ${over && over.cuts > 0 && html`<div><span>Cuts on time</span><strong>${over.onTime} / ${over.cuts}</strong></div>`}
      </div>
      <p class="moment-hint">Tap to close</p>
      ${canSkip && skipButton}
    </div>`);
  box.dataset.kind = kind;
  box.hidden = false;
  openedAt = performance.now();
  box.focus({ preventScroll: true });
  if (kind !== 'over' && canPlay()) playJingle();
}
// Without `isSeen` (SKIP ALL) it comes back.
export function closeMoment({ isSeen = true } = {}) {
  if (box.hidden) return;
  hush();
  box.hidden = true;
  render(box, '');
  if (isSeen) write(seenKey(), seenAfter);
}
box.addEventListener('click', (event) => { if (!event.target.closest('[data-act]') && performance.now() - openedAt > SHUT_AFTER) closeMoment(); });
box.addEventListener('keydown', (event) => {
  if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); closeMoment(); }
});
