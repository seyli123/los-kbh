// Settings → MAP: my key for the routes and the GPS. Saved at once, on this phone only.
import { html } from './html.js';
import { routeKey, setRouteKey } from './routing.js';

export const map = {
  id: 'map', name: 'Map', icon: 'map',
  view: () => html`
    <label>openrouteservice key
      <input name="routeKey" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="400" placeholder="For routes and the GPS">
      <span class="settings-hint" data-route-says></span>
    </label>
    <p class="settings-hint">Free, from <a href="https://account.heigit.org/signup" target="_blank" rel="noreferrer">account.heigit.org</a>, see SETUP.md. Without it, the map, the search and the time estimates still work.</p>`,
  status: ({ hasRouteKey }) => (hasRouteKey ? { text: 'Routes ready' } : { text: 'Needs a key', isWrong: true }),
  drawn(form) { form.elements.routeKey.value = routeKey(); this.refresh(form); }, // not in the HTML above
  refresh(form) { form.querySelector('[data-route-says]').textContent = routeKey() ? 'Saved on this phone only.' : 'Paste the whole key. It’s saved at once, on this phone only.'; },
  start({ form, says, refresh }) {
    form.addEventListener('input', () => { setRouteKey(form.elements.routeKey.value); refresh(); says(routeKey() ? 'Saved' : 'Removed'); });
    form.addEventListener('submit', () => form.elements.routeKey.blur());
  },
};
