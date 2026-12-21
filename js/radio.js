// The radio: my Spotify playlists as up to 7 stations, and RADIO OFF as the last. What's on, and the state
// the card shows. The rules are pure, so they're easy to test; spotify.js talks to Spotify, radio-screen.js
// draws the card and the wheel.
import { read, remove, write } from './storage.js';
import * as spotify from './spotify.js';

const STATIONS_KEY = 'missions.stations.v1'; // [{ id, uri, name, playlist, image, total }]
export const MOST_STATIONS = 7;
export const OFF = { id: 'off', name: 'Radio off', off: true };
const HEARD_KEY = 'missions.radio.v1'; // what played last, see `heard`
const POLL = 10 * 1000;
export const IDLE = 10 * 60 * 1000; // paused this long, the card folds into one row

/* ---------- Stations ---------- */

export const defaultName = (playlist) => String(playlist || 'Station').toUpperCase();
export const getStations = () => (read(STATIONS_KEY) || []).slice(0, MOST_STATIONS);
export const setStations = (stations) => write(STATIONS_KEY, stations.slice(0, MOST_STATIONS));

// The wheel: my stations in my order, at most 7, and RADIO OFF always last
export const stationList = (stations) => [...stations.slice(0, MOST_STATIONS).map((s) => ({ ...s, name: s.name || defaultName(s.playlist) })), OFF];

// A playlist becomes a station at the end, named after it
export function addStation(stations, playlist) {
  if (stations.length >= MOST_STATIONS || stations.some((s) => s.id === playlist.id)) return stations;
  const { id, uri, name, image, total } = playlist;
  return [...stations, { id, uri, playlist: name, name: defaultName(name), image, total }];
}
export const removeStation = (stations, id) => stations.filter((s) => s.id !== id);
export function moveUp(stations, id) {
  const i = stations.findIndex((s) => s.id === id);
  if (i < 1) return stations;
  const list = [...stations];
  [list[i - 1], list[i]] = [list[i], list[i - 1]];
  return list;
}
// A name I typed, or the playlist's in capitals when I empty it
export const renameStation = (stations, id, name) => stations.map((s) => (s.id === id ? { ...s, name: name.trim().slice(0, 30) || defaultName(s.playlist) } : s));

/* ---------- The wheel ---------- */

// Where slot `i` of `count` is: degrees clockwise from the top
export const angleOf = (i, count) => (i * 360) / count;

// The slot under a finger at (dx, dy) from the centre, or null in the middle. `inner` is the radius of the
// middle, where nothing is picked.
export function stationAt(dx, dy, count, { inner = 0 } = {}) {
  if (Math.hypot(dx, dy) < inner) return null;
  const degrees = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return Math.round(degrees / (360 / count)) % count;
}

/* ---------- What's on ---------- */

// The card: { kind, station, song, artist, image, isPlaying, isUnknown, title, isIdle }. `kind` is one of
// disconnected, reconnect, no-device, busy, loading, playing or paused. A moment after a pause, Spotify answers with
// nothing at all. Then it's what I heard last, `heard`, for as long as a paused card stays. `isStuck`: Play didn't work.
export function radioView({ connected, player: current, problem = null, stations, names = {}, heard = null, isStuck = false, now = Date.now() }) {
  if (!connected) return { kind: 'disconnected' };
  if (problem === 'unauthorized') return { kind: 'reconnect' };
  const isRecent = Boolean(heard) && now - heard.at < IDLE;
  const player = !current?.item && isRecent ? { ...heard.player, is_playing: Boolean(current?.is_playing) } : current;
  if (player === undefined) return { kind: problem === 'busy' ? 'busy' : 'loading' };
  const item = player?.item;
  if (!item) return { kind: 'no-device' };
  const context = player.context?.uri || null;
  const station = stations.find((s) => s.uri && s.uri === context) || null;
  const album = item.album?.name || item.show?.name || null;
  const contextName = context?.startsWith('spotify:playlist:') ? names[context] : null;
  return {
    kind: player.is_playing ? 'playing' : 'paused',
    isPlaying: Boolean(player.is_playing),
    station,
    isUnknown: !station,
    title: station ? station.name || defaultName(station.playlist) : 'Unknown frequency',
    from: station || isSame(contextName || album, item.name) ? null : contextName || album, // a single has the name of its song
    song: item.name || '',
    artist: (item.artists || []).map((a) => a.name).filter(Boolean).join(', ') || item.show?.publisher || '',
    image: station?.image || smallestOf(item.album?.images || item.images),
    isBusy: problem === 'busy',
    isIdle: !player.is_playing && Boolean(heard) && !isRecent,
    isStuck: isStuck && !player.is_playing,
  };
}
const isSame = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
// The big card only while something plays, or was paused a moment ago. Otherwise one slim row.
export const isRadioOff = (view) => !['playing', 'paused'].includes(view.kind) || Boolean(view.isIdle);
// When it was paused: Spotify's time of the last change, or when I first saw it, whichever is earlier. Never before I
// last saw it playing, because that time of Spotify's can be from when the song began.
export function pausedAt(player, since, now = Date.now(), playedAt = 0) {
  if (!player?.item || player.is_playing) return null;
  const changed = Number(player.timestamp);
  return Math.max(playedAt, Math.min(since ?? now, changed > 0 && changed <= now ? changed : now));
}
// What I heard last: { player, name, isPlaying, playedAt, at }. `at` is when it was paused, or when I last saw it playing.
// `name` is of the playlist, for an unknown frequency. An empty answer changes nothing.
export function hear(heard, player, now = Date.now(), name = null) {
  if (player?.is_playing) return heard || player.item ? { ...heard, ...(player.item && { player: brief(player), name }), isPlaying: true, playedAt: now, at: now } : null;
  if (!player?.item) return heard && { ...heard, isPlaying: false };
  const { isPlaying, at, playedAt = 0 } = heard || {};
  return { player: brief(player), name, isPlaying: false, playedAt, at: pausedAt(player, heard && !isPlaying ? at : null, now, playedAt) };
}
// Only what the card shows
function brief({ item, context }) {
  const { name, artists, album, show, images } = item;
  return {
    item: { name, artists: artists?.map((a) => ({ name: a.name })), album: album && { name: album.name, images: album.images }, show: show && { name: show.name, publisher: show.publisher }, images },
    context: context && { uri: context.uri },
  };
}
const smallestOf = (images) => spotify.smallest(images);

/* ---------- Live: polling and the controls ---------- */

const listeners = new Set();
let player; // undefined: not asked yet, null: nothing playing
let problem = null;
let names = {}; // playlist uri → name, for unknown frequencies
let heard = read(HEARD_KEY); // on this phone, because iOS can start the app again when I switch apps
let isStuck = false; // Play didn't work, so only Spotify itself helps
let quietUntil = 0; // after a 429
let timer = 0;
let asking = null;

export const onRadio = (listener) => { listeners.add(listener); };
const tell = () => listeners.forEach((listener) => { try { listener(); } catch (error) { console.error(error); } });
export const radioNow = () => radioView({ connected: spotify.isConnected(), player, problem, stations: getStations(), names: { ...names, ...(heard?.name && { [heard.player.context?.uri]: heard.name }) }, heard, isStuck });

function noteProblem(error) {
  const code = error?.code || 'failed';
  if (code === 'busy') quietUntil = Date.now() + (error.retryAfter || 30) * 1000;
  if (['unauthorized', 'no-device', 'busy'].includes(code)) problem = code;
  else if (code !== 'offline') console.warn('The radio', code);
  if (code === 'unauthorized' || code === 'no-device') player = null;
}

// Asks Spotify what's on, at most one at a time, and not during a back-off.
export function checkRadio() {
  // After a 401 that renewing didn't fix, only connecting again helps.
  const isWaiting = Date.now() < quietUntil || problem === 'unauthorized';
  if (!spotify.isConnected() || isWaiting || globalThis.document?.hidden) { tell(); return Promise.resolve(); }
  asking ||= (async () => {
    try {
      player = await spotify.getPlayer();
      problem = null;
      if (player?.is_playing) isStuck = false;
      const context = player?.context?.uri;
      if (context?.startsWith('spotify:playlist:') && !(context in names) && !getStations().some((s) => s.uri === context)) {
        names = { ...names, [context]: await spotify.playlistName(context.split(':')[2]) };
      }
      heard = hear(heard, player, Date.now(), names[context] || null);
      write(HEARD_KEY, heard);
    } catch (error) { noteProblem(error); }
    asking = null;
    tell();
  })();
  return asking;
}

// Every 10 seconds while the Character tab is on the screen, at once when it gets there, and when the app comes back
// (after "Open Spotify"). Not during a night in the safehouse.
let paused = false;
let watched = false;
export function watchRadio(on) {
  if (on === watched) return;
  watched = on;
  if (on) startRadio(); else clearInterval(timer);
}
export function pauseRadio(on) {
  paused = on;
  if (on) clearInterval(timer); else startRadio();
}

export function startRadio() {
  clearInterval(timer);
  if (paused || !watched) return;
  if (problem === 'unauthorized') problem = null; // one more try, after Settings or when I come back
  isStuck = false; // I may have opened Spotify
  if (!spotify.isConnected()) { tell(); return; }
  checkRadio();
  timer = setInterval(checkRadio, POLL);
}
globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInterval(timer);
  else startRadio();
});

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// A control, then what's on now. Spotify takes a moment to switch.
async function control(work, { isPlay = false } = {}) {
  isStuck = false;
  try {
    await work();
    problem = null;
    quietUntil = 0; // Spotify takes requests again
  } catch (error) {
    noteProblem(error);
    isStuck = error?.code === 'no-device' || (isPlay && error?.code === 'failed');
  }
  tell();
  await wait(400);
  const wasStuck = isStuck;
  await checkRadio();
  // It said yes, but nothing began. One more look, because another device can take longer.
  if (isPlay && !wasStuck && player === null && !problem) {
    await wait(1600);
    await checkRadio();
    if (player === null && !problem) { isStuck = true; tell(); }
  }
}
export const tuneTo = (station) => control(() => (station.off ? spotify.pause() : spotify.playPlaylist(station)));
export const togglePlay = () => (player?.is_playing ? control(spotify.pause) : control(spotify.resume, { isPlay: true }));
export const skipNext = () => control(spotify.next);
export const skipBack = () => control(spotify.previous);

export function forgetRadio() {
  spotify.disconnect();
  player = undefined;
  problem = null;
  heard = null;
  isStuck = false;
  remove(HEARD_KEY);
  clearInterval(timer);
  tell();
}
