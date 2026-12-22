// Tests for the routes: js/routing.js (openrouteservice) and js/routes.js, with made-up answers and places. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { mock, test } from 'node:test';

const saved = new Map([['missions.settings.v1', JSON.stringify({ mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'k'.repeat(20) })]]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const online = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: online });
const { askRoute, routeFrom, routeKey, setRouteKey } = await import('../js/routing.js');
const { arrivalTime, forgetRoutes, getRoute, isDemoRoute, keptRoute, lastMode, mapsLink, minutesText, setLastMode } = await import('../js/routes.js');
const { DEMO_ROUTES } = await import('../js/demo-route.js');
const { ROUTES } = await import('../js/config.js');

const A = { lat: 55.700001234, lng: 12.5 };
const B = { lat: 55.71, lng: 12.51 };
const STOP = { lat: 55.705, lng: 12.505 };
const MADE_UP = 'made-up-key-for-tests';
const step = (type, from, name = '-') => ({ type, name, distance: 10, duration: 3, instruction: 'x', way_points: [from, from + 1] });
const answer = { features: [{
  geometry: { type: 'LineString', coordinates: [[12.5, 55.7, 4], [12.505, 55.7], [12.505, 55.705], [12.51, 55.71]] },
  properties: { summary: { distance: 1500, duration: 360 }, segments: [{ steps: [step(11, 0, 'Eksempelvej'), step(0, 1, 'Hatgade'), step(10, 2)] }, { steps: [step(11, 2), step(1, 2, 'Hat Street'), step(10, 3)] }] },
}] };
const asked = [];
const answering = (status = 200, body = answer) => {
  asked.length = 0;
  globalThis.fetch = async (url, options) => { asked.push({ url, ...options, body: JSON.parse(options.body) }); return { ok: status === 200, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body) }; };
};
const problem = async (work) => { try { await work(); return null; } catch (error) { return error.code; } };

test('what is asked: the places, the key in the header, and nothing else', async () => {
  setRouteKey(`  ${MADE_UP}\n`);
  answering();
  const route = await askRoute('bike', [A, STOP, B]);
  const [{ url, method, headers, body, credentials }] = asked;
  assert.equal(url, 'https://api.heigit.org/openrouteservice/v2/directions/cycling-regular/geojson');
  assert.deepEqual([method, credentials, headers], ['POST', 'omit', { Authorization: MADE_UP, 'Content-Type': 'application/json' }]);
  assert.deepEqual(body, { coordinates: [[12.5, 55.7], [12.505, 55.705], [12.51, 55.71]], instructions: true, language: 'en' });
  assert.deepEqual([route.meters, route.seconds, route.line[0]], [1500, 360, [12.5, 55.7]]);
  assert.deepEqual(route.steps, [{ type: 11, at: 0, name: 'Eksempelvej' }, { type: 0, at: 1, name: 'Hatgade' }, { type: 10, at: 2, name: '', isStop: true }, { type: 1, at: 2, name: 'Hat Street' }, { type: 10, at: 3, name: '' }]);
  assert.deepEqual(Object.values(ROUTES.modes).map((m) => m.profile), ['cycling-regular', 'driving-car', 'foot-walking']);
});

test('every way it can fail', async () => {
  setRouteKey('');
  answering();
  assert.equal(await problem(() => askRoute('bike', [A, B])), 'no-key');
  assert.equal(asked.length, 0, 'nothing is asked without a key');
  setRouteKey('nøgle');
  assert.equal(await problem(() => askRoute('bike', [A, B])), 'key');
  assert.equal(asked.length, 0);
  setRouteKey(MADE_UP);
  for (const [status, body, code] of [
    [401, { error: 'Authorization field missing' }, 'key'], [403, { error: 'Access to this API has been disallowed' }, 'key'], [403, { error: 'Quota exceeded' }, 'quota'],
    [429, { error: 'Rate limit exceeded' }, 'busy'], [429, { error: 'Quota exceeded' }, 'quota'],
    [404, { error: { code: 2009, message: 'Route could not be found' } }, 'none'], [404, { error: { code: 2010, message: 'Could not find routable point' } }, 'none'],
    [400, { error: { code: 2004, message: 'The approximated route distance must not be greater' } }, 'far'], [400, { error: { code: 2012 } }, 'server'],
    [500, 'not json', 'server'], [410, { error: 'Deprecated' }, 'server'], [200, { features: [] }, 'none'], [200, 'not json', 'none'],
  ]) {
    answering(status, body);
    assert.equal(await problem(() => askRoute('bike', [A, B])), code, `${status} ${JSON.stringify(body)}`);
  }
  globalThis.fetch = async () => { throw new TypeError('Load failed'); };
  assert.equal(await problem(() => askRoute('bike', [A, B])), 'offline');
  online.onLine = false;
  answering();
  assert.equal(await problem(() => askRoute('bike', [A, B])), 'offline');
  assert.equal(asked.length, 0);
  online.onLine = true;
});

test('too slow is an error, and a closed sheet stops the request', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.fetch = (_, { signal }) => new Promise((_resolve, reject) => { signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))); });
  const slow = problem(() => askRoute('bike', [A, B]));
  mock.timers.tick(ROUTES.timeoutMs);
  assert.equal(await slow, 'server');
  const mine = new AbortController();
  const closed = problem(() => askRoute('bike', [A, B], mine.signal));
  mine.abort();
  assert.equal(await closed, 'stopped');
  mock.timers.reset();
});

test('the same route again within 5 minutes, when I’ve hardly moved', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-14T10:00:00Z') });
  answering();
  forgetRoutes();
  const get = (from = A, more = {}, mode = 'bike') => getRoute(mode, from, B, more);
  await get();
  await get({ lat: A.lat + 0.0003, lng: A.lng }); // 33 m
  assert.equal(asked.length, 1);
  await get({ lat: A.lat + 0.001, lng: A.lng }); // 111 m
  assert.equal(asked.length, 2);
  await get({ lat: A.lat + 0.001, lng: A.lng }, { isNew: true });
  await get(undefined, {}, 'walk');
  await get({ lat: A.lat + 0.001, lng: A.lng }, { via: STOP });
  assert.equal(asked.length, 5, 'off route, another way to go, and a stop are new ones');
  mock.timers.tick(5 * 60000 + 1);
  await get({ lat: A.lat + 0.001, lng: A.lng });
  assert.equal(asked.length, 6);
  answering(500, {});
  await problem(() => get({ lat: 50, lng: 10 }));
  await problem(() => get({ lat: 50, lng: 10 }));
  assert.equal(asked.length, 2, 'an error isn’t kept');
  mock.timers.reset();
});

test('a route I have already, to draw before I leave: never a request', async () => {
  setRouteKey(MADE_UP);
  forgetRoutes();
  answering();
  assert.equal(keptRoute(B, A), null);
  assert.equal(asked.length, 0);
  const route = await getRoute('car', A, B);
  assert.equal(keptRoute(B, A), route, 'also for another way of going than the last one');
  assert.equal(keptRoute(B, { lat: A.lat + 0.001, lng: A.lng }), route, 'about 110 m from where it begins');
  assert.equal(keptRoute(B, { lat: A.lat + 0.002, lng: A.lng }), null, 'it doesn’t begin here any more');
  assert.equal(keptRoute(STOP, A), null);
  assert.equal(keptRoute(B, null), null, 'nobody knows where I am');
  assert.equal(asked.length, 1);
  forgetRoutes();
});

test('the demo has one route without a key, and only the demo', async () => {
  const [lng, lat] = DEMO_ROUTES.bike.line.at(-1);
  assert.equal(isDemoRoute({ lat, lng }), false, 'not in my own game');
  const live = saved.get('missions.settings.v1');
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'demo' }));
  setRouteKey('');
  answering();
  const [bike, car, walk, stop] = await Promise.all([['bike'], ['car'], ['walk'], ['bike', STOP]].map(([mode, via]) => getRoute(mode, null, { lat, lng }, { via })));
  assert.ok(car.meters !== bike.meters && walk.meters === bike.meters && walk.seconds > bike.seconds && stop.meters > bike.meters);
  for (const route of [bike, car, stop]) assert.ok(route.steps.every((s, i) => s.at < route.line.length && s.at >= (route.steps[i - 1]?.at || 0)));
  assert.equal(await problem(() => getRoute('bike', A, B)), 'no-key');
  assert.equal(asked.length, 0);
  saved.set('missions.settings.v1', live);
});

test('the key stays on the phone', () => {
  setRouteKey(MADE_UP);
  assert.equal(routeKey(), MADE_UP);
  const root = new URL('../js/', import.meta.url);
  for (const file of readdirSync(root)) {
    const code = readFileSync(new URL(file, root), 'utf8');
    if (!['routing.js', 'settings-screen.js'].includes(file)) assert.doesNotMatch(code, /routeKey|missions\.routes\.v1/, file);
  }
  assert.doesNotMatch(readFileSync(new URL('routing.js', root), 'utf8'), /console\./);
  setRouteKey(' ');
  assert.equal(saved.has('missions.routes.v1'), false);
});

test('words, the last way I went, and the link to Maps', () => {
  assert.deepEqual([20, 89, 3540, 3600, 7500].map(minutesText), ['1 min', '1 min', '59 min', '1 h 00', '2 h 05']);
  assert.match(arrivalTime(600), /^\d\d:\d\d$/);
  assert.equal(lastMode(), 'bike');
  setLastMode('walk');
  assert.equal(lastMode(), 'walk');
  saved.set('missions.routeMode.v1', '"toString"');
  assert.equal(lastMode(), 'bike');
  assert.equal(mapsLink({ lat: 55.7, lng: '12.5"><script>' }), 'https://maps.apple.com/?daddr=55.7,NaN');
});
