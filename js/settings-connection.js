// Settings → CONNECTION: my script's address and key.
import { html } from './html.js';
import { FieldError, PROBLEMS, isSecondTap } from './settings-parts.js';
import { SyncError, connect, forget, getSettings, isLive, parseConnection } from './sync.js';
import { summaryOf } from './settings-menu.js';

export const connectionFields = (saved) => html`
  <label>Web app address
    <input name="address" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
           placeholder="https://script.google.com/…/exec" value="${saved?.url || ''}">
  </label>
  <label>Secret key
    <input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false">
  </label>`;

// The key is only put in with JS, so it's never in the HTML.
export function fillKey(form) { form.elements.key.value = getSettings()?.key || ''; }

// What went wrong, at the field it's about
const FIELD_OF = { address: 'address', unreachable: 'address', 'no-key': 'key', key: 'key' };
const atField = (form, error) => (error instanceof SyncError && FIELD_OF[error.code] ? new FieldError(form.elements[FIELD_OF[error.code]], PROBLEMS[error.code]) : error);

// Connects with what is in the form. The whole address can be pasted, with ?key= in it.
export async function connectWith(form, mine = {}) {
  try {
    await connect(parseConnection(form.elements.address.value, form.elements.key.value), mine);
  } catch (error) { throw atField(form, error); }
}

export const connection = {
  id: 'connection', name: 'Connection', icon: 'link',
  view: () => html`
    <p class="settings-hint">${isLive() ? 'Your calendar, email and reminders come from your own script. A new key? Paste it here, or the whole address with the key in it.'
      : 'Connect your own calendar, email and reminders. Paste the whole address with the key in it, or fill in both.'}</p>
    ${connectionFields(getSettings())}
    ${getSettings()?.url && html`<button type="button" class="button quiet" data-do="forget">Forget this connection</button>`}
    <p class="settings-note">The address and the key are saved in this browser only. Your addresses, names, job, payments, heists and cash are also saved in your own script, and the images in your own Google Drive.</p>`,
  drawn: fillKey,
  status(now) { const { text, isWrong } = summaryOf('connection', now); return { text: text === 'Script and key working' ? 'Working' : text, isWrong }; },
  state: (form) => JSON.stringify([form.elements.address.value.trim(), form.elements.key.value.trim()]),
  // From the demo it's there right away, because the address can still be the right one.
  button: () => ({ label: isLive() ? 'Save' : 'Connect', busy: 'Connecting…', isAlways: !isLive() }),
  async save(form) {
    const wasLive = isLive();
    await connectWith(form);
    return wasLive ? undefined : 'close'; // straight to my own game
  },
  start({ form, close }) {
    form.addEventListener('click', ({ target }) => {
      const button = target.closest('[data-do="forget"]');
      if (button && isSecondTap(button, 'Tap again to forget it')) { forget(); close(true); }
    });
  },
};
