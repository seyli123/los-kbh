// Tests for js/sun.js and js/cutout.js. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutOut } from '../js/cutout.js';
import { skyNow, sunTimes } from '../js/sun.js';

test('knows sunrise and sunset in Copenhagen', () => {
  const clock = (date) => date.toLocaleTimeString('en-GB', { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit' });
  const minutes = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
  for (const [day, sunrise, sunset] of [['2026-12-21', '08:37', '15:38'], ['2026-06-21', '04:25', '21:58'], ['2026-03-20', '06:11', '18:21']]) {
    const times = sunTimes(new Date(`${day}T12:00:00Z`));
    assert.ok(Math.abs(minutes(clock(times.sunrise)) - minutes(sunrise)) <= 4, `${day} ${clock(times.sunrise)}`);
    assert.ok(Math.abs(minutes(clock(times.sunset)) - minutes(sunset)) <= 4, `${day} ${clock(times.sunset)}`);
  }
});

test('picks the skyline by the sun', () => {
  const at = (time) => skyNow(new Date(`2026-12-21T${time}:00+01:00`));
  assert.deepEqual(['03:00', '07:30', '07:45', '09:30', '09:45', '14:30', '14:45', '16:30', '16:45', '23:59'].map(at),
    ['night', 'night', 'sunrise', 'sunrise', 'day', 'day', 'sunset', 'sunset', 'night', 'night']);
});

test('cuts out a plain dark background, and nothing inside the character', () => {
  const size = 20;
  const make = (background, alpha = 255) => {
    const data = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const [x, y] = [i % size, Math.floor(i / size)];
      const isBody = x >= 5 && x < 15 && y >= 5;
      const isShirt = x >= 8 && x < 12 && y >= 10 && y < 14; // as dark as the background
      data.set(isBody && !isShirt ? [200, 150, 120, 255] : isShirt ? [13, 10, 20, 255] : [...background, alpha], i * 4);
    }
    return data;
  };
  const alphaAt = (data, x, y) => data[(y * size + x) * 4 + 3];
  const dark = make([15, 11, 19]);
  assert.ok(cutOut(dark, size, size));
  assert.deepEqual([alphaAt(dark, 0, 0), alphaAt(dark, 3, 18), alphaAt(dark, 10, 7), alphaAt(dark, 10, 12)], [0, 0, 255, 255]);
  for (const other of [make([90, 140, 200]), make([13, 10, 20], 0)]) {
    const before = [...other];
    assert.ok(!cutOut(other, size, size));
    assert.deepEqual([...other], before);
  }
});
