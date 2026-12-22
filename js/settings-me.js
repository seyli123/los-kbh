// Settings → ME: my character's name, my home, my office and my job.
import { html } from './html.js';
import { homeLookup, homeSpot, officeLookup, officeSpot } from './missions.js';
import { isLooking, isMissing } from './places.js';
import { words } from './settings-parts.js';
import { getMine, isLive, setMine } from './sync.js';

// Whether my home and my office are on the map, because without them I'd wonder where they went.
function placeStatus(address, spot, without) {
  if (!address) return { text: without };
  if (spot) return { text: `On the map${spot.area ? ` in ${spot.area}` : ''}.` };
  if (isMissing(address)) return { text: 'This address can’t be found, so it isn’t on the map. Check the street, the number and the postcode.', missing: true };
  return { text: isLooking(address) ? 'Finding it on the map…' : 'Not looked up yet. The app tries again at the next sync.' };
}
const STATUS = {
  home: () => placeStatus(homeLookup(), homeSpot(), 'Puts your safehouse on the map. Include the postcode.'),
  office: () => placeStatus(officeLookup(), officeSpot(), 'Puts your office on the map. Open the app there, and “Clock in” is at the office that day.'),
};
const hint = (name) => {
  const { text, missing } = STATUS[name]();
  return html`<span class="settings-hint ${missing && 'missing'}" data-place="${name}">${text}</span>`;
};

const FIELDS = { name: 'nickname', home: 'home', office: 'office', job: 'job' }; // what sync.js calls it: the field
export const mineNow = () => Object.fromEntries(Object.keys(FIELDS).map((name) => [name, getMine(name)]));
export const mineIn = (form) => Object.fromEntries(Object.entries(FIELDS).map(([name, field]) => [name, words(form.elements[field].value)]));
// Only what I changed, so another browser's change isn't undone
export const mineChanges = (typed, before) => Object.fromEntries(Object.entries(typed).filter(([name, text]) => text !== before[name]));

export const mineFields = (mine) => html`
  <label>Character name
    <input name="nickname" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="24"
           placeholder="Player One" value="${mine.name}">
  </label>
  <label>Home address
    <input name="home" type="text" autocomplete="street-address" autocapitalize="words" spellcheck="false" maxlength="150"
           placeholder="Street 12, 2200 København N" value="${mine.home}">
    ${hint('home')}
  </label>
  <label>Office address
    <input name="office" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="150"
           placeholder="Street 12, 1620 København V" value="${mine.office}">
    ${hint('office')}
  </label>
  <label>My job
    <input name="job" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="150"
           placeholder="Company, company.com" value="${mine.job}">
    <span class="settings-hint">Your employer, and the part after the @ in your work email. The app then knows which meetings are work.</span>
  </label>`;

let before = {}; // what the fields had when they were drawn
export const me = {
  id: 'me', name: 'Me', icon: 'user',
  view() {
    before = mineNow();
    return html`${!isLive() && html`<p class="settings-hint">The demo doesn’t use these. They wait here until you connect your own game.</p>`}
      ${mineFields(before)}
      <p class="settings-note">Saved in this browser and in your own script. To delete one, empty the field and save.</p>`;
  },
  status: ({ lost, home }) => (lost ? { text: `${lost} not found`, isWrong: true } : { text: home && homeSpot() && isLive() ? 'Home on the map' : '' }),
  state: (form) => JSON.stringify(mineIn(form)),
  save(form) { Object.entries(mineChanges(mineIn(form), before)).forEach(([name, text]) => setMine(name, text)); },
  // An address can be found, or not, while this is open.
  refresh(form) {
    for (const element of form.querySelectorAll('[data-place]')) {
      const { text, missing } = STATUS[element.dataset.place]();
      element.textContent = text;
      element.classList.toggle('missing', Boolean(missing));
    }
  },
};
