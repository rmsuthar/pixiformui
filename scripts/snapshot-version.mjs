/**
 * Archives the current version's library bundles, SRI manifest, and docs snapshot
 * into site/public/v/ so older releases remain downloadable and browsable across future builds.
 *
 *   npm run build:site && npm run snapshot
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lib = JSON.parse(readFileSync(join(root, 'dist-lib/package.json'), 'utf8'));
const version = lib.version;
const minor = version.split('.').slice(0, 2).join('.');

const bundleDest = join(root, 'site', 'public', 'v', version);
mkdirSync(bundleDest, { recursive: true });
for (const file of ['pixiformui.js', 'pixiformui.standalone.js', 'integrity.json']) {
  const src = join(root, 'dist-lib', file);
  if (!existsSync(src)) throw new Error(`Missing ${src}: run npm run build:site first`);
  copyFileSync(src, join(bundleDest, file));
}

const docsSrc = join(root, 'dist-site', 'docs');
if (!existsSync(docsSrc)) throw new Error(`Missing ${docsSrc}: run npm run build:site first`);
const docsDest = join(root, 'site', 'public', 'v', minor, 'docs');
mkdirSync(docsDest, { recursive: true });
cpSync(docsSrc, docsDest, { recursive: true });

console.log(`Snapshot saved: site/public/v/${version}/ (bundles + SRI) and site/public/v/${minor}/docs/`);
