// The fixed headings, as images of lettering (images/titles/). What changes, such as amounts, dates and
// names, stays text. All are 335 pixels high, with the letters on the same line, so one height in the CSS
// (--h) gives the same size of letters everywhere. mission-passed.png isn't used yet.
import { html } from './html.js';

export const TITLE_HEIGHT = 335;
// The width of each, for the space it takes before it has loaded
export const TITLES = {
  afternoon: 1332,
  anytime: 1065,
  cash: 616,
  character: 1356,
  cold: 1327,
  copenhagen: 1492,
  evening: 984,
  heat: 1765,
  'mission-complete': 2209,
  'mission-passed': 1905,
  missions: 1129,
  morning: 1060,
  payday: 905,
  'payments-cleared': 2292,
  purchases: 1347,
  settings: 1139,
  'this-months-missions': 2798,
  'todays-moves': 1850,
  upcoming: 1199,
  vault: 710,
};

// <img> with the words as its alt text. `size` is a class: title-l (the top of a screen), title-s (a
// section) or title-xl (a big pop-up).
export const title = (name, alt, size = 'title-l') => html`<img class="title ${size}" src="images/titles/${name}.png"
  width="${TITLES[name]}" height="${TITLE_HEIGHT}" alt="${alt}">`;
