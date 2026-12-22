// The sunset of the job offer screen, the weekly recap, the daily boss and the heists: the sky, a striped retro sun, and the city's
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
  // The safehouse at night: deep purple, hot pink, orange
  vice: { sky: [[0, '#1c0a33'], [0.38, '#4a1259'], [0.66, '#b0246f'], [0.86, '#ff5c6e'], [1, '#ff9a4a']], sun: [[0, '#ffd23d'], [0.55, '#ff8a3c'], [1, '#ff5c9d']] },
  // A heist: blue, teal, pink, orange, yellow
  heist: { sky: [[0, '#1f3f9e'], [0.26, '#1fb5b8'], [0.54, '#ff4f9e'], [0.78, '#ff9440'], [1, '#ffd84a']], sun: [[0, '#fff06a'], [0.55, '#ff9a3c'], [1, '#ff2e88']] },
  // The morning after it
  sunrise: { sky: [[0, '#231043'], [0.3, '#4b1d63'], [0.55, '#a33a78'], [0.78, '#f2766a'], [1, '#ffc26b']], sun: [[0, '#fff0a8'], [0.6, '#ffc24a'], [1, '#ff7a6b']] },
};

// A loan shark's sea: an orange evening over dark water
const SEA = { sky: [[0, '#1b0b3a'], [0.3, '#6a1b6e'], [0.58, '#ff3f6e'], [0.8, '#ff8a3c'], [1, '#ffd23d']], sun: [[0, '#fff06a'], [0.5, '#ffb03c'], [1, '#ff3f6e']] };
// The fin, with its base at 0 0
const FIN = 'M-58 6C-34 -10 -18 -68 32 -92C18 -58 24 -20 56 6Z';
// The sun going down in a dark sea, with a shark's fin in front of it. `sea` is how high the water is. `fin` is its size, 0 for none. The
// front of the water covers its base, so it can sink (.shark-fin in style.css). Behind it, the water has the sun's reflection.
export function seaSunset(n, { className = 'heist-sky', height = 230, sun = 78, sea = 58, fin = 1, water = '#0b0716' } = {}) {
  const id = (name) => `sea-${name}-${n}`;
  const at = (n) => Number(n.toFixed(1));
  const line = height - sea;
  const k = sun / 56;
  const middle = WIDE / 2;
  const cut = [`<rect width="${WIDE}" height="${at(line - 38 * k)}"/>`, ...STRIPES.map(([up, high]) => `<rect y="${at(line - up * k)}" width="${WIDE}" height="${at(high * k)}"/>`)].join('');
  const wave = (y, long, high) => Array.from({ length: Math.ceil(WIDE / long) + 1 }, (_, i) => `q${long / 4} ${-high} ${long / 2} 0t${long / 2} 0`).join('').replace(/^/, `M${-long / 2} ${y}`);
  const glints = [[0.1, 54], [0.26, 78], [0.42, 46], [0.6, 88], [0.8, 60]].map(([down, wide], i) => `<rect x="${at(middle - wide * k / 2 + (i % 2 ? 9 : -7))}" y="${at(line + sea * down)}" width="${at(wide * k)}" height="${at(2.6 - down)}" rx="1.2" fill="#ffb03c" opacity="${at(0.75 - down * 0.5)}"/>`).join('');
  return raw(`<svg class="${className}" viewBox="0 0 ${WIDE} ${height}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id('sky')}" x1="0" y1="0" x2="0" y2="1">${stops(SEA.sky)}</linearGradient>
      <linearGradient id="${id('sun')}" x1="0" y1="0" x2="0" y2="1">${stops(SEA.sun)}</linearGradient>
      <linearGradient id="${id('sea')}" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#3a1440'], [0.35, '#1a0c2c'], [1, water]])}</linearGradient>
      <clipPath id="${id('cut')}">${cut}</clipPath>
    </defs>
    <rect width="${WIDE}" height="${at(line + 1)}" fill="url(#${id('sky')})"/>
    <circle cx="${middle}" cy="${at(line - 10 * k)}" r="${sun}" fill="url(#${id('sun')})" clip-path="url(#${id('cut')})"/>
    <rect y="${line}" width="${WIDE}" height="${sea}" fill="url(#${id('sea')})"/>
    ${glints}
    ${fin ? `<g transform="translate(${middle} ${at(line + sea * 0.42)}) scale(${fin})"><g class="shark-fin"><path d="${FIN}" fill="#0d0a14"/><path d="M-30 -8C-16 -24 -2 -66 30 -88" fill="none" stroke="#ff5c7a" stroke-width="2" stroke-linecap="round" opacity=".85"/></g></g>
    <path d="${wave(at(line + sea * 0.42), 34, 5)}V${height}H-20Z" fill="${water}"/>
    <path d="${wave(at(line + sea * 0.42), 34, 5)}" fill="none" stroke="#ff5c7a" stroke-width="1.4" opacity=".5"/>` : ''}
  </svg>`);
}

// A palm, standing at `x` on `ground`, `high` tall, its crown leaning by `lean`: a bent trunk and drooping fronds
function palm(x, ground, high, lean) {
  const r = (n) => Number(n.toFixed(1));
  const [cx, cy] = [x + lean, ground - high];
  const bend = x + lean * 0.25;
  const trunk = `M${r(x - 3.2)} ${ground}Q${r(bend - 2.4)} ${r(ground - high * 0.55)} ${r(cx - 1.4)} ${r(cy)}L${r(cx + 1.4)} ${r(cy)}Q${r(bend + 2.4)} ${r(ground - high * 0.55)} ${r(x + 3.2)} ${ground}Z`;
  const fronds = [-172, -148, -122, -96, -66, -38, -10].map((degrees, i) => {
    const a = (degrees * Math.PI) / 180;
    const long = high * (0.42 + (i % 2) * 0.08);
    const droop = long * 0.42;
    const tip = [cx + long * Math.cos(a), cy + long * Math.sin(a) + droop];
    const mid = [cx + long * 0.5 * Math.cos(a), cy + long * 0.5 * Math.sin(a) - long * 0.12];
    const wide = long * 0.16;
    return `M${r(cx)} ${r(cy)}Q${r(mid[0] - wide * Math.sin(a))} ${r(mid[1] - wide)} ${r(tip[0])} ${r(tip[1])}Q${r(mid[0])} ${r(mid[1] + wide * 0.6)} ${r(cx)} ${r(cy + 1)}Z`;
  });
  return [trunk, ...fronds].join('');
}
const stops = (list) => list.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');

// `height` of the drawing at 340 wide, `sun` its radius, `ground` the colour of the city. `inside` is drawn in the
// top of the sun, above the city, cut by its stripes too: a drawing of 24 by 24. `clear`: no sky, for a page that has it.
// `rise` lifts the sun above the city, with its bottom cut off at that height. `palms` puts palms in front, at both sides, and a
// number makes them that much smaller. `city: false` leaves the city out.
export function sunset(n, { className = 'offer-sky', height = 118, sun = 56, ground = '#1a0b22', palette = 'sunset', inside = '', clear = false, rise = 0, palms = false, city = true } = {}) {
  const colours = SKIES[palette];
  const id = (name) => `sunset-${name}-${n}`;
  const k = sun / 56;
  const at = (n) => Number(n.toFixed(1));
  const base = height - rise; // where the sun is cut off
  const cut = [`<rect width="${WIDE}" height="${at(base - 38 * k)}"/>`,
    ...STRIPES.map(([up, high]) => `<rect y="${at(base - up * k)}" width="${WIDE}" height="${at(high * k)}"/>`)].join('');
  const p = Number(palms);
  const trees = palms ? `<path d="${palm(26, height, 108 * p, 14 * p)}${palm(26 + 26 * p, height, 74 * p, -10 * p)}${palm(312, height, 98 * p, -16 * p)}${palm(312 - 28 * p, height, 64 * p, 9 * p)}" fill="${ground}"/>` : '';
  return raw(`<svg class="${className}" viewBox="0 0 ${WIDE} ${height}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id('sky')}" x1="0" y1="0" x2="0" y2="1">${stops(colours.sky)}</linearGradient>
      <linearGradient id="${id('sun')}" x1="0" y1="0" x2="0" y2="1">${stops(colours.sun)}</linearGradient>
      <clipPath id="${id('cut')}">${cut}</clipPath>
    </defs>
    ${clear ? '' : `<rect width="${WIDE}" height="${height}" fill="url(#${id('sky')})"/>`}
    <circle cx="${WIDE / 2}" cy="${at(base - 4 * k)}" r="${sun}" fill="url(#${id('sun')})" clip-path="url(#${id('cut')})"/>
    ${inside && `<g clip-path="url(#${id('cut')})"><svg x="${at(WIDE / 2 - sun * 0.31)}" y="${at(base - 4 * k - sun * 0.94)}" width="${at(sun * 0.62)}" height="${at(sun * 0.62)}" viewBox="0 0 24 24">${inside}</svg></g>`}
    ${city ? `<path d="${SKYLINE}" fill="${ground}"${height === 118 ? '' : ` transform="translate(0 ${height - 118})"`}/>` : ''}
    ${trees}
  </svg>`);
}
