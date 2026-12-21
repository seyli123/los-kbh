// Writes the app's files and their hashes into sw.js, so phones notice a new version.
// Run after every change to the app: node tools/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const BLOCK = /\/\* FILES \*\/[\s\S]*?\/\* END \*\//;

export function stamped() {
  const paths = ['index.html', 'css/style.css', ...readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js')).sort().map((f) => `js/${f}`),
    ...readdirSync(new URL('sounds/', root)).sort().map((f) => `sounds/${f}`),
    ...readdirSync(new URL('images/titles/', root)).filter((f) => f.endsWith('.png')).sort().map((f) => `images/titles/${f}`)];
  const lines = paths.map((path) => {
    const hash = createHash('sha256').update(readFileSync(new URL(path, root))).digest('base64');
    return `  '${path === 'index.html' ? './' : path}': 'sha256-${hash}',`;
  });
  return current().replace(BLOCK, () => `/* FILES */\nconst FILES = {\n${lines.join('\n')}\n};\n/* END */`);
}
export const current = () => readFileSync(new URL('sw.js', root), 'utf8');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const changed = stamped() !== current();
  writeFileSync(new URL('sw.js', root), stamped());
  console.log(changed ? 'sw.js has the new version' : 'Nothing changed');
}
