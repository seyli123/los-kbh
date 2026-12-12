// The screen where I connect my Apps Script, or choose the demo.
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { SyncError, connect, forget, getSettings, isLive, parseConnection, useDemo } from './sync.js';

export const PROBLEMS = {
  address: 'That isn’t an Apps Script address. It starts with https://script.google.com/ and ends with /exec.',
  'no-key': 'Fill in the secret key too.',
  key: 'Wrong key. Copy it again from Script Properties.',
  unreachable: 'No answer. Check the address, and that the web app’s access is set to “Anyone”.',
  offline: 'You’re offline.',
  server: 'The script answered, but something went wrong there. Run checkSetup in Apps Script.',
};

const screen = document.querySelector('#settings');

// Resolves when the screen closes: true if the choice or the connection changed.
export function openSettings({ firstRun = false } = {}) {
  const saved = getSettings();
  const live = isLive();
  render(screen, html`
    <form class="settings-in" novalidate>
      <div class="settings-top">
        <h1>${firstRun ? 'Get connected' : 'Settings'}</h1>
        ${!firstRun && html`<button type="button" class="card-close" data-do="close" aria-label="Close">${raw(icon('close', 18, 2.4))}</button>`}
      </div>
      <p class="settings-intro">Connect your own calendar, email and reminders, or play with made-up missions.</p>
      <label>Web app address
        <input name="address" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
               placeholder="https://script.google.com/…/exec" value="${saved?.url || ''}">
      </label>
      <label>Secret key
        <input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${saved?.key || ''}">
      </label>
      <p class="settings-problem" role="alert"></p>
      <button class="button primary">Connect</button>
      ${(firstRun || live) && html`<button type="button" class="button" data-do="demo">${live ? 'Switch to the demo' : 'Play the demo'}</button>`}
      ${saved?.url && html`<button type="button" class="button quiet" data-do="forget">Forget this connection</button>`}
      <p class="settings-note">Both are saved in this browser only.</p>
    </form>`);

  const form = screen.querySelector('form');
  const problem = screen.querySelector('.settings-problem');
  screen.hidden = false;
  screen.scrollTop = 0;

  return new Promise((resolve) => {
    const close = (changed) => {
      screen.hidden = true;
      screen.replaceChildren(); // don't leave the key in the page
      document.removeEventListener('keydown', onKey);
      resolve(changed);
    };
    const onKey = (event) => { if (event.key === 'Escape' && !firstRun) close(false); };
    document.addEventListener('keydown', onKey);

    form.addEventListener('click', (event) => {
      const action = event.target.closest('[data-do]')?.dataset.do;
      if (action === 'close') close(false);
      if (action === 'demo') { useDemo(); close(true); }
      if (action === 'forget') { forget(); close(true); }
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const buttons = [...form.querySelectorAll('button')];
      const submit = form.querySelector('.primary');
      problem.textContent = '';
      try {
        const connection = parseConnection(form.address.value, form.key.value);
        buttons.forEach((b) => { b.disabled = true; });
        submit.textContent = 'Connecting…';
        await connect(connection);
        close(true);
      } catch (error) {
        if (!(error instanceof SyncError)) console.error(error);
        problem.textContent = PROBLEMS[error.code] || PROBLEMS.server;
        buttons.forEach((b) => { b.disabled = false; });
        submit.textContent = 'Connect';
      }
    });
  });
}
