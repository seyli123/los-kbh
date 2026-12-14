// The GTA effects of my cash: the number that counts, what rises from it, PAYDAY with its sound, and the
// lock of the vault. All of it is off with Reduce Motion.
import { html, render } from './html.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const COUNT_TIME = 1000;
const FLOAT_TIME = 1500;
const FLOAT_GAP = 350;
const MOST_FLOATS = 3; // more than this become one
const PAYDAY_TIME = 2500;
const SOUND = 'sounds/register.wav'; // made for this app, see CLAUDE.md

// A number that counts from the old value to the new one. `draw` puts it on the screen. Null is "not
// known yet", and has nothing to count from.
export function counter(draw) {
  let shown = null;
  let target = null;
  let frame = 0;
  return {
    get shown() { return shown; },
    to(value, { jump = false } = {}) {
      if (value === target && !jump) return;
      cancelAnimationFrame(frame);
      const from = shown;
      target = value;
      if (jump || from === null || value === null || reducedMotion.matches) { shown = value; draw(shown); return; }
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / COUNT_TIME));
        shown = t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 3);
        draw(shown);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    },
  };
}

// "−86 kr" in red or "+86 kr" in green, rising from the number in `box`
export function floatAmounts(box, deltas, format) {
  if (!box || !deltas.length || reducedMotion.matches) return;
  const total = deltas.reduce((sum, delta) => sum + delta, 0);
  (deltas.length > MOST_FLOATS ? [total] : deltas).filter(Boolean).forEach((delta, i) => {
    const element = document.createElement('span');
    element.className = `float ${delta > 0 ? 'in' : 'out'}`;
    element.setAttribute('aria-hidden', 'true');
    element.textContent = `${delta > 0 ? '+' : '−'}${format(Math.abs(delta))}`;
    box.append(element);
    element.animate(
      { opacity: [0, 1, 1, 0], transform: ['translateY(6px)', 'translateY(-10px)', 'translateY(-28px)', 'translateY(-52px)'] },
      { duration: FLOAT_TIME, delay: i * FLOAT_GAP, easing: 'ease-out', fill: 'both' },
    ).finished.then(() => element.remove(), () => element.remove());
  });
}

// The shackle (the icon's path) drops into the lock.
export function clickLock(icons) {
  if (reducedMotion.matches) return;
  for (const icon of icons) {
    icon.querySelector('path')?.animate(
      { transform: ['translateY(-5px) rotate(-14deg)', 'translateY(-5px) rotate(0deg)', 'translateY(1px)', 'none'], transformOrigin: ['7px 11px', '7px 11px', '7px 11px', '7px 11px'] },
      { duration: 620, easing: 'cubic-bezier(.4, 0, .3, 1)' },
    );
    icon.animate({ scale: [1, 1, 1.18, 1] }, { duration: 620, easing: 'ease-out' });
  }
}

/* ---------- PAYDAY ---------- */

// iOS only lets a page make sound after a tap, so call this in one. Web Audio as "ambient" follows the
// silent switch; an <audio> element would play anyway.
let audio = null;
let sound = null;
let waking = null;
const WAKE_TIME = 1000; // without a tap, it never wakes
export function wakeSound() {
  if (reducedMotion.matches) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    audio ||= new AudioContext();
    waking = audio.resume().catch(() => {});
    sound ||= fetch(SOUND).then((response) => response.arrayBuffer()).then((bytes) => audio.decodeAudioData(bytes));
    sound.catch(() => { sound = null; });
  } catch (error) { console.warn('No sound here', error); }
}
async function playSound() {
  if (!audio || !sound) return; // nothing was tapped yet
  try {
    const buffer = await sound;
    // Safari can be slower to wake than to read the file.
    await Promise.race([waking, new Promise((done) => setTimeout(done, WAKE_TIME))]);
    if (audio.state !== 'running') return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start();
  } catch { /* then without */ }
}

let paydayTimer = 0;
export function showPayday(amount) {
  if (reducedMotion.matches) return;
  const banner = document.querySelector('#payday');
  clearTimeout(paydayTimer);
  render(banner, html`<div class="payday-in"><strong>Payday</strong><span>+${amount}</span></div>`);
  banner.classList.add('show');
  paydayTimer = setTimeout(() => banner.classList.remove('show'), PAYDAY_TIME);
  playSound();
}
