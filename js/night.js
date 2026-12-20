// The night in the safehouse: listens through the microphone and keeps only the moments with noise. No screen here;
// safehouse-screen.js shows it. Nothing of it leaves the phone: no fetch, no sync, and tests/safehouse.test.mjs checks.
//
// The microphone goes two ways. Through a 90 Hz high-pass into an analyser, read every 100 ms for the noise gate
// (noise-gate.js). And through a delay of a few seconds into a stream that MediaRecorder records from the moment the
// gate starts a sound, so each tape begins a few seconds before the noise. A tape is kept when the gate says `end`,
// and dropped on `discard`.
//
// iOS stops the microphone when the screen locks, so the screen stays on (Wake Lock), and the time it was hidden is a
// gap. When the microphone stops, the screen asks for a tap to turn it back on.
import { NoiseGate } from './noise-gate.js';
import { newId, saveClip, saveNight } from './night-db.js';
import { shouldRing, wakeWindow } from './safehouse.js';
import {
  alarmAudible, alarmState, audioContext, disarmAlarm, holdSession, nudgeAlarm, playSound, ringAlarm, soundOn, stopAlarm, stopSound, unlockAlarm,
} from './tones.js';

const STEP = 100;          // ms between readings
const SAVE_EVERY = 30000;  // the night is saved this often, so a cut-off one knows when it was last seen
const GAP_FROM = 5000;     // hidden this long is a gap
const BIN = 250;           // ms per level of the gate
const HEARD_BY = 1000;     // ms after ringing: nothing to hear by then asks for a tap
const MIC = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } };

let run = null;
let listener = () => {};
// Told about every reading: { level, threshold, state, sounds, ringing, silent, trouble, sound, audio }
export const onNight = (fn) => { listener = fn; };
export const isRecording = () => Boolean(run);
export const nightNow = () => run?.night || null;

export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);

// MediaRecorder on iOS makes MP4 (AAC), Chromium WebM (Opus)
function format() {
  if (!MediaRecorder.isTypeSupported) return '';
  return ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

function connect(stream, before) {
  const c = audioContext();
  const source = c.createMediaStreamSource(stream);
  const highpass = c.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 90;
  const analyser = c.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0;
  const mute = c.createGain(); // an analyser that leads nowhere isn't always run
  mute.gain.value = 0;
  source.connect(highpass).connect(analyser).connect(mute).connect(c.destination);
  const delay = c.createDelay(6);
  delay.delayTime.value = before;
  const out = c.createMediaStreamDestination();
  source.connect(delay).connect(out);
  return { source, highpass, analyser, mute, delay, out, samples: new Float32Array(analyser.fftSize) };
}
function disconnect(graph) {
  if (graph) for (const node of [graph.source, graph.highpass, graph.analyser, graph.mute, graph.delay]) try { node.disconnect(); } catch { /* gone */ }
}

// The loudness now, in dBFS
function levelOf(graph) {
  graph.analyser.getFloatTimeDomainData(graph.samples);
  let sum = 0;
  for (const x of graph.samples) sum += x * x;
  const rms = Math.sqrt(sum / graph.samples.length);
  return rms > 1e-7 ? 20 * Math.log10(rms) : -120;
}

async function keepAwake() {
  try {
    if (run && !run.wake && navigator.wakeLock && !document.hidden) {
      run.wake = await navigator.wakeLock.request('screen');
      run.wake.addEventListener('release', () => { if (run) run.wake = null; });
    }
  } catch { /* the screen may lock, and then the night has a gap */ }
}

/* ---------- The night ---------- */

// In the tap on SAVE & SLEEP, because iOS only gives the microphone and sound after one. `resume` is a night that
// was cut off and goes on. Throws when there's no microphone. The tap must call armAlarm() before this, while it is
// still a tap: this one waits for the microphone.
export async function startNight(choices, resume = null) {
  if (run) return run.night;
  holdSession('play-and-record');
  audioContext();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia(MIC); } catch (error) { disarmAlarm(); holdSession(null); throw error; }
  const now = Date.now();
  const night = resume
    ? { ...resume, gaps: [...(resume.gaps || []), { from: resume.lastSeen || now, to: now }], lastSeen: now }
    : {
      id: newId(), start: now, status: 'open', lastSeen: now, window: wakeWindow(now, choices), rungAt: null, gaps: [], sounds: 0,
      bedtime: choices.bedtime, wakeFrom: choices.wakeFrom, wakeTo: choices.wakeTo, sensitivity: choices.sensitivity,
    };
  run = {
    night, choices, stream, graph: connect(stream, choices.before), type: format(),
    gate: new NoiseGate({ sensitivity: choices.sensitivity, hangMs: choices.silence * 1000 }),
    clip: null, pending: [], lastStir: null, lastSave: now, wake: null, hiddenAt: null, trouble: null, level: -120,
  };
  watchMic(stream);
  await saveNight(night);
  keepAwake();
  if (choices.sound !== 'off') playSound(choices.sound);
  run.timer = setInterval(tick, STEP);
  tick();
  return night;
}

function watchMic(stream) {
  for (const track of stream.getAudioTracks()) {
    track.addEventListener('ended', () => {
      if (!run || run.stream !== stream || run.night.rungAt) return;
      run.trouble = 'mic';
      run.micGone ||= Date.now();
      cancelClip();
    });
  }
}

function tick() {
  if (!run) return;
  const now = Date.now();
  const { night, gate } = run;
  if (!night.rungAt && !run.trouble) {
    const level = levelOf(run.graph);
    run.level = level;
    for (const event of gate.push(level, now)) handle(event);
    if (gate.state === 'event' || (gate.state === 'idle' && level > gate.threshold())) run.lastStir = now;
    if (shouldRing(now, night.window, run.lastStir)) ring(now);
  } else if (!night.rungAt && night.window && now >= night.window.to) ring(now); // also without a microphone
  if (now - run.lastSave > SAVE_EVERY) {
    run.lastSave = now;
    night.lastSeen = now;
    saveNight(night).catch(() => {});
    nudgeAlarm();
  }
  listener(status());
}

const status = () => ({
  level: run.level, threshold: run.gate.threshold(), state: run.gate.state, sounds: run.night.sounds,
  ringing: Boolean(run.night.rungAt), trouble: run.trouble, sound: Boolean(soundOn()), window: run.night.window,
  silent: Boolean(run.ringingSince && Date.now() - run.ringingSince >= HEARD_BY && !alarmAudible()),
  audio: alarmState(),
});

/* ---------- Tapes ---------- */

function handle(event) {
  if (event.type === 'start' || event.type === 'split') startClip();
  else if (event.type === 'discard') cancelClip();
  else if (event.type === 'end') run.pending.push(endClip(event).catch((error) => console.warn('A tape was not saved', error)));
}

function startClip() {
  if (run.clip) cancelClip();
  let recorder;
  try { recorder = new MediaRecorder(run.graph.out.stream, { ...(run.type && { mimeType: run.type }), audioBitsPerSecond: 64000 }); } catch {
    try { recorder = new MediaRecorder(run.graph.out.stream); } catch { return; }
  }
  const clip = { recorder, chunks: [], startedAt: Date.now(), before: run.choices.before };
  recorder.ondataavailable = ({ data }) => { if (data?.size) clip.chunks.push(data); };
  clip.stopped = new Promise((done) => { recorder.onstop = done; });
  try { recorder.start(1000); } catch { return; }
  run.clip = clip;
}

function cancelClip() {
  const clip = run?.clip;
  if (!clip) return;
  run.clip = null;
  clip.recorder.ondataavailable = null;
  try { clip.recorder.stop(); } catch { /* stopped */ }
}

async function endClip(event) {
  const clip = run?.clip;
  if (!clip) return;
  run.clip = null;
  const { night } = run;
  const stoppedAt = Date.now();
  try { clip.recorder.stop(); } catch { /* stopped */ }
  await clip.stopped;
  if (!clip.chunks.length) return;
  const type = clip.recorder.mimeType || run?.type || 'audio/mp4';
  const bytes = await new Blob(clip.chunks, { type }).arrayBuffer();
  // The waveform lined up with the audio: the room before the sound, then the gate's levels, without the last few
  // seconds of them, which the delay keeps out of the tape.
  const floor = Math.round(event.floor);
  const lead = Math.max(0, Math.round((clip.before * 1000 - 300) / BIN));
  const body = event.levels.slice(0, Math.max(1, event.levels.length - Math.round((clip.before * 1000) / BIN)));
  const levels = [...Array(lead).fill(floor), ...body];
  night.sounds += 1;
  await saveClip({ id: newId(), nightId: night.id, at: clip.startedAt - clip.before * 1000, length: stoppedAt - clip.startedAt, mime: type, levels, peak: event.peak, bytes });
  await saveNight(night);
}

/* ---------- The alarm, the sound, the microphone ---------- */

// The tape so far is kept, the microphone goes off, and the tone plays as "playback" until I'M AWAKE. The session
// is held as "playback" first, before the microphone stops, so it never passes "ambient", which the silent switch
// mutes. endNight() lets go of it once the tone has stopped.
function ring(now) {
  const { night } = run;
  night.rungAt = now;
  run.ringingSince = Date.now();
  holdSession('playback');
  for (const event of run.gate.flush(now)) handle(event);
  cancelClip();
  stopMic();
  stopSound();
  ringAlarm(run.choices.tone);
  saveNight(night).catch(() => {});
}

// "Tap anywhere for sound": a tap gives the element and the AudioContext what they need
export function tapForSound() {
  if (run?.night.rungAt) unlockAlarm(run.choices.tone);
}

function stopMic() {
  disconnect(run.graph);
  run.stream.getTracks().forEach((track) => track.stop());
}

// The button in night mode. The gate starts again once the sound has faded, or it would record it.
export function toggleSound() {
  if (!run || run.night.rungAt) return;
  if (soundOn()) stopSound({ fade: true }); else playSound(run.choices.sound === 'off' ? 'brown' : run.choices.sound);
  setTimeout(() => { if (run && !run.night.rungAt) { cancelClip(); run.gate.reset(); } }, 2600);
  listener(status());
}

// In a tap, after iOS stopped the microphone
export async function restartMic() {
  if (!run || run.night.rungAt) return false;
  try {
    holdSession('play-and-record');
    const stream = await navigator.mediaDevices.getUserMedia(MIC);
    cancelClip();
    stopMic();
    run.stream = stream;
    run.graph = connect(stream, run.choices.before);
    run.gate.reset();
    watchMic(stream);
    audioContext();
    if (run.micGone) run.night.gaps.push({ from: run.micGone, to: Date.now() });
    run.micGone = null;
    run.trouble = null;
    keepAwake();
    return true;
  } catch { return false; }
}

// End night, or I'M AWAKE: the night as it's saved, with its end
export async function endNight() {
  const ending = run;
  if (!ending) return null;
  clearInterval(ending.timer);
  const now = Date.now();
  if (!ending.night.rungAt) for (const event of ending.gate.flush(now)) handle(event);
  cancelClip();
  await Promise.allSettled(ending.pending);
  if (!ending.night.rungAt) stopMic();
  stopSound();
  stopAlarm();
  try { await ending.wake?.release(); } catch { /* released */ }
  run = null;
  holdSession(null); // only now, with the tone stopped
  const night = { ...ending.night, end: now, lastSeen: now, status: 'done' };
  await saveNight(night);
  return night;
}

globalThis.document?.addEventListener('visibilitychange', () => {
  if (!run) return;
  if (document.hidden) { run.hiddenAt = Date.now(); return; }
  if (run.hiddenAt && Date.now() - run.hiddenAt > GAP_FROM) run.night.gaps.push({ from: run.hiddenAt, to: Date.now() });
  run.hiddenAt = null;
  audioContext();
  keepAwake();
  nudgeAlarm();
  const track = run.stream.getAudioTracks()[0];
  if (!run.night.rungAt && (!track || track.readyState === 'ended')) { run.trouble = 'mic'; run.micGone ||= Date.now(); }
  saveNight(run.night).catch(() => {});
});

/* ---------- The mic test in the settings ---------- */

// Reports the room's level and the trigger line every 100 ms until the function it returns is called
export async function testMic(sensitivity, report) {
  holdSession('play-and-record');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia(MIC); } catch (error) { holdSession(null); throw error; }
  const graph = connect(stream, 0);
  const gate = new NoiseGate({ sensitivity, warmMs: 1500 });
  const timer = setInterval(() => {
    const level = levelOf(graph);
    gate.push(level, Date.now());
    report({ level, threshold: gate.threshold(), state: gate.state });
  }, STEP);
  return () => {
    clearInterval(timer);
    disconnect(graph);
    stream.getTracks().forEach((track) => track.stop());
    holdSession(null);
  };
}
