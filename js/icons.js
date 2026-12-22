// 24x24 stroke icons. From Lucide (ISC licence, lucide.dev), except `tooth`, `bike` and
// `target`, which are drawn for this app, like `safe` below. Add one here, then use its name in config.js.
const PATHS = {
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  tooth: '<path d="M12 5.6C10.6 4.4 9 3.5 7.2 3.5 4.6 3.5 3 5.6 3 8.3c0 2.5 1 3.9 1.6 5.9.6 2.1.6 6.8 2.6 6.8 2.1 0 1.6-6 4.8-6s2.7 6 4.8 6c2 0 2-4.7 2.6-6.8.6-2 1.6-3.4 1.6-5.9 0-2.7-1.6-4.8-4.2-4.8-1.8 0-3.4.9-4.8 2.1z"/>',
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23"/>',
  cart: '<path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18"/><path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25"/><circle cx="18" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
  box: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  dumbbell: '<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/>',
  washer: '<path d="M3 6h3"/><path d="M17 6h.01"/><rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>',
  house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  banknote: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  bike: '<circle cx="5.5" cy="16" r="3.7"/><circle cx="18.5" cy="16" r="3.7"/><path d="M5.5 16 9 9h6.5l3 7"/><path d="m9 9 3 7 3.5-7"/><path d="M5.5 16H12"/><path d="M7.3 6.3h3"/><path d="m9 9-.9-2.7"/><path d="M15.5 9 14.6 5.5H17.5"/>',
  warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  glass: '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  train: '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
  bus: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  list: '<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  gear: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  bolt: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  target: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  // A heist: a mask with two eyes
  fin: '<path d="M3 18.5c4-1.5 6.5-11 14-14.5-1.6 5-.6 10.5 3.5 14.5"/><path d="M2 21.5c1.7 0 1.7-1 3.4-1s1.7 1 3.4 1 1.7-1 3.4-1 1.7 1 3.4 1 1.7-1 3.4-1 1.7 1 3 1"/>',
  mask: '<path d="M2.5 8.2C5.6 6.5 8.8 6.2 12 7.8c3.2-1.6 6.4-1.3 9.5.4.5 4.8-1.4 8.8-4.9 8.8-2.2 0-3.2-2.4-4.6-2.4S9.6 17 7.4 17c-3.5 0-5.4-4-4.9-8.8z"/><path d="M6.5 11.3c1.2-.7 2.4-.6 3.3.4"/><path d="M17.5 11.3c-1.2-.7-2.4-.6-3.3.4"/>',
  // The GPS: Lucide's navigation, search and car, and a walker drawn for this app
  navigate: '<path d="M3 11 22 2l-9 19-2-8-8-2z"/>',
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  walk: '<circle cx="13" cy="4" r="1.8"/><path d="m9.5 21 2.3-6.2"/><path d="m16 21-1.6-4.6-2.9-2.9L13 8.2l-3.6 1.2L8 12.6"/><path d="m13 8.2 1.8 2.9 2.9 1.2"/>',
  // The turns of the GPS, drawn for this app. A left one is the same in a mirror.
  'turn-right': '<path d="M7 21v-9a4 4 0 0 1 4-4h9"/><path d="m15 3 5 5-5 5"/>',
  'turn-slight': '<path d="M8 21v-6a5 5 0 0 1 1.5-3.5L17 4"/><path d="M10.5 4H17v6.5"/>',
  'turn-sharp': '<path d="M6 21V7a3 3 0 0 1 5.2-2L18 13"/><path d="M18 6v7h-7"/>',
  'turn-straight': '<path d="M12 21V4"/><path d="m6 10 6-6 6 6"/>',
  'turn-around': '<path d="M7 21V9a5 5 0 0 1 10 0v8"/><path d="m12.5 13 4.5 4.5 4.5-4.5"/>',
  'turn-roundabout': '<circle cx="10.5" cy="9" r="5"/><path d="M10.5 21v-7"/><path d="M15.5 9H22"/><path d="m19 6 3 3-3 3"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h14l-3.5 4.5L19 13H5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  question: '<path d="M8.6 8.4a3.5 3.5 0 0 1 6.8 1.1c0 2.4-3.4 3.1-3.4 5.3"/><path d="M12 19h.01"/>',
  // The settings: Lucide's link and grip lines, and `back` the other way
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  grip: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
  forward: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  dash: '<path d="M5 12h14"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  play: '<path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  'skip-back': '<path d="M19 20 9 12l10-8z"/><path d="M5 19V5"/>',
  'skip-next': '<path d="m5 4 10 8-10 8z"/><path d="M19 5v14"/>',
  share: '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
};

// The wall safe of the vault, drawn for this app on a 32x32 grid. The small one, next to the number
// under my name, has fewer lines. `.dial` turns and `.handle` moves when I update my savings.
export function safe(size, { small = false } = {}) {
  const inside = small ? '' : '<rect x="6" y="7" width="20" height="17" rx="1.5" stroke-width="1.2"/>';
  const ticks = small ? '' : '<path d="M15 10.5v1.4M15 19.1v1.4M10 15.5h1.4M18.6 15.5H20" stroke-width="1.2"/>';
  const feet = small ? '' : '<path d="M7 27v2M25 27v2"/>';
  return `<svg class="icon safe" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="${small ? 2.4 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`
    + `<rect x="3" y="4" width="26" height="23" rx="3"/>${inside}`
    + `<g class="dial"><circle cx="15" cy="15.5" r="5"/><circle cx="15" cy="15.5" r="1.4" fill="currentColor"/>${ticks}</g>`
    + `<path class="handle" d="M23 12.5v6"/>${feet}</svg>`;
}

export function icon(name, size = 16, strokeWidth = 2) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.star}</svg>`;
}

// The daily boss's skull, drawn for this app and filled: the eyes and the nose are holes. `bare` is only the path,
// to draw inside another drawing. Only our own colours go in.
const SKULL = 'M12 2.2c-5 0-8.6 3.6-8.6 8.3 0 2.7 1.2 4.6 2.9 5.8v2.6c0 .7.5 1.2 1.2 1.2h1.4v-2.3h1.7v2.3h2.8v-2.3h1.7v2.3h1.4c.7 0 1.2-.5 1.2-1.2v-2.6c1.7-1.2 2.9-3.1 2.9-5.8 0-4.7-3.6-8.3-8.6-8.3zM8.7 9.2a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zm6.6 0a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM12 14.4l1.4 2.4h-2.8z';
export function skullSvg(colour, size = null, className = 'skull', bare = false) {
  const path = `<path fill="${colour}" fill-rule="evenodd" d="${SKULL}"/>`;
  if (bare) return path;
  return `<svg class="${className}"${size ? ` width="${size}" height="${size}"` : ''} viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
}
