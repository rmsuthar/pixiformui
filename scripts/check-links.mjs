/**
 * Checks built links and assets in dist-site/:
 *   node scripts/check-links.mjs            # internal links, anchors, and local assets
 *   node scripts/check-links.mjs --external # also checks external https:// links (for scheduled CI)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const siteDir = join(root, 'dist-site');
const checkExternal = process.argv.includes('--external');

if (!existsSync(siteDir)) {
  console.error('Missing dist-site/: run `npm run build:site` first.');
  process.exit(1);
}

const htmlFiles = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html')) htmlFiles.push(p);
  }
}
walk(siteDir);

const idsCache = new Map();
function idsForHtml(file) {
  if (!idsCache.has(file)) {
    const html = readFileSync(file, 'utf8');
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => decodeURIComponent(m[1])));
    idsCache.set(file, ids);
  }
  return idsCache.get(file);
}

function resolveLocalFile(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  if (!clean.startsWith('/')) return null;
  const rel = clean.slice(1);
  const direct = join(siteDir, rel);
  if (existsSync(direct) && statSync(direct).isFile()) return direct;
  const index = join(siteDir, rel, 'index.html');
  if (existsSync(index) && statSync(index).isFile()) return index;
  return null;
}

const internalErrors = [];
const externalUrls = new Set();
const SITE_HOSTS = new Set(['https://pixiformui.lets.gen.in']);

for (const file of htmlFiles) {
  const rawHtml = readFileSync(file, 'utf8');
  const htmlWithoutCode = rawHtml.replace(/<(pre|code|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const pageRel = file.slice(siteDir.length) || '/';
  for (const m of htmlWithoutCode.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const raw = m[1].replace(/&amp;/g, '&');
    if (!raw || raw.startsWith('mailto:') || raw.startsWith('data:') || raw.startsWith('javascript:')) continue;

    if (raw.startsWith('#')) {
      const id = decodeURIComponent(raw.slice(1));
      if (id && !idsForHtml(file).has(id)) internalErrors.push(`${pageRel}: broken anchor #${id}`);
      continue;
    }

    let check = raw;
    for (const origin of SITE_HOSTS) {
      if (check.startsWith(`${origin}/`)) check = check.slice(origin.length);
      else if (check === origin) check = '/';
    }

    if (check.startsWith('/')) {
      const [pathPart, hashPart] = check.split('#');
      const target = resolveLocalFile(pathPart || '/');
      if (!target) {
        internalErrors.push(`${pageRel}: missing target ${raw}`);
      } else if (hashPart && target.endsWith('.html')) {
        const id = decodeURIComponent(hashPart);
        if (id && !idsForHtml(target).has(id)) internalErrors.push(`${pageRel}: missing anchor #${id} in ${pathPart}`);
      }
      continue;
    }

    if (/^https?:\/\//.test(check)) {
      // Skip placeholder/example URLs in code samples
      if (check.includes('example.com') || check.includes('localhost') || check.includes('VERSION')) continue;
      externalUrls.add(check);
    }
  }
}

if (internalErrors.length) {
  console.error(`Internal link check failed (${internalErrors.length}):\n` + internalErrors.map((e) => `  ✗ ${e}`).join('\n'));
  process.exit(1);
}
console.log(`✓ Internal link check passed across ${htmlFiles.length} HTML pages (${externalUrls.size} external URLs found).`);

if (checkExternal) {
  const broken = [];
  for (const url of externalUrls) {
    try {
      let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'pixiformui-link-checker/1.0' } });
      if (res.status === 405 || res.status === 403) {
        res = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'pixiformui-link-checker/1.0' } });
      }
      // 403/429 from bot-protected sites (LinkedIn, npm) are warned, not hard 404s.
      if (res.status === 404 || res.status >= 500) broken.push(`${res.status} ${url}`);
      else if (res.status >= 400) console.log(`! ${res.status} ${url} (bot protection / rate limit)`);
    } catch (e) {
      broken.push(`ERR (${e.message}) ${url}`);
    }
  }
  if (broken.length) {
    console.error(`External link check failed (${broken.length}):\n` + broken.map((b) => `  ✗ ${b}`).join('\n'));
    process.exit(1);
  }
  console.log(`✓ External link check passed (${externalUrls.size} URLs).`);
}
