// The GTA effects of my cash: the number that counts, what rises from it, PAYDAY with its sound, and the
// safe of the vault. All of it is off with Reduce Motion.
import { html, render } from './html.js';
import { title } from './titles.js';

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
    stop() { cancelAnimationFrame(frame); },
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

// The dial of the safe turns a quarter, and then the handle is pulled down and lets go.
// A quarter turn looks the same at the end, so nothing has to stay.
const DIAL_TIME = 500;
const HANDLE_TIME = 150;
export function turnDial(safes) {
  if (reducedMotion.matches) return;
  for (const safe of safes) {
    safe.querySelector('.dial')?.animate(
      { transform: ['rotate(0deg)', 'rotate(90deg)'], transformOrigin: ['15px 15.5px', '15px 15.5px'] },
      { duration: DIAL_TIME, easing: 'cubic-bezier(.45, 0, .25, 1)' },
    );
    safe.querySelector('.handle')?.animate(
      { transform: ['none', 'translateY(2px)', 'none'] },
      { duration: HANDLE_TIME, delay: DIAL_TIME, easing: 'ease-in-out' },
    );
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
    return waking;
  } catch (error) { console.warn('No sound here', error); return null; }
}
// Only the screen on top makes a sound: a new one stops the one before, and so does closing its screen.
let output = null;
function stage() {
  hush();
  output = audio.createGain();
  output.connect(audio.destination);
  return output;
}
export function hush() {
  if (!output) return;
  output.gain.setTargetAtTime(0, audio.currentTime, 0.02); // a sudden stop would click
  output = null;
}
// Behind another app there's nothing to hear, and a running AudioContext keeps the phone's sound on.
globalThis.document?.addEventListener('visibilitychange', () => {
  if (!audio) return;
  if (document.hidden) { hush(); audio.suspend().catch(() => {}); } else waking = audio.resume().catch(() => {});
});

async function playSound() {
  if (!audio || !sound) return; // nothing was tapped yet
  try {
    const buffer = await sound;
    // Safari can be slower to wake than to read the file.
    await Promise.race([waking, new Promise((done) => setTimeout(done, WAKE_TIME))]);
    if (audio.state !== 'running' || !isPaydayOpen()) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(stage());
    source.start();
  } catch { /* then without */ }
}

let paydayTimer = 0;
export const isPaydayOpen = () => document.querySelector('#payday').classList.contains('show');
const CUT_TIME = 5000;   // there's more to read with a heist's cut
const FUND_TIME = 10000; // and with a button
// `cut` has the texts of a heist's part: { line, after, canFund }. That also shows with Reduce Motion, because it says
// something new, and can have a button.
export function showPayday(amount, cut = null) {
  if (reducedMotion.matches && !cut) return;
  const banner = document.querySelector('#payday');
  clearTimeout(paydayTimer);
  render(banner, html`<div class="payday-in">${title('payday', 'Payday', 'title-xl')}<span>+${amount}</span>
    ${cut && html`<p class="payday-cut">${cut.line}</p>${cut.after && html`<p class="payday-after">${cut.after}</p>`}`}
    ${cut?.canFund && html`<button type="button" class="payday-fund" data-act="heist-fund">Fund the heist</button>`}</div>`);
  banner.classList.add('show');
  paydayTimer = setTimeout(hidePayday, cut?.canFund ? FUND_TIME : cut ? CUT_TIME : PAYDAY_TIME);
  playSound();
}
export function hidePayday() {
  clearTimeout(paydayTimer);
  document.querySelector('#payday').classList.remove('show');
}

/* ---------- MISSION PASSED ---------- */

// A short fanfare for the weekly recap, made here with Web Audio: a run up to a chord over a low note. Like
// PAYDAY, only after a tap, as "ambient" so the silent switch mutes it, and not with Reduce Motion.
// Whether it can play now: false before any tap since the app opened.
export const canPlay = () => Boolean(audio) && audio.state === 'running' && !reducedMotion.matches;
const RUN = [392, 523.25, 659.25, 783.99]; // G4 C5 E5 G5
const CHORD = [523.25, 659.25, 783.99, 1046.5]; // C major, with C6 on top
const STEP = 0.09;
export function playJingle() {
  if (!canPlay()) return;
  const start = audio.currentTime + 0.05;
  const out = audio.createGain();
  out.gain.value = 0.16;
  const soft = audio.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 2800;
  soft.connect(out).connect(stage());
  const note = (frequency, at, length, type = 'square', level = 0.5) => {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.type = type;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(gain).connect(soft);
    tone.start(at);
    tone.stop(at + length + 0.05);
  };
  RUN.forEach((frequency, i) => note(frequency, start + i * STEP, STEP * 1.6));
  const hit = start + RUN.length * STEP;
  CHORD.forEach((frequency, i) => note(frequency, hit + i * 0.012, 1.1, i === CHORD.length - 1 ? 'triangle' : 'square', 0.3));
  note(130.81, hit, 1.2, 'triangle', 0.9); // C3 below
  note(196, hit + 0.55, 0.6, 'triangle', 0.5); // and a G3 as it fades
}

/* ---------- The radio ---------- */

// Tuning between stations: a short burst of static that sweeps up, and a soft click as it locks on. Made
// here with Web Audio, as "ambient", and not with Reduce Motion, like the rest.
export function playStatic() {
  if (!canPlay()) return;
  const start = audio.currentTime + 0.02;
  const speaker = stage();
  const length = 0.42;
  const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const hiss = audio.createBufferSource();
  hiss.buffer = noise;
  const band = audio.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.2;
  band.frequency.setValueAtTime(600, start);
  band.frequency.exponentialRampToValueAtTime(3400, start + length * 0.8);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.22, start + 0.04);
  gain.gain.setValueAtTime(0.22, start + length * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  hiss.connect(band).connect(gain).connect(speaker);
  hiss.start(start);
  hiss.stop(start + length);
  // The click as it finds the station, with a short whistle before it
  const whistle = audio.createOscillator();
  const level = audio.createGain();
  whistle.type = 'sine';
  whistle.frequency.setValueAtTime(1800, start + 0.1);
  whistle.frequency.exponentialRampToValueAtTime(700, start + length);
  level.gain.setValueAtTime(0.0001, start + 0.1);
  level.gain.exponentialRampToValueAtTime(0.05, start + 0.2);
  level.gain.exponentialRampToValueAtTime(0.0001, start + length + 0.05);
  whistle.connect(level).connect(speaker);
  whistle.start(start + 0.1);
  whistle.stop(start + length + 0.1);
}

// The boss goes down: a low thump that drops, a crack of noise on top, and a short ring after it. Made here
// with Web Audio, as "ambient", and not with Reduce Motion, like the rest.
export function playHit() {
  if (!canPlay()) return;
  const start = audio.currentTime + 0.02;
  const speaker = stage();
  // The thump
  const thump = audio.createOscillator();
  const body = audio.createGain();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(150, start);
  thump.frequency.exponentialRampToValueAtTime(42, start + 0.32);
  body.gain.setValueAtTime(0.0001, start);
  body.gain.exponentialRampToValueAtTime(0.55, start + 0.012);
  body.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
  thump.connect(body).connect(speaker);
  thump.start(start);
  thump.stop(start + 0.5);
  // The crack: a short burst of noise, high and bright
  const length = 0.16;
  const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 2;
  const crack = audio.createBufferSource();
  crack.buffer = noise;
  const high = audio.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 1800;
  const snap = audio.createGain();
  snap.gain.value = 0.35;
  crack.connect(high).connect(snap).connect(speaker);
  crack.start(start);
  // The ring, a fifth apart, as the title lands
  [[440, 0.07], [660, 0.045]].forEach(([frequency, loud]) => {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(0.0001, start + 0.18);
    level.gain.exponentialRampToValueAtTime(loud, start + 0.2);
    level.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
    tone.connect(level).connect(speaker);
    tone.start(start + 0.18);
    tone.stop(start + 0.95);
  });
}

// BUSTED: a short siren of its own, two voices that climb and fall three times, a little apart so they beat, and
// fade as if it drives off. Made here with Web Audio, as "ambient", and not with Reduce Motion, like the rest.
export function playSiren() {
  if (!canPlay()) return;
  const start = audio.currentTime + 0.03;
  const wail = 0.62; // seconds up and down
  const end = start + 3 * wail;
  const out = audio.createGain();
  out.gain.setValueAtTime(0.0001, start);
  out.gain.exponentialRampToValueAtTime(0.13, start + 0.06);
  out.gain.setValueAtTime(0.13, start + 1.6 * wail);
  out.gain.exponentialRampToValueAtTime(0.0001, end);
  const soft = audio.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 1700;
  soft.connect(out).connect(stage());
  [['sawtooth', 1, 0.5], ['triangle', 1.012, 0.7]].forEach(([type, tune, loud]) => {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = type;
    level.gain.value = loud;
    tone.frequency.setValueAtTime(430 * tune, start);
    for (let i = 0; i < 3; i++) {
      const top = 860 - i * 50; // each a bit lower
      tone.frequency.exponentialRampToValueAtTime(top * tune, start + (i + 0.45) * wail);
      tone.frequency.exponentialRampToValueAtTime(430 * tune, start + (i + 1) * wail);
    }
    tone.connect(level).connect(soft);
    tone.start(start);
    tone.stop(end + 0.05);
  });
}
