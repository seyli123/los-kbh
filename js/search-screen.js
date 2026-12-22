// The search on the map: the round button above the next mission, and the field with the results over a dimmed map. See search.js.
import { CATEGORIES } from './config.js';
import { distanceKm, distanceText } from './geo.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { clearRecent, createSearch, recentPlaces, rememberPlace } from './search.js';

const screen = document.querySelector('#search');
const button = document.querySelector('#search-button');
const svg = (...args) => raw(icon(...args));

let hooks = {};      // { mine(), near(), from(), choose(place) }, see useSearch
let shown = [];      // the places in the list, by their number
let asked = {};      // what openSearch was called with
const nearest = () => asked.near || hooks.near();
export const isSearchOpen = () => !screen.hidden;

// `mine()`: the safehouse, the office and today's missions with a place: { name, type, icon, color, area, lat, lng, missionId }.
// `near()`: where to look first. `from()`: where I am, or null, for the distances.
export function useSearch(options) { hooks = options; }

const SAYS = {
  searching: ['Searching…'],
  none: ['Nothing found', 'Check the spelling, or add the city.'],
  offline: ['No connection', 'The search needs the internet. Your places still work.'],
  failed: ['The search isn’t answering', 'Try again in a moment.'],
};

function row(place) {
  const from = hooks.from();
  const number = shown.push(place) - 1;
  return html`
    <li><button type="button" class="place" data-place="${number}">
      <span class="disc" style="--color:${place.color}">${svg(place.icon, 16, 2.4)}</span>
      <span class="place-main"><b>${place.name}</b><span>${[place.type, place.area].filter(Boolean).join(' · ')}</span></span>
      ${from && html`<span class="place-far">${distanceText(distanceKm(from, place) * 1000)}</span>`}
    </button></li>`;
}
const listOf = (places) => html`<ul class="place-list">${places.map(row)}</ul>`;

function show({ status, places }) {
  const list = screen.querySelector('.search-results');
  if (!list) return;
  shown = [];
  const recent = recentPlaces();
  const [head, more] = SAYS[status] || [];
  render(list, status === 'found' ? listOf(places) : html`
    ${head && html`<p class="search-says ${status}" role="status"><b>${head}</b>${more && html`<span>${more}</span>`}</p>`}
    ${status !== 'searching' && status !== 'none' && html`
      <h2 class="search-head">Your places</h2>
      ${listOf(hooks.mine())}
      ${recent.length > 0 && html`
        <div class="search-recent"><h2 class="search-head">Recent</h2><button type="button" data-search="clear">Clear</button></div>
        ${listOf(recent)}`}`}`);
}
const search = createSearch({ onChange: show });

// In the tap itself, because iOS only shows the keyboard then. To find the place of a mission: `text` is filled in, `near` is
// where to look first, `title` is the mission's, and `choose(place)` gets the one I pick. `back` has the focus afterwards.
export function openSearch({ text = '', near = null, title = null, choose = null, back = button } = {}) {
  if (isSearchOpen()) return;
  asked = { near, choose, back };
  render(screen, html`
    <div class="search-bar">
      ${svg('search', 19, 2.4)}
      <input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="${title ? 'Where is it?' : 'Search a place'}" aria-label="${title ? `Find the place of ${title}` : 'Search a place'}" value="${text}">
      <button type="button" data-search="close" aria-label="Close">${svg('close', 20, 2.4)}</button>
    </div>
    <div class="search-results"></div>`);
  screen.hidden = false;
  show({ status: 'short' });
  screen.querySelector('input').focus({ preventScroll: true });
  if (text) search.type(text, nearest());
  fit();
}
export function closeSearch() {
  if (!isSearchOpen()) return;
  search.stop();
  screen.querySelector('input')?.blur(); // the keyboard goes too
  screen.hidden = true;
  render(screen, '');
}

// The keyboard covers the page instead of making it smaller, so the list ends above it.
const view = window.visualViewport;
function fit() { if (isSearchOpen() && view) screen.style.setProperty('--seen', `${Math.round(view.height)}px`); }
view?.addEventListener('resize', fit);

render(button, svg('search', 21, 2.4));
button.addEventListener('click', () => openSearch());
screen.addEventListener('input', ({ target }) => search.type(target.value, nearest()));
screen.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { event.stopPropagation(); closeSearch(); asked.back?.focus({ preventScroll: true }); }
  if (event.key === 'Enter' && event.target.matches('input')) event.target.blur(); // the results stay, the keyboard goes
});
screen.addEventListener('click', (event) => {
  const { place, search: action } = event.target.closest('button')?.dataset || {};
  if (place) {
    const chosen = shown[Number(place)];
    if (!chosen.isMine) rememberPlace(chosen);
    closeSearch();
    (asked.choose || hooks.choose)(chosen);
  } else if (action === 'clear') { clearRecent(); show({ status: 'short' }); }
  else if (action === 'close' || event.target === screen) closeSearch();
});

// A place of my own, for `mine()`
export const placeOf = (category, spot, more) => ({ icon: CATEGORIES[category].icon, color: CATEGORIES[category].color, lat: spot.lat, lng: spot.lng, isMine: true, ...more });
