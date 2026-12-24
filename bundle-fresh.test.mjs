import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

// The app loads the prebuilt bundles in assets/, so a stale bundle ships old code.
const bundles = [
  { script: 'build:diary', file: 'assets/diary-core.js' },
  { script: 'build:vault', file: 'assets/vault-crypto.js' }
];

test('assets/ bundles match their sources (run npm run build:diary / build:vault)', async () => {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const dir = await mkdtemp(path.join(tmpdir(), 'bundle-fresh-'));
  try {
    for (const { script, file } of bundles) {
      const out = path.join(dir, path.basename(file));
      const command = pkg.scripts[script].replace(`--outfile=${file}`, `--outfile=${out}`);
      assert.notEqual(command, pkg.scripts[script], `${script} must write ${file}`);
      execFileSync('sh', ['-c', `npx --no-install ${command} --log-level=error`], { stdio: 'pipe' });
      assert.ok((await readFile(out, 'utf8')) === (await readFile(file, 'utf8')), `${file} is stale: run npm run ${script}`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
