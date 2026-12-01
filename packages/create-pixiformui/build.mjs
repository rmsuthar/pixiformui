// Builds the parts of the templates that come from this repository, so they never drift:
//   - server/lib/{pfe,pow,conditions}.mjs from server/pfe.ts, shared/pow.ts, src/lib/conditions.ts
//   - the React wrapper from examples/react/src/PixiForm.tsx (React and Next.js templates)
//   - the Agent Skill (skills/pixiformui), installed in new projects as .claude/skills/pixiformui
//   - package.json version (same as the library) and LICENSE
// Run from the repository root: node packages/create-pixiformui/build.mjs
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { transform } from 'esbuild';

const root = new URL('../../', import.meta.url);
const here = new URL('./', import.meta.url);
const lib = new URL('templates/_shared/server/lib/', here);
mkdirSync(lib, { recursive: true });

const banner = (src) => `// Generated from pixiformui/${src} by create-pixiformui. Don't edit; update the package instead.\n`;
for (const [src, out] of [
  ['server/pfe.ts', 'pfe.mjs'],
  ['shared/pow.ts', 'pow.mjs'],
  ['src/lib/conditions.ts', 'conditions.mjs'],
]) {
  const ts = readFileSync(new URL(src, root), 'utf8');
  const { code } = await transform(ts, { loader: 'ts', format: 'esm', target: 'node20' });
  writeFileSync(new URL(out, lib), banner(src) + code);
}

const wrapper = new URL('examples/react/src/PixiForm.tsx', root);
copyFileSync(wrapper, new URL('templates/react/src/PixiForm.tsx', here));
// Next.js: the same component, marked as a client component.
writeFileSync(new URL('templates/next/app/PixiForm.tsx', here), `'use client';\n${readFileSync(wrapper, 'utf8')}`);

// The Agent Skill: Claude Code (and other assistants that read .claude/skills) load it in new projects.
const skill = new URL('templates/_shared/_claude/skills/pixiformui/', here);
rmSync(skill, { recursive: true, force: true });
cpSync(new URL('skills/pixiformui/', root), skill, { recursive: true });

copyFileSync(new URL('LICENSE', root), new URL('LICENSE', here));

const version = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).version;
const pkgFile = new URL('package.json', here);
const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
if (pkg.version !== version) {
  pkg.version = version;
  writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
}
console.log(`create-pixiformui ${version}: templates ready`);
