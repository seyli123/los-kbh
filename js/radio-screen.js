// The radio on the Character tab (the card) and its wheel of stations. The rules are in radio.js. Nothing here
// may break the Character tab: every drawing is caught.
import { canPlay, playStatic, wakeSound } from './effects.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { angleOf, getStations, isRadioOff, radioNow, stationAt, stationList, togglePlay, skipBack, skipNext, tuneTo } from './radio.js';

const card = document.querySelector('#radio');
const wheel = document.querySelector('#radio-wheel');
const svg = (...args) => raw(icon(...args));
const SPOTIFY_APP = 'spotify:'; // opens the Spotify app
const MIDDLE = 0.42; // of the wheel's radius, where a finger picks nothing

const equaliser = (on) => html`<span class="eq ${on && 'on'}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
const record = (image, spinning) => html`<span class="record ${spinning && 'spinning'}" aria-hidden="true">
  ${image ? html`<img src="${image}" alt="" referrerpolicy="no-referrer"><b></b>` : svg('radio', 26, 2)}</span>`;

// When nothing plays, one slim row: the words and the button that helps
const openSpotify = html`<a class="radio-ask" href="${SPOTIFY_APP}" data-radio-open>Open Spotify</a>`;
const SLIM = {
  disconnected: ['Radio off', html`<button type="button" class="radio-ask" data-act="radio-settings" aria-label="Connect Spotify in Settings">Connect</button>`],
  reconnect: ['Radio off', html`<button type="button" class="radio-ask" data-act="radio-settings" aria-label="Reconnect Spotify in Settings">Reconnect</button>`],
  'no-device': ['Radio off', openSpotify],
  paused: ['Radio off', openSpotify],
  loading: ['Tuning in…', ''],
  busy: ['Radio off', ''],
};

// Spotify sleeps: what to do, and one big button that opens it. While looking for the iPhone, only "Tuning in…".
const wakeWords = ({ state, station }) => ({
  tuning: 'Tuning in…',
  failed: 'Press play in Spotify once',
}[state] || (station ? `Wake up Spotify to play ${station}` : 'Wake up Spotify to keep playing'));
const wakeButton = ({ state, link }) => (state === 'tuning'
  ? html`<span class="radio-open tuning" aria-hidden="true"><span class="spinner"></span></span>`
  : html`<a class="radio-open" href="${link}" data-radio-open>Open Spotify</a>`);

function cardContent(view) {
  const { wake } = view;
  if (isRadioOff(view) && wake) {
    return html`<div class="radio-wake">
      <div class="radio-wake-top">
        <span class="radio-slim-icon" aria-hidden="true">${svg('radio', 20, 2)}</span>
        <p class="radio-wake-words" role="status">${wakeWords(wake)}</p>
      </div>
      ${wakeButton(wake)}
    </div>`;
  }
  if (isRadioOff(view)) {
    const [words, button] = SLIM[view.kind] || SLIM['no-device'];
    return html`<div class="radio-slim">
      <span class="radio-slim-icon" aria-hidden="true">${svg('radio', 20, 2)}</span>
      <p class="radio-slim-words">${words}</p>
      ${button}
    </div>`;
  }
  const line = [view.song, view.artist].filter(Boolean).join(' · ');
  return html`<div class="radio-card ${view.isPlaying && 'playing'}">
    <div class="radio-now">
      ${record(view.image, view.isPlaying)}
      <div class="radio-text">
        <p class="radio-kicker">Radio ${equaliser(view.isPlaying)}</p>
        <p class="radio-station">${view.title}</p>
        ${view.isUnknown && view.from && html`<p class="radio-from">${view.from}</p>`}
        <p class="radio-song">${line}</p>
        ${view.device && html`<p class="radio-device">On ${view.device}</p>`}
      </div>
    </div>
    ${wake && html`<p class="radio-wake-words" role="status">${wakeWords(wake)}</p>`}
    <div class="radio-buttons">
      ${wake ? wakeButton(wake) : view.isStuck ? html`<a class="radio-open" href="${SPOTIFY_APP}" data-radio-open>Open Spotify</a>` : html`
      <button type="button" class="radio-button" data-radio="back" aria-label="Previous song">${svg('skip-back', 20, 2.2)}</button>
      <button type="button" class="radio-button play" data-radio="play" aria-label="${view.isPlaying ? 'Pause' : 'Play'}">${svg(view.isPlaying ? 'pause' : 'play', 22, 2.4)}</button>
      <button type="button" class="radio-button" data-radio="next" aria-label="Next song">${svg('skip-next', 20, 2.2)}</button>`}
      <button type="button" class="radio-stations" data-radio="stations">Stations</button>
    </div>
  </div>`;
}

let shownCard = '';
export function renderRadio() {
  try {
    const content = cardContent(radioNow());
    if (content.value === shownCard) return;
    shownCard = content.value;
    render(card, content);
  } catch (error) {
    console.error('The radio card', error);
    card.replaceChildren();
    shownCard = '';
  }
  if (!wheel.hidden) renderWheelMiddle();
}

card.addEventListener('click', (event) => {
  const action = event.target.closest('[data-radio]')?.dataset.radio;
  if (action === 'play') togglePlay();
  else if (action === 'next') skipNext();
  else if (action === 'back') skipBack();
  else if (action === 'stations') openWheel();
});

/* ---------- The wheel ---------- */

let slots = [];
let picked = null; // the slot under my finger
let holding = false;
const colours = new Map(); // image → its main colour, for the glow

export const isWheelOpen = () => !wheel.hidden;

function slotHtml(station, i) {
  const { x, y } = pointOf(angleOf(i, slots.length));
  return html`<button type="button" class="wheel-slot ${station.off && 'off'}" data-slot="${i}" style="--x:${x}%;--y:${y}%;--glow:${colours.get(station.image) || '#ff2e88'}"
      aria-label="${station.off ? 'Radio off' : `Tune in to ${station.name}`}">
    ${station.off ? html`<span class="wheel-off">${svg('pause', 22, 2.4)}<b>Off</b></span>`
      : station.image ? html`<img src="${station.image}" alt="" referrerpolicy="no-referrer">` : html`<span class="wheel-off">${svg('radio', 22, 2)}</span>`}
  </button>${!station.off && html`<span class="wheel-label" data-label="${i}" style="--x:${x}%;--y:${y}%" aria-hidden="true">${station.name}</span>`}`;
}
// Where a slot is, in % of the wheel, on a circle of 39%
function pointOf(degrees) {
  const r = (degrees * Math.PI) / 180;
  return { x: (50 + 39 * Math.sin(r)).toFixed(2), y: (50 - 39 * Math.cos(r)).toFixed(2) };
}

export function openWheel() {
  slots = stationList(getStations());
  picked = null;
  holding = false;
  render(wheel, html`<div class="wheel-in">
    <p class="wheel-hint">Hold and slide to tune</p>
    <h2 id="wheel-title" class="wheel-title">Radio</h2>
    <div class="wheel" data-wheel>
      <span class="wheel-pointer" aria-hidden="true"></span>
      ${slots.map(slotHtml)}
      <div class="wheel-middle" aria-live="polite"></div>
    </div>
    ${slots.length === 1 && html`<p class="wheel-none">Pick your stations in Settings, under Radio.</p>`}
  </div>`);
  renderWheelMiddle();
  wheel.hidden = false;
  wheel.focus({ preventScroll: true });
  findColours();
}

export function closeWheel() {
  if (wheel.hidden) return;
  wheel.hidden = true;
  wheel.replaceChildren();
  holding = false;
}

function renderWheelMiddle() {
  const middle = wheel.querySelector('.wheel-middle');
  if (!middle) return;
  const view = radioNow();
  const station = picked === null ? null : slots[picked];
  const on = view.kind === 'playing' || view.kind === 'paused';
  middle.classList.toggle('tuning', Boolean(station));
  render(middle, station
    ? html`<p class="wheel-name">${station.name}</p><p class="wheel-song">${station.off ? 'Pause the music' : 'Let go to tune in'}</p>`
    : html`<p class="wheel-name">${on ? view.title : 'Radio'}</p>
      <p class="wheel-song">${on ? [view.song, view.artist].filter(Boolean).join(' · ') : 'Nothing on'}</p>${equaliser(view.isPlaying)}`);
  const live = view.isPlaying && view.station ? slots.findIndex((slot) => slot.id === view.station.id) : -1;
  for (const slot of wheel.querySelectorAll('[data-slot], [data-label]')) {
    const i = Number(slot.dataset.slot ?? slot.dataset.label);
    slot.classList.toggle('picked', i === picked);
    slot.classList.toggle('live', i === live);
    if (slot.dataset.slot && i === live) slot.setAttribute('aria-current', 'true'); else slot.removeAttribute('aria-current');
  }
  const pointer = wheel.querySelector('.wheel-pointer');
  pointer.hidden = picked === null;
  if (picked !== null) pointer.style.setProperty('--turn', `${angleOf(picked, slots.length)}deg`);
}

// The slot under the finger, from the wheel's centre
function slotUnder(event) {
  const box = wheel.querySelector('[data-wheel]').getBoundingClientRect();
  const r = box.width / 2;
  return stationAt(event.clientX - box.left - r, event.clientY - box.top - r, slots.length, { inner: r * MIDDLE });
}

wheel.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('[data-wheel]')) return; // outside: closes on click
  event.preventDefault();
  wakeSound(); // a tap, so the static can play
  holding = true;
  wheel.querySelector('[data-wheel]').setPointerCapture?.(event.pointerId);
  picked = slotUnder(event);
  renderWheelMiddle();
});
wheel.addEventListener('pointermove', (event) => {
  if (!holding) return;
  const now = slotUnder(event);
  if (now !== picked) { picked = now; renderWheelMiddle(); }
});
wheel.addEventListener('pointerup', (event) => {
  if (!holding) return;
  holding = false;
  const under = slotUnder(event);
  const station = under === null ? null : slots[under];
  if (!station) { picked = null; renderWheelMiddle(); return; }
  if (canPlay()) playStatic();
  closeWheel();
  tuneTo(station);
});
wheel.addEventListener('pointercancel', () => { holding = false; picked = null; renderWheelMiddle(); });
// A tap outside the wheel closes it without changing anything.
wheel.addEventListener('click', (event) => { if (!event.target.closest('[data-wheel]')) closeWheel(); });
wheel.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  closeWheel();
});

// The main colour of each cover, for its glow. Spotify's images allow it; if one doesn't, pink.
function findColours() {
  for (const station of slots) {
    if (!station.image || colours.has(station.image)) continue;
    colours.set(station.image, null);
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      try {
        colours.set(station.image, mainColour(image));
        const slot = wheel.querySelector(`[data-slot="${slots.indexOf(station)}"]`);
        if (slot && colours.get(station.image)) slot.style.setProperty('--glow', colours.get(station.image));
      } catch { /* a cover without CORS: pink */ }
    };
    image.src = station.image;
  }
}
function mainColour(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 12;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, 12, 12);
  const { data } = context.getImageData(0, 0, 12, 12);
  let [r, g, b, weight] = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    const min = Math.min(data[i], data[i + 1], data[i + 2]);
    const w = ((max - min) / 255) ** 2 * (max / 255) + 0.01; // bright and colourful counts most
    [r, g, b, weight] = [r + data[i] * w, g + data[i + 1] * w, b + data[i + 2] * w, weight + w];
  }
  return `rgb(${Math.round(r / weight)} ${Math.round(g / weight)} ${Math.round(b / weight)})`;
}
