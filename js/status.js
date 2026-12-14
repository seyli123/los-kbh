// What the small pill under the header and the notice above the list say. Only words and
// choices, so it's easy to test; app.js draws them.

export const TROUBLE = {
  offline: { short: 'Offline', long: 'You’re offline.', after: 'What you finish now is sent later.' },
  unreachable: { short: 'No answer from the script', long: 'The script doesn’t answer.', action: 'retry' },
  server: { short: 'The script has a problem', long: 'The script answered, but something went wrong there.', after: 'If it keeps happening, run checkSetup in Apps Script.', action: 'retry' },
  busy: { short: 'Too many requests', long: 'The script gets too many requests at once.', after: 'Wait a minute.', action: 'retry' },
  key: { short: 'The key doesn’t work', long: 'The script doesn’t accept your key any more.', action: 'settings' },
};
const LABELS = { retry: 'Retry', settings: 'Settings', map: 'Retry', location: 'Turn on' };
// `day` is the last one that my old key works, see newKey in Code.gs.
const oldKeyEnds = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const withLabel = (text, action) => ({ text, action, label: LABELS[action] });

// The most important thing to say, or null: { text, action, label }. `now` has:
// tab, updateReady, offline, problem, syncing, slow, listTime, mapFailed, oldKey, locationOff, allDone
export function pill(now) {
  if (now.updateReady) return { text: 'New version', action: 'update', label: 'Tap to update' };
  if (now.tab !== 'map') return null; // the list has its own notice
  if (now.offline) return { text: ['Offline', now.listTime && `list from ${now.listTime}`].filter(Boolean).join(' · ') };
  if (now.syncing && (now.slow || now.problem)) return { text: now.slow ? 'Still trying…' : 'Trying again…' };
  if (now.problem) return withLabel(TROUBLE[now.problem].short, TROUBLE[now.problem].action);
  if (now.mapFailed) return withLabel('The map can’t load', 'map');
  if (now.oldKey) return withLabel(`Your old key stops ${oldKeyEnds(now.oldKey)}`, 'settings');
  if (now.locationOff) return withLabel('Location is off', 'location');
  if (now.allDone) return { text: 'No missions. Lay low.' };
  return null;
}

// Above the list: { text, action, label }, or null. It stays while trying again, so the list
// doesn't jump.
export function notice(now) {
  const problem = now.offline ? 'offline' : now.problem;
  if (!problem) return now.oldKey ? withLabel(`This app still uses your old key, which stops working on ${oldKeyEnds(now.oldKey)}. Put the new one in the settings.`, 'settings') : null;
  const { long, after, action } = TROUBLE[problem];
  const text = [long, now.listTime && `Showing the list from ${now.listTime}.`, after].filter(Boolean).join(' ');
  return now.syncing && action === 'retry' ? { text, label: 'Trying…' } : withLabel(text, action);
}

// "just now", "3 min ago", "2 hours ago", "Sat 14:02"
export function ago(at, now = Date.now()) {
  const minutes = Math.floor(Math.max(0, now - at) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  return new Date(at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).replace(',', '');
}
