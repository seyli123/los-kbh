// The screen where I connect my Apps Script, or choose the demo.
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { homeLookup, homeSpot } from './missions.js';
import { isLooking } from './places.js';
import { ago } from './status.js';
import { SyncError, connect, forget, getCached, getHome, getSettings, isLive, parseConnection, setHome, useDemo } from './sync.js';

export const PROBLEMS = {
  address: 'That isn’t an Apps Script address. It starts with https://script.google.com/ and ends with /exec.',
  'no-key': 'Fill in the secret key too.',
  key: 'Wrong key. Copy it again from Script Properties.',
  unreachable: 'No answer. Check the address, and that the web app’s access is set to “Anyone”.',
  offline: 'You’re offline.',
  server: 'The script answered, but something went wrong there. Run checkSetup in Apps Script.',
};

const screen = document.querySelector('#settings');

export const syncedText = () => (getCached()?.at ? `Last synced ${ago(getCached().at)}` : 'Not synced yet');

// Whether the safehouse is on the map, because without it I'd wonder where it went.
function homeStatus() {
  if (!homeLookup()) return 'Puts your safehouse on the map. Include the postcode.';
  if (homeSpot()) return `On the map${homeSpot().area ? ` in ${homeSpot().area}` : ''}.`;
  return isLooking(homeLookup()) ? 'Finding it on the map…' : 'Not on the map yet. Check the street, the number and the postcode.';
}

// Resolves when the screen closes: true if the choice or the connection changed.
export function openSettings({ firstRun = false } = {}) {
  const saved = getSettings();
  const live = isLive();
  const home = getHome();
  render(screen, html`
    <form class="settings-in" novalidate>
      <div class="settings-top">
        <h1>${firstRun ? 'Get connected' : 'Settings'}</h1>
        ${!firstRun && html`<button type="button" class="card-close" data-do="close" aria-label="Close">${raw(icon('close', 18, 2.4))}</button>`}
      </div>
      <p class="settings-intro">Connect your own calendar, email and reminders, or play with made-up missions.</p>
      ${live && html`<p class="settings-synced" data-synced>${syncedText()}</p>`}
      <label>Web app address
        <input name="address" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
               placeholder="https://script.google.com/…/exec" value="${saved?.url || ''}">
      </label>
      <label>Secret key
        <input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${saved?.key || ''}">
      </label>
      <label>Home address
        <input name="home" type="text" autocomplete="street-address" autocapitalize="words" spellcheck="false" maxlength="150"
               placeholder="Street 12, 2200 København N" value="${home}">
        <span class="settings-hint">${homeStatus()}</span>
      </label>
      <p class="settings-problem" role="alert"></p>
      <button class="button primary">${live ? 'Save' : 'Connect'}</button>
      ${(firstRun || live) && html`<button type="button" class="button" data-do="demo">${live ? 'Switch to the demo' : 'Play the demo'}</button>`}
      ${saved?.url && html`<button type="button" class="button quiet" data-do="forget">Forget this connection</button>`}
      <p class="settings-note">The address and the key are saved in this browser only. Your home address is also saved in your own script.</p>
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
        const newHome = form.home.value.trim().replace(/\s+/g, ' ');
        const changedHome = newHome === home ? undefined : newHome;
        if (live && connection.url === saved.url && connection.key === saved.key) {
          // Nothing to connect, so this also works offline.
          if (changedHome !== undefined) setHome(changedHome);
          close(true);
          return;
        }
        buttons.forEach((b) => { b.disabled = true; });
        submit.textContent = 'Connecting…';
        await connect(connection, changedHome);
        close(true);
      } catch (error) {
        if (!(error instanceof SyncError)) console.error(error);
        problem.textContent = PROBLEMS[error.code] || PROBLEMS.server;
        buttons.forEach((b) => { b.disabled = false; });
        submit.textContent = live ? 'Save' : 'Connect';
      }
    });
  });
}
