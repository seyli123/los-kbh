// Tests for what keeps my key and my missions safe: the Content-Security-Policy, escaping, and
// nothing private in this public repo. Code.gs has its own in code.test.mjs.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { html, raw } from '../js/html.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
const scripts = files.filter((f) => /^js\/.*\.js$/.test(f));
const page = read('index.html');
const policy = Object.fromEntries(page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1]
  .split(';').map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));

test('the policy only allows our own scripts and the pinned map library', () => {
  assert.deepEqual(policy['default-src'], ["'none'"]);
  const library = read('js/map.js').match(/src: '([^']+)'/)[1];
  assert.match(library, /@\d+\.\d+\.\d+\//, 'an exact version');
  assert.deepEqual(policy['script-src'], ["'self'", library]);
  assert.ok(policy['style-src'].includes(read('js/map.js').match(/href: '([^']+)'/)[1]));
  assert.equal(read('js/map.js').match(/integrity: 'sha384-[\w+/]{64}'/g).length, 2);
  for (const name of ['base-uri', 'form-action']) assert.deepEqual(policy[name], ["'none'"]);
  for (const [name, values] of Object.entries(policy)) {
    assert.ok(!values.some((v) => ['*', 'https:', 'http:', "'unsafe-eval'"].includes(v)), name);
  }
});

test('the app only connects to the hosts in the policy', () => {
  const code = scripts.map(read).join('\n').replace(/^\s*(\/\/|\*).*$/gm, '');
  const used = new Set([...code.matchAll(/https:\/\/([\w.-]+\.[a-z]{2,})/g)].map((m) => m[1]));
  const allowed = new Set(Object.values(policy).flat().filter((v) => v.startsWith('https:')).map((v) => new URL(v).host));
  // These are only links that I tap
  const links = ['maps.apple.com', 'openrouteservice.org', 'account.heigit.org'];
  for (const host of used) assert.ok(allowed.has(host) || links.includes(host), host);
});

test('the policy comes before everything it has to stop, and the page has no code of its own', () => {
  assert.ok(page.indexOf('Content-Security-Policy') < page.search(/<(link|script|style)\b/));
  assert.doesNotMatch(page, /\son\w+\s*=/i, 'inline handlers are blocked');
  for (const [tag] of page.matchAll(/<script\b[^>]*>/g)) assert.match(tag, /src="js\//);
});

test('text from outside only gets into the page through html``', () => {
  for (const file of scripts) {
    const code = read(file);
    assert.doesNotMatch(code, /outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|srcdoc|setHTML/, file);
    // html.js escapes. map.js only has our own icons and no text in them.
    const sinks = [...code.matchAll(/\.innerHTML\s*=\s*(.*)/g)].map((m) => m[1]);
    if (file === 'js/html.js') assert.equal(sinks.length, 1);
    else if (file === 'js/map.js') {
      const ours = ['`<span class="blip-dot">${icon(m.icon, m.faded ? 13 : 16, 2.4)}</span>`;', '`<span class="boss-zone"></span><span class="blip-dot">${skullSvg(\'#ff3b47\')}</span>`;', "`${icon('mask', 11, 2.6)}`;"];
      assert.ok(sinks.every((s) => s.startsWith("'<svg ") || ours.includes(s)), sinks.join());
    }
    else assert.deepEqual(sinks, [], file);
  }
});

test('escapes every value, also in lists and attributes', () => {
  const bad = `"><img src=x onerror='alert(1)'>&`;
  const safe = '&quot;&gt;&lt;img src=x onerror=&#39;alert(1)&#39;&gt;&amp;';
  assert.equal(html`<p title="${bad}">${bad}</p>`.value, `<p title="${safe}">${safe}</p>`);
  assert.equal(html`${[bad, html`<b>${bad}</b>`]}${null}${false}${0}`.value, `${safe}<b>${safe}</b>0`);
  assert.equal(html`${{ value: '<b>' }}`.value, '[object Object]', 'only raw() is trusted, not something that looks like it');
  assert.equal(html`${raw('<b>')}`.value, '<b>');
});

test('the key is not in the HTML of the settings', () => {
  const pages = scripts.filter((file) => file.startsWith('js/settings-'));
  assert.ok(pages.length > 10);
  for (const file of pages) assert.doesNotMatch(read(file), /value="\$\{[^}]*key/i, file);
  assert.match(read('js/settings-connection.js'), /form\.elements\.key\.value = /);
  assert.match(read('js/settings-map.js'), /form\.elements\.routeKey\.value = /);
});

test('nothing private in this repo', () => {
  // A path is checked too. Pictures and sounds have no text.
  for (const file of files.filter((f) => !/\.(png|wav)$/.test(f))) {
    const text = read(file);
    for (const [secret] of text.matchAll(/AKfyc[\w-]{20,}|AIza[\w-]{30,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|BEGIN (?:\w+ )*PRIVATE KEY/g)) assert.fail(`${file} has ${secret.slice(0, 8)}...`);
    for (const [, id] of text.matchAll(/script\.google\.com\/macros\/s\/([\w-]+)/g)) assert.equal(id, 'made-up', file);
    for (const [address, host] of text.matchAll(/[\w.+-]+@([\w-]+(?:\.[\w-]+)*\.[a-z]{2,})\b/gi)) {
      assert.ok(/(^|\.)example(\.com)?$|^(shop\.dk|users\.noreply\.github\.com|anthropic\.com)$/i.test(host), `${file}: an email address at ${host}, ${address.length} characters`);
    }
  }
});
