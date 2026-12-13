// The skyline until I add my own images: one sky for each part of the day, with the same rooftops.

const LOOKS = {
  sunrise: { sky: ['#3d2a63', '#b4527f', '#ff8f70', '#ffd1a1'], far: '#8a4a72', near: '#3a1f45', sun: ['#fff0d6', 292, 262, 30] },
  day:     { sky: ['#2c6fb8', '#5fa3dc', '#a3d0ee', '#dcecf5'], far: '#7ba3c4', near: '#35557a', sun: ['#fffbe8', 322, 96, 24] },
  sunset:  { sky: ['#43295f', '#a8465c', '#f08a3c', '#ffd067'], far: '#8f4a48', near: '#34182f', sun: ['#fff1b8', 104, 268, 36], windows: '#ffd98a' },
  night:   { sky: ['#0b0718', '#1b1038', '#35195c', '#552a74'], far: '#26164a', near: '#0f0a1e', windows: '#ffcf7a' },
};
// Rooftops with the twisted spire, the town hall's tower and a dome
const FAR = 'M0 500V300h26v-14h30v20h24v-34h10l4-34 4 34h10v30h34v-18h26v24h30v-40h8v-16h12v16h8v34h40v-20h30v12h24v-30q16-22 32 0v36h24v-18h24V500Z';
const NEAR = 'M0 500V338h22v-18l14-14 14 14v22h26v-32h24v26h14v-44h6v-14l3-12-2-10 3-12-2-10 3-28 3 28-2 10 3 12-2 10 3 12v14h6v50h30v-22h28v18l16-16 16 16v10h24v-34h30v28h20v-58h5v-12h4v-24l5-18 5 18v24h4v12h5v66h26v-24h26v20h20V500Z';
const WINDOWS = [[32, 330], [86, 322], [86, 340], [132, 318], [132, 336], [186, 344], [206, 344], [262, 324], [276, 342], [322, 306], [322, 326], [322, 346], [352, 338], [372, 346]];
const NEON = [[54, 316, '#ff5c9d'], [92, 306, '#2de2c9'], [170, 332, '#b46bff'], [236, 336, '#ff5c9d'], [298, 300, '#7aa7ff'], [340, 312, '#2de2c9'], [382, 322, '#ff5c9d'], [18, 336, '#7aa7ff']];
const STARS = [[40, 60], [92, 118], [150, 44], [214, 92], [262, 36], [318, 82], [366, 140], [70, 176], [348, 206], [28, 220]];

export function skyline(id) {
  const { sky, far, near, sun, windows } = LOOKS[id];
  const name = `sky-${id}`;
  const dots = (list, r, color, more = '') => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"${more}/>`).join('');
  return `<svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${name}" x1="0" y1="0" x2="0" y2="1">${sky.map((color, i) => `<stop offset="${[0, 0.3, 0.52, 0.68][i]}" stop-color="${color}"/>`).join('')}</linearGradient>
      <radialGradient id="${name}-glow"><stop offset="0" stop-color="${sun?.[0] || '#b46bff'}" stop-opacity=".7"/><stop offset="1" stop-color="${sun?.[0] || '#b46bff'}" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="400" height="500" fill="url(#${name})"/>
    ${id === 'night' ? dots(STARS, 1.1, '#fff', ' opacity=".6"') : ''}
    ${sun ? `<circle cx="${sun[1]}" cy="${sun[2]}" r="${sun[3] * 4}" fill="url(#${name}-glow)"/><circle cx="${sun[1]}" cy="${sun[2]}" r="${sun[3]}" fill="${sun[0]}"/>` : ''}
    <path d="${FAR}" fill="${far}"/><path d="${NEAR}" fill="${near}"/>
    ${windows ? WINDOWS.map(([x, y]) => `<rect x="${x}" y="${y}" width="4" height="6" fill="${windows}" opacity=".75"/>`).join('') : ''}
    ${id === 'night' ? NEON.map(([x, y, color]) => `${dots([[x, y]], 13, color, ' opacity=".16"')}${dots([[x, y]], 7, color, ' opacity=".35"')}${dots([[x, y]], 3.2, color)}`).join('') : ''}
  </svg>`;
}
