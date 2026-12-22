// Loan sharks on the screen: the card on the Character tab and the Cash screen, his board, and the big moments (DIRECT HIT and DEBT
// FREE). The sums are in shark.js; app.js does what the buttons say. The board shares its look with the heist's.
import { dayOf } from './character.js';
import { CHARACTER, SHARK, STATS } from './config.js';
import { canPlay, hush, playHit, playJingle } from './effects.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { amountOf, kr, nameOf } from './money.js';
import { skipButton } from './queue.js';
import { freeNow, hitNow, sharkMoment, whyText } from './shark.js';
import { read, write } from './storage.js';
import { seaSunset } from './sunset.js';
import { getCached, isLive } from './sync.js';
import { getAlive, getHeist, getLog, getSharkNow, getSharkNows, getSharks, needsSharkScript } from './wallet.js';

const board = document.querySelector('#shark');
const box = document.querySelector('#shark-moment');
const svg = (...args) => raw(icon(...args));
const today = () => dayOf(new Date());
const exact = (n) => kr(n, { exact: true });
const plain = (n) => exact(n).replace(' kr', '');
const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(day.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });

// `lost` blocks after the ones that are on flash white and go out
const health = ({ blocks, percent, lost = 0 }) => html`<span class="shark-health" role="meter" aria-label="His health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
    ${Array.from({ length: SHARK.blocks }, (_, i) => html`<i class="${i < blocks ? 'on' : i < blocks + lost ? 'lost' : ''}"></i>`)}</span>`;
const sums = (now) => html`<span class="shark-sum"><span><b>${plain(now.left)}</b> kr of ${plain(now.total)}</span><span class="shark-percent">${now.percent}% health</span></span>`;

/* ---------- On the Character tab and the Cash screen ---------- */

// One card for each that is alive, in the place of my heist
export function sharkCards(where) {
  const all = getSharkNows();
  if (!all.length) return '';
  return html`${all.map((now) => {
    const why = whyText(now, today());
    return html`<button type="button" class="shark-card" data-act="shark" data-shark="${now.shark.id}" aria-label="Loan shark: ${now.shark.name}, ${exact(now.left)} of ${exact(now.total)}${why.length > 0 && `. ${why.join('. ')}`}. Open his board">
      <span class="shark-card-head">${seaSunset(`${where}-${now.shark.id}`, { height: 62, sun: 30, sea: 18, fin: 0.36 })}<span class="shark-card-name">${now.shark.name}</span><span class="shark-tag">Loan shark</span></span>
      <span class="shark-card-body">
        ${sums(now)}
        ${health(now)}
        ${why.map((text) => html`<span class="shark-why">${text}</span>`)}
        <span class="shark-next">${now.end ? `Goes down in ${now.end}` : 'No end in sight yet. Hit him'}</span>
      </span>
    </button>`;
  })}`;
}
// On the Cash screen, the ones that are at 0 too, for as long as an undo can bring them back
export function freeSharks() {
  const alive = getAlive().map((shark) => shark.id);
  const free = getSharks().filter((shark) => !alive.includes(shark.id));
  return free.length > 0 && html`<ul class="shark-free">${free.map((shark) => html`<li><button type="button" data-act="shark" data-shark="${shark.id}"><span>${shark.name}</span><strong>Debt free</strong></button></li>`)}</ul>`;
}

/* ---------- His board ---------- */

export const isSharkOpen = () => !board.hidden;
let openId = null;
let shown = '';
export const openSharkId = () => openId;

export function openShark(id) {
  openId = id;
  shown = '';
  board.hidden = false;
  refreshShark();
  if (board.hidden) return;
  board.scrollTop = 0;
  board.focus({ preventScroll: true });
}
export function closeShark() {
  openId = null;
  shown = '';
  board.hidden = true;
  board.replaceChildren();
}

const HOW = { inst: 'Instalment', extra: 'Payday hit', hit: 'Hit', buy: 'Purchase' };
const planRow = ({ day, amount, label, isDone, isFinal }) => html`<li class="${isDone && 'done'} ${isFinal && 'final'}">
    <span class="shark-tick">${isDone && svg('check', 14, 3.4)}</span><span class="shark-when">${dayText(day)}</span><span class="shark-how">${label}</span><strong>${exact(amount)}</strong></li>`;

function plan(now) {
  const isFree = now.left <= 0;
  const past = now.hits.map((e, i) => ({ day: dayOf(e.at), amount: e.amount, isDone: true, isFinal: isFree && i === now.hits.length - 1, label: isFree && i === now.hits.length - 1 ? 'Final hit' : HOW[e.kind] }));
  const coming = now.plan.hits.map((h) => ({ ...h, label: h.isFinal ? 'Final hit' : HOW[h.kind] }));
  // A long one is cut before its last hit
  const cut = coming.length > SHARK.shownHits ? coming.length - SHARK.shownHits : 0;
  return html`<h2 class="shark-plan-title">The plan</h2>
    ${past.length + coming.length === 0 && html`<p class="heist-empty">No hits yet. Add an instalment or an extra hit in the settings, or hit him now.</p>`}
    <ol class="shark-plan">${past.map(planRow)}${(cut ? coming.slice(0, SHARK.shownHits - 1) : coming).map(planRow)}
      ${cut > 0 && html`<li class="more"><span class="shark-tick"></span><span>and ${cut} more</span></li>${planRow(coming.at(-1))}`}</ol>
    ${coming.length > 0 && html`<p class="shark-note">${now.plan.end ? 'Dates and the fee are about right, not exact.' : 'This doesn’t get him to 0 yet.'}</p>`}`;
}

// The latest instalment that went out by itself, so I can say that it didn't
function failed(now) {
  const latest = now.shark.auto && now.left > 0 && now.hits.findLast((e) => e.kind === 'inst' && !e.via);
  return latest && latest.id !== now.latest?.id && html`<div class="cash-last"><p>${exact(latest.amount)} went out by itself on ${dayText(dayOf(latest.at))}</p><button type="button" class="move-quiet" data-act="shark-failed" data-entry="${latest.id}">It failed</button></div>`;
}

export function refreshShark() {
  if (board.hidden) return;
  const now = getSharkNow(openId);
  if (!now) { closeShark(); return; }
  const { shark, waiting, open, latest } = now;
  const why = whyText(now, today());
  const isFree = now.left <= 0;
  const content = html`
    <div class="heist-head shark-head">
      ${seaSunset('board', { height: 250, sun: 82, sea: 66, fin: isFree ? 0 : 1.05 })}
      <button type="button" class="heist-back" data-act="shark-close" aria-label="Back">${svg('back', 24, 2.6)}</button>
      <p class="shark-kicker">Loan shark</p>
      <h1 id="shark-title" class="heist-name">${shark.name}</h1>
    </div>
    <div class="heist-in">
      ${needsSharkScript() && html`<p class="cash-note">Your script doesn’t know about loan sharks yet, so this is only on this phone. Paste the newest Code.gs and deploy it as a new version.</p>`}
      <section class="heist-panel shark-panel">
        ${sums(now)}
        ${health(now)}
        ${why.map((text) => html`<p class="shark-why">${text}</p>`)}
        ${isFree ? html`<p class="shark-end">Debt free</p>` : html`<dl class="shark-facts">
          ${shark.fee > 0 && html`<div><dt>He takes each month</dt><dd>${now.feeBefore > now.fee && html`<s aria-label="It was ${kr(now.feeBefore)}">${kr(now.feeBefore)}</s> `}<strong>about ${kr(now.fee)}</strong></dd></div>`}
          <div><dt>Goes down in</dt><dd><strong class="shark-end">${now.end || '?'}</strong></dd></div>
        </dl>`}
        ${open.map((inst) => html`<button type="button" class="shark-pay" data-act="shark-pay" data-entry="${inst.id}">I paid the instalment of ${dayText(inst.day)} · ${exact(inst.amount + inst.fee)}</button>`)}
        ${waiting.map((p) => html`<div class="shark-said"><p>Payday hit: <strong>${exact(p.amount)}</strong>${!p.isLate && ` before ${dayText(p.due)} is over`}</p><button type="button" class="move-quiet" data-act="shark-not-now" data-shark="${shark.id}" data-payday="${p.payday}">Not this month</button></div>`)}
      </section>
      ${latest && html`<div class="cash-last heist-last"><p>Last change: ${nameOf(latest)} · ${latest.kind === 'owe' ? `${latest.amount > 0 ? '+' : '−'}${exact(Math.abs(latest.amount))}` : amountOf(latest)}</p>
        <button type="button" class="move-quiet" data-act="shark-undo" data-entry="${latest.id}" aria-label="Undo: ${nameOf(latest)}">${latest.kind === 'inst' && shark.auto && !latest.via ? 'It failed' : 'Undo'}</button></div>`}
      ${failed(now)}
      <section class="shark-plan-in">${plan(now)}</section>
    </div>
    ${!isFree && html`<div class="heist-buttons">
      <button type="button" class="heist-correct" data-act="shark-correct">Correct it</button>
      <button type="button" class="shark-hit" data-act="shark-hit">Hit him</button>
    </div>`}`;
  if (content.value === shown) return;
  shown = content.value;
  const { scrollTop } = board;
  render(board, content);
  board.scrollTop = scrollTop;
}

/* ---------- The big moments ---------- */

const SEEN_KEY = 'missions.sharkSeen.v1'; // { hits: [entry ids], free: [shark ids] }, in this browser
const SHUT_AFTER = 500; // ms, so the tap that did it can't close it too
let seenAfter = null; // for SEEN_KEY, once I closed it
let openedAt = 0;
export const isSharkMomentOpen = () => !box.hidden;

// The one to show now: { kind, shark, ids, seen }, or null. The first time it only remembers what was there already, like the heist's.
export function nextSharkMoment() {
  if (!isLive() || !Array.isArray(getCached()?.sharks)) return null;
  const { moment, seen } = sharkMoment({ sharks: getSharks(), entries: getLog(), seen: read(SEEN_KEY), today: today() });
  if (moment) return { ...moment, seen };
  if (JSON.stringify(seen) !== JSON.stringify(read(SEEN_KEY))) write(SEEN_KEY, seen);
  return null;
}
// With the times, because one that I undid and paid again is a new hit
export const sharkMomentKey = ({ kind, shark, ids }) => `shark-${kind}-${shark.id}-${getLog().filter((e) => (kind === 'hit' ? ids.includes(e.id) : e.shark === shark.id && !e.undone)).map((e) => e.id + e.at).join()}`;

// +5 for each day that had no hit yet that I saw
function respectOf(ids) {
  const log = getLog();
  const before = read(SEEN_KEY)?.hits || [];
  const seen = new Set(log.filter((e) => !e.undone && before.includes(e.id)).map((e) => dayOf(e.at)));
  return new Set(log.filter((e) => ids.includes(e.id)).map((e) => dayOf(e.at)).filter((day) => !seen.has(day))).size * CHARACTER.perHit;
}
const respect = (n) => n > 0 && html`<p class="shark-respect" style="--color:${STATS.respect.color}">${svg(STATS.respect.icon, 20, 2.4)}+${n} Respect</p>`;

function hitScreen({ shark, ids }, skip) {
  const hit = hitNow(shark, getLog(), ids);
  return html`<div class="moment-in">
      <span class="shark-flash" aria-hidden="true"></span>
      ${seaSunset('hit', { height: 340, sun: 112, sea: 96, fin: 1.75 })}
      <p class="moment-kicker">${shark.name}${hit.count > 1 && ` · ${hit.count} hits`}</p>
      <h2 id="shark-moment-title" class="moment-title">Direct hit</h2>
      <p class="shark-amount">−${exact(hit.amount)}</p>
      <div class="shark-left">${health({ blocks: hit.after, percent: hit.percent, lost: hit.before - hit.after })}<p>${exact(hit.left)} left</p></div>
      ${hit.less > 0 && hit.left > 0 && html`<p class="moment-sub">He now takes about ${kr(hit.less)} less every month.</p>`}
      ${respect(respectOf(ids))}
      <p class="moment-hint">Tap to close</p>
      ${skip}
    </div>`;
}
function freeScreen({ shark }, skip) {
  const { paid, months, saved } = freeNow(shark, getLog());
  const other = getAlive()[0];
  const heist = getHeist();
  const next = other ? { name: other.name, act: 'shark', id: other.id } : heist ? { name: heist.name, act: 'heist', id: '' } : null;
  return html`<div class="moment-in">
      ${seaSunset('free', { height: 340, sun: 112, sea: 96, fin: 1.3 })}
      <p class="moment-kicker">Mission passed</p>
      <h2 id="shark-moment-title" class="moment-title">Debt free</h2>
      <p class="moment-sub">${shark.name} is gone</p>
      <div class="moment-card">
        <div><span>Paid off</span><strong class="take">${exact(paid)}</strong></div>
        <div><span>In</span><strong>${months} ${months === 1 ? 'month' : 'months'}</strong></div>
        ${saved && html`<div><span>Fees saved</span><strong>about ${kr(saved)}</strong></div>`}
      </div>
      ${respect(CHARACTER.perFree)}
      <button type="button" class="shark-go" data-act="${next ? 'shark-next' : 'shark-moment-close'}" data-to="${next?.act || ''}" data-shark="${next?.id || ''}">${next ? `Next: ${next.name}` : 'Nice'}</button>
      ${skip}
    </div>`;
}
export function openSharkMoment(moment, { canSkip = false } = {}) {
  seenAfter = moment.seen;
  render(box, (moment.kind === 'hit' ? hitScreen : freeScreen)(moment, canSkip && skipButton));
  box.dataset.kind = moment.kind === 'hit' ? 'direct' : 'free';
  box.hidden = false;
  openedAt = performance.now();
  box.focus({ preventScroll: true });
  if (canPlay()) { if (moment.kind === 'hit') playHit(); else playJingle(); }
}
// Without `isSeen` (SKIP ALL) it comes back.
export function closeSharkMoment({ isSeen = true } = {}) {
  if (box.hidden) return;
  hush();
  box.hidden = true;
  render(box, '');
  if (isSeen) write(SEEN_KEY, seenAfter);
}
box.addEventListener('click', (event) => { if (!event.target.closest('[data-act]') && performance.now() - openedAt > SHUT_AFTER) closeSharkMoment(); });
box.addEventListener('keydown', (event) => {
  if (event.target.closest('[data-act]') && event.key !== 'Escape') return;
  if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); closeSharkMoment(); }
});
