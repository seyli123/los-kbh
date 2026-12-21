// Tests for js/search.js, with a made-up Photon. Every place here is made up. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const online = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: online });
const { askPhoton, clearRecent, createSearch, placesFrom, recentPlaces, rememberPlace } = await import('../js/search.js');

const feature = (name, more = {}, [lng, lat] = [12.5, 55.7]) => ({ geometry: { coordinates: [lng, lat] }, properties: { name, countrycode: 'DK', osm_key: 'shop', osm_value: 'supermarket', type: 'house', ...more } });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const near = { lat: 55.68123, lng: 12.57456 };

// Requests that wait until the test answers them
function searching() {
  const asked = [];
  const seen = [];
  const search = createSearch({
    onChange: ({ status, places }) => seen.push(status + (places?.length ? `:${places.map((p) => p.name)}` : '')),
    ask: (text, _, signal) => new Promise((resolve, reject) => {
      asked.push({ text, signal, answer: (...names) => resolve(names.map((name) => ({ name }))), fail: reject });
      signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
    }),
  });
  return { search, asked, seen };
}

test('from 3 letters, 300 ms after the last key', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { search, asked, seen } = searching();
  for (const text of ['m', 'mu', ' mu ']) search.type(text, near);
  mock.timers.tick(1000);
  assert.deepEqual([asked.length, seen], [0, ['short', 'short', 'short']]);
  search.type('mus', near);
  mock.timers.tick(299);
  search.type('musi', near);
  mock.timers.tick(299);
  assert.equal(asked.length, 0, 'the last key counts');
  mock.timers.tick(1);
  assert.deepEqual(asked.map((a) => a.text), ['musi']);
  mock.timers.reset();
});

test('typing on cancels the request before, and its answer never shows', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { search, asked, seen } = searching();
  search.type('muse', near);
  mock.timers.tick(300);
  search.type('museum', near);
  assert.ok(asked[0].signal.aborted, 'at once, not only when the next one goes out');
  mock.timers.tick(300);
  asked[1].answer('Museum of Hats');
  asked[0].answer('Muse Bar');
  await settle();
  assert.deepEqual(seen, ['searching', 'searching', 'found:Museum of Hats']);
  search.type('museum of', near);
  mock.timers.tick(300);
  search.stop(); // closed
  await settle();
  assert.ok(asked[2].signal.aborted);
  assert.equal(seen.at(-1), 'searching', 'nothing after closing');
  mock.timers.reset();
});

test('nothing found, no connection, and no answer each say so', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { search, asked, seen } = searching();
  const go = async (work) => { search.type('hats', near); mock.timers.tick(300); work(asked.at(-1)); await settle(); return seen.at(-1); };
  assert.equal(await go((a) => a.answer()), 'none');
  assert.equal(await go((a) => a.fail(new TypeError('Load failed'))), 'offline');
  assert.equal(await go((a) => a.fail(new Error('500'))), 'failed');
  assert.equal(await go(() => mock.timers.tick(8000)), 'failed', 'too slow');
  online.onLine = false;
  const before = asked.length;
  search.type('hats', near);
  mock.timers.tick(300);
  assert.deepEqual([seen.at(-1), asked.length], ['offline', before]);
  online.onLine = true;
  mock.timers.reset();
});

test('only a rounded position goes to Photon', async () => {
  let url;
  globalThis.fetch = async (address, options) => { url = new URL(address); assert.equal(options.credentials, 'omit'); return { ok: true, json: async () => ({ features: [feature('Hat Shop')] }) }; };
  const [place] = await askPhoton('hat & shop', near, new AbortController().signal);
  assert.deepEqual(Object.fromEntries(url.searchParams), { q: 'hat & shop', limit: '12', lang: 'en', lat: '55.68', lon: '12.57' });
  assert.equal(place.name, 'Hat Shop');
  globalThis.fetch = async () => ({ ok: false, status: 429 });
  await assert.rejects(askPhoton('hat', near), { code: 'server' });
});

test('up to 6 results, with an icon by type, and one for each place', () => {
  const places = placesFrom([
    feature('Hat Market', { street: 'Eksempelvej', postcode: '2200' }),
    feature('Hat Street', { osm_key: 'highway', osm_value: 'residential', type: 'street', postcode: '2200' }, [12.51, 55.7]),
    feature('Hat Street', { osm_key: 'highway', osm_value: 'tertiary', type: 'street', postcode: '2200' }, [12.52, 55.71]),
    feature('Hat Station', { osm_key: 'railway', osm_value: 'station', city: 'Hatville', country: 'Italy', countrycode: 'IT' }, [9, 45]),
    feature('Hat Station', { osm_key: 'railway', osm_value: 'stop', city: 'Hatville', country: 'Italy', countrycode: 'IT' }, [9.001, 45.001]),
    feature(undefined, { street: 'Eksempelvej', housenumber: '1', osm_key: 'building', osm_value: 'yes', city: 'Hatby' }, [12.6, 55.6]),
    feature('Market', {}, [1, 1]), feature('Café Hat', { osm_key: 'amenity', osm_value: 'cafe' }, [2, 2]), feature('Seventh', {}, [3, 3]),
    { geometry: null, properties: { name: 'Nowhere' } }, feature(undefined),
  ]);
  assert.deepEqual(places.map((p) => [p.name, p.type, p.icon, p.area]), [
    ['Hat Market', 'Supermarket', 'cart', 'Eksempelvej, Nørrebro'], ['Hat Street', 'Street', 'pin', 'Nørrebro'], ['Hat Station', 'Station', 'train', 'Hatville, Italy'],
    ['Eksempelvej 1', 'Address', 'house', 'Hatby'], ['Market', 'Supermarket', 'cart', ''], ['Café Hat', 'Cafe', 'utensils', ''],
  ]);
  assert.deepEqual(placesFrom(undefined), []);
});

test('the last 5 places I chose, the newest first and each once, until I clear them', () => {
  const place = (n) => ({ name: `Hat ${n}`, type: 'Shop', icon: 'pin', color: '#fff', area: '', lat: n, lng: n, extra: 'not kept' });
  for (const n of [1, 2, 3, 4, 5, 6, 3]) rememberPlace(place(n));
  assert.deepEqual(recentPlaces().map((p) => p.name), ['Hat 3', 'Hat 6', 'Hat 5', 'Hat 4', 'Hat 2']);
  assert.ok(!('extra' in recentPlaces()[0]));
  clearRecent();
  assert.deepEqual(recentPlaces(), []);
});
