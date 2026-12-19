// The job offer screen: one invite at a time, with the next two stacked behind it. PASS, MAYBE or I'M IN, or
// swipe: left to pass, right to join. Undo for 5 seconds. The rules are in invites.js; app.js says what a
// decision does, and gives the lines of each card (`details`).
import { INVITES } from './config.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { appOf, chipsOf } from './invites.js';

const box = document.querySelector('#offers');
const toast = document.querySelector('#offer-undo');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (...args) => raw(icon(...args));
const TITLE_IMAGE = 'images/titles/new-job-offer.png'; // the owner's lettering. Until it's there: the text
const FAR_ENOUGH = 100; // px of a swipe
const FAST_ENOUGH = 0.6; // px per ms
const FLY_TIME = 320;
const ACCEPTED_TIME = 1100;
const MOST_DASHES = 8;

let queue = [];
let index = 0;
let hooks = null; // { decide(invite, status) → undo token, undo(token), details(invite) → { when, where, travel, clash }, closed() }
let isBusy = false; // while a card flies off
let titleImage = null; // { width, height }, once the image has loaded
let lookedForTitle = false;

export const isOffersOpen = () => !box.hidden;

// `list` are the invites to decide, the first one on top.
export function openOffers(list, options) {
  hooks = options;
  queue = [...list];
  index = 0;
  isBusy = false;
  findTitleImage();
  draw();
  box.hidden = false;
  box.scrollTop = 0;
  box.focus({ preventScroll: true }); // for the keys, without a ring on a button
}

export function closeOffers() {
  if (box.hidden) return;
  box.hidden = true;
  box.replaceChildren();
  box.parentElement.scrollTop = 0; // #app never scrolls, but a focused button can make it
  queue = [];
  hooks?.closed?.();
}

// "Skip all": they stay on the map
function skipAll() {
  hooks?.skip?.(queue.slice(index));
  closeOffers();
}

function findTitleImage() {
  if (lookedForTitle) return;
  lookedForTitle = true;
  const probe = new Image();
  probe.onload = () => {
    titleImage = { width: probe.naturalWidth, height: probe.naturalHeight };
    if (!box.hidden) draw();
  };
  probe.src = TITLE_IMAGE;
}

/* ---------- Drawing ---------- */

// The sky of the header: a sunset, a striped sun, and the city's spires in front of it.
const SKYLINE = 'M0 118V104h14v-6h12v8h12V96h6l3-16 3 16h8v6h14V92h8v8h12v4h12V94h6l3-20 3 20h8v6h14v-4h12v10h12v-6h12V90h6l3-20 3 20h6v8h14v6h14V94h8v6h12v-8h6l3-14 3 14h8v10h14v-6h14v8h12v-6h12v-8h6l3-8 3 8h6v10h10v18z';
function sunset(n) {
  const id = (name) => `offer-${name}-${n}`;
  return raw(`<svg class="offer-sky" viewBox="0 0 340 118" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id('sky')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2b1046"/><stop offset=".34" stop-color="#7a1f6b"/><stop offset=".62" stop-color="#ff4f7b"/>
        <stop offset=".84" stop-color="#ffa53a"/><stop offset="1" stop-color="#ffd23d"/>
      </linearGradient>
      <linearGradient id="${id('sun')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd23d"/><stop offset="1" stop-color="#ff8a3c"/></linearGradient>
      <clipPath id="${id('cut')}"><rect width="340" height="80"/><rect y="83" width="340" height="7"/><rect y="93" width="340" height="5.5"/>
        <rect y="101.5" width="340" height="4.5"/><rect y="109" width="340" height="3.5"/><rect y="115.5" width="340" height="2.5"/></clipPath>
    </defs>
    <rect width="340" height="118" fill="url(#${id('sky')})"/>
    <circle cx="170" cy="114" r="56" fill="url(#${id('sun')})" clip-path="url(#${id('cut')})"/>
    <path d="${SKYLINE}" fill="#1a0b22"/>
  </svg>`);
}

const initial = (name) => ([...String(name).trim()][0] || '?').toUpperCase();

function card(invite, n, place) {
  const app = appOf(invite);
  const { when, where, travel, clash } = hooks.details(invite);
  const isFront = place === 0;
  return html`
    <article class="offer ${isFront ? 'front' : `behind behind-${place}`}" style="--app:${app.color}" ${raw(isFront ? '' : 'aria-hidden="true" inert')}>
      <div class="offer-head">
        ${sunset(n)}
        <span class="offer-kind">Plans</span>
        <span class="offer-app">${app.label}</span>
      </div>
      <div class="offer-avatar" aria-hidden="true"><span>${initial(invite.from)}</span></div>
      <div class="offer-body">
        <p class="offer-from">${invite.from} wants you in</p>
        <h3 class="offer-title">${invite.title}</h3>
        <ul class="offer-rows">
          <li>${svg('calendar', 17, 2.2)}<span>${when}</span></li>
          <li>${svg('pin', 17, 2.2)}<span>${where}${travel && html` · <b>${travel}</b>`}</span></li>
        </ul>
        <div class="offer-chips">${chipsOf(invite, clash).map((chip) => html`<span class="chip ${chip.kind}">${chip.kind === 'clash' && '⚠ '}${chip.text}</span>`)}</div>
      </div>
    </article>`;
}

function draw() {
  const left = queue.length - index;
  if (left <= 0) { closeOffers(); return; }
  const invite = queue[index];
  const app = appOf(invite);
  const dashes = Math.min(queue.length, MOST_DASHES);
  const current = Math.min(index, dashes - 1);
  const heading = titleImage
    ? html`<img class="offers-title-image" src="${TITLE_IMAGE}" width="${titleImage.width}" height="${titleImage.height}" alt="New job offer">`
    : html`<span class="offers-title-text">New job offer</span>`;
  render(box, html`
    <div class="offers-in">
      <div class="offers-top">
        <p class="offers-kicker">Incoming · ${index + 1} of ${queue.length}</p>
        <div class="offers-dashes" aria-hidden="true">${Array.from({ length: dashes }, (_, i) => html`<span class="${i === current && 'now'}"></span>`)}</div>
        <button type="button" class="offers-close" data-offer="skip" aria-label="Skip all, decide later on the map">${svg('close', 18, 2.4)}</button>
      </div>
      <h2 id="offers-title">${heading}</h2>
      <div class="offers-stack">
        ${queue.slice(index, index + 3).map((other, place) => card(other, index + place, place)).reverse()}
      </div>
      <div class="offers-buttons">
        <button type="button" class="offer-button pass" data-offer="pass">Pass</button>
        <button type="button" class="offer-button maybe" data-offer="maybe">Maybe</button>
        <button type="button" class="offer-button in" data-offer="in">I’m in</button>
      </div>
      <p class="offers-hint" aria-hidden="true">← swipe to pass · swipe to join →</p>
      ${app.link && html`<a class="offers-reply" href="${app.link}" style="--app:${app.color}">Reply in ${app.label} ↗</a>`}
      <p class="offers-foot">Maybe asks again tomorrow at 10:00. Skip all to decide later on the map.</p>
      <button type="button" class="offers-skip" data-offer="skip">Skip all</button>
      <div class="offers-flash" aria-hidden="true"></div>
      <div class="offers-accepted" aria-hidden="true"><strong>Job accepted</strong></div>
    </div>`);
  swipeable(box.querySelector('.offer.front'));
}

/* ---------- Deciding ---------- */

const FLY = {
  pass: { x: -1, flash: 'pass' },
  in: { x: 1, flash: 'in' },
  maybe: { x: 0, flash: null },
};

async function choose(status, { pulled = 0 } = {}) {
  if (isBusy || box.hidden) return;
  const invite = queue[index];
  if (!invite) return;
  isBusy = true;
  const front = box.querySelector('.offer.front');
  const { x, flash } = FLY[status];
  if (!reducedMotion.matches && front) {
    const flashing = box.querySelector('.offers-flash');
    flashing.dataset.color = flash || '';
    if (flash) flashing.animate({ opacity: [0.85, 0] }, { duration: 420, easing: 'ease-out' }).finished.catch(() => {});
    const from = `translate(${pulled}px, 0) rotate(${pulled / 18}deg)`;
    const to = x ? `translate(${x * 140}%, -40px) rotate(${x * 22}deg)` : 'translate(0, 70px) scale(.92)';
    await front.animate({ transform: [from, to], opacity: [1, 0] }, { duration: FLY_TIME, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'forwards' }).finished.catch(() => {});
  }
  const token = hooks.decide(invite, status);
  showUndo(token, status);
  if (status === 'in') await accepted();
  index += 1;
  isBusy = false;
  draw();
}

// "JOB ACCEPTED", for a moment
async function accepted() {
  const stamp = box.querySelector('.offers-accepted');
  if (!stamp) return;
  stamp.classList.add('show');
  box.classList.add('accepting');
  await new Promise((resolve) => { setTimeout(resolve, reducedMotion.matches ? 700 : ACCEPTED_TIME); });
  stamp.classList.remove('show');
  box.classList.remove('accepting');
}

/* ---------- Undo, for 5 seconds ---------- */

let undoTimer = 0;
let lastToken = null;
const SAID = { pass: 'Passed', maybe: 'Maybe · back tomorrow at 10:00', in: 'You’re in' };
function showUndo(token, status) {
  clearTimeout(undoTimer);
  lastToken = token;
  render(toast, html`
    <div class="offer-undo-in">
      <p><b>${SAID[status]}</b><span>${token.invite.title}</span></p>
      <button type="button" data-offer="undo">Undo</button>
      <span class="offer-undo-time" style="--time:${INVITES.undoSeconds}s" aria-hidden="true"></span>
    </div>`);
  toast.classList.add('show');
  toast.inert = false;
  undoTimer = setTimeout(hideUndo, INVITES.undoSeconds * 1000);
}
function hideUndo() {
  clearTimeout(undoTimer);
  lastToken = null;
  toast.classList.remove('show');
  toast.inert = true;
}
function undoLast() {
  const token = lastToken;
  if (!token || isBusy) return;
  hideUndo();
  hooks.undo(token);
  if (box.hidden) { openOffers([token.invite], hooks); return; }
  // Back on top, where it was
  const at = queue.indexOf(token.invite);
  if (at >= 0) {
    queue.splice(at, 1);
    if (at < index) index -= 1;
  }
  index = Math.max(0, Math.min(index, queue.length));
  queue.splice(index, 0, token.invite);
  draw();
}

/* ---------- Swiping ---------- */

function swipeable(element) {
  if (!element) return;
  let from = null; // { x, y, at, id, pulling }
  element.addEventListener('pointerdown', (event) => {
    if (isBusy || event.button > 0) return;
    from = { x: event.clientX, y: event.clientY, at: event.timeStamp, id: event.pointerId, pulling: false };
  });
  element.addEventListener('pointermove', (event) => {
    if (!from || event.pointerId !== from.id) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.pulling) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { from = null; return; } // scrolling
      if (Math.abs(dx) < 10) return;
      from.pulling = true;
      element.setPointerCapture?.(event.pointerId);
      element.classList.add('pulling');
    }
    element.style.transform = `translate(${dx}px, 0) rotate(${dx / 18}deg)`;
    element.style.setProperty('--pull', Math.max(-1, Math.min(1, dx / FAR_ENOUGH)));
  });
  const release = (event) => {
    if (!from || event.pointerId !== from.id) return;
    const { pulling } = from;
    const dx = event.clientX - from.x;
    const speed = Math.abs(dx) / Math.max(1, event.timeStamp - from.at);
    from = null;
    if (!pulling) return;
    element.classList.remove('pulling');
    const isFar = event.type === 'pointerup' && (Math.abs(dx) > FAR_ENOUGH || (Math.abs(dx) > 40 && speed > FAST_ENOUGH));
    if (isFar) { choose(dx > 0 ? 'in' : 'pass', { pulled: dx }); return; }
    element.style.transform = '';
    element.style.removeProperty('--pull');
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
}

/* ---------- Taps and keys ---------- */

function onTap(event) {
  const target = event.target.closest('[data-offer]');
  if (!target) return;
  const { offer } = target.dataset;
  if (offer === 'skip') skipAll();
  else if (offer === 'undo') undoLast();
  else choose(offer);
}
box.addEventListener('click', onTap);
toast.addEventListener('click', onTap);
document.addEventListener('keydown', (event) => {
  if (box.hidden || event.defaultPrevented) return;
  if (event.key === 'Escape') skipAll();
  else if (event.key === 'ArrowLeft') choose('pass');
  else if (event.key === 'ArrowRight') choose('in');
});
