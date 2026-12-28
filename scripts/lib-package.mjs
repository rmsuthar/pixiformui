// Writes dist-lib/package.json, integrity.json, README.md, LICENSE and fixes NodeNext .d.ts extensions.
//   npm run build:lib && cd dist-lib && npm publish
// REPO_URL overrides the repository link (default: the public GitHub repository).
import { copyFileSync, cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
const root = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const repo = (process.env.REPO_URL ?? 'https://github.com/rmsuthar/pixiformui').replace(/\/+$/, '');
const pkg = {
  name: 'pixiformui',
  version: root.version,
  description: root.description,
  keywords: [
    'form', 'forms', 'secure', 'security', 'canvas', 'password', 'encryption', 'validation',
    'accessibility', 'wcag', 'vpat', 'web-component', 'react', 'vue', 'svelte', 'nextjs', 'ssr', 'angular', 'typescript',
    'otp', 'date-picker', 'phone-input', 'signature', 'signature-pad', 'passkeys', 'webauthn',
    'file-upload', 'multi-step', 'drafts', 'autosave', 'rtl', 'i18n', 'locales', 'csp', 'tree-shaking',
    'form-backend', 'encrypted-forms', 'end-to-end-encryption', 'cloud', 'webhooks',
  ],
  homepage: 'https://pixiformui.lets.gen.in',
  // npm prints "packages are looking for funding" after install; `npm fund` shows this link.
  funding: { type: 'individual', url: 'https://pixiformui.lets.gen.in/pro/' },
  bugs: repo ? { url: `${repo}/issues`, email: 'ravindra.suthar@me.com' } : { email: 'ravindra.suthar@me.com' },
  ...(repo ? { repository: { type: 'git', url: `git+${repo}.git` } } : {}),
  license: 'MIT',
  author: 'Ravindrakumar Suthar <ravindra.suthar@me.com> (https://www.linkedin.com/in/ravindrasuthar/)',
  type: 'module',
  main: './pixiformui.js',
  module: './pixiformui.js',
  types: './types/src/lib/index.d.ts',
  exports: {
    '.': { types: './types/src/lib/index.d.ts', import: './pixiformui.js' },
    './standalone': { types: './types/src/lib/standalone.d.ts', import: './pixiformui.standalone.js' },
    './ssr': { types: './types/src/lib/ssr.d.ts', import: './pixiformui-ssr.js' },
    './file': { types: './types/src/lib/file/index.d.ts', import: './pixiformui-file.js' },
    './exam': { types: './types/src/lib/exam/index.d.ts', import: './pixiformui-exam.js' },
    './translate': { types: './types/src/lib/translate.d.ts', import: './pixiformui-translate.js' },
    './locales': { types: './types/src/lib/locales/index.d.ts', import: './pixiformui-locales.js' },
    './drafts': { types: './types/src/lib/drafts.d.ts', import: './pixiformui-drafts.js' },
    './react': { types: './types/src/lib/react.d.ts', import: './pixiformui-react.js' },
    './vue': { types: './types/src/lib/vue.d.ts', import: './pixiformui-vue.js' },
    './svelte': { types: './types/src/lib/svelte.d.ts', import: './pixiformui-svelte.js' },
    './signature': { types: './types/src/lib/signature.d.ts', import: './pixiformui-signature.js' },
    './file/standalone': { types: './types/src/lib/standalone-file.d.ts', import: './pixiformui-file.standalone.js' },
    './skills/*': './skills/*',
    './integrity.json': './integrity.json',
    './package.json': './package.json',
  },
  files: ['pixiformui.js', 'pixiformui.js.map', 'pixiformui.standalone.js', 'pixiformui.standalone.js.map', 'pixiformui-ssr.js', 'pixiformui-ssr.js.map', 'pixiformui-file.js', 'pixiformui-file.js.map', 'pixiformui-file.standalone.js', 'pixiformui-file.standalone.js.map', 'pixiformui-translate.js', 'pixiformui-translate.js.map', 'pixiformui-locales.js', 'pixiformui-locales.js.map', 'pixiformui-drafts.js', 'pixiformui-drafts.js.map', 'pixiformui-react.js', 'pixiformui-react.js.map', 'pixiformui-vue.js', 'pixiformui-vue.js.map', 'pixiformui-svelte.js', 'pixiformui-svelte.js.map', 'pixiformui-signature.js', 'pixiformui-signature.js.map', 'pixiformui-exam.js', 'pixiformui-exam.js.map', 'types', 'skills', 'integrity.json', 'README.md', 'LICENSE'],
  // Only bundles that act on import: standalone (registers <pixi-form>), file (registers the
  // 'file' field type), signature (registers 'signature') and file/standalone. The main entry only defines classes, so
  // leaving it out lets bundlers tree-shake `pixiformui`.
  sideEffects: ['./pixiformui.standalone.js', './pixiformui-file.js', './pixiformui-signature.js', './pixiformui-file.standalone.js'],
  peerDependencies: { react: '>=18', vue: '>=3.0' },
  peerDependenciesMeta: { react: { optional: true }, vue: { optional: true } },
  engines: { node: '>=18' },
  publishConfig: { access: 'public' },
};
const distDir = fileURLToPath(new URL('../dist-lib', import.meta.url));
const out = (f) => join(distDir, f);
writeFileSync(out('package.json'), JSON.stringify(pkg, null, 2) + '\n');

// Rewrite extensionless relative specifiers in emitted .d.ts files to `.js` (or `/index.js`)
// so TypeScript consumers using moduleResolution: node16 / nodenext resolve types cleanly.
function resolveDtsImport(fileDir, spec) {
  if (!spec.startsWith('.')) return spec;
  if (/\.(?:[cm]?js|json)$/.test(spec)) return spec;
  const base = spec.replace(/\.mts$|\.cts$|\.ts$/, '');
  const target = resolve(fileDir, base);
  if (existsSync(`${target}.d.ts`)) return `${base}.js`;
  if (existsSync(join(target, 'index.d.ts'))) return `${base.replace(/\/$/, '')}/index.js`;
  return spec;
}
function fixDtsDir(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) fixDtsDir(p);
    else if (p.endsWith('.d.ts')) {
      const d = dirname(p);
      const src = readFileSync(p, 'utf8');
      const fixed = src
        .replace(/(\bfrom\s+["'])(\.\.?\/[^"']+)(["'])/g, (_, a, s, b) => `${a}${resolveDtsImport(d, s)}${b}`)
        .replace(/(\bimport\s+["'])(\.\.?\/[^"']+)(["'])/g, (_, a, s, b) => `${a}${resolveDtsImport(d, s)}${b}`)
        .replace(/(\bimport\s*\(\s*["'])(\.\.?\/[^"']+)(["']\s*\))/g, (_, a, s, b) => `${a}${resolveDtsImport(d, s)}${b}`);
      if (fixed !== src) writeFileSync(p, fixed);
    }
  }
}
if (existsSync(out('types'))) fixDtsDir(out('types'));

// Generate SRI hashes (integrity.json) for every published JS bundle.
const jsFiles = pkg.files.filter((f) => f.endsWith('.js'));
const integrityFiles = {};
for (const f of jsFiles) {
  const buf = readFileSync(out(f));
  integrityFiles[f] = {
    integrity: `sha384-${createHash('sha384').update(buf).digest('base64')}`,
    bytes: buf.length,
    gzipBytes: gzipSync(buf, { level: 9 }).length,
  };
}
writeFileSync(out('integrity.json'), JSON.stringify({ name: pkg.name, version: pkg.version, algorithm: 'sha384', files: integrityFiles }, null, 2) + '\n');

// The README quotes the standalone bundle's gzipped size, measured now, and this version, so neither goes stale.
const sizeKb = Math.round(integrityFiles['pixiformui.standalone.js'].gzipBytes / 1024);
writeFileSync(out('README.md'), readFileSync(new URL('../docs/NPM_README.md', import.meta.url), 'utf8').replaceAll('__PIXIFORM_SIZE_KB__', String(sizeKb)).replaceAll('__PIXIFORM_VERSION__', pkg.version));
copyFileSync(new URL('../LICENSE', import.meta.url), out('LICENSE'));
// The Agent Skill for AI coding assistants (node_modules/pixiformui/skills/pixiformui/SKILL.md).
cpSync(new URL('../skills', import.meta.url), out('skills'), { recursive: true });
console.log(`dist-lib ready: ${pkg.name}@${pkg.version}`);
