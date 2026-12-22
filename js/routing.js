// Asks openrouteservice (HeiGIT) for a route. It gets where it begins and ends, and my key, and nothing else. The key is only in
// this browser: never in the repo, a log or my script. Whoever calls this passes the places in; it knows no position itself.
import { ROUTES } from './config.js';
import { read, remove, write } from './storage.js';

const API = 'https://api.heigit.org/openrouteservice/v2/directions';
const KEY = 'missions.routes.v1'; // { key }

export const routeKey = () => read(KEY)?.key || '';
export function setRouteKey(text) {
  const key = text.replace(/\s/g, '');
  if (key) write(KEY, { key }); else remove(KEY);
}

// `code`: no-key, key (refused), quota (used up for today), busy (too many in a minute), none (no route), far, offline, server, or stopped
export class RouteError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// Their type of a turn that ends a part of the route: a stop on the way, or the end
const GOAL = 10;
const DEPART = 11;

// From their GeoJSON to { mode, meters, seconds, line, steps }, see routes.js
export function routeFrom(answer, mode) {
  const [feature] = answer?.features || [];
  const line = (feature?.geometry?.coordinates || []).map(([lng, lat]) => [lng, lat]); // without the height
  const { summary = {}, segments = [] } = feature?.properties || {};
  if (line.length < 2 || line.flat().some((n) => !Number.isFinite(n))) throw new RouteError('none');
  const steps = segments.flatMap((segment, i) => (segment.steps || [])
    .filter((step) => i === 0 || step.type !== DEPART) // leaving a stop isn't a turn
    .map((step) => ({
      type: step.type, at: Math.min(line.length - 1, Math.max(0, Number(step.way_points?.[0]) || 0)), name: !step.name || step.name === '-' ? '' : String(step.name),
      ...(Number(step.exit_number) > 0 && { exit: Number(step.exit_number) }), ...(step.type === GOAL && i < segments.length - 1 && { isStop: true }),
    })));
  // Without a distance, they are the same place: there is nothing to do.
  return { mode, meters: Number(summary.distance) || 0, seconds: Number(summary.duration) || 0, line, steps };
}

// What an answer that isn't a route means
export function problemOf(status, body) {
  const text = JSON.stringify(body || '').toLowerCase();
  const code = Number(body?.error?.code);
  if (status === 429) return text.includes('quota') ? 'quota' : 'busy';
  if (status === 403) return text.includes('quota') || text.includes('limit') ? 'quota' : 'key';
  if (status === 401) return 'key';
  if (code === 2004) return 'far';
  if (status === 404 || code === 2009 || code === 2010) return 'none';
  return 'server';
}

const round = (n) => Math.round(n * 1e5) / 1e5; // a metre

// `places` are { lat, lng }: the start, maybe a stop, and the end.
export async function askRoute(mode, places, signal) {
  const key = routeKey();
  if (!key) throw new RouteError('no-key');
  if (!/^[\x21-\x7e]+$/.test(key)) throw new RouteError('key'); // a header can't have it
  if (navigator.onLine === false) throw new RouteError('offline');
  const mine = new AbortController();
  const stop = () => mine.abort();
  signal?.addEventListener('abort', stop);
  const tooLong = setTimeout(stop, ROUTES.timeoutMs);
  try {
    const response = await fetch(`${API}/${ROUTES.modes[mode].profile}/geojson`, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', signal: mine.signal,
      headers: { Authorization: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ coordinates: places.map(({ lat, lng }) => [round(lng), round(lat)]), instructions: true, language: 'en' }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new RouteError(problemOf(response.status, body));
    return routeFrom(body, mode);
  } catch (error) {
    if (signal?.aborted) throw new RouteError('stopped');
    if (error instanceof RouteError) throw error;
    throw new RouteError(error instanceof TypeError ? 'offline' : 'server'); // a TypeError is what fetch throws without a connection
  } finally {
    clearTimeout(tooLong);
    signal?.removeEventListener('abort', stop);
  }
}
