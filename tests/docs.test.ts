/** The developer guide (the wiki): contents list, anchors, site descriptions and named APIs stay in sync.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assembleGuide } from '../scripts/build-guide.mjs';

const root = new URL('../', import.meta.url).pathname;
const guide = readFileSync(join(root, 'docs/DEVELOPER_GUIDE.md'), 'utf8');
const buildSite = readFileSync(join(root, 'scripts/build-site.mjs'), 'utf8');

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
const unbrand = (t: string) => t.replace(/PixiFormUI/g, 'PixiForm');

interface Chapter {
  num: number;
  title: string;
  anchor: string;
  slug: string;
}

function chapters(): Chapter[] {
  const seen = new Map<string, number>();
  const out: Chapter[] = [];
  for (const line of guide.split('\n')) {
    const m = /^## (\d+)\.\s+(.+)$/.exec(line);
    if (!m) continue;
    // GitHub/build-site heading ids, de-duplicated in document order.
    let anchor = slugify(`${m[1]}. ${m[2]}`);
    const n = seen.get(anchor) ?? 0;
    seen.set(anchor, n + 1);
    if (n) anchor = `${anchor}-${n}`;
    out.push({ num: Number(m[1]), title: m[2], anchor, slug: anchor.replace(/^\d+-/, '').replace(/-+$/, '') });
  }
  return out;
}

test('guide chapters are numbered sequentially from 1', () => {
  const list = chapters();
  assert.ok(list.length >= 30, `expected 30+ chapters, got ${list.length}`);
  list.forEach((ch, i) => assert.equal(ch.num, i + 1, `chapter at position ${i + 1} is numbered ${ch.num}`));
});

test('the Contents list matches the chapters, in order, with working anchors', () => {
  const list = chapters();
  const toc = [...guide.matchAll(/^\d+\.\s+\[([^\]]+)\]\(#([^)]+)\)$/gm)].map((m) => ({ text: m[1], anchor: m[2] }));
  assert.equal(toc.length, list.length, 'one Contents entry per chapter');
  list.forEach((ch, i) => {
    assert.equal(toc[i].anchor, ch.anchor, `Contents entry ${ch.num} points at #${toc[i].anchor}, chapter anchor is #${ch.anchor}`);
  });
});

test('every internal #anchor link in the guide resolves to a heading', () => {
  const seen = new Map<string, number>();
  const ids = new Set<string>();
  for (const line of guide.split('\n')) {
    const m = /^#{1,6}\s+(.+)$/.exec(line);
    if (!m) continue;
    let id = slugify(unbrand(m[1].trim()));
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n) id = `${id}-${n}`;
    ids.add(id);
  }
  for (const [, anchor] of guide.matchAll(/\]\(#([^)]+)\)/g)) {
    assert.ok(ids.has(decodeURIComponent(anchor)), `broken anchor #${anchor}`);
  }
});

test('every guide chapter has a hand-written description for the site', () => {
  const block = /const CHAPTER_DESCRIPTIONS = \{([\s\S]*?)\n\};/.exec(buildSite);
  assert.ok(block, 'CHAPTER_DESCRIPTIONS block in scripts/build-site.mjs');
  const keys = new Set([...block[1].matchAll(/"([a-z0-9-]+)":/g)].map((m) => m[1]));
  for (const ch of chapters()) assert.ok(keys.has(ch.slug), `no CHAPTER_DESCRIPTIONS entry for "${ch.slug}"`);
});

test('the docs name every public function/class/const of the subpath entries', () => {
  const docs = ['docs/STABILITY.md', 'docs/COOKBOOK.md', 'docs/MIGRATIONS.md', 'docs/ENCRYPTION.md'];
  for (const f of readdirSync(join(root, 'docs/guide'))) docs.push(`docs/guide/${f}`);
  const allDocs = docs.map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
  const entries = ['src/lib/signature.ts', 'src/lib/locales/index.ts', 'src/lib/drafts.ts', 'src/lib/react.ts', 'src/lib/ssr.ts', 'src/lib/file/index.ts', 'src/lib/exam/index.ts'];
  for (const entry of entries) {
    const src = readFileSync(join(root, entry), 'utf8');
    for (const m of src.matchAll(/^export (?:async )?(?:function|class|const) (\w+)/gm)) {
      assert.ok(allDocs.includes(m[1]), `${m[1]} (${entry}) is never named in the docs`);
    }
  }
});

test('the guide names the declarative-config API exported by the library', () => {
  const index = readFileSync(join(root, 'src/lib/index.ts'), 'utf8');
  const names = ['PixiFormConfig', 'FieldConfig', 'PixiFormHandle', 'ThemeInput', 'registerFieldType', 'PixiFormElement', 'definePixiFormElement', 'PixiFormElementConfig', 'PixiFormSubmitDetail'];
  for (const name of names) {
    assert.ok(index.includes(name), `${name} is not exported from src/lib/index.ts`);
    assert.ok(guide.includes(name), `${name} is never named in docs/DEVELOPER_GUIDE.md`);
  }
});

test('docs/guide chapter files and generated API reference stay in sync with docs/DEVELOPER_GUIDE.md', () => {
  const files = readdirSync(join(root, 'docs/guide')).filter((f) => /^\d{2}-.*\.md$/.test(f) && f !== '00-intro.md');
  assert.equal(files.length, chapters().length, 'one chapter file per guide chapter');
  const { full } = assembleGuide();
  assert.equal(guide, full, 'docs/DEVELOPER_GUIDE.md is out of date — run npm run docs:sync');
});

test('built site (when present) includes llms.txt, search-index.json and SRI integrity manifest', () => {
  const distSite = join(root, 'dist-site');
  if (!existsSync(join(distSite, 'llms.txt'))) return;
  const llms = readFileSync(join(distSite, 'llms.txt'), 'utf8');
  assert.ok(llms.includes('# PixiFormUI') && llms.includes('/docs/guide/'));
  const llmsFull = readFileSync(join(distSite, 'llms-full.txt'), 'utf8');
  assert.ok(llmsFull.length > 50_000);
  const searchIndex = JSON.parse(readFileSync(join(distSite, 'docs/search-index.json'), 'utf8'));
  assert.ok(Array.isArray(searchIndex) && searchIndex.length >= 40);
  assert.ok(existsSync(join(distSite, 'docs/accessibility/index.html')), 'VPAT page built');
  assert.ok(existsSync(join(distSite, 'docs/stability/index.html')), 'Stability policy page built');
  assert.ok(existsSync(join(distSite, 'docs/migrations/index.html')), 'Migration guides page built');
  assert.ok(existsSync(join(distSite, 'docs/cookbook/index.html')), 'Cookbook page built');
  assert.ok(existsSync(join(distSite, 'js/control-playgrounds.js')), 'Per-control playground bundle built');
  const controlsHtml = readFileSync(join(distSite, 'docs/guide/controls-reference/index.html'), 'utf8');
  assert.ok(controlsHtml.includes('/js/control-playgrounds.js'), 'Controls reference loads live playground module');
  const releasesHtml = readFileSync(join(distSite, 'releases/index.html'), 'utf8');
  assert.ok(releasesHtml.includes('class="release-metrics"') && releasesHtml.includes('class="chart-svg"'), 'Releases page includes bundle size chart');
});

test('VPAT, stability, migration and cookbook docs exist', () => {
  const vpat = readFileSync(join(root, 'docs/VPAT.md'), 'utf8');
  assert.ok(vpat.includes('WCAG 2.2 Level A') && vpat.includes('WCAG 2.2 Level AA') && vpat.includes('Partially Supports'));
  const stability = readFileSync(join(root, 'docs/STABILITY.md'), 'utf8');
  assert.ok(stability.includes('Semantic Versioning') && stability.includes('Deprecation Policy') && stability.includes('PFE1'));
  const migrations = readFileSync(join(root, 'docs/MIGRATIONS.md'), 'utf8');
  assert.ok(migrations.includes('Formik') && migrations.includes('React Hook Form'));
  const cookbook = readFileSync(join(root, 'docs/COOKBOOK.md'), 'utf8');
  assert.ok(cookbook.includes('enableDraftAutosave') && cookbook.includes('signatureField'));
});
