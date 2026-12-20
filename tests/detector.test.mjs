// The noise gate of the safehouse's recorder (js/noise-gate.js): the 11 cases it was tested with as a
// stand-alone recorder, unchanged. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NoiseGate } from '../js/noise-gate.js';

// The same made-up jitter every time
function feeder() {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // segments: [seconds, level in dBFS, jitter]
  return (gate, segments) => {
    let t = 0;
    const events = [];
    for (const [seconds, level, jitter] of segments) {
      for (let i = 0; i < seconds * 10; i++) {
        t += 100;
        events.push(...gate.push(level + (random() - 0.5) * 2 * (jitter || 1.5), t));
      }
    }
    events.push(...gate.flush(t));
    return events;
  };
}
// One feeder for all cases, in this order, like the original
const run = feeder();
const kinds = (events) => events.map((e) => e.type).join(',');
const ends = (events) => events.filter((e) => e.type === 'end').length;

test('the noise gate', async (t) => {
  await t.test('a quiet room for 10 minutes gives nothing', () => {
    assert.equal(run(new NoiseGate(), [[600, -55, 1.5]]).length, 0);
  });

  await t.test('one snore of 4 s, 25 dB up, is one sound of about 4 s', () => {
    const events = run(new NoiseGate(), [[30, -55], [4, -30], [30, -55]]);
    assert.equal(kinds(events), 'start,end');
    const end = events.find((e) => e.type === 'end');
    assert.ok(end.peak > -34, 'the peak is kept');
    assert.ok(end.t1 - end.t0 > 3500 && end.t1 - end.t0 < 5000, `active for ${end.t1 - end.t0} ms`);
  });

  await t.test('a click shorter than 1.5 s is thrown away', () => {
    const events = run(new NoiseGate(), [[30, -55], [0.6, -25], [30, -55]]);
    assert.ok(!events.some((e) => e.type === 'end'), kinds(events));
  });

  await t.test('two sounds 3 s apart are one', () => {
    assert.equal(ends(run(new NoiseGate(), [[30, -55], [3, -30], [3, -55], [3, -30], [30, -55]])), 1);
  });

  await t.test('two sounds 20 s apart are two', () => {
    assert.equal(ends(run(new NoiseGate(), [[30, -55], [3, -30], [20, -55], [3, -30], [30, -55]])), 2);
  });

  await t.test('a fan switched on, 10 dB up, never starts one', () => {
    assert.equal(run(new NoiseGate(), [[60, -55], [600, -45]]).length, 0);
  });

  await t.test('a lasting step of 20 dB starts a few, then the room is used to it', () => {
    const n = ends(run(new NoiseGate(), [[60, -55], [900, -35]]));
    assert.ok(n >= 1 && n <= 4, `${n} sounds`);
  });

  await t.test('high catches a quieter sound that medium leaves', () => {
    const quiet = [[30, -55], [4, -45], [30, -55]];
    assert.equal(ends(run(new NoiseGate({ sensitivity: 'medium' }), quiet)), 0);
    assert.equal(ends(run(new NoiseGate({ sensitivity: 'high' }), quiet)), 1);
  });

  await t.test('a bump under −62 dBFS in a dead-silent room is nothing', () => {
    assert.equal(run(new NoiseGate(), [[30, -90, 0.5], [4, -70, 0.5], [30, -90, 0.5]]).length, 0);
  });

  await t.test('a very long sound is split', () => {
    assert.ok(ends(run(new NoiseGate({ maxEventMs: 20000 }), [[30, -55], [50, -30], [30, -55]])) >= 2);
  });

  await t.test('flush ends a sound that is still going', () => {
    assert.ok(run(new NoiseGate(), [[30, -55], [10, -30]]).some((e) => e.type === 'end'));
  });
});
