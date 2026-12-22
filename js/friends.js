// "Take 140 kr off your cash?" after I finished a mission about paying a friend. The script says which ones are (`friend` in the
// mission, see friendOf_ in Code.gs). It's kept on this phone until I answer, because the banner goes first, and iOS can close the app.
import { read, remove, write } from './storage.js';

const KEY = 'missions.friendAsks.v1'; // { mission id: { amount, name, title, at } }
export const getFriendAsks = () => read(KEY) || {};
export const forgetFriendAsks = () => remove(KEY);

export function askLater({ id, title, friend }) {
  write(KEY, { ...getFriendAsks(), [id]: { amount: friend.amount, name: friend.name || '', title, at: Date.now() } });
}
// Answered, or the mission is open again
export function dontAsk(ids) {
  const asks = getFriendAsks();
  if (!ids.some((id) => asks[id])) return;
  for (const id of ids) delete asks[id];
  write(KEY, asks);
}
// A new key each time I finish it, so one that I finish again is asked about again
export const askKey = (id, ask) => `friend-${id}-${ask.at}`;
