// Tests for js/queue.js: what shows when I open the app, one at a time and in one order.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SKIP_FROM, createQueue } from '../js/queue.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ORDER = ['salary', 'cleared', 'busted', 'recap', 'heist', 'offers'];

// A stand-in for app.js: `due` is what there is to show, closing one marks it as seen for good.
function app(due, { after = [] } = {}) {
  const open = { id: null, canSkip: null };
  const log = [];
  const waiting = new Set([...due, ...after]);
  const state = { isFree: true, bustedDay: false };
  const step = (id) => ({
    id, after: after.includes(id), quiet: id === 'payday',
    due: () => (waiting.has(id) ? [id] : []),
    canShow: () => state.isFree,
    isOpen: () => open.id === id,
    show: (keys, { canSkip }) => { assert.equal(open.id, null, 'two at once'); open.id = id; open.canSkip = canSkip; log.push(id); if (id === 'busted') waiting.delete(id); },
    close: () => { open.id = null; }, // SKIP ALL: it's still due
    ...(id === 'busted' && { skip: () => waiting.delete(id) }),
  });
  const queue = createQueue(['payday', ...ORDER, ...after].map(step));
  return { queue, open, log, waiting, state, close() { waiting.delete(open.id); open.id = null; queue.next(); } };
}

test('every combination: in order, one at a time, each once, and SKIP ALL from 3', () => {
  for (let mask = 0; mask < 2 ** ORDER.length; mask++) {
    const due = ORDER.filter((_, i) => mask & (2 ** i));
    const a = app(due, { after: ['boss'] });
    a.queue.next();
    while (a.open.id && a.open.id !== 'boss') {
      a.queue.next(); // another sync: nothing on top of it
      assert.equal(a.open.canSkip, due.length >= SKIP_FROM, `${due} at ${a.open.id}`);
      assert.ok(a.queue.isWaiting());
      a.close();
    }
    assert.ok(!a.queue.isWaiting());
    assert.deepEqual(a.log, [...due, 'boss'], 'BOSS DEFEATED is last');
  }
});

test('SKIP ALL: nothing more this time, everything the next time, except BUSTED', () => {
  for (const at of ORDER.keys()) {
    const a = app(ORDER);
    a.queue.next();
    for (let i = 0; i < at; i++) a.close();
    a.queue.skipAll();
    a.queue.next();
    assert.equal(a.open.id, null);
    assert.ok(!a.queue.isWaiting());
    a.log.length = 0;
    a.queue.begin();
    a.queue.next();
    while (a.open.id) a.close();
    assert.deepEqual(a.log, ORDER.slice(at).filter((id) => id !== 'busted'), `skipped at ${ORDER[at]}`);
  }
});

test('never the same one twice in one opening, also when it stays due', () => {
  const a = app(['offers']);
  a.queue.next();
  a.open.id = null; // closed, but not marked as seen
  a.queue.next();
  assert.deepEqual(a.log, ['offers']);
});

test('waits while something else is open, and what comes in later still shows', () => {
  const a = app(['recap'], { after: ['boss'] });
  a.state.isFree = false;
  a.queue.next();
  assert.deepEqual(a.log, []);
  assert.ok(a.queue.isWaiting(), 'so an arrival waits too');
  a.state.isFree = true;
  a.queue.next();
  a.waiting.add('cleared');
  a.close();
  assert.deepEqual(a.log, ['recap', 'cleared']);
  a.close();
  assert.deepEqual(a.log, ['recap', 'cleared', 'boss']);
});

test('the PAYDAY banner goes first and doesn’t count for SKIP ALL', () => {
  const a = app(['payday', 'cleared', 'recap']);
  a.queue.next();
  assert.equal(a.open.id, 'payday');
  a.close();
  assert.deepEqual([a.open.id, a.open.canSkip], ['cleared', false]);
});

test('a new version that reloads the app by itself doesn’t bring back what I skipped', () => {
  const a = app(ORDER);
  a.queue.next();
  a.queue.skipAll();
  const b = app(ORDER);
  b.queue.restore(a.queue.save());
  b.queue.next();
  assert.deepEqual(b.log, []);
  for (const odd of [undefined, null, 'x', {}]) b.queue.restore(odd);
});

/* ---------- Battery ---------- */

test('every endless animation waits while nobody can see it', () => {
  const css = read('css/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const listed = css.match(/([^{}]+)\{\s*animation-play-state: var\(--motion, running\);/)[1].split(',').map((s) => s.trim());
  const endless = [...css.matchAll(/([^{}]+)\{[^{}]*\binfinite\b[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(endless.length > 8);
  for (const selector of endless) assert.ok(listed.includes(selector), `${selector} has an endless animation and isn’t in the list`);
});

test('timers that repeat go through every.js, except the ones that end by themselves or work at night', () => {
  const allowed = { 'every.js': 1, 'radio.js': 1, 'night.js': 2, 'tones.js': 1 };
  for (const file of ['app', 'safehouse-screen', ...['screen', 'menu', 'me', 'cash', 'heists', 'map', 'radio', 'safehouse', 'looks', 'connection', 'first', 'parts'].map((name) => `settings-${name}`), 'recap-screen', 'effects', 'boss-screen', 'heist-screen', 'offers', 'cleared', 'wanted-screen', 'radio-screen', 'tapes-screen', 'update', 'map', 'images']) {
    assert.ok(!read(`js/${file}.js`).includes('setInterval('), `${file}.js`);
  }
  for (const [file, most] of Object.entries(allowed)) assert.ok(read(`js/${file}`).split('setInterval(').length - 1 <= most, file);
});
