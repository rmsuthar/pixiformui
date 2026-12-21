/** Tree-shaking smoke test: importing a small helper from the library must not pull in canvas, controls or presets. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import * as esbuild from 'esbuild';

const root = new URL('../', import.meta.url).pathname;

async function bundleSnippet(code: string): Promise<string> {
  const result = await esbuild.build({
    stdin: { contents: code, resolveDir: root, loader: 'ts' },
    bundle: true,
    format: 'esm',
    minify: true,
    treeShaking: true,
    write: false,
  });
  return result.outputFiles[0].text;
}

test('importing a single helper from src/lib/index.ts tree-shakes unused controls, canvas and presets', async () => {
  const out = await bundleSnippet(`import { sanitizeInput, Secret } from './src/lib/index.ts'; console.log(sanitizeInput('a'), Secret);`);
  assert.ok(out.length < 8 * 1024, `expected tree-shaken bundle < 8 KB, got ${out.length} bytes`);
  assert.ok(!out.includes('DatePicker') && !out.includes('Aadhaar') && !out.includes('HumanCheck'), 'unused controls/presets leaked into tree-shaken bundle');
});

test('dist-lib/pixiformui.js (when built) is tree-shakeable and has valid SRI hashes in integrity.json', async () => {
  const distPkgPath = join(root, 'dist-lib/package.json');
  if (!existsSync(distPkgPath)) return; // unit tests can run before npm run build:lib

  const distPkg = JSON.parse(readFileSync(distPkgPath, 'utf8'));
  assert.ok(!distPkg.sideEffects.includes('./pixiformui.js'), 'main entry must not be marked as having sideEffects');
  assert.equal(distPkg.exports['./skills/*'], './skills/*');
  assert.equal(distPkg.exports['./integrity.json'], './integrity.json');

  const out = await bundleSnippet(`import { sanitizeInput, Secret } from './dist-lib/pixiformui.js'; console.log(sanitizeInput('a'), Secret);`);
  assert.ok(out.length < 8 * 1024, `expected tree-shaken dist-lib bundle < 8 KB, got ${out.length} bytes`);
  assert.ok(!out.includes('DatePicker') && !out.includes('Aadhaar') && !out.includes('HumanCheck'), 'unused controls/presets leaked from dist-lib/pixiformui.js');

  const integrity = JSON.parse(readFileSync(join(root, 'dist-lib/integrity.json'), 'utf8'));
  assert.equal(integrity.algorithm, 'sha384');
  for (const [file, info] of Object.entries<{ integrity: string; bytes: number }>(integrity.files)) {
    const buf = readFileSync(join(root, 'dist-lib', file));
    assert.equal(buf.length, info.bytes);
    assert.equal(`sha384-${createHash('sha384').update(buf).digest('base64')}`, info.integrity);
  }
});
