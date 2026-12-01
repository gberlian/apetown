import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const visit = html.match(/<section\b[^>]*\bid="visit"[^>]*>([\s\S]*?)<\/section>/)?.[1];

assert.ok(visit, 'Missing next session section');
assert.match(visit, /<time datetime="2026-12-12">Saturday, December 12<\/time>/);
assert.match(visit, /10 a\.m\.–1 p\.m\./);
assert.match(visit, /Bellwether Library/);
assert.match(html, /<section\b[^>]*\bid="bring"[^>]*>[\s\S]*?<li>One item you can carry/);
assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);

for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) {
  assert.ok(html.includes(`id="${anchor}"`), `Missing destination for #${anchor}`);
}
for (const asset of ['style.css', 'workbench.jpg']) {
  assert.ok((await readFile(new URL(asset, root))).length, `Missing asset: ${asset}`);
}
console.log('Session date, time, venue and packing list are present. All page links and assets resolve.');
