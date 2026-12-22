// "Get connected", the first time the app opens: connect my own script, or play the demo.
import { html, render } from './html.js';
import { connectWith, connectionFields, fillKey } from './settings-connection.js';
import { mineChanges, mineFields, mineIn, mineNow } from './settings-me.js';
import { FieldError, PROBLEMS } from './settings-parts.js';
import { SyncError, getSettings, useDemo } from './sync.js';

// Resolves when I chose.
export function openFirstRun(screen) {
  const before = mineNow();
  render(screen, html`
    <div class="set-first"><form class="settings-in" novalidate>
      <div class="settings-top"><h1>Get connected</h1></div>
      <p class="settings-intro">Connect your own calendar, email and reminders, or play with made-up missions.</p>
      ${connectionFields(getSettings())}
      ${mineFields(before)}
      <p class="settings-problem" role="alert"></p>
      <button class="button primary">Connect</button>
      <button type="button" class="button" data-demo>Play the demo</button>
      <p class="settings-note">The address and the key are saved in this browser only. Your addresses, names, job, payments, heists and cash are also saved in your own script, and the images in your own Google Drive.</p>
    </form></div>`);
  const form = screen.querySelector('form');
  const problem = screen.querySelector('.settings-problem');
  fillKey(form);
  screen.hidden = false;
  return new Promise((resolve) => {
    const close = () => {
      screen.hidden = true;
      screen.replaceChildren(); // don't leave the key in the page
      resolve(true);
    };
    form.querySelector('[data-demo]').addEventListener('click', () => { useDemo(); close(); });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const buttons = [...form.querySelectorAll('button')];
      const submit = form.querySelector('.primary');
      problem.textContent = '';
      buttons.forEach((b) => { b.disabled = true; });
      submit.textContent = 'Connecting…';
      try {
        await connectWith(form, mineChanges(mineIn(form), before));
        close();
      } catch (error) {
        const isKnown = error instanceof FieldError || error instanceof SyncError;
        if (!isKnown) console.error(error);
        problem.textContent = error instanceof FieldError ? error.message : PROBLEMS[error.code] || PROBLEMS.server;
        buttons.forEach((b) => { b.disabled = false; });
        submit.textContent = 'Connect';
      }
    });
  });
}
