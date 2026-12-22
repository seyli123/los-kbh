// Saved progress: cash, finished missions, and the last known position. For my real
// missions, the script has the game too, see sync.js. This copy works without internet.
import { KINDS } from './config.js';
import { read, write } from './storage.js';

// The demo and my real missions each have their own game, so real life starts at $0.
const GAME_KEYS = { demo: 'missions.game.v1', live: 'missions.game.live.v1' };
const POSITION_KEY = 'missions.position.v1';
const KEEP_DAYS = 400; // forget finished missions after this; the cash stays

let key;
let game;

export function openGame(mode) {
  key = GAME_KEYS[mode];
  game = readGame(key);
}
function readGame(from) {
  const saved = read(from);
  const oldest = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  const done = Object.entries(saved?.done || {}).filter(([, d]) => d.at > oldest);
  return { cash: saved?.cash || 0, done: Object.fromEntries(done) };
}
openGame('demo');

export const getCash = () => game.cash;
export const isDone = (id) => Object.hasOwn(game.done, id);
export const doneAt = (id) => (isDone(id) ? new Date(game.done[id].at) : null);

export const isDropped = (id) => isDone(id) && Boolean(game.done[id].dropped);

// Everything finished in the open game, for my character.
export const allDone = () => game.done;

// A payment: the script says so. The demo, and an older script, don't.
export const isPayment = (mission) => mission.payment ?? ['bill', 'debt'].includes(mission.category);
// What it counts for, if anything.
// A loan shark's isn't one: the hit itself raises Respect.
export const kindOf = (mission) => (mission.shift ? 'shift' : mission.shark ? undefined
  : isPayment(mission) ? (mission.overdue ? 'paylate' : 'pay')
  : KINDS.find((kind) => kind === mission.category));

// My real game, also while the demo is open: { id: { reward, at, dropped, kind } }
export const liveDone = () => readGame(GAME_KEYS.live).done;

// Takes over the game from the script. It only knows about the missions in `ids`, and about
// everything since `since` that counts for my character.
export function updateLiveGame({ cash, done, since }, ids) {
  const live = { cash, done: liveDone() };
  const counted = since ? Object.keys(live.done).filter((id) => live.done[id].kind && live.done[id].at >= since) : [];
  for (const id of new Set([...ids, ...counted, ...Object.keys(done)])) {
    const { kind } = live.done[id] || {};
    // An older script doesn't send the kind back.
    if (Object.hasOwn(done, id)) live.done[id] = { ...(kind && { kind }), ...done[id] }; else delete live.done[id];
  }
  write(GAME_KEYS.live, live);
  if (key === GAME_KEYS.live) game = live;
}

export function complete(mission) {
  if (isDone(mission.id)) return;
  const kind = kindOf(mission);
  game.done[mission.id] = { reward: mission.reward, at: new Date().toISOString(), ...(kind && { kind }) };
  game.cash += mission.reward;
  write(key, game);
}

// Over, but without the cash, and not shown any more.
export function drop(id) {
  game.done[id] = { reward: 0, at: new Date().toISOString(), dropped: true };
  write(key, game);
}

export function undo(id) {
  if (!isDone(id)) return;
  game.cash = Math.max(0, game.cash - game.done[id].reward);
  delete game.done[id];
  write(key, game);
}

export const getLastPosition = () => read(POSITION_KEY);
export const saveLastPosition = ({ lat, lng }) => write(POSITION_KEY, { lat, lng });
