// My Spotify, straight from the phone: Authorization Code with PKCE, so there is no secret and no server. The
// Client ID and the tokens are saved on this phone only, like the script's key. Nothing goes through Apps Script.
// See SETUP.md, "Radio".
import { read, remove, write } from './storage.js';

const ACCOUNTS = 'https://accounts.spotify.com';
const API = 'https://api.spotify.com/v1';
const TOKEN_KEY = 'missions.spotify.v1'; // { clientId, access, refresh, expiresAt }
const LOGIN_KEY = 'missions.spotify.login.v1'; // { verifier, state } while I'm at Spotify
export const SCOPES = ['user-read-playback-state', 'user-modify-playback-state', 'user-read-currently-playing', 'playlist-read-private', 'playlist-read-collaborative'];
const EARLY = 60 * 1000; // a token is renewed this long before it runs out
const WAIT = 30; // seconds after a 429 without Retry-After

// What went wrong, for radio.js: unauthorized (reconnect), no-device, busy (429), offline, failed
export class SpotifyError extends Error {
  constructor(code, { status = 0, retryAfter = 0 } = {}) {
    super(`Spotify: ${code}`);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/* ---------- PKCE ---------- */

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
// 64 random characters of the ones RFC 7636 allows
export const makeVerifier = (length = 64) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => CHARS[n % CHARS.length]).join('');
const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function challengeOf(verifier) {
  return base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
}

// The app's own address, without ?code= and the rest: what the Spotify app has as its Redirect URI
export const redirectUri = (location = globalThis.location) => `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;

export function authorizeUrl({ clientId, challenge, state, redirect }) {
  const query = new URLSearchParams({
    response_type: 'code', client_id: clientId, scope: SCOPES.join(' '), redirect_uri: redirect,
    code_challenge_method: 'S256', code_challenge: challenge, state,
  });
  return `${ACCOUNTS}/authorize?${query}`;
}

/* ---------- Connecting ---------- */

const saved = () => read(TOKEN_KEY) || {};
export const clientId = () => saved().clientId || '';
export const isConnected = () => Boolean(saved().refresh);
export const setClientId = (id) => write(TOKEN_KEY, { ...saved(), clientId: id.trim() });
// A Client ID is 32 hexadecimal characters.
export const isClientId = (id) => /^[0-9a-f]{32}$/i.test(String(id).trim());

// Off to Spotify. It comes back to the app with ?code=…&state=…
export async function startLogin(id) {
  if (!isClientId(id)) throw new SpotifyError('client-id');
  setClientId(id);
  const verifier = makeVerifier();
  const state = makeVerifier(16);
  write(LOGIN_KEY, { verifier, state });
  location.assign(authorizeUrl({ clientId: id.trim(), challenge: await challengeOf(verifier), state, redirect: redirectUri() }));
}

// When the app opens with ?code= or ?error= from Spotify: the tokens, and a clean address. Returns null when
// it isn't about Spotify, true when connected, and false when it didn't work.
export async function finishLogin(location = globalThis.location, history = globalThis.history) {
  const query = new URLSearchParams(location.search);
  if (!query.has('state') || !(query.has('code') || query.has('error'))) return null;
  history.replaceState(null, '', redirectUri(location) + location.hash);
  const login = read(LOGIN_KEY);
  remove(LOGIN_KEY);
  // Not the login I started in this app: a stale or someone else's link
  if (!login || query.get('state') !== login.state || !query.has('code') || !clientId()) return false;
  try {
    await askForTokens({ grant_type: 'authorization_code', code: query.get('code'), redirect_uri: redirectUri(location), code_verifier: login.verifier });
    return true;
  } catch (error) {
    console.warn('Spotify did not connect', error.code || error);
    return false;
  }
}

export function disconnect() {
  write(TOKEN_KEY, { clientId: clientId() }); // the Client ID stays, for the next time
  remove(LOGIN_KEY);
}

/* ---------- Tokens ---------- */

export const needsRefresh = (tokens, now = Date.now()) => !tokens.access || !tokens.expiresAt || tokens.expiresAt - now < EARLY;

async function askForTokens(form) {
  let response;
  try {
    response = await fetch(`${ACCOUNTS}/api/token`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId(), ...form }),
    });
  } catch { throw new SpotifyError('offline'); }
  if (!response.ok) {
    // A refresh token that was revoked, or a wrong Client ID: only connecting again helps.
    if ([400, 401].includes(response.status)) throw new SpotifyError('unauthorized', { status: response.status });
    throw new SpotifyError(response.status === 429 ? 'busy' : 'failed', { status: response.status });
  }
  const answer = await response.json();
  const tokens = {
    ...saved(), access: answer.access_token, expiresAt: Date.now() + (answer.expires_in || 3600) * 1000,
    // Spotify may send a new refresh token; the old one stops working then.
    refresh: answer.refresh_token || saved().refresh,
  };
  write(TOKEN_KEY, tokens);
  return tokens;
}

let refreshing = null; // one at a time, also when the card and the wheel ask at once
export function refresh() {
  if (!saved().refresh) return Promise.reject(new SpotifyError('unauthorized'));
  refreshing ||= askForTokens({ grant_type: 'refresh_token', refresh_token: saved().refresh }).finally(() => { refreshing = null; });
  return refreshing;
}

// A token that still works for a minute or more
export async function accessToken(now = Date.now()) {
  const tokens = saved();
  if (!tokens.refresh) throw new SpotifyError('unauthorized');
  return needsRefresh(tokens, now) ? (await refresh()).access : tokens.access;
}

/* ---------- The Web API ---------- */

// GET, PUT or POST to the Web API. A 401 renews the token once; after that, I have to connect again.
// 204 is null. Errors are SpotifyErrors.
export async function api(path, { method = 'GET', body } = {}, retried = false) {
  const token = await accessToken();
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method, headers: { authorization: `Bearer ${token}`, ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    });
  } catch { throw new SpotifyError('offline'); }
  if (response.status === 401 && !retried) {
    await refresh();
    return api(path, { method, body }, true);
  }
  if (response.status === 401) throw new SpotifyError('unauthorized', { status: 401 });
  if (response.status === 429) {
    throw new SpotifyError('busy', { status: 429, retryAfter: Number(response.headers.get('retry-after')) || WAIT });
  }
  if (response.status === 404 && method !== 'GET') throw new SpotifyError('no-device', { status: 404 });
  if (response.status === 204 || response.status === 202) return null;
  if (!response.ok) throw new SpotifyError(response.status === 404 ? 'not-found' : 'failed', { status: response.status });
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// What is playing, and where: Spotify's player, or null when nothing is
export const getPlayer = () => api('/me/player?additional_types=episode');

// All my playlists: [{ id, uri, name, image, total }]
export async function getPlaylists() {
  const all = [];
  let page = '/me/playlists?limit=50';
  for (let i = 0; page && i < 10; i++) {
    const answer = await api(page);
    for (const p of answer?.items || []) {
      if (!p?.id) continue;
      all.push({ id: p.id, uri: p.uri, name: p.name || 'Playlist', image: smallest(p.images), total: p.tracks?.total ?? p.items?.total ?? 0 });
    }
    page = answer?.next ? answer.next.replace(API, '') : null;
  }
  return all;
}
// The smallest image that is still 300 pixels, or the only one there is
export function smallest(images) {
  const list = (images || []).filter((image) => image?.url);
  const big = list.filter((image) => !image.width || image.width >= 300).sort((a, b) => (a.width || 0) - (b.width || 0));
  return (big[0] || list[0])?.url || null;
}

// A playlist's name, for one that isn't a station. Spotify's own playlists can't be read by every app.
export async function playlistName(id) {
  try { return (await api(`/playlists/${encodeURIComponent(id)}?fields=name`))?.name || null; } catch { return null; }
}

// Start a playlist on shuffle, at a random track. On `device` when given, else on the active device, else on any of mine.
export async function playPlaylist({ uri, total }, device = null) {
  const body = { context_uri: uri, ...(total > 0 && { offset: { position: Math.floor(Math.random() * total) } }) };
  await startOn(device, (query) => api(`/me/player/play${query}`, { method: 'PUT', body }));
  await api(`/me/player/shuffle?state=true${device ? `&device_id=${encodeURIComponent(device)}` : ''}`, { method: 'PUT' }).catch(() => {});
}
export const pause = () => api('/me/player/pause', { method: 'PUT' });
export const resume = (device = null) => startOn(device, (query) => api(`/me/player/play${query}`, { method: 'PUT' }));
export const next = () => api('/me/player/next', { method: 'POST' });
export const previous = () => api('/me/player/previous', { method: 'POST' });

// The devices where Spotify is open and takes commands
export async function getDevices() {
  const { devices = [] } = (await api('/me/player/devices')) || {};
  return devices.filter((d) => d.id && !d.is_restricted);
}
const onDevice = (id) => `?device_id=${encodeURIComponent(id)}`;
const startOn = (device, work) => (device ? work(onDevice(device)) : onAnyDevice(work));

// Without an active device, the Spotify app that's open on one of my devices, the phone first.
async function onAnyDevice(work) {
  try { return await work(''); } catch (error) {
    if (error.code !== 'no-device') throw error;
    const usable = await getDevices();
    const device = usable.find((d) => d.type === 'Smartphone') || usable[0];
    if (!device) throw error;
    return work(onDevice(device.id));
  }
}
