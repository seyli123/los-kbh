// Saved progress: cash, finished missions, and the last known position. For my real
// missions, the script has the game too, see sync.js. This copy works without internet.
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

// My real game, also while the demo is open: { id: { reward, at, dropped } }
export const liveDone = () => readGame(GAME_KEYS.live).done;

// Takes over the game from the script. It only knows about the missions in `ids`.
export function updateLiveGame({ cash, done }, ids) {
  const live = { cash, done: liveDone() };
  for (const id of ids) {
    if (Object.hasOwn(done, id)) live.done[id] = done[id]; else delete live.done[id];
  }
  write(GAME_KEYS.live, live);
  if (key === GAME_KEYS.live) game = live;
}

export function complete(mission) {
  if (isDone(mission.id)) return;
  game.done[mission.id] = { reward: mission.reward, at: new Date().toISOString() };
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
