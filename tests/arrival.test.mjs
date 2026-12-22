// Tests for js/arrival.js: finishing a mission by being there. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { arrivedAt, dontCompleteAgain, gpsText, placesToGo } = await import('../js/arrival.js');
const { complete } = await import('../js/store.js');

const now = new Date();
const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12).toLocaleDateString('sv-SE');
const ME = { lat: 55.68, lng: 12.57, accuracy: 10 };
const meters = (m) => ({ lat: ME.lat + m / 111195, lng: ME.lng });
const mission = (id, m, more) => ({ id, ids: [id], category: 'other', reward: 100, dueDate: day(0), ...meters(m), ...more });

test('only an open mission of today with a place, within 100 m', () => {
  const at = (...missions) => { const places = placesToGo(missions, ME); return arrivedAt(places, ME)?.id; };
  assert.equal(at(mission('far', 101), mission('near', 99), mission('nearer', 40)), 'nearer');
  assert.equal(at(mission('a', 101)), undefined);
  for (const more of [{ dueDate: day(1) }, { dueDate: day(-1), overdue: true }, { dueDate: null }, { upcoming: true }, { lat: null }, { shift: { from: '00:00', to: '99:99' } }]) assert.equal(at(mission('a', 10, more)), undefined, JSON.stringify(more));
  complete(mission('finished', 10));
  assert.equal(at(mission('finished', 10)), undefined);
  assert.deepEqual(placesToGo([mission('a', 1)], null), []);
});

test('not when the iPhone is not sure where it is', () => {
  const places = placesToGo([mission('a', 10)], ME);
  assert.equal(arrivedAt(places, { ...ME, accuracy: 2000 }), null);
  assert.equal(arrivedAt(places, { ...ME, accuracy: null }).id, 'a');
  assert.equal(gpsText(places, { ...ME, accuracy: 2000 }), 'GPS not precise');
});

test('not again after I undid it, also under another id', () => {
  const twin = mission('b', 10, { ids: ['b', 'b2'] });
  dontCompleteAgain(['b2']);
  assert.equal(arrivedAt(placesToGo([twin], ME), ME), null);
  saved.set('missions.notByItself.v1', JSON.stringify({ day: '2020-01-01', ids: ['b'] }));
  assert.equal(arrivedAt(placesToGo([twin], ME), ME).id, 'b');
});

test('the chip on the map', () => {
  const text = (...list) => gpsText(placesToGo(list, ME), ME);
  assert.deepEqual([text(), text(mission('a', 301)), text(mission('a', 240)), text(mission('a', 2149))], ['', '', '240 m away', ''], 'only when a mission is close');
  const places = placesToGo([mission('a', 240)], ME);
  assert.equal(gpsText(places, { ...ME, accuracy: 60 }), 'Weak GPS signal');
  assert.equal(gpsText([], ME, { isOff: true }), 'GPS off');
  assert.equal(gpsText([], null), '', 'still looking for me');
});

// The search and the routes are given a place by whoever calls them, and search.js rounds it: tests/search.test.mjs and routes.test.mjs
test('nothing that uses the internet knows my position by itself', () => {
  const root = new URL('../js/', import.meta.url);
  for (const file of readdirSync(root)) {
    const code = readFileSync(new URL(file, root), 'utf8');
    if (!/\bfetch\(/.test(code)) continue;
    assert.doesNotMatch(code, /LastPosition|watchPosition|geolocation|state\.me|arrival\.js|geo\.js/, file);
  }
});
