// Tests for the alarm on silent (js/night.js and js/tones.js): ring() goes from "play-and-record" straight to
// "playback", before the microphone stops, and never through "ambient", which the silent switch mutes. "ambient"
// only comes back after I'M AWAKE, with the tone stopped. The real night runs here, with a fake microphone, Web
// Audio, <audio> element and IndexedDB, all made up in this file.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const log = []; // what happened, in order: "session playback", "mic stopped", "tone on", ...
const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));

/* ---------- The fake browser ---------- */

let sessionType = 'auto';
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
const node = (extra = {}) => ({ connect: (next) => next, disconnect() {}, ...extra });
class FakeContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 22050; this.destination = node(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createMediaStreamSource() { return node(); }
  createBiquadFilter() { return node({ frequency: param(), type: '' }); }
  createAnalyser() { return node({ fftSize: 2048, getFloatTimeDomainData() {} }); }
  createGain() { return node({ gain: param() }); }
  createDelay() { return node({ delayTime: param() }); }
  createMediaStreamDestination() { return node({ stream: {} }); }
  createOscillator() {
    return node({ frequency: param(), type: '', start: () => { if (this instanceof AudioContextFake) log.push('tone on'); }, stop() {} });
  }
  createBufferSource() { return node({ start() {}, stop() {} }); }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
}
class AudioContextFake extends FakeContext {}
class OfflineFake extends FakeContext {
  constructor(channels, length, rate) { super(); this.length = length; this.sampleRate = rate; }
  startRendering() { return Promise.resolve({ sampleRate: this.sampleRate, getChannelData: () => new Float32Array(this.length) }); }
}
class AudioFake {
  constructor() { this.paused = true; this.muted = false; this.currentTime = 0; this.loop = false; AudioFake.made.push(this); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; log.push('audio paused'); }
  load() {}
  setAttribute() {}
  removeAttribute() {}
  addEventListener() {}
}
AudioFake.made = [];

const track = { readyState: 'live', stop: () => { track.readyState = 'ended'; log.push('mic stopped'); }, addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    audioSession: { get type() { return sessionType; }, set type(value) { sessionType = value; log.push(`session ${value}`); } },
    mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [track], getTracks: () => [track] }) },
  },
});
globalThis.AudioContext = AudioContextFake;
globalThis.OfflineAudioContext = OfflineFake;
globalThis.MediaRecorder = class { static isTypeSupported() { return false; } start() {} stop() {} };
globalThis.document = { hidden: false, querySelector: () => null, addEventListener() {} };

// IndexedDB: enough for saveNight
const request = (result) => { const r = { result }; setTimeout(() => r.onsuccess?.()); return r; };
globalThis.indexedDB = {
  open() {
    const db = {
      createObjectStore: () => ({ createIndex() {} }),
      transaction() {
        const t = { objectStore: () => ({ put: () => { setTimeout(() => t.oncomplete?.()); return {}; } }) };
        return t;
      },
    };
    const r = request(db);
    return r;
  },
};

const { startNight, endNight, nightNow } = await import('../js/night.js');
const { armAlarm } = await import('../js/tones.js');
const { SAFEHOUSE } = await import('../js/config.js');

// A night cut off earlier whose wake window is over: the first reading rings
const overdue = () => {
  const now = Date.now();
  return { id: `test-${now}`, start: now - 8 * 3600000, status: 'open', lastSeen: now - 60000, window: { from: now - 120000, to: now - 1000 }, rungAt: null, gaps: [], sounds: 0 };
};
const choices = { ...SAFEHOUSE.defaults };

function checkOrder(steps) {
  const start = steps.indexOf('session play-and-record');
  const playback = steps.indexOf('session playback');
  const mic = steps.indexOf('mic stopped');
  assert.ok(start >= 0, 'the night records as play-and-record');
  assert.ok(playback > start, 'the alarm is playback');
  assert.ok(playback < mic, 'playback is held before the microphone stops');
  const ringing = steps.slice(start, steps.indexOf('ended'));
  assert.ok(!ringing.includes('session ambient'), `never ambient from the night to I'M AWAKE: ${ringing.join(', ')}`);
  const sessions = ringing.filter((step) => step.startsWith('session'));
  assert.deepEqual(sessions, ['session play-and-record', 'session playback'], 'straight from one to the other');
}

test('ring() never sets ambient, and lets go only after the tone stopped (Web Audio)', async () => {
  log.length = 0;
  globalThis.Audio = undefined; // no <audio> element: the Web Audio tone rings
  await startNight(choices, overdue());
  const rang = Boolean(nightNow()?.rungAt);
  await wait(20);
  const whileRinging = sessionType;
  log.push('ended');
  await endNight(); // before any assert, or a failure leaves the night's timer running
  assert.ok(rang, 'it rang');
  assert.ok(log.includes('tone on'));
  assert.equal(whileRinging, 'playback', 'still playback while it rings');
  checkOrder(log);
  assert.equal(log.at(-1), 'session ambient', 'ambient again only after I’M AWAKE');
});

test('the <audio> element plays muted all night, and the alarm unmutes it from the start', async () => {
  log.length = 0;
  AudioFake.made.length = 0;
  sessionType = 'auto';
  track.readyState = 'live';
  globalThis.Audio = AudioFake;
  armAlarm(choices.tone); // in the tap
  const el = AudioFake.made[0];
  assert.ok(el && !el.paused && el.muted && el.loop, 'started in the tap, muted and looping');
  await wait(20); // the tone is made and swapped in
  assert.match(el.src, /^blob:/);
  assert.ok(el.muted && !el.paused, 'still muted');
  el.currentTime = 42;
  await startNight(choices, overdue());
  const rang = Boolean(nightNow()?.rungAt);
  const ringing = [el.muted, el.currentTime, el.paused];
  log.push('ended');
  await endNight();
  assert.ok(rang, 'it rang');
  assert.deepEqual(ringing, [false, 0, false], 'unmuted, from the start');
  assert.ok(!log.includes('tone on'), 'the element rings, so Web Audio doesn’t play the same tone over it');
  checkOrder(log);
  assert.ok(el.paused && log.indexOf('audio paused') < log.lastIndexOf('session ambient'), 'the element stops before ambient');
});

test('ring() holds playback before it stops the microphone, in the code too', () => {
  const source = readFileSync(new URL('../js/night.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('function ring('), source.indexOf('\n}\n', source.indexOf('function ring(')));
  assert.doesNotMatch(body, /ambient|holdSession\(null\)/);
  assert.ok(body.indexOf("holdSession('playback')") >= 0 && body.indexOf("holdSession('playback')") < body.indexOf('stopMic()'));
});
