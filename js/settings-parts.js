// What the pages of the settings share. A page is an object:
//   id, name, icon    `id` is also how it's opened from elsewhere
//   view()            what's in its form
//   status()          at its top right: { text, isWrong }
//   start(ctx)        once, when it opens. Returns what to do when it closes
//   drawn(form, ctx)  every time the form was drawn
//   state(form)       only for a page with a Save button: what is filled in, as text. Different from when it was drawn: Save shows
//   save(form)        saves only what's on this page, or throws. 'close' closes the settings
//   button()          { label, busy, isAlways }, when it isn't just "Save"
// ctx: { form, says(text), problem(text), changed(), ask(question), refresh(), close(), go(id) }, see settings-screen.js.
import { html, raw } from './html.js';

export const PROBLEMS = {
  address: 'That isn’t an Apps Script address. It starts with https://script.google.com/ and ends with /exec.',
  'no-key': 'Fill in the secret key too.',
  key: 'Wrong key. Copy it again from Script Properties.',
  unreachable: 'No answer. Check the address, and that the web app’s access is set to “Anyone”.',
  offline: 'You’re offline.',
  server: 'The script answered, but something went wrong there. Run checkSetup in Apps Script.',
  busy: 'Too many requests at once. Wait a minute and try again.',
};

// Something in a field isn't right. `field` is the element, and the text shows right under it.
export class FieldError extends Error {
  constructor(field, text) { super(text); this.field = field; }
}

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join('');
export const words = (text) => text.trim().replace(/\s+/g, ' ');
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const option = (value, label, now) => html`<option value="${value}" ${raw(String(value) === String(now ?? '') ? 'selected' : '')}>${label}</option>`;

// For what can't come back: the first tap asks, the second within 3 seconds does it. True on that one.
export function isSecondTap(button, question) {
  if (button.classList.contains('armed')) { button.classList.remove('armed'); return true; }
  const before = button.textContent;
  button.classList.add('armed');
  button.textContent = question;
  setTimeout(() => {
    if (!button.classList.contains('armed')) return;
    button.classList.remove('armed');
    button.textContent = before;
  }, 3000);
  return false;
}

// In the demo, a page about my own game only says so.
export const onlyLive = (text) => html`<p class="settings-hint">${text}</p><button type="button" class="button primary" data-page="connection">Connect my own game</button>`;
