// The weekly recap screen, "Mission passed": the week's six objectives, the medal, Respect and what I spent.
// The rules are in recap.js; app.js decides when it shows. Tapping a row shows what's behind it.
import { RECAP, STATS } from './config.js';
import { counter, canPlay, hush, playJingle, wakeSound } from './effects.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { skipButton } from './queue.js';
import { title } from './titles.js';
import { skull } from './boss-screen.js';
import { sunset } from './sunset.js';

const box = document.querySelector('#recap');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (...args) => raw(icon(...args));
const ROW_GAP = 150; // ms between the rows
const ROWS_FROM = 650; // after the title has landed
const LATE_TAP = 4000; // a tap this soon after it opened still plays the jingle

let shown = null; // the recap on the screen
let hooks = null; // { continued() }
let timers = [];
let counters = [];
let openedAt = 0;

export const isRecapOpen = () => !box.hidden;

const medalOf = (recap) => RECAP.medals.find((m) => m.id === recap.medal) || RECAP.none;
const isMedal = (recap) => recap.medal !== RECAP.none.id;
const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const minus = (n) => `−${Math.round(n).toLocaleString('en-US')} kr`;

function subline(recap) {
  if (!isMedal(recap)) return 'Next week’s a fresh job';
  return `${recap.passed} of ${recap.total} objectives${recap.isBest ? ' · best week this month' : ''}`;
}

const stateOf = ({ passed }) => (passed === null ? 'skipped' : passed ? 'passed' : 'failed');
const row = (objective, i) => html`
  <li><button type="button" class="recap-row ${stateOf(objective)}" data-recap-row="${objective.id}" style="--d:${ROWS_FROM + i * ROW_GAP}ms">
    <span class="recap-tick" role="img" aria-label="${{ passed: 'Done', failed: 'Missed', skipped: 'Doesn’t count this week' }[stateOf(objective)]}">${svg({ passed: 'check', failed: 'close', skipped: 'dash' }[stateOf(objective)], 15, 3.2)}</span>
    <span class="recap-label">${objective.label}</span>
    <span class="recap-value">${objective.value}</span>
  </button></li>`;

function content(recap, canSkip) {
  const medal = medalOf(recap);
  const after = ROWS_FROM + recap.objectives.length * ROW_GAP;
  return html`
    <div class="recap-top">${sunset('recap', { className: 'recap-sky', height: 218, sun: 92, ground: '#120a1c' })}</div>
    <div class="recap-in">
      <p class="recap-week">Week ${recap.number} · ${recap.span}</p>
      <h2 id="recap-title" class="recap-title">${title('mission-passed', 'Mission passed', 'recap-title-image')}</h2>
      <section class="recap-card">
        <div class="recap-medal" data-medal="${medal.id}" style="--medal:${medal.color};--d:${after + 900}ms">
          <span class="coin" aria-hidden="true"><span>${recap.number}</span></span>
          <div>
            <p class="medal-name">${medal.label}</p>
            <p class="medal-sub">${subline(recap)}</p>
          </div>
        </div>
        <ul class="recap-rows">${recap.objectives.map(row)}</ul>
        ${recap.bosses?.of > 0 && html`<p class="recap-bosses" style="--d:${after - ROW_GAP / 2}ms">
          ${skull(15, '#ff3b47')}<span>Bosses beaten</span><strong>${recap.bosses.beaten} / ${recap.bosses.of}</strong>
        </p>`}
        ${recap.heist && html`<p class="recap-bosses recap-heist" style="--d:${after - ROW_GAP / 2}ms">
          ${svg('mask', 16, 2.4)}<span>${recap.heist.name} · ${signed(recap.heist.gained)} this week</span><strong>${recap.heist.percent}%</strong>
        </p>`}
        <div class="recap-tiles" style="--d:${after}ms">
          <div class="recap-tile respect" style="--color:${STATS.respect.color}">
            <span>${STATS.respect.label}</span><strong data-count="respect">+${recap.respect}</strong>
          </div>
          <button type="button" class="recap-tile spent" data-recap-row="spent">
            <span>Spent</span><strong data-count="spent">${minus(recap.spent)}</strong>
          </button>
        </div>
      </section>
      <button type="button" class="recap-continue" data-recap="continue">Continue</button>
      <p class="recap-hint">Tap a row to see the missions behind it</p>
      ${canSkip && skipButton}
    </div>
    <div class="recap-sheet" hidden></div>`;
}

// `hooks.continued` runs once I tap CONTINUE. Without hooks it only shows a recap again.
export function openRecap(recap, options = {}) {
  hooks = options;
  shown = recap;
  timers.forEach(clearTimeout);
  timers = [];
  render(box, content(recap, options.canSkip));
  box.hidden = false;
  box.scrollTop = 0;
  box.focus({ preventScroll: true });
  openedAt = performance.now();
  if (reducedMotion.matches) return;
  box.classList.remove('play');
  void box.offsetWidth; // so the animations start again
  box.classList.add('play');
  if (canPlay()) playJingle();
  countUp(recap);
}

// The Respect and Spent numbers tick up once the rows are there.
function countUp(recap) {
  const after = ROWS_FROM + recap.objectives.length * ROW_GAP;
  const respect = box.querySelector('[data-count="respect"]');
  const spent = box.querySelector('[data-count="spent"]');
  const plus = counter((n) => { respect.textContent = `+${Math.round(n)}`; });
  const out = counter((n) => { spent.textContent = minus(n); });
  plus.to(0, { jump: true });
  out.to(0, { jump: true });
  counters = [plus, out];
  timers.push(setTimeout(() => { plus.to(recap.respect); out.to(recap.spent); }, after));
}

// Without `isSeen` (SKIP ALL) it comes back.
export function closeRecap({ isSeen = true } = {}) {
  if (box.hidden) return;
  timers.forEach(clearTimeout);
  timers = [];
  counters.forEach((count) => count.stop());
  counters = [];
  hush();
  box.hidden = true;
  box.classList.remove('play');
  box.replaceChildren();
  box.parentElement.scrollTop = 0;
  const done = hooks?.continued;
  hooks = null;
  shown = null;
  if (isSeen) done?.();
}

/* ---------- What's behind a row ---------- */

function openSheet(id) {
  const sheet = box.querySelector('.recap-sheet');
  const objective = id === 'spent'
    ? { label: 'Spent this week', value: minus(shown.spent), rows: shown.spending, empty: 'Nothing went out this week' }
    : shown.objectives.find((o) => o.id === id);
  if (!sheet || !objective) return;
  const rows = objective.rows || [];
  render(sheet, html`
    <div class="recap-sheet-in" role="dialog" aria-modal="true" aria-labelledby="recap-sheet-title">
      <div class="recap-sheet-top">
        <h3 id="recap-sheet-title">${objective.label}</h3>
        <button type="button" class="recap-sheet-close" data-recap="sheet-close" aria-label="Close">${svg('close', 20, 2.4)}</button>
      </div>
      <p class="recap-sheet-value ${objective.passed !== undefined && stateOf(objective)}">${objective.value}</p>
      ${rows.length ? html`<ul>${rows.map((r) => html`
        <li class="${r.passed === true ? 'passed' : r.passed === false ? 'failed' : ''}"><span>${r.label}</span><strong>${r.value}</strong></li>`)}</ul>`
        : html`<p class="recap-sheet-empty">${objective.empty || 'Nothing this week'}</p>`}
    </div>`);
  sheet.hidden = false;
  sheet.querySelector('[data-recap="sheet-close"]').focus({ preventScroll: true });
}
function closeSheet() {
  const sheet = box.querySelector('.recap-sheet');
  if (!sheet || sheet.hidden) return false;
  sheet.hidden = true;
  box.focus({ preventScroll: true });
  return true;
}

box.addEventListener('click', (event) => {
  const target = event.target.closest('[data-recap], [data-recap-row]');
  if (event.target.classList.contains('recap-sheet')) { closeSheet(); return; } // the dark around it
  if (!target) return;
  if (target.dataset.recap === 'continue') closeRecap();
  else if (target.dataset.recap === 'sheet-close') closeSheet();
  else if (target.dataset.recapRow) openSheet(target.dataset.recapRow);
});
box.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  if (!closeSheet()) closeRecap();
});
// iOS lets a page make sound only after a tap. When the recap opened before any, the first tap soon after
// still plays it.
box.addEventListener('pointerdown', () => {
  if (canPlay() || reducedMotion.matches || performance.now() - openedAt > LATE_TAP) return;
  wakeSound()?.then(() => { if (isRecapOpen()) playJingle(); });
});
