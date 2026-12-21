// Tests for the safehouse (js/safehouse.js): the evening, the wake window and the alarm, which day a night counts
// for, the morning's objectives, and that recordings never leave the phone. The noise gate is in detector.test.mjs.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SAFEHOUSE, SLEEP_SOUNDS, WAKE_TONES } from '../js/config.js';
import {
  asleepText, bars, canGoOn, counts, cutOff, getChoices, hoursOf, isEvening, isOld, morningOf, nightDay, pausedText, plannedMinutes, shouldRing, sleepOf, step, wakeWindow,
} from '../js/safehouse.js';

process.env.TZ = 'Europe/Copenhagen';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
// A moment by the phone's clock, which is Copenhagen's in these tests
const at = (text) => new Date(text).getTime();
const MIN = 60000;

test('the card shows from 20:00 until 04:00', () => {
  const when = (clock) => isEvening(new Date(`2026-12-20T${clock}`));
  assert.deepEqual(['19:59', '20:00', '23:59', '00:00', '03:59', '04:00', '12:00'].map(when), [false, true, true, true, true, false, false]);
});

test('planned sleep runs past midnight', () => {
  assert.equal(plannedMinutes({ bedtime: '23:40', wakeFrom: '05:00' }), 320);
  assert.equal(plannedMinutes({ bedtime: '01:00', wakeFrom: '08:30' }), 450);
  assert.equal(plannedMinutes({ bedtime: '07:00', wakeFrom: '07:00' }), 0);
});

test('the wake window is the next one after going to sleep', () => {
  const night = wakeWindow(at('2026-12-20T23:41'), { wakeFrom: '05:00', wakeTo: '05:15' });
  assert.deepEqual(night, { from: at('2026-12-21T05:00'), to: at('2026-12-21T05:15') });
  const late = wakeWindow(at('2026-12-21T01:30'), { wakeFrom: '05:00', wakeTo: '05:15' });
  assert.equal(late.from, at('2026-12-21T05:00'), 'after midnight: the same morning');
  const across = wakeWindow(at('2026-12-20T22:00'), { wakeFrom: '23:50', wakeTo: '00:10' });
  assert.deepEqual(across, { from: at('2026-12-20T23:50'), to: at('2026-12-21T00:10') });
});

test('the alarm rings at the first sound in the window, or at its end', () => {
  const window = { from: at('2026-12-21T05:00'), to: at('2026-12-21T05:15') };
  assert.equal(shouldRing(at('2026-12-21T04:59'), window, at('2026-12-21T04:59')), false, 'a sound before the window');
  assert.equal(shouldRing(at('2026-12-21T05:03'), window, at('2026-12-21T04:59')), false, 'and it still was before');
  assert.equal(shouldRing(at('2026-12-21T05:03'), window, null), false, 'a quiet room waits');
  assert.equal(shouldRing(at('2026-12-21T05:03'), window, at('2026-12-21T05:02:50')), true, 'a sound in the window');
  assert.equal(shouldRing(at('2026-12-21T05:15'), window, null), true, 'the end of the window');
  assert.equal(shouldRing(at('2026-12-21T05:15'), null, null), false, 'without a window, never');
});

test('a night counts for the day it ends in Copenhagen, from an hour', () => {
  const night = { start: at('2026-12-20T23:41'), end: at('2026-12-21T05:04') };
  assert.equal(hoursOf(night), 5.38);
  assert.equal(nightDay(night), '2026-12-21');
  assert.equal(counts(night), true);
  assert.equal(counts({ start: at('2026-12-20T23:00'), end: at('2026-12-20T23:40') }), false);
  assert.equal(nightDay({ start: at('2026-12-21T01:00'), end: at('2026-12-21T09:00') }), '2026-12-21');
  // The script takes "2026-12-21.5.38": at most two decimals
  assert.match(`${nightDay(night)}.${hoursOf(night)}`, /^\d{4}-\d\d-\d\d\.\d{1,2}(?:\.\d{1,2})?$/);
});

test('the morning: three objectives and a medal', () => {
  const window = { from: at('2026-12-21T05:00'), to: at('2026-12-21T05:15') };
  const night = (end, sounds, rungAt = null) => ({ start: at('2026-12-20T23:41'), end: at(end), window, sounds, rungAt });
  const short = morningOf(night('2026-12-21T05:07', 3, at('2026-12-21T05:06')));
  assert.deepEqual(short.objectives.map((o) => o.passed), [false, true, true]);
  assert.deepEqual([short.passed, short.medal.id, short.woke, asleepText(short.hours)], [2, 'silver', '05:07', '5H 26M']);
  assert.equal(short.score, 49); // 5.43 h, between 4.5 h (35) and 5.5 h (50)
  const long = morningOf({ ...night('2026-12-21T07:10', 0), start: at('2026-12-20T23:00'), window: { from: at('2026-12-21T07:00'), to: at('2026-12-21T07:15') } });
  assert.equal(long.medal.id, 'gold');
  assert.equal(morningOf(night('2026-12-21T05:30', 9, at('2026-12-21T05:15'))).medal.id, 'none', 'slept in after the alarm, a loud night');
  assert.equal(morningOf(night('2026-12-21T05:30', SAFEHOUSE.quietSounds, null)).objectives[2].passed, true, `${SAFEHOUSE.quietSounds} sounds is still quiet`);
});

test('a night under an hour is cancelled: no medal, no objectives, no points, and no sleep to save', () => {
  const start = at('2026-12-20T23:41');
  const window = { from: at('2026-12-21T05:00'), to: at('2026-12-21T05:15') };
  for (const [after, sounds] of [[4000, 0], [25 * MIN, 3], [59 * MIN, 0]]) {
    const night = { start, end: start + after, window, sounds, rungAt: null };
    const m = morningOf(night);
    assert.deepEqual([m.counts, m.medal, m.objectives, m.passed, m.score, m.sounds], [false, null, [], 0, null, sounds]);
    assert.equal(sleepOf(night), null, 'nothing to save, so what was logged for that day stays');
  }
  assert.equal(asleepText(morningOf({ start, end: start + 4000, window, sounds: 0 }).hours), '0H 00M');
  const hour = { start, end: start + SAFEHOUSE.minHours * 60 * MIN, window, sounds: 0, rungAt: null };
  assert.deepEqual([morningOf(hour).counts, morningOf(hour).medal.id, morningOf(hour).objectives.length], [true, 'bronze', 3], 'from an hour, as before');
  assert.deepEqual(sleepOf(hour), { day: '2026-12-21', hours: 1 });
  // Also one that the app didn't see end
  assert.equal(sleepOf(cutOff({ start, lastSeen: start + 20 * MIN, window, status: 'open', gaps: [] })), null);
});

test('a cancelled night has its own screen, and the jingle is only for a night that counts', () => {
  const screen = read('js/safehouse-screen.js');
  const part = screen.slice(screen.indexOf('const cancelledPart'), screen.indexOf('const passedPart'));
  assert.match(part, /Night cancelled/);
  assert.doesNotMatch(part, /medal|objectives|score|mission-passed/i);
  assert.equal(screen.match(/playJingle\(\)/g).length, 1);
  assert.match(screen, /if \(m\.counts && canPlay\(\)\) playJingle\(\);/);
});

test('a night that was cut off goes on before the end of its window, and ends where the app last saw it after', () => {
  const night = { start: at('2026-12-20T23:41'), lastSeen: at('2026-12-21T03:12'), window: { from: at('2026-12-21T05:00'), to: at('2026-12-21T05:15') }, status: 'open', gaps: [] };
  assert.equal(canGoOn(night, at('2026-12-21T04:00')), true);
  assert.equal(canGoOn(night, at('2026-12-21T07:00')), false);
  const ended = cutOff(night);
  assert.deepEqual([ended.end, ended.cut, ended.status], [at('2026-12-21T03:12'), true, 'done']);
  assert.match(pausedText(ended), /closed at 03:12/);
  const paused = pausedText({ ...ended, cut: false, gaps: [{ from: at('2026-12-21T02:10'), to: at('2026-12-21T02:14') }, { from: 0, to: 4000 }] });
  assert.equal(paused, 'Recording paused 02:10–02:14, while the screen was off.', 'a few seconds isn’t worth saying');
});

test('the words never blame', () => {
  const window = { from: at('2026-12-21T05:00'), to: at('2026-12-21T05:15') };
  for (const [end, sounds] of [['2026-12-21T00:50', 40], ['2026-12-21T05:30', 0], ['2026-12-21T09:00', 12]]) {
    const m = morningOf({ start: at('2026-12-20T23:41'), end: at(end), window, sounds, rungAt: null });
    const words = [...m.objectives.map((o) => o.label), m.medal.label, pausedText({ end: at(end), gaps: [], cut: true })];
    for (const line of words) assert.doesNotMatch(line, /undefined|null|NaN|missed|failed|bad|should|only/i);
  }
});

test('old nights go, open ones never', () => {
  const now = at('2026-12-21T12:00');
  assert.equal(isOld({ status: 'done', start: now - 31 * 86400000 }, 30, now), true);
  assert.equal(isOld({ status: 'done', start: now - 29 * 86400000 }, 30, now), false);
  assert.equal(isOld({ status: 'open', start: now - 99 * 86400000 }, 30, now), false);
});

test('the choices have defaults, and ‹ › go round', () => {
  assert.deepEqual(getChoices(), SAFEHOUSE.defaults);
  assert.equal(step(SLEEP_SOUNDS, 'off', -1), 'fan');
  assert.equal(step(WAKE_TONES, 'synthwave', 1), 'rising');
  assert.equal(step(WAKE_TONES, 'nothing', 1), 'beep');
  assert.ok(Object.hasOwn(SLEEP_SOUNDS, SAFEHOUSE.defaults.sound) && Object.hasOwn(WAKE_TONES, SAFEHOUSE.defaults.tone));
  // The silence that ends a sound is always longer than the audio kept before it, or the tape would lose its end
  assert.ok(Math.min(...SAFEHOUSE.choices.silence) > Math.max(...SAFEHOUSE.choices.before));
});

test('the waveform: one bar for each part, from the room up', () => {
  const b = bars([-60, -60, -30, -40, -60], 5);
  assert.equal(b.length, 5);
  assert.equal(b[2], 1);
  assert.ok(b[0] === 0.15 && b[4] === 0.15);
  assert.equal(bars([], 4).length, 4);
});

test('recordings never leave the phone', () => {
  // Nothing that records or keeps them can send anything
  for (const file of ['js/night.js', 'js/night-db.js', 'js/tapes-screen.js', 'js/safehouse.js', 'js/safehouse-screen.js', 'js/tones.js', 'js/noise-gate.js']) {
    assert.doesNotMatch(read(file), /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|sync\.js/, file);
  }
  // sw.js never keeps a blob: address or the database
  assert.doesNotMatch(read('sw.js'), /indexedDB|blob:/);
  // Clips are only played from blob: addresses, which the policy allows for media and nothing more
  const page = read('index.html');
  assert.match(page, /media-src 'self' blob:;/);
  assert.doesNotMatch(page, /connect-src[^;]*blob:/);
});
