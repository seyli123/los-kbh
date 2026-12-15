// Cuts a character out of a plain dark background, so the skyline shows through.

export const BACKGROUND = [13, 10, 20]; // #0d0a14
const AROUND = 30;    // how far from that a background can be
const SAME = 14;      // how much it varies by itself, because of JPEG
const SOFT = 46;      // at the edge, this far from the background is all character
const ENOUGH = 0.6;   // how much of the top and the sides has to be background

// Changes `data` (RGBA) and returns true, or returns false when there is nothing to cut out: it is
// see-through already, or it has another background.
// It starts at the edges of the image and stops at the character, so dark clothes stay.
export function cutOut(data, width, height) {
  const total = width * height;
  const border = [];
  for (let x = 0; x < width; x++) border.push(x);
  for (let y = 1; y < height; y++) border.push(y * width, y * width + width - 1);
  // A corner that is see-through, or more than a few pixels: it's a PNG without a background.
  let clear = 0;
  for (let i = 0; i < total; i++) if (data[i * 4 + 3] < 250) clear += 1;
  if (clear > total * 0.005) return false;

  const distance = (i, [r, g, b]) => Math.max(Math.abs(data[i * 4] - r), Math.abs(data[i * 4 + 1] - g), Math.abs(data[i * 4 + 2] - b));
  const dark = border.filter((i) => distance(i, BACKGROUND) <= AROUND);
  if (dark.length < border.length * ENOUGH) return false;
  const middle = (channel) => dark.map((i) => data[i * 4 + channel]).sort((a, b) => a - b)[dark.length >> 1];
  const color = [middle(0), middle(1), middle(2)]; // the real one in this image
  if (dark.filter((i) => distance(i, color) <= SAME).length < border.length * ENOUGH) return false; // dark, but not plain

  const gone = new Uint8Array(total); // 1: background, 2 and 3: the edge next to it
  const stack = new Int32Array(total);
  let size = 0;
  const visit = (i) => { if (!gone[i] && distance(i, color) <= SAME) { gone[i] = 1; stack[size++] = i; } };
  border.forEach(visit);
  const around = (i, work) => {
    const x = i % width;
    if (x > 0) work(i - 1);
    if (x < width - 1) work(i + 1);
    if (i >= width) work(i - width);
    if (i < total - width) work(i + width);
  };
  while (size) around(stack[--size], visit);

  // Two pixels at the edge are a mix of both. Take the background out of them, or they'd be a
  // dark line around the character.
  for (const ring of [1, 2]) {
    const found = [];
    for (let i = 0; i < total; i++) if (gone[i] === ring) around(i, (n) => { if (!gone[n]) found.push(n); });
    for (const i of found) gone[i] = ring + 1;
  }
  for (let i = 0; i < total; i++) {
    if (!gone[i]) continue;
    const share = gone[i] === 1 ? 0 : Math.min(1, distance(i, color) / SOFT);
    for (let c = 0; c < 3; c++) if (share) data[i * 4 + c] = Math.max(0, Math.min(255, (data[i * 4 + c] - color[c] * (1 - share)) / share));
    data[i * 4 + 3] = Math.round(share * 255);
  }
  return true;
}

// Where something can be seen in `data` (RGBA): { left, top, width, height }, or null when it's all
// see-through. For the name image, which often has a wide empty edge around the letters. Not the cut-out.
export function alphaBox(data, width, height, least = 8) {
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= least) continue;
      if (y < top) top = y;
      bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  return bottom < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}
