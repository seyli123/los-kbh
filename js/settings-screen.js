// The settings: a pause menu, and a page per subject that slides in over it. This file opens and closes them, and does what
// all pages need: Save when something changed, "Save changes?", errors at their field, and the keyboard. What is on a page
// is in its own file, see settings-parts.js for how one looks.
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { cash } from './settings-cash.js';
import { connection } from './settings-connection.js';
import { openFirstRun } from './settings-first.js';
import { heists } from './settings-heists.js';
import { looks } from './settings-looks.js';
import { map } from './settings-map.js';
import { me } from './settings-me.js';
import { askStorage, menuNow, summaryOf, syncedShort } from './settings-menu.js';
import { FieldError, PROBLEMS } from './settings-parts.js';
import { radio } from './settings-radio.js';
import { safehouse } from './settings-safehouse.js';
import { ago } from './status.js';
import { sunset } from './sunset.js';
import { swipeBack } from './swipe.js';
import { SyncError, getCached, isLive, useDemo } from './sync.js';
import { title } from './titles.js';

const PAGES = [me, cash, heists, map, radio, safehouse, looks, connection];
const screen = document.querySelector('#settings');
const svg = (...args) => raw(icon(...args));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const SLIDE = 280;       // ms
const SAID_FOR = 1800;   // ms that "Saved" stays

let hooks = {};          // { now(), onSaved() }: what app.js knows, and what it does after Save
let resolve = null;      // of the promise that openSettings gave
let hasChanged = false;
let isDirect = false;    // opened at a page from elsewhere, so back goes there and not to the menu
let lastPage = null;     // its row is white
let open = null;         // the page: { page, box, form, drawn, stop, ctx }
let isBusy = false;      // connecting
let asking = null;       // answers the question that's open

export const syncedText = () => (getCached()?.at ? `Last synced ${ago(getCached().at)}` : 'Not synced yet');

/* ---------- Opening and closing ---------- */

// Resolves when the settings close: true if something changed that the app has to know about. `at` is a page, `says` a problem
// to show there.
export function openSettings({ firstRun = false, at = null, says = '', now = () => ({}), onSaved = () => {} } = {}) {
  if (firstRun) return openFirstRun(screen);
  if (!screen.hidden) finish();
  hooks = { now, onSaved };
  hasChanged = false;
  isDirect = PAGES.some(({ id }) => id === at);
  render(screen, html`<div class="set-menu" ${raw(isDirect ? 'hidden' : '')}></div>`);
  screen.classList.toggle('direct', isDirect);
  screen.hidden = false;
  document.addEventListener('keydown', onKey);
  if (isDirect) openPage(at, says);
  else { drawMenu(); menu().querySelector('[data-do="close"]').focus({ preventScroll: true }); }
  askStorage().then(refreshSettings);
  return new Promise((done) => { resolve = done; });
}

function finish() {
  open?.stop?.();
  open = null;
  asking = null;
  isBusy = false;
  screen.hidden = true;
  screen.replaceChildren(); // don't leave the key in the page
  screen.classList.remove('direct');
  document.removeEventListener('keydown', onKey);
  fit();
  resolve?.(hasChanged);
  resolve = null;
}
const close = (changed = false) => { hasChanged ||= changed; finish(); };

function onKey(event) {
  if (event.key !== 'Escape') return;
  if (asking) asking(null); else if (open) back(); else close();
}

/* ---------- The menu ---------- */

const menu = () => screen.querySelector('.set-menu');

function drawMenu() {
  render(menu(), html`
    <div class="set-sky" aria-hidden="true">${sunset('settings', { className: 'set-sun', height: 150, sun: 88, rise: 4, clear: true, city: false })}</div>
    <div class="set-head"><h1>${title('settings', 'Settings', 'title-xl')}</h1>
      <button type="button" class="set-round" data-do="close" aria-label="Close">${svg('close', 20, 2.6)}</button></div>
    <div class="set-bar"><h2>Pause menu</h2><span data-synced></span></div>
    <nav aria-label="Settings">${PAGES.map(({ id, name, icon: sign }) => html`
      <button type="button" class="set-row ${id === lastPage && 'last'}" data-page="${id}">
        ${svg(sign, 26, 2)}<span class="set-row-text"><b>${name}</b><small data-sum="${id}"></small></span>${svg('forward', 20, 2.6)}</button>`)}</nav>
    <button type="button" class="set-link" data-do="${isLive() ? 'demo' : 'own'}">${isLive() ? 'Switch to the demo' : 'Connect my own game'}</button>`);
  refreshSettings();
}

// What can change while the settings are open: the summaries, a status, an address that was found. Only texts, so the focus stays.
export function refreshSettings() {
  if (screen.hidden || !resolve) return;
  const now = menuNow(hooks.now());
  for (const element of screen.querySelectorAll('[data-sum]')) {
    const { text, isWrong } = summaryOf(element.dataset.sum, now);
    element.textContent = text;
    element.closest('.set-row').classList.toggle('wrong', isWrong);
  }
  const synced = screen.querySelector('.set-bar [data-synced]');
  if (synced) synced.textContent = syncedShort(now);
  if (!open) return;
  open.page.refresh?.(open.form, now);
  showStatus(now);
}

/* ---------- A page ---------- */

function openPage(id, says = '') {
  const page = PAGES.find((one) => one.id === id);
  lastPage = id;
  const box = document.createElement('section');
  box.className = 'set-page';
  box.setAttribute('aria-labelledby', 'set-title');
  render(box, html`
    <header class="set-top">
      <button type="button" class="set-round" data-do="back" aria-label="Back">${svg('back', 24, 2.6)}</button>
      <h1 id="set-title" tabindex="-1">${page.name}</h1><p class="set-status" role="status"></p>
    </header>
    <div class="set-scroll"><form id="set-form" class="settings-in set-${page.id}" novalidate></form></div>
    <div class="set-save"><p class="settings-problem" role="alert"></p><button type="submit" form="set-form" class="button primary" hidden></button></div>`);
  screen.append(box);
  const form = box.querySelector('form');
  const mine = { page, box, form, drawn: '', stop: null, said: 0 };
  open = mine;
  const ifOpen = (work) => (...args) => (open === mine ? work(...args) : undefined);
  mine.ctx = {
    form, says: ifOpen(say), problem: ifOpen(showProblem), ask: ifOpen(ask), refresh: ifOpen(refreshSettings), close: ifOpen(close), go: ifOpen(goTo),
    changed: () => { hasChanged = true; },
  };
  drawForm();
  mine.stop = page.start?.(mine.ctx);
  // The page's own listeners go first, so these see what they did.
  for (const type of ['input', 'change', 'click']) box.addEventListener(type, ({ target }) => { if (open !== mine) return; if (type !== 'click') clearProblem(target); check(); });
  form.addEventListener('submit', (event) => { event.preventDefault(); if (page.state && !button().hidden) save(); });
  swipeBack(box, back);
  if (says) showProblem(says);
  refreshSettings();
  if (menu()) menu().inert = true;
  slide(box, 'translateX(100%)', 'none');
  box.querySelector('h1').focus({ preventScroll: true });
}

function drawForm() {
  const { page, form, ctx } = open;
  const opened = [...form.querySelectorAll('details')].map((one) => [one.dataset.id, one.open]);
  render(form, page.view());
  for (const one of form.querySelectorAll('details')) { const was = opened.find(([id]) => id === one.dataset.id); if (was) [, one.open] = was; }
  page.drawn?.(form, ctx);
  open.drawn = page.state?.(form);
  check();
}

// Moves the page, and waits for it. Never forever, because nothing moves behind another app.
function slide(box, from, to) {
  if (reducedMotion.matches) return Promise.resolve();
  const moving = box.animate([{ transform: from }, { transform: to }], { duration: SLIDE, easing: 'cubic-bezier(.2, .9, .25, 1)', fill: 'forwards' });
  return Promise.race([moving.finished, new Promise((done) => { setTimeout(done, SLIDE + 100); })]).catch(() => {}).then(() => { if (to === 'none') moving.cancel(); });
}

const isDirty = () => Boolean(open?.page.state) && open.page.state(open.form) !== open.drawn;

// `moved` is how far my finger has pulled the page already.
async function back(moved = 0) {
  if (!open || isBusy || asking) return;
  if (isDirty()) {
    const { label } = buttonOf();
    const answer = await ask({ title: 'Save changes?', buttons: [{ label, value: 'save' }, { label: 'Discard', value: 'discard' }, { label: 'Keep editing', value: null }] });
    if (!answer || (answer === 'save' && !(await save()))) return;
    moved = 0;
  }
  if (!open) return; // connecting closed everything
  const { box, stop, page } = open;
  document.activeElement?.blur?.(); // the keyboard goes too
  stop?.();
  open = null;
  box.inert = true;
  if (!isDirect) {
    menu().inert = false;
    drawMenu();
    menu().querySelector(`[data-page="${page.id}"]`).focus({ preventScroll: true });
  }
  await slide(box, `translateX(${moved}px)`, 'translateX(100%)');
  box.remove();
  if (isDirect && !open && !screen.hidden) close();
}
// From one page to another: back from there is the menu, unless I came from elsewhere.
function goTo(id) {
  const { box, stop } = open;
  stop?.();
  open = null;
  box.remove();
  openPage(id);
}

/* ---------- Saving ---------- */

const button = () => open.box.querySelector('.set-save button');
const buttonOf = () => ({ label: 'Save', busy: 'Saving…', isAlways: false, ...open.page.button?.() });

function check() {
  if (!open || isBusy) return;
  const { label, isAlways } = buttonOf();
  button().textContent = label;
  button().hidden = !open.page.state || !(isAlways || isDirty());
}

async function save() {
  if (isBusy) return false;
  const mine = open;
  clearProblems();
  try {
    let result = mine.page.save(mine.form);
    if (result instanceof Promise) {
      setBusy(true);
      try { result = await result; } finally { if (open === mine) setBusy(false); }
    }
    if (open !== mine) return true;
    hasChanged = true;
    if (result === 'close') { close(true); return true; }
  } catch (error) {
    if (open === mine) showError(error);
    return false;
  }
  if (mine.form.contains(document.activeElement)) mine.box.querySelector('h1').focus({ preventScroll: true });
  drawForm();
  say('Saved');
  hooks.onSaved();
  refreshSettings();
  return true;
}
function setBusy(on) {
  isBusy = on;
  for (const element of open.box.querySelectorAll('button')) element.disabled = on;
  open.form.inert = on;
  if (on) button().textContent = buttonOf().busy;
  else check();
}

/* ---------- What a page says ---------- */

function showStatus(now = menuNow(hooks.now())) {
  if (Date.now() < open.said) return;
  const { text, isWrong } = open.page.status(now);
  const element = open.box.querySelector('.set-status');
  element.classList.remove('saved');
  element.classList.toggle('wrong', Boolean(isWrong));
  if (element.textContent !== text) element.textContent = text;
}
function say(text) {
  const mine = open;
  const element = mine.box.querySelector('.set-status');
  mine.said = Date.now() + SAID_FOR;
  element.classList.remove('wrong');
  element.classList.add('saved');
  element.textContent = text;
  setTimeout(() => { if (open === mine && Date.now() >= mine.said) showStatus(); }, SAID_FOR + 20);
}

const showProblem = (text) => { open.box.querySelector('.set-save .settings-problem').textContent = text; };
function clearProblem(field) {
  showProblem('');
  if (field.getAttribute?.('aria-invalid') !== 'true') return;
  field.removeAttribute('aria-invalid');
  field.removeAttribute('aria-describedby');
  open.box.querySelector('#set-problem')?.remove();
}
function clearProblems() {
  showProblem('');
  for (const field of open.form.querySelectorAll('[aria-invalid]')) clearProblem(field);
}
// Under its field when it's about one, or else above the button
function showError(error) {
  const isKnown = error instanceof FieldError || error instanceof SyncError;
  if (!isKnown) console.error(error);
  const { field } = error;
  if (!field) { showProblem(PROBLEMS[error.code] || PROBLEMS.server); return; }
  for (let details = field.closest('details'); details; details = details.parentElement.closest('details')) details.open = true;
  const text = document.createElement('p');
  text.id = 'set-problem';
  text.className = 'settings-problem';
  text.setAttribute('role', 'alert');
  text.textContent = error.message;
  (field.closest('.cost-row, .heist-two, .heist-step-row') || field.closest('label') || field).after(text);
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', text.id);
  field.focus({ preventScroll: true });
  reveal(text);
  reveal(field);
}

// Resolves to the value of the button I tap, or null. The first one is the main one. `image` is one's cover.
function ask({ title: question, text, buttons }) {
  const box = document.createElement('div');
  const { box: page } = open;
  const before = document.activeElement;
  box.className = 'set-ask';
  render(box, html`<div role="alertdialog" aria-modal="true" aria-labelledby="set-ask-title"><h2 id="set-ask-title">${question}</h2>${text && html`<p>${text}</p>`}
    <div class="set-ask-buttons">${buttons.map(({ label, view, isQuiet }, i) => html`<button type="button" class="button ${i === 0 && !view && 'primary'} ${isQuiet && 'quiet'} ${view && 'set-pick'}" data-answer="${i}">${view || label}</button>`)}</div></div>`);
  screen.append(box);
  page.inert = true;
  return new Promise((done) => {
    asking = (value) => {
      asking = null;
      box.remove();
      page.inert = false;
      if (before?.isConnected) before.focus({ preventScroll: true });
      done(value);
    };
    box.addEventListener('click', (event) => {
      const answer = event.target.closest('[data-answer]')?.dataset.answer;
      if (answer) asking(buttons[Number(answer)].value); else if (event.target === box) asking(null);
    });
    box.querySelector('button').focus({ preventScroll: true });
  });
}

/* ---------- The keyboard ---------- */

// It covers the page instead of making it smaller, and iOS can push the page up. So the settings end above it.
const view = window.visualViewport;
const KEYBOARD = 100; // px; less is only a bar
function fit() {
  const covered = view && !screen.hidden ? window.innerHeight - view.height : 0;
  const isUp = covered > KEYBOARD;
  screen.classList.toggle('keyboard', isUp);
  screen.style.top = isUp ? `${Math.max(0, view.offsetTop)}px` : '';
  screen.style.bottom = isUp ? `${Math.max(0, covered - view.offsetTop)}px` : '';
}
view?.addEventListener('resize', () => { fit(); if (open && open.form.contains(document.activeElement)) reveal(document.activeElement); });
view?.addEventListener('scroll', fit);

// Scrolls only the page itself. scrollIntoView could move the whole app.
function reveal(element) {
  const box = open.box.querySelector('.set-scroll');
  const [outer, inner] = [box.getBoundingClientRect(), element.getBoundingClientRect()];
  if (inner.bottom > outer.bottom - 16) box.scrollTop += inner.bottom - outer.bottom + 16;
  if (inner.top < outer.top + 28) box.scrollTop -= outer.top + 28 - inner.top;
}

/* ---------- Taps ---------- */

screen.addEventListener('click', (event) => {
  if (!resolve || isBusy) return;
  const { do: action, page } = event.target.closest('[data-do], [data-page]')?.dataset || {};
  if (page && open) goTo(page);
  else if (page) openPage(page);
  else if (action === 'own') openPage('connection');
  else if (action === 'close') close();
  else if (action === 'back') back();
  else if (action === 'demo') { useDemo(); close(true); }
});
