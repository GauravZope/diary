import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const ORIGIN = 'https://gzope-diary.netlify.app';

async function headerScriptSources() {
  const toml = await readFile(new URL('./netlify.toml', import.meta.url), 'utf8');
  const policy = toml.match(/Content-Security-Policy = "([^"]+)"/)[1];
  const directive = policy.split(';').map(part => part.trim()).find(part => part.startsWith('script-src '));
  return directive.split(/\s+/).slice(1);
}

test('header script-src lists every committed script and never falls back to self', async () => {
  const sources = await headerScriptSources();
  assert.ok(!sources.includes("'self'"), "'self' would also allow scripts injected under /.netlify/");
  assert.ok(!sources.some(source => source.includes('/.netlify/')));
  assert.ok(sources.includes(`${ORIGIN}/assets/`));

  const listed = sources.filter(source => source.startsWith(`${ORIGIN}/`) && !source.endsWith('/'))
    .map(source => source.slice(ORIGIN.length + 1)).sort();
  const scripts = (await readdir(new URL('.', import.meta.url)))
    .filter(name => /\.m?js$/.test(name) && !name.includes('.test.')).sort();
  assert.deepEqual(listed, scripts);
});

test('every script referenced by a page or module is covered by the header', async () => {
  const sources = await headerScriptSources();
  const allowed = path => sources.includes(`${ORIGIN}/${path}`) || path.startsWith('assets/');
  const names = await readdir(new URL('.', import.meta.url));
  const references = [];
  for (const name of names.filter(name => name.endsWith('.html') && !name.startsWith('zz-'))) {
    const html = await readFile(new URL(`./${name}`, import.meta.url), 'utf8');
    for (const [, src] of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) references.push([name, src]);
  }
  for (const name of names.filter(name => name.endsWith('.mjs') && !name.includes('.test.'))) {
    const code = await readFile(new URL(`./${name}`, import.meta.url), 'utf8');
    for (const [, src] of code.matchAll(/(?:from|import\()\s*'(\.\/[^']+)'/g)) references.push([name, src.slice(2)]);
  }
  assert.ok(references.length > 20);
  for (const [from, src] of references) {
    if (src.startsWith('https://accounts.google.com/')) continue;
    assert.ok(allowed(src.split(/[?#]/)[0]), `${from} loads ${src}, which the header CSP blocks`);
  }
});
