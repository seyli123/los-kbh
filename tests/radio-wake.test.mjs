// Waking Spotify up (js/radio.js): what I wanted is kept for 2 minutes and started when I come back. Spotify is a
// stand-in that wakes when the test says so, and the clock is mocked. Every playlist and device is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
const onVisibility = [];
globalThis.document = { hidden: false, addEventListener: (_, listener) => onVisibility.push(listener) };

const NIGHT = { id: 'p1', uri: 'spotify:playlist:p1', name: 'NIGHT DRIVE', playlist: 'Night drive', image: null, total: 40 };
const COFFEE = { id: 'p2', uri: 'spotify:playlist:p2', name: 'SUNDAY COFFEE', playlist: 'Sunday coffee', image: null, total: 12 };
const PHONE = { id: 'phone', name: 'My phone', type: 'Smartphone' };
const LAPTOP = { id: 'laptop', name: 'Studio laptop', type: 'Computer' };
const SONG = { name: 'Made-up song', artists: [{ name: 'Someone' }], album: { name: 'An album' } };

// The stand-in: the devices it has, what plays, and every Play it was told
const world = { devices: [], player: null, plays: [], wakesAt: Infinity };
const answer = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const { pathname, searchParams } = new URL(url);
  const path = pathname.replace('/v1/me/player', '');
  const devices = Date.now() >= world.wakesAt ? [PHONE, ...world.devices] : world.devices;
  if (path === '/devices') return answer(200, { devices });
  if (path === '' && method === 'GET') return world.player ? answer(200, world.player) : answer(204);
  if (path === '/shuffle') return answer(204);
  const id = searchParams.get('device_id');
  const device = id ? devices.find((d) => d.id === id) : devices.find((d) => d.is_active);
  if (!device) return answer(404);
  if (path === '/pause') { world.player = world.player && { ...world.player, is_playing: false }; return answer(204); }
  if (path === '/next') return answer(204);
  const uri = body ? JSON.parse(body).context_uri : world.player?.context.uri || NIGHT.uri;
  world.plays.push([device.id, body ? uri : 'resume']);
  world.player = { is_playing: true, item: SONG, context: { uri }, device };
  return answer(204);
};

mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-12-21T20:00:00Z') });
const radio = await import('../js/radio.js');

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
// The clock goes on, a tenth of a second at a time
const pass = async (ms) => { await settle(); for (let t = 0; t < ms; t += 100) { mock.timers.tick(100); await settle(); } };
const tap = async (work) => { const done = work(); await pass(3000); await done; };
const show = (hidden) => { document.hidden = hidden; onVisibility.forEach((listener) => listener()); };
const card = () => radio.radioNow();
const wake = () => card().wake && [card().wake.state, card().wake.station];
// To Spotify and back: the iPhone shows up `seconds` after I'm back
async function backAfter(seconds, away = 20) {
  show(true);
  await pass(away * 1000);
  world.wakesAt = Date.now() + seconds * 1000;
  show(false);
}

beforeEach(() => {
  radio.forgetRadio();
  saved.clear();
  saved.set('missions.spotify.v1', JSON.stringify({ clientId: '0'.repeat(32), access: 'a', refresh: 'r', expiresAt: Date.now() + 3600e3 }));
  radio.setStations([NIGHT, COFFEE]);
  Object.assign(world, { devices: [], player: null, plays: [], wakesAt: Infinity });
  document.hidden = false;
});

test('no device: the station is kept, with a link to its playlist, and nothing is played', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  assert.deepEqual(wake(), ['asleep', 'NIGHT DRIVE']);
  assert.equal(card().wake.link, 'spotify:playlist:p1');
  assert.ok(saved.has('missions.radio.wanted.v1'), 'on the phone, in case iOS starts the app again');
  assert.deepEqual(world.plays, []);
});

for (const seconds of [1, 8]) {
  test(`the iPhone shows up ${seconds} s after I'm back: the station starts, once`, async () => {
    await tap(() => radio.tuneTo(NIGHT));
    await backAfter(seconds);
    assert.deepEqual(wake(), ['tuning', 'NIGHT DRIVE']);
    await pass(11000);
    assert.deepEqual(world.plays, [['phone', NIGHT.uri]]);
    assert.deepEqual([card().kind, card().title, card().wake], ['playing', 'NIGHT DRIVE', undefined]);
    await backAfter(0);
    await pass(11000);
    assert.equal(world.plays.length, 1, 'never twice');
  });
}

test('it never shows up: "Press play in Spotify once", and the next time it may still work', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  await backAfter(Infinity);
  await pass(11000);
  assert.deepEqual(wake(), ['failed', 'NIGHT DRIVE']);
  await backAfter(0);
  await pass(1000);
  assert.deepEqual(world.plays, [['phone', NIGHT.uri]]);
});

test('already playing from that station: it is left alone', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  show(true);
  world.wakesAt = 0;
  world.player = { is_playing: true, item: SONG, context: { uri: NIGHT.uri }, device: PHONE };
  show(false);
  await pass(11000);
  assert.deepEqual([world.plays.length, card().kind, card().wake], [0, 'playing', undefined]);
});

test('another device is active: it is controlled like before, and the card names it', async () => {
  world.devices = [{ ...LAPTOP, is_active: true }];
  await tap(() => radio.tuneTo(NIGHT));
  assert.deepEqual(world.plays, [['laptop', NIGHT.uri]]);
  assert.deepEqual([card().device, card().wake], ['Studio laptop', undefined]);
  // Active only when I come back: the station goes there, not to the phone
  world.devices = [];
  world.player = null;
  await tap(() => radio.tuneTo(COFFEE));
  world.devices = [{ ...LAPTOP, is_active: true }];
  await backAfter(0);
  await pass(1000);
  assert.deepEqual(world.plays.at(-1), ['laptop', COFFEE.uri]);
  world.player = { ...world.player, device: PHONE };
  await radio.checkRadio();
  assert.equal(card().device, null, 'the phone isn’t named');
});

test('two quick picks: the last one wins', async () => {
  const first = radio.tuneTo(NIGHT);
  const second = radio.tuneTo(COFFEE);
  await pass(3000);
  await Promise.all([first, second]);
  assert.deepEqual(wake(), ['asleep', 'SUNDAY COFFEE']);
  await backAfter(1);
  await pass(11000);
  assert.deepEqual(world.plays, [['phone', COFFEE.uri]]);
});

test('a pick while it is still looking replaces the one before, and RADIO OFF drops it', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  await backAfter(8);
  await pass(2000);
  await tap(() => radio.tuneTo(COFFEE));
  await pass(9000);
  assert.deepEqual(world.plays, [], 'picked in the app, so it waits for the next time I come back');
  await tap(() => radio.tuneTo(radio.OFF));
  await backAfter(0);
  await pass(11000);
  assert.deepEqual([world.plays, card().wake], [[], undefined]);
});

test('back after 3 minutes: nothing is started', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  await backAfter(0, 180);
  await pass(11000);
  assert.deepEqual([world.plays, card().wake, saved.has('missions.radio.wanted.v1')], [[], undefined, false]);
});

test('2 minutes that run out while looking: nothing is started', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  await backAfter(8, 110);
  await pass(11000);
  assert.deepEqual(world.plays, []);
});

test('the app was started again in between: it still starts it', async () => {
  await tap(() => radio.tuneTo(NIGHT));
  const again = await import('../js/radio.js?restarted');
  assert.equal(again.radioNow().wake.state, 'asleep');
  world.wakesAt = 0;
  const done = again.comeBack();
  await pass(3000);
  await done;
  assert.deepEqual(world.plays, [['phone', NIGHT.uri]]);
  again.forgetRadio();
});

test('Play on a paused song: the song stays, and resume starts when I come back', async () => {
  world.devices = [{ ...LAPTOP, is_active: true }];
  await tap(() => radio.tuneTo(NIGHT));
  await tap(radio.togglePlay); // pause
  world.devices = [];
  world.player = null;
  await tap(radio.togglePlay);
  assert.deepEqual([card().kind, card().song, card().wake.state, card().wake.station, card().wake.link], ['paused', 'Made-up song', 'asleep', null, 'spotify:']);
  world.plays = [];
  await backAfter(1);
  await pass(11000);
  assert.deepEqual(world.plays, [['phone', 'resume']]);
});

test('skip without a device is kept as "go on playing"', async () => {
  await tap(radio.skipNext);
  assert.deepEqual(wake(), ['asleep', null]);
});
