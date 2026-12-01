// Russian interface and the Apetown theme: dictionary and rules load, every page gets the switch, the designer layout
// is on by default and follows the theme picker. Runs under node --experimental-strip-types or bun.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const src = new URL('../board/src/', import.meta.url);
const strip = process.versions.bun || process.execArgv.some(a => a.includes('strip-types')) || Number(process.versions.node.split('.')[0]) >= 23;

test('dictionary and text rules are valid', { skip: !strip && 'needs --experimental-strip-types' }, async () => {
  const ru = JSON.parse(readFileSync(new URL('ru.json', src), 'utf8'));
  assert.ok(Object.keys(ru).length > 250);
  for (const [k, v] of Object.entries(ru)) assert.ok(k.trim() && typeof v === 'string' && v.trim(), k);
  const cyrillic = Object.values(ru).filter(v => /[А-Яа-яЁё]/.test(v)).length;
  assert.ok(cyrillic / Object.keys(ru).length > 0.95, `${cyrillic} Russian values`);
  const { textRules } = await import(new URL('locale.ts', src));
  assert.ok(textRules.length >= 30);
  for (const [from] of textRules) new RegExp(from, 'g');
  assert.equal('Idle · 3 min · no wake-up scheduled'.replace(...textRules.find(([f]) => f === '^Idle · ').map((x, i) => i ? x : new RegExp(x))), 'Ожидает · 3 min · no wake-up scheduled');
});

test('every board page gets the EN/RU switch and the Apetown layout by default', { skip: !strip && 'needs --experimental-strip-types' }, async () => {
  const { injectLocale } = await import(new URL('locale.ts', src));
  const { injectTheme, readThemes, builtins } = await import(new URL('themes.ts', src));
  assert.equal(builtins[0].name, 'Apetown');
  const state = readThemes(new URL('./no-such-dir/', import.meta.url).pathname);
  assert.equal(state.active, 'Apetown');
  const html = injectLocale(injectTheme('<!doctype html><html lang="en"><head><title>x</title></head><body><nav class="top"></nav></body></html>', state, true));
  assert.match(html, /window\.__boardRussian=\{/);
  assert.match(html, /lang-switch/);
  assert.match(html, /<style id="apetown-theme" media="all">/);
  assert.ok(html.indexOf('id="apetown-theme"') > html.indexOf('</head>'), 'layout comes after the page styles');
  for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Script(js);
  const dark = injectTheme('<html><head></head><body></body></html>', { active: 'Dark', themes: [] }, true);
  assert.match(dark, /<style id="apetown-theme" media="not all">/);
});
