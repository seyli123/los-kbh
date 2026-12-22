// The pause menu's rows in words: what each page has now, and what needs attention. `summaryOf` is pure, so it's easy to test.
import { SKIES, STAGES } from './config.js';
import { homeLookup, officeLookup } from './missions.js';
import { imageOf } from './images.js';
import { kr } from './money.js';
import { storageUsed } from './night-db.js';
import { isMissing } from './places.js';
import { getStations, radioNow } from './radio.js';
import { routeKey } from './routing.js';
import { getChoices } from './safehouse.js';
import { count } from './settings-parts.js';
import { clientId, isConnected } from './spotify.js';
import { TROUBLE, ago, oldKeyEnds } from './status.js';
import { getCached, getMine, isLive } from './sync.js';
import { getAlive, getCosts, getHeist } from './wallet.js';

const wrong = (text) => ({ text, isWrong: true });
const plain = (...parts) => ({ text: parts.filter(Boolean).join(' · '), isWrong: false });

const SUMMARIES = {
  me: ({ name, home, office, job, lost }) => (lost ? wrong(`${lost} address not found`)
    : plain(name || 'Player One', [home && 'home', office && 'office', job && 'job'].filter(Boolean).join(', ') || 'no addresses yet')),
  cash: ({ costs }) => (costs.length ? plain(count(costs.length, 'monthly payment'), kr(costs.reduce((sum, cost) => sum + Number(cost.amount), 0))) : plain('No monthly payments')),
  heists: ({ heist, sharks = 0 }) => (heist || sharks ? plain(sharks > 0 && count(sharks, 'loan shark'), heist?.name, heist && !sharks && count(heist.steps.length, 'prep step')) : plain('Nothing planned')),
  map: ({ hasRouteKey }) => (hasRouteKey ? plain('Routes ready') : wrong('Needs a key')),
  radio: ({ spotify, stations }) => ({
    connected: plain('Spotify connected', count(stations, 'station')), reconnect: wrong('Connect Spotify again'), disconnected: wrong('Spotify disconnected'), never: wrong('Spotify not connected'),
  })[spotify],
  safehouse: ({ keepDays, storage }) => plain(`Tapes kept ${keepDays} days`, storage),
  looks: ({ bodies, skies, hasName }) => (bodies || skies || hasName
    ? plain(bodies && count(bodies, 'body', 'bodies'), skies && count(skies, 'skyline'), hasName && 'name') : plain('Drawings, no images yet')),
  connection: ({ live, problem, oldKey, syncedAt }) => (!live ? plain('Playing the demo')
    : problem ? wrong(TROUBLE[problem].short)
      : oldKey ? wrong(`Your old key stops ${oldKeyEnds(oldKey)}`)
        : plain(syncedAt ? 'Script and key working' : 'Not synced yet')),
};
export const summaryOf = (id, now) => SUMMARIES[id](now);

export function syncedShort({ live, syncing, syncedAt }) {
  if (!live) return 'Demo';
  return syncing ? 'Syncing…' : syncedAt ? `Synced ${ago(syncedAt)}` : 'Not synced yet';
}

let storage = null; // known a moment later, see askStorage
export async function askStorage() { storage = await storageUsed(); return storage; }

// Everything the rows are about. `app` is what only app.js knows: { problem, syncing }
export function menuNow({ problem = null, syncing = false } = {}) {
  const live = isLive();
  const cached = getCached();
  const lost = (address) => Boolean(address) && isMissing(address);
  return {
    live, problem, syncing, syncedAt: cached?.at, oldKey: cached?.oldKey,
    name: getMine('name'), home: getMine('home'), office: getMine('office'), job: getMine('job'),
    lost: lost(homeLookup()) ? 'Home' : lost(officeLookup()) ? 'Office' : null,
    costs: getCosts(), heist: getHeist(), sharks: getAlive().length, hasRouteKey: Boolean(routeKey()),
    spotify: isConnected() ? (radioNow().kind === 'reconnect' ? 'reconnect' : 'connected') : clientId() ? 'disconnected' : 'never', stations: getStations().length,
    keepDays: getChoices().keepDays, storage,
    bodies: STAGES.filter(({ id }) => imageOf(id)).length, skies: SKIES.filter(({ id }) => imageOf(id)).length, hasName: Boolean(imageOf('name')),
  };
}
