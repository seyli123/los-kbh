// Tests for js/spotify.js and js/radio.js: the radio. Spotify is never called: `fetch` is a stand-in, and every
// playlist, song and id here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });

// The stand-in for Spotify: answers in order, and keeps what was asked
let answers = [];
const asked = [];
globalThis.fetch = async (url, options = {}) => {
  asked.push({ url: String(url), ...options });
  const next = answers.shift();
  if (!next) throw new Error(`nothing to answer ${url}`);
  if (next === 'offline') throw new TypeError('Failed to fetch');
  const { status = 200, body = null, headers = {} } = next;
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
};
const reply = (...list) => { answers = list; asked.length = 0; };

const spotify = await import('../js/spotify.js');
const radio = await import('../js/radio.js');

const CLIENT = '0123456789abcdef0123456789abcdef';
const connect = (more = {}) => saved.set('missions.spotify.v1', JSON.stringify({
  clientId: CLIENT, access: 'old-access', refresh: 'refresh-1', expiresAt: Date.now() + 30 * 60 * 1000, ...more,
}));
const tokens = () => JSON.parse(saved.get('missions.spotify.v1'));
const PLAYLISTS = [
  { id: 'p1', uri: 'spotify:playlist:p1', name: 'Night drive', image: 'https://i.scdn.co/image/one', total: 40 },
  { id: 'p2', uri: 'spotify:playlist:p2', name: 'Sunday coffee', image: null, total: 12 },
];

test('PKCE: the verifier and its challenge, as in RFC 7636', async () => {
  const verifier = spotify.makeVerifier();
  assert.match(verifier, /^[A-Za-z0-9\-._~]{64}$/);
  assert.notEqual(spotify.makeVerifier(), verifier);
  assert.equal(await spotify.challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  const url = new URL(spotify.authorizeUrl({ clientId: CLIENT, challenge: 'abc', state: 'xyz', redirect: 'https://example.github.io/app/' }));
  assert.equal(url.origin + url.pathname, 'https://accounts.spotify.com/authorize');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    response_type: 'code', client_id: CLIENT, redirect_uri: 'https://example.github.io/app/', code_challenge_method: 'S256',
    code_challenge: 'abc', state: 'xyz',
    scope: 'user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private playlist-read-collaborative',
  });
  assert.equal(spotify.redirectUri({ origin: 'https://example.github.io', pathname: '/app/index.html' }), 'https://example.github.io/app/');
  assert.ok(spotify.isClientId(CLIENT));
  assert.ok(!spotify.isClientId('my secret'));
});

test('coming back from Spotify: the code becomes tokens, and the address is clean', async () => {
  saved.clear();
  spotify.setClientId(CLIENT);
  saved.set('missions.spotify.login.v1', JSON.stringify({ verifier: 'v'.repeat(64), state: 'state-1' }));
  const history = { replaceState: (_, __, url) => { history.url = url; } };
  const at = (search) => ({ origin: 'https://example.github.io', pathname: '/app/', search, hash: '' });
  assert.equal(await spotify.finishLogin(at(''), history), null, 'not about Spotify');
  reply({ body: { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600 } });
  assert.equal(await spotify.finishLogin(at('?code=code-1&state=state-1'), history), true);
  assert.equal(history.url, 'https://example.github.io/app/');
  const form = new URLSearchParams(asked[0].body);
  assert.deepEqual(Object.fromEntries(form), {
    client_id: CLIENT, grant_type: 'authorization_code', code: 'code-1', redirect_uri: 'https://example.github.io/app/', code_verifier: 'v'.repeat(64),
  });
  assert.equal(asked[0].url, 'https://accounts.spotify.com/api/token');
  assert.ok(spotify.isConnected());
  assert.ok(!saved.has('missions.spotify.login.v1'));
  // A link with another state, or the login a second time, is refused without asking Spotify
  reply();
  assert.equal(await spotify.finishLogin(at('?code=code-2&state=state-1'), history), false);
  assert.equal(await spotify.finishLogin(at('?error=access_denied&state=x'), history), false);
  assert.equal(asked.length, 0);
  spotify.disconnect();
  assert.ok(!spotify.isConnected());
  assert.equal(spotify.clientId(), CLIENT, 'the Client ID stays');
});

test('the token is renewed a minute before it runs out, once for everyone', async () => {
  saved.clear();
  connect({ expiresAt: Date.now() + 5 * 60 * 1000 });
  reply();
  assert.equal(await spotify.accessToken(), 'old-access');
  assert.ok(!spotify.needsRefresh(tokens()));
  assert.ok(spotify.needsRefresh(tokens(), Date.now() + 4.5 * 60 * 1000));
  connect({ expiresAt: Date.now() + 30 * 1000 });
  reply({ body: { access_token: 'new-access', expires_in: 3600, refresh_token: 'refresh-2' } });
  const [a, b] = await Promise.all([spotify.accessToken(), spotify.accessToken()]);
  assert.deepEqual([a, b, asked.length], ['new-access', 'new-access', 1]);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(asked[0].body)), { client_id: CLIENT, grant_type: 'refresh_token', refresh_token: 'refresh-1' });
  assert.equal(tokens().refresh, 'refresh-2', 'Spotify sent a new one');
  assert.ok(tokens().expiresAt > Date.now() + 59 * 60 * 1000);
});

test('a 401 renews the token once, then I have to reconnect', async () => {
  saved.clear();
  connect();
  reply({ status: 401 }, { body: { access_token: 'new-access', expires_in: 3600 } }, { body: { is_playing: true } });
  assert.deepEqual(await spotify.getPlayer(), { is_playing: true });
  assert.equal(asked[2].headers.authorization, 'Bearer new-access');
  reply({ status: 401 }, { body: { access_token: 'newer', expires_in: 3600 } }, { status: 401 });
  await assert.rejects(spotify.getPlayer(), { code: 'unauthorized' });
  // A refresh token that Spotify doesn't take any more
  reply({ status: 401 }, { status: 400, body: { error: 'invalid_grant' } });
  await assert.rejects(spotify.getPlayer(), { code: 'unauthorized' });
});

test('no device, too many requests, offline, and nothing playing', async () => {
  saved.clear();
  connect();
  reply({ status: 204 });
  assert.equal(await spotify.getPlayer(), null);
  reply({ status: 429, headers: { 'retry-after': '7' } });
  await assert.rejects(spotify.getPlayer(), { code: 'busy', retryAfter: 7 });
  reply('offline');
  await assert.rejects(spotify.getPlayer(), { code: 'offline' });
  // Play without an active device: then the Spotify app that's open on one of mine, the phone first
  reply({ status: 404 }, { body: { devices: [{ id: 'laptop', type: 'Computer' }, { id: 'phone', type: 'Smartphone' }] } }, { status: 204 }, { status: 204 });
  await spotify.playPlaylist(PLAYLISTS[0]);
  assert.match(asked[2].url, /\/me\/player\/play\?device_id=phone$/);
  const body = JSON.parse(asked[2].body);
  assert.equal(body.context_uri, 'spotify:playlist:p1');
  assert.ok(body.offset.position >= 0 && body.offset.position < 40, 'a random song');
  assert.match(asked[3].url, /\/me\/player\/shuffle\?state=true$/);
  reply({ status: 404 }, { body: { devices: [] } });
  await assert.rejects(spotify.resume(), { code: 'no-device' });
});

test('my playlists, page by page, with the smallest good cover', async () => {
  saved.clear();
  connect();
  const playlist = (id, name, images, total) => ({ id, uri: `spotify:playlist:${id}`, name, images, tracks: { total } });
  reply(
    { body: { items: [playlist('p1', 'Night drive', [{ url: 'big', width: 640 }, { url: 'mid', width: 300 }, { url: 'tiny', width: 60 }], 40)], next: 'https://api.spotify.com/v1/me/playlists?offset=50&limit=50' } },
    { body: { items: [playlist('p2', 'Sunday coffee', null, 12), null], next: null } },
  );
  assert.deepEqual(await spotify.getPlaylists(), [
    { id: 'p1', uri: 'spotify:playlist:p1', name: 'Night drive', image: 'mid', total: 40 },
    { id: 'p2', uri: 'spotify:playlist:p2', name: 'Sunday coffee', image: null, total: 12 },
  ]);
  assert.equal(asked[1].url, 'https://api.spotify.com/v1/me/playlists?offset=50&limit=50');
});

test('stations: at most 7 in my order, named in capitals, and RADIO OFF last', () => {
  let stations = [];
  for (let i = 1; i <= 9; i++) stations = radio.addStation(stations, { id: `p${i}`, uri: `spotify:playlist:p${i}`, name: `Mix ${i}`, image: null, total: 5 });
  assert.equal(stations.length, 7);
  assert.equal(radio.addStation(stations.slice(0, 2), { id: 'p1', name: 'Mix 1' }).length, 2, 'not twice');
  assert.equal(stations[0].name, 'MIX 1');
  stations = radio.renameStation(stations, 'p2', '  Nørrebro Nights ');
  assert.equal(stations[1].name, 'Nørrebro Nights');
  assert.equal(radio.renameStation(stations, 'p2', ' ')[1].name, 'MIX 2', 'empty is the playlist’s name');
  stations = radio.moveUp(stations, 'p3');
  assert.deepEqual(stations.slice(0, 3).map((s) => s.id), ['p1', 'p3', 'p2']);
  assert.equal(radio.moveUp(stations, 'p1'), stations);
  const list = radio.stationList(stations);
  assert.equal(list.length, 8);
  assert.deepEqual(list.at(-1), radio.OFF);
  assert.deepEqual(radio.stationList(radio.removeStation(stations, 'p1').slice(0, 2)).map((s) => s.id), ['p3', 'p2', 'off']);
});

test('the wheel picks the station under the finger', () => {
  // Slot 0 at the top, then clockwise
  assert.equal(radio.stationAt(0, -100, 8), 0);
  assert.equal(radio.stationAt(100, 0, 8), 2);
  assert.equal(radio.stationAt(0, 100, 8), 4);
  assert.equal(radio.stationAt(-100, 0, 8), 6);
  assert.equal(radio.stationAt(70, -70, 8), 1);
  assert.equal(radio.stationAt(-70, -70, 8), 7);
  // The nearest slot: 20° is still the top, 24° the next one; just left of the top is the top too
  assert.equal(radio.stationAt(Math.sin(0.35), -Math.cos(0.35), 8), 0); // 20°
  assert.equal(radio.stationAt(Math.sin(0.42), -Math.cos(0.42), 8), 1); // 24°
  assert.equal(radio.stationAt(-Math.sin(0.3), -Math.cos(0.3), 8), 0); // −17°
  assert.equal(radio.stationAt(10, -10, 8, { inner: 40 }), null, 'the middle picks nothing');
  assert.equal(radio.stationAt(87, 50, 3), 1, 'with 2 stations and RADIO OFF');
  assert.deepEqual([0, 1, 7].map((i) => radio.angleOf(i, 8)), [0, 45, 315]);
});

test('what the card shows: playing, a station, an unknown frequency, and every problem', () => {
  const stations = radio.stationList([{ ...PLAYLISTS[0], playlist: 'Night drive', name: 'NØRREBRO NIGHTS' }]).slice(0, -1);
  const song = { name: 'Made-up song', artists: [{ name: 'Someone' }, { name: 'Another' }], album: { name: 'An album', images: [{ url: 'album', width: 300 }] } };
  const view = (more) => radio.radioView({ connected: true, stations, ...more });
  const on = view({ player: { is_playing: true, item: song, context: { uri: 'spotify:playlist:p1' } } });
  assert.deepEqual([on.kind, on.title, on.song, on.artist, on.image, on.isUnknown], ['playing', 'NØRREBRO NIGHTS', 'Made-up song', 'Someone, Another', 'https://i.scdn.co/image/one', false]);
  const other = view({ player: { is_playing: false, item: song, context: { uri: 'spotify:playlist:p9' } }, names: { 'spotify:playlist:p9': 'Gym mix' } });
  assert.deepEqual([other.kind, other.title, other.from, other.image], ['paused', 'Unknown frequency', 'Gym mix', 'album']);
  assert.equal(view({ player: { is_playing: true, item: song, context: { uri: 'spotify:album:a1' } } }).from, 'An album');
  assert.equal(view({ player: { is_playing: true, item: song, context: null } }).from, 'An album');
  // A single: the album has the song's name, so it would be there twice
  assert.equal(view({ player: { is_playing: true, item: { ...song, album: { name: ' made-up SONG' } }, context: null } }).from, null);
  assert.equal(view({ player: { is_playing: true, item: song, context: { uri: 'spotify:playlist:p9' } }, names: { 'spotify:playlist:p9': 'Made-up song' } }).from, null);
  assert.equal(radio.radioView({ connected: false, stations }).kind, 'disconnected');
  assert.equal(view({ player: null, problem: 'unauthorized' }).kind, 'reconnect');
  assert.equal(view({ player: null }).kind, 'no-device', 'nothing playing');
  assert.equal(view({ player: null, problem: 'no-device' }).kind, 'no-device');
  assert.equal(view({ player: { is_playing: false, item: null } }).kind, 'no-device');
  assert.equal(view({ player: undefined }).kind, 'loading');
  assert.equal(view({ player: undefined, problem: 'busy' }).kind, 'busy');
  // A 429 keeps what was playing
  assert.equal(view({ player: { is_playing: true, item: song, context: null }, problem: 'busy' }).isBusy, true);
});

test('the card folds into one row unless something plays, or was paused a moment ago', () => {
  const song = { name: 'Made-up song', artists: [{ name: 'Someone' }], album: { name: 'An album' } };
  const now = Date.parse('2026-12-21T20:00:00Z');
  const view = (player, at = null) => radio.radioView({ connected: true, stations: [], player, heard: at && { player, at }, now });
  assert.equal(radio.isRadioOff(view({ is_playing: true, item: song })), false);
  assert.equal(radio.isRadioOff(view({ is_playing: false, item: song }, now - 60e3)), false, 'paused a minute ago');
  assert.equal(radio.isRadioOff(view({ is_playing: false, item: song }, now - radio.IDLE)), true, 'paused for 10 minutes');
  for (const off of [radio.radioView({ connected: false, stations: [] }), view(null), view(undefined), view({ is_playing: false, item: null })]) {
    assert.equal(radio.isRadioOff(off), true, off.kind);
  }
  // Paused since: Spotify's time of the last change, or when I first saw it, whichever is earlier. Never in the future.
  const paused = { is_playing: false, item: song, timestamp: now - 20 * 60e3 };
  assert.equal(radio.pausedAt(paused, null, now), now - 20 * 60e3);
  assert.equal(radio.pausedAt({ ...paused, timestamp: now + 5000 }, null, now), now);
  assert.equal(radio.pausedAt({ ...paused, timestamp: undefined }, now - 30e3, now), now - 30e3);
  assert.equal(radio.pausedAt({ ...paused, is_playing: true }, now - 30e3, now), null, 'playing again');
  assert.equal(radio.pausedAt(null, now - 30e3, now), null);
  assert.equal(radio.pausedAt(paused, null, now, now - 10e3), now - 10e3, 'not before I last saw it playing');
});

const SONG = { name: 'Made-up song', artists: [{ name: 'Someone', id: 'x' }], album: { name: 'An album', images: [{ url: 'album', width: 300 }] }, duration_ms: 1 };
const playing = (more) => ({ is_playing: true, item: SONG, context: { uri: 'spotify:playlist:p1' }, ...more });

test('after a pause, an empty answer keeps the card for 10 minutes', () => {
  const stations = [{ ...PLAYLISTS[0], playlist: 'Night drive', name: 'NIGHT DRIVE' }];
  const start = Date.parse('2026-12-21T20:00:00Z');
  const at = (seconds) => start + seconds * 1000;
  let heard = null;
  const look = (player, seconds) => { heard = radio.hear(heard, player, at(seconds)); return radio.radioView({ connected: true, stations, player, heard, now: at(seconds) }); };
  assert.equal(look(playing(), 0).kind, 'playing');
  // Spotify's time is from when the song began, long ago
  assert.equal(look(playing({ is_playing: false, timestamp: start - 3600e3 }), 10).isIdle, false);
  for (const seconds of [20, 30, 60, 599]) {
    const view = look(null, seconds);
    assert.deepEqual([view.kind, view.title, view.song, view.artist, view.image, radio.isRadioOff(view)], ['paused', 'NIGHT DRIVE', 'Made-up song', 'Someone', 'https://i.scdn.co/image/one', false], `${seconds} s`);
  }
  assert.deepEqual([look(null, 600).kind, radio.isRadioOff(look(null, 600))], ['no-device', true], '10 minutes after I last saw it playing');
  // Paused and seen paused: 10 minutes from then
  assert.equal(look(playing(), 1000).kind, 'playing');
  look(playing({ is_playing: false }), 1010);
  assert.equal(look(playing({ is_playing: false }), 1300).kind, 'paused');
  assert.deepEqual([look(null, 1609).kind, look(null, 1610).kind], ['paused', 'no-device']);
  // An advert: something plays, without a song
  look(playing(), 2000);
  assert.deepEqual([look({ is_playing: true, item: null }, 2010).kind, look({ is_playing: true, item: null }, 3000).song], ['playing', 'Made-up song']);
  assert.equal(radio.hear(null, null, start), null);
  assert.deepEqual(Object.keys(heard.player.item).sort(), ['album', 'artists', 'images', 'name', 'show'], 'only what the card shows is kept');
});

test('live: the card survives a pause, starting the app again, and a Play that Spotify does not allow', async () => {
  saved.clear();
  connect();
  radio.setStations([{ ...PLAYLISTS[0], playlist: 'Night drive', name: 'NIGHT DRIVE' }]);
  const now = () => { const v = radio.radioNow(); return [v.kind, v.title, v.isStuck]; };
  reply({ body: playing() });
  await radio.checkRadio();
  reply({ status: 204 }, { status: 204 }); // Pause, and then nothing at all
  await radio.togglePlay();
  assert.deepEqual(now(), ['paused', 'NIGHT DRIVE', false]);
  // The app starts again: only what is on the phone
  const again = await import('../js/radio.js?again');
  assert.equal(again.radioNow().kind, 'paused', 'at once');
  reply({ status: 204 });
  await again.checkRadio();
  assert.deepEqual([again.radioNow().kind, again.radioNow().song], ['paused', 'Made-up song']);
  // Play: no active device, but the phone's Spotify is still there
  reply({ status: 404 }, { body: { devices: [{ id: 'phone', type: 'Smartphone' }] } }, { status: 204 }, { body: playing() });
  await radio.togglePlay();
  assert.match(asked[2].url, /play\?device_id=phone$/);
  assert.deepEqual(now(), ['playing', 'NIGHT DRIVE', false]);
  // No device at all, not allowed, or yes and then nothing: Open Spotify, with the song still there
  for (const answers of [[{ status: 404 }, { body: { devices: [] } }, { status: 204 }], [{ status: 403 }, { status: 204 }], [{ status: 204 }, { status: 204 }, { status: 204 }]]) {
    reply({ status: 204 });
    await radio.checkRadio();
    reply(...answers);
    await radio.togglePlay();
    assert.deepEqual(now(), ['paused', 'NIGHT DRIVE', true], JSON.stringify(answers));
    assert.equal(asked.length, answers.length);
  }
  // Slow, but it plays
  reply({ status: 204 }, { status: 204 }, { body: playing() });
  await radio.togglePlay();
  assert.deepEqual(now(), ['playing', 'NIGHT DRIVE', false]);
  radio.forgetRadio();
  assert.ok(!saved.has('missions.radio.v1'));
});

test('live: a 429 backs off, a 401 asks to reconnect, and a control updates what is on', async () => {
  saved.clear();
  connect();
  radio.setStations([{ ...PLAYLISTS[0], playlist: 'Night drive', name: 'NIGHT DRIVE' }]);
  const song = { name: 'Made-up song', artists: [{ name: 'Someone' }], album: { name: 'An album' } };
  reply({ status: 429, headers: { 'retry-after': '60' } });
  await radio.checkRadio();
  assert.equal(radio.radioNow().kind, 'busy');
  reply();
  await radio.checkRadio(); // backing off: Spotify isn't asked
  assert.equal(asked.length, 0);
  // Not "busy" any more after a control that worked
  reply({ status: 204 }, { status: 204 }, { body: { is_playing: true, item: song, context: { uri: 'spotify:playlist:p1' } } });
  await radio.tuneTo(radio.getStations()[0]);
  assert.deepEqual([radio.radioNow().kind, radio.radioNow().title], ['playing', 'NIGHT DRIVE']);
  saved.clear();
  connect();
  reply({ status: 401 }, { status: 400 });
  await radio.togglePlay();
  assert.equal(radio.radioNow().kind, 'reconnect');
  assert.equal(asked.length, 2, 'and it stops asking until I reconnect');
  radio.forgetRadio();
  assert.equal(radio.radioNow().kind, 'disconnected');
});
