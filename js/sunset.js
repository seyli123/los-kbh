// The sunset of the job offer screen, the weekly recap and the daily boss: the sky, a striped retro sun, and the city's
// spires in front of it. `n` makes the ids unique when there is more than one on the page.
import { raw } from './html.js';

const WIDE = 340;
const SKYLINE = 'M0 118V104h14v-6h12v8h12V96h6l3-16 3 16h8v6h14V92h8v8h12v4h12V94h6l3-20 3 20h8v6h14v-4h12v10h12v-6h12V90h6l3-20 3 20h6v8h14v6h14V94h8v6h12v-8h6l3-14 3 14h8v10h14v-6h14v8h12v-6h12v-8h6l3-8 3 8h6v10h10v18z';
// The sun's stripes, from its bottom: [how far up, how high], for a sun of 56
const STRIPES = [[35, 7], [25, 5.5], [16.5, 4.5], [9, 3.5], [2.5, 2.5]];

// The colours: the sky from top to bottom, and the sun from its top
const SKIES = {
  sunset: { sky: [[0, '#2b1046'], [0.34, '#7a1f6b'], [0.62, '#ff4f7b'], [0.84, '#ffa53a'], [1, '#ffd23d']], sun: [[0, '#ffd23d'], [1, '#ff8a3c']] },
  // The daily boss
  danger: { sky: [[0, '#24061a'], [0.3, '#6e0f35'], [0.58, '#d8203f'], [0.8, '#ff6a3c'], [1, '#ffb347']], sun: [[0, '#ffd23d'], [0.5, '#ff5a36'], [1, '#c8102e']] },
};
const stops = (list) => list.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');

// `height` of the drawing at 340 wide, `sun` its radius, `ground` the colour of the city. `inside` is drawn in the
// top of the sun, above the city, cut by its stripes too: a drawing of 24 by 24. `clear`: no sky, for a page that has it.
export function sunset(n, { className = 'offer-sky', height = 118, sun = 56, ground = '#1a0b22', palette = 'sunset', inside = '', clear = false } = {}) {
  const colours = SKIES[palette];
  const id = (name) => `sunset-${name}-${n}`;
  const k = sun / 56;
  const at = (n) => Number(n.toFixed(1));
  const cut = [`<rect width="${WIDE}" height="${at(height - 38 * k)}"/>`,
    ...STRIPES.map(([up, high]) => `<rect y="${at(height - up * k)}" width="${WIDE}" height="${at(high * k)}"/>`)].join('');
  return raw(`<svg class="${className}" viewBox="0 0 ${WIDE} ${height}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id('sky')}" x1="0" y1="0" x2="0" y2="1">${stops(colours.sky)}</linearGradient>
      <linearGradient id="${id('sun')}" x1="0" y1="0" x2="0" y2="1">${stops(colours.sun)}</linearGradient>
      <clipPath id="${id('cut')}">${cut}</clipPath>
    </defs>
    ${clear ? '' : `<rect width="${WIDE}" height="${height}" fill="url(#${id('sky')})"/>`}
    <circle cx="${WIDE / 2}" cy="${at(height - 4 * k)}" r="${sun}" fill="url(#${id('sun')})" clip-path="url(#${id('cut')})"/>
    ${inside && `<g clip-path="url(#${id('cut')})"><svg x="${at(WIDE / 2 - sun * 0.31)}" y="${at(height - 4 * k - sun * 0.94)}" width="${at(sun * 0.62)}" height="${at(sun * 0.62)}" viewBox="0 0 24 24">${inside}</svg></g>`}
    <path d="${SKYLINE}" fill="${ground}"${height === 118 ? '' : ` transform="translate(0 ${height - 118})"`}/>
  </svg>`);
}
