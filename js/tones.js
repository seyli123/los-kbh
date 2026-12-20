// The safehouse's sounds, all made here with Web Audio: no files, and nothing from a game. Sleep sounds (brown, pink
// and white noise, rain, ocean, a fan) with a timer, and four wake-up tones that keep going until I'm awake.
//
// iOS: Web Audio follows the silent switch as "ambient", which is what effects.js wants for PAYDAY and the jingle.
// The alarm must ring on silent, so the night is "play-and-record" and a tone, a sound or a tape is "playback"
// (navigator.audioSession, Safari 16.4 and later). Without it, iOS decides: while the microphone is on it usually
// ignores the switch, after that Web Audio is muted by it. Back to "ambient" when it's quiet again.
import { SAFEHOUSE } from './config.js';

let context = null;
export function audioContext() {
  context ||= new AudioContext();
  if (context.state !== 'running') context.resume().catch(() => {});
  return context;
}
export function useSession(type) {
  try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* iOS decides */ }
}
// While the night records, it keeps "play-and-record", whatever else starts or stops
let held = null;
export function holdSession(type) {
  held = type;
  if (type) useSession(type); else quiet();
}

/* ---------- Sleep sounds ---------- */

// 6 seconds that loop, with a short crossfade so the loop can't be heard
function noise(kind) {
  const c = audioContext();
  const length = c.sampleRate * 6;
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const d = buffer.getChannelData(channel);
    let [b0, b1, b2, b3, b4, b5, b6, last] = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.5;
      else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { // pink, after Paul Kellet
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    }
    const fade = Math.floor(c.sampleRate * 0.25);
    for (let k = 0; k < fade; k++) d[k] = d[k] * (k / fade) + d[length - fade + k] * (1 - k / fade);
  }
  return buffer;
}

// What each sound is made of: a noise, filters, a slow swell for waves, a hum for the fan
const SOUNDS = {
  brown: { base: 'brown' },
  pink: { base: 'pink' },
  white: { base: 'white' },
  rain: { base: 'pink', highpass: 500, lowpass: 7000 },
  ocean: { base: 'brown', lowpass: 1400, swell: 0.09 },
  fan: { base: 'brown', lowpass: 600, hum: 50 },
};

let playing = null; // { key, source, gain, extra, timer }
export const soundOn = () => playing?.key || null;

// Fades in over 2 seconds, and out by itself after `minutes`
export function playSound(key, { volume = SAFEHOUSE.soundVolume, minutes = SAFEHOUSE.soundMinutes } = {}) {
  stopSound();
  const recipe = SOUNDS[key];
  if (!recipe) return;
  useSession(held || 'playback');
  const c = audioContext();
  const source = c.createBufferSource();
  source.buffer = noise(recipe.base);
  source.loop = true;
  let node = source;
  for (const type of ['highpass', 'lowpass']) {
    if (!recipe[type]) continue;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = recipe[type];
    node = node.connect(filter);
  }
  const gain = c.createGain();
  gain.gain.value = 0;
  const extra = [];
  if (recipe.swell) { // waves: the level rises and falls about every 11 seconds
    const swell = c.createGain();
    swell.gain.value = 0.5;
    const wave = c.createOscillator();
    wave.frequency.value = recipe.swell;
    const depth = c.createGain();
    depth.gain.value = 0.45;
    wave.connect(depth).connect(swell.gain);
    node.connect(swell).connect(gain);
    wave.start();
    extra.push(wave);
  } else node.connect(gain);
  if (recipe.hum) {
    const hum = c.createOscillator();
    hum.frequency.value = recipe.hum;
    const level = c.createGain();
    level.gain.value = 0.05;
    hum.connect(level).connect(gain);
    hum.start();
    extra.push(hum);
  }
  gain.connect(c.destination);
  source.start();
  gain.gain.linearRampToValueAtTime(volume, c.currentTime + 2);
  const timer = minutes ? setTimeout(() => stopSound({ fade: true, then: onFaded }), minutes * 60000) : 0;
  playing = { key, source, gain, extra, timer };
}

// Told when a sleep sound faded out by its timer, so the night's button can say so
let onFaded = () => {};
export const whenFaded = (listener) => { onFaded = listener; };

export function stopSound({ fade = false, then = () => {} } = {}) {
  if (!playing) return;
  const { source, gain, extra, timer } = playing;
  playing = null;
  clearTimeout(timer);
  then();
  const end = () => { try { source.stop(); extra.forEach((o) => o.stop()); gain.disconnect(); } catch { /* gone */ } quiet(); };
  if (!fade) { end(); return; }
  const c = audioContext();
  gain.gain.cancelScheduledValues(c.currentTime);
  gain.gain.setTargetAtTime(0, c.currentTime, 4);
  setTimeout(end, 15000);
}

/* ---------- Wake-up tones ---------- */

// One cycle of each, from the moment `at`; it returns how long the cycle is, in seconds. `n` counts the cycles.
function note(c, out, { frequency, at, length, type = 'sine', level = 1, attack = 0.015 }) {
  const tone = c.createOscillator();
  const gain = c.createGain();
  tone.type = type;
  tone.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(gain).connect(out);
  tone.start(at);
  tone.stop(at + length + 0.05);
}
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

const TONES = {
  // Soft beeps that get louder, over 90 seconds
  rising: {
    from: 0.04, to: 0.9, over: 90,
    cycle(c, out, at, n) {
      note(c, out, { frequency: [660, 880, 740][n % 3], at, length: 0.4, attack: 0.05 });
      return 0.9;
    },
  },
  // An alarm clock: four quick beeps, then a breath
  beep: {
    from: 0.3, to: 0.9, over: 30,
    cycle(c, out, at) {
      for (let i = 0; i < 4; i++) note(c, out, { frequency: 1000, at: at + i * 0.18, length: 0.09, type: 'square', level: 0.35, attack: 0.004 });
      return 1.6;
    },
  },
  // A bell-like trill, twice, then a pause, like a phone
  ring: {
    from: 0.25, to: 0.9, over: 30,
    cycle(c, out, at) {
      for (const burst of [0, 0.55]) {
        for (let i = 0; i < 9; i++) note(c, out, { frequency: i % 2 ? 1320 : 1100, at: at + burst + i * 0.045, length: 0.06, type: 'triangle', level: 0.6, attack: 0.003 });
      }
      return 2.6;
    },
  },
  // An arpeggio over Am, F, C and G, with a bass on every beat and an echo
  synthwave: {
    from: 0.12, to: 0.8, over: 60,
    chords: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]],
    pattern: [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1],
    cycle(c, out, at, n) {
      const sixteenth = 60 / 112 / 4;
      const chord = this.chords[n % 4];
      this.pattern.forEach((i, k) => note(c, out.lead, { frequency: midi(chord[i] + 12), at: at + k * sixteenth, length: sixteenth * 1.8, type: 'sawtooth', level: 0.22, attack: 0.008 }));
      for (let beat = 0; beat < 4; beat++) note(c, out, { frequency: midi(chord[0] - 12), at: at + beat * 4 * sixteenth, length: sixteenth * 3, type: 'triangle', level: 0.7 });
      return 16 * sixteenth;
    },
    // The lead goes through a soft filter and an echo
    wire(c, out) {
      const lead = c.createBiquadFilter();
      lead.type = 'lowpass';
      lead.frequency.value = 2400;
      const echo = c.createDelay(1);
      echo.delayTime.value = (60 / 112) * 0.75;
      const back = c.createGain();
      back.gain.value = 0.3;
      lead.connect(out);
      lead.connect(echo).connect(back).connect(echo);
      back.connect(out);
      return Object.assign(out, { lead });
    },
  },
};

let ringing = null; // { master, timer, stopAt }
export const toneOn = () => Boolean(ringing);

// Until stopTone(). `preview`: one short go at a fixed level, for picking one in Save game.
export function startTone(key, { preview = false } = {}) {
  stopTone();
  const tone = TONES[key] || TONES.rising;
  useSession(held || 'playback');
  const c = audioContext();
  const master = c.createGain();
  master.connect(c.destination);
  const start = c.currentTime + 0.05;
  if (preview) master.gain.value = 0.5;
  else {
    master.gain.setValueAtTime(tone.from, start);
    master.gain.linearRampToValueAtTime(tone.to, start + tone.over);
  }
  const out = tone.wire ? tone.wire(c, master) : Object.assign(master, { lead: master });
  let at = start;
  let n = 0;
  const ahead = () => { // a second ahead, so a busy page can't make it stutter
    while (at < c.currentTime + 1) at += tone.cycle(c, out, at, n++);
  };
  ahead();
  ringing = { master, timer: setInterval(ahead, 250), preview };
  if (preview) ringing.stopAt = setTimeout(stopTone, 4200);
}

export function stopTone() {
  if (!ringing) return;
  clearInterval(ringing.timer);
  clearTimeout(ringing.stopAt);
  const { master } = ringing;
  ringing = null;
  try { master.gain.cancelScheduledValues(0); master.gain.value = 0; master.disconnect(); } catch { /* gone */ }
  quiet();
}

// Nothing of ours is playing any more: the silent switch counts again, like for the rest of the app
export function quiet() {
  if (held) useSession(held);
  else if (!ringing && !playing && !document.querySelector('audio[data-tape]:not([data-paused])')) useSession('ambient');
}
