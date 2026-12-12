// Saved progress: cash, finished missions, and the last known position.
// Everything stays in this browser's localStorage.
const KEY = 'missions.game.v1';
const POSITION_KEY = 'missions.position.v1';

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or full: play on without saving */ }
}

const saved = read(KEY);
const game = { cash: saved?.cash || 0, done: saved?.done || {} };

export const getCash = () => game.cash;
export const isDone = (id) => Object.hasOwn(game.done, id);

export function complete(mission) {
  if (isDone(mission.id)) return;
  game.done[mission.id] = { reward: mission.reward, at: new Date().toISOString() };
  game.cash += mission.reward;
  write(KEY, game);
}

export function undo(id) {
  if (!isDone(id)) return;
  game.cash = Math.max(0, game.cash - game.done[id].reward);
  delete game.done[id];
  write(KEY, game);
}

export const getLastPosition = () => read(POSITION_KEY);
export const saveLastPosition = ({ lat, lng }) => write(POSITION_KEY, { lat, lng });
