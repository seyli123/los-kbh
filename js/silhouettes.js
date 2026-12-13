// The character until I add my own images: one drawing, with a body that changes per stage.
// Everything is drawn here, around the middle at x = 150. There is room
// above the head for the app's header.

// Half widths, from the middle: neck, shoulder, chest, waist, hip; then arm and leg thickness.
const BODIES = {
  skinny: { neck: 10, shoulder: 43, chest: 31, waist: 25, hip: 29, arm: 10, fore: 8, leg: 20, trap: 4 },
  lean:   { neck: 12, shoulder: 51, chest: 38, waist: 29, hip: 32, arm: 13, fore: 10.5, leg: 24, trap: 6 },
  normal: { neck: 14, shoulder: 57, chest: 44, waist: 38, hip: 38, arm: 16, fore: 12.5, leg: 28, trap: 8 },
  fit:    { neck: 17, shoulder: 69, chest: 54, waist: 37, hip: 38, arm: 21, fore: 15, leg: 31, trap: 13 },
  buff:   { neck: 22, shoulder: 84, chest: 67, waist: 43, hip: 43, arm: 29, fore: 20, leg: 37, trap: 21 },
};

// A smooth closed line through the points (Catmull-Rom as curves)
function smooth(points) {
  const at = (i) => points[(i + points.length) % points.length];
  const n = (v) => Math.round(v * 10) / 10;
  return points.reduce((path, [x, y], i) => {
    const [[x0, y0], [x2, y2], [x3, y3]] = [at(i - 1), at(i + 1), at(i + 2)];
    return `${path}C${n(x + (x2 - x0) / 6)} ${n(y + (y2 - y0) / 6)} ${n(x2 - (x3 - x) / 6)} ${n(y2 - (y3 - y) / 6)} ${n(x2)} ${n(y2)}`;
  }, `M${n(points[0][0])} ${n(points[0][1])}`) + 'Z';
}
const mirror = (points) => points.map(([x, y]) => [300 - x, y]);

function shapes(b) {
  const x = (half) => 150 + half;
  const right = [
    [x(b.neck - 3), 98], [x(b.neck), 112], [x(b.neck + b.trap * 0.45 + 2), 124 - b.trap * 0.15], [x(b.neck + b.trap + 10), 134 - b.trap * 0.1],
    [x(b.shoulder - 8), 143], [x(b.shoulder - 1), 158], [x(b.chest + 2), 190], [x(b.chest - 2), 215], [x(b.waist + 1), 250], [x(b.waist), 275],
    [x(b.hip - 2), 305], [x(b.hip - 8), 326], [x(b.hip - 20), 332],
  ];
  const torso = smooth([...right, ...mirror(right).reverse()]);
  const out = b.shoulder + b.arm * 0.35; // the middle of the upper arm
  const arm = [
    [x(b.shoulder - 14), 146], [x(b.shoulder + 1), 146], [x(out + b.arm * 0.78), 168], [x(out + b.arm * 0.95), 200], [x(out + b.arm * 0.7 + 2), 232],
    [x(out + b.fore + 6), 262], [x(out + b.fore + 3), 290], [x(out + 10), 318], [x(out + 12), 338], [x(out + 5), 352],
    [x(out - 5), 346], [x(out - 5), 318], [x(out - b.fore + 4), 284], [x(out - b.fore + 2), 258], [x(out - b.arm * 0.7), 234], [x(out - b.arm), 204], [x(b.chest - 8), 176],
  ];
  const leg = [
    [x(b.hip - 10), 306], [x(b.hip - 1), 314], [x(b.hip + 3), 345], [x(b.hip + 1), 395], [x(b.hip - 3), 470], [x(b.hip - b.leg - 1), 470], [x(b.hip - b.leg - 4), 395], [x(2), 340], [x(0), 318],
  ];
  return { torso, limbs: [arm, mirror(arm), leg, mirror(leg)].map(smooth) };
}

export function silhouette(stage) {
  const b = BODIES[stage] || BODIES.normal;
  const { torso, limbs } = shapes(b);
  const body = `<path d="${torso}"/>${limbs.map((d) => `<path d="${d}"/>`).join('')}`
    // A head with short hair and ears
    + '<path d="M150 42c17 0 26 12 26 30 0 5-1 9-2 13-2 15-12 27-24 27s-22-12-24-27c-1-4-2-8-2-13 0-18 9-30 26-30Z"/><path d="M124 76c-4-1-5 3-4 8s3 8 6 7M176 76c4-1 5 3 4 8s-3 8-6 7"/>';
  const id = `body-${stage}`;
  const seams = { fit: 1, buff: 1 }[stage]
    ? `<path d="M150 165v34M${150 - b.chest + 12} 197q${(b.chest - 12) / 2} 13 ${b.chest - 12} 2q${(b.chest - 12) / 2} 11 ${b.chest - 12} -2"/>` : '';
  return `<svg viewBox="-15 -42 330 495" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1030"/><stop offset=".5" stop-color="#4a1d52"/><stop offset=".78" stop-color="#a63a66"/><stop offset="1" stop-color="#ffae6b"/></linearGradient>
      <linearGradient id="${id}-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1f3d"/><stop offset="1" stop-color="#0d0a14"/></linearGradient>
      <linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff5c9d"/><stop offset=".5" stop-color="#ffae6b"/><stop offset="1" stop-color="#b46bff"/></linearGradient>
    </defs>
    <rect x="-15" y="-42" width="330" height="495" fill="url(#${id}-sky)"/>
    <circle cx="150" cy="196" r="104" fill="#ff8f70" opacity=".5"/><circle cx="150" cy="196" r="104" fill="none" stroke="#ffd23d" stroke-width="1" opacity=".5"/>
    <path fill="#150d22" opacity=".85" d="M-15 455V256h15v12h22v-22h26v30h14v-58h8l5-34 5 34h8v66h20v-20h30v34h30v-48h34v30h16v-68l14-18 14 18v60h18v-24h22v-16h30V455Z"/>
    <g fill="none" stroke="url(#${id}-rim)" stroke-width="5" stroke-linejoin="round">${body}</g>
    <g fill="url(#${id}-fill)">${body}</g>
    <g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2" stroke-linecap="round">${seams}<path d="M${150 - b.hip} 312q${b.hip} 9 ${b.hip * 2} 0"/></g>
  </svg>`;
}
