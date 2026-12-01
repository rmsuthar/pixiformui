/** The Agent Skill (skills/pixiformui): valid frontmatter, working links, and the starter's copy in sync.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const dir = join(root, 'skills/pixiformui');
const skill = readFileSync(join(dir, 'SKILL.md'), 'utf8');

test('SKILL.md has a valid name and description', () => {
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(skill);
  assert.ok(fm, 'frontmatter');
  const name = /^name: (.+)$/m.exec(fm![1])?.[1];
  const description = /^description: (.+)$/m.exec(fm![1])?.[1] ?? '';
  assert.equal(name, 'pixiformui');
  assert.match(name!, /^[a-z0-9-]{1,64}$/);
  assert.ok(description.length > 50 && description.length <= 1024, `description length ${description.length}`);
  assert.ok(!/[<>]/.test(description), 'no angle brackets in the description');
  assert.ok(skill.split('\n').length < 500, 'SKILL.md stays short; details go in reference/');
});

test('every relative link in the skill points to a file', () => {
  for (const f of ['SKILL.md', 'reference/config.md', 'reference/recipes.md']) {
    const text = readFileSync(join(dir, f), 'utf8');
    for (const [, href] of text.matchAll(/\]\(((?!https?:|#)[^)]+)\)/g)) assert.ok(existsSync(join(dirname(join(dir, f)), href)), `${f} → ${href}`);
  }
});

test('the APIs the skill names exist in the library', () => {
  const lib = readFileSync(join(root, 'src/lib/index.ts'), 'utf8');
  for (const name of ['mountPixiForm', 'registerFieldType', 'analyticsAdapters', 'secureSubmit', 'fromRule']) assert.ok(lib.includes(name), name);
  assert.ok(readFileSync(join(root, 'src/lib/exam/index.ts'), 'utf8').includes('export async function mountExam'));
  assert.ok(readFileSync(join(root, 'src/lib/translate.ts'), 'utf8').includes('export async function translateConfig'));
  assert.ok(readFileSync(join(root, 'src/lib/ssr.ts'), 'utf8').includes('pixiformSkeleton'));
  assert.ok(readFileSync(join(root, 'src/lib/file/index.ts'), 'utf8').includes('fileField'));
});

test('the starter template copy matches (after node packages/create-pixiformui/build.mjs)', (t) => {
  const copy = join(root, 'packages/create-pixiformui/templates/_shared/_claude/skills/pixiformui');
  if (!existsSync(copy)) return t.skip('templates not built');
  for (const f of ['SKILL.md', 'reference/config.md', 'reference/recipes.md']) assert.equal(readFileSync(join(copy, f), 'utf8'), readFileSync(join(dir, f), 'utf8'), f);
});
