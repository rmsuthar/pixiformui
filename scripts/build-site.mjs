// Builds the PixiFormUI website into dist-site/:
//   1. Vite builds the home page (live demo uses the library source) and 404 page.
//   2. The Markdown docs are rendered to static HTML. The developer guide is split into one
//      page per chapter (better titles, descriptions and URLs for search engines).
//   3. sitemap.xml and robots.txt are generated.
import { execSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';
import { Marked } from 'marked';

const SITE = (process.env.SITE_URL ?? 'https://pixiformui.lets.gen.in').replace(/\/+$/, '');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist-site');
const today = new Date().toISOString().slice(0, 10);

/** Dates from git history (YYYY-MM-DD), so dateModified and sitemap lastmod change only when a page's source does. */
const gitDate = (file, first = false) => {
  try {
    const out = execSync(`git log ${first ? '--diff-filter=A --follow ' : '-1 '}--format=%cs -- "${file}"`, { cwd: root, encoding: 'utf8' }).trim().split('\n');
    return (first ? out[out.length - 1] : out[0]) || today;
  } catch {
    return today; // not a git checkout (e.g. a tarball build)
  }
};

// Linked-data entities shared by every page (schema.org, by @id), so search engines see one publisher, one site and
// one product rather than a loose copy per page.
const ORG_ID = `${SITE}/#organization`;
const WEBSITE_ID = `${SITE}/#website`;
const SOFTWARE_ID = `${SITE}/#software`;
const ORG = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'PixiFormUI',
  url: `${SITE}/`,
  logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png`, width: 512, height: 512 },
  sameAs: ['https://github.com/rmsuthar/pixiformui', 'https://www.npmjs.com/package/pixiformui'],
};
/** A reference to the product that still names it, for pages that don't carry the full SoftwareApplication. */
const SOFTWARE_REF = { '@type': 'SoftwareApplication', '@id': SOFTWARE_ID, name: 'PixiFormUI', url: `${SITE}/` };
const WEBSITE = { '@type': 'WebSite', '@id': WEBSITE_ID, name: 'PixiFormUI', url: `${SITE}/`, inLanguage: 'en', publisher: { '@id': ORG_ID } };

execSync('npx vite build --config vite.site.config.ts', { cwd: root, stdio: 'inherit' });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
// GitHub-style heading ids, so the docs' existing #anchors keep working.
const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
// Product name on the website (code identifiers like mountPixiForm or <pixi-form> are untouched).
const brand = (md) => md.replace(/\bPixiForm\b(?!UI)/g, 'PixiFormUI');
const unbrand = (t) => t.replace(/PixiFormUI/g, 'PixiForm');
/** Plain-text summary for meta descriptions (≤ 158 chars, cut at a word). */
const summarize = (text) => {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= 158) return t;
  return t.slice(0, 157).replace(/\s+\S*$/, '') + '…';
};

/** Builds a description from the opening content (paragraphs, list items, table cells) until it's useful. */
function describeTokens(tokens, marked, fallback) {
  let text = '';
  for (const t of tokens) {
    if (t.type === 'heading' && text) break;
    let chunk = '';
    if (t.type === 'paragraph') chunk = t.text;
    else if (t.type === 'list') chunk = t.items.map((i) => i.text.split('\n')[0]).join('; ');
    else if (t.type === 'table') chunk = t.rows.slice(0, 4).map((r) => r.map((c) => c.text).join(' ')).join('; ');
    else continue;
    text += (text ? ' ' : '') + strip(marked.parseInline(chunk)).replace(/\s*:\s*$/, '.');
    if (text.length >= 120) break;
  }
  return summarize(text.length >= 60 ? text : `${fallback} ${text}`.trim());
}

// ------------------------------------------------------------------ pages
/** Hand-written search descriptions for guide chapters (fallback: generated from the opening text). */
const CHAPTER_DESCRIPTIONS = {
  "what-pixiform-is-and-when-to-use-it": "What PixiFormUI is, how canvas rendering keeps typed values out of the DOM, and when to choose it over native HTML forms.",
  "getting-started": "Install PixiFormUI, run the secure reference server and demo, and learn the project layout and npm scripts.",
  "architecture-and-core-concepts": "How PixiFormUI works: the canvas scene graph, the hidden keyboard proxy, focus management, wipeable secret memory and submission.",
  "tutorial-build-a-sign-in-form": "Step-by-step tutorial: build a secure sign-in form with PixiFormUI, from canvas setup to encrypted submission.",
  "controls-reference": "Reference for every PixiFormUI control: text, password, OTP, date picker, phone input, checkbox, switch, radio, select, slider and button.",
  "the-form-controller": "The PixiFormUI Form controller: collecting values, validation, rate limiting, bot checks, idle wipe of secrets and submit flow.",
  "validation": "Validate PixiFormUI fields with required rules, custom and async validators, autovalidate modes and server-side field errors.",
  "input-formatting-and-sanitisation": "Format and sanitise input in PixiFormUI: input formatters, character allow-lists, Unicode normalisation and control-character stripping.",
  "styling-and-theming": "Theme PixiFormUI forms: palette API with theme, text and accent colours, presets, light and dark modes, and contrast checks.",
  "layout": "Lay out PixiFormUI forms with Column, Row, ScrollView and FieldGroup: responsive rows, titled and collapsible sections.",
  "widgets": "PixiFormUI widgets: labels, password strength meter, toasts and the privacy screen that hides forms when the window loses focus.",
  "extending-pixiform": "Build custom PixiFormUI controls and widgets with the canvas primitives, the Control base class, accessibility hooks and validation.",
  "shared-rules": "One rule file validates in the browser, on the server and in AI-agent tools: PixiFormUI shared validation rules and JSON Schema.",
  "the-server": "The PixiFormUI reference server: sessions, CSRF tokens, strict CSP, rate limits, password hashing with scrypt and pepper, and OTP.",
  "encrypted-password-fields-pfe1": "How PixiFormUI encrypts password fields end to end with ECDH P-256 and AES-256-GCM, and decrypts them on your server.",
  "security-model": "PixiFormUI's security model: what canvas rendering protects against, the threats it doesn't cover, and the defence-in-depth layers.",
  "mobile": "PixiFormUI on phones: native keyboards, SMS code autofill, touch scrolling, the on-screen keyboard and responsive layouts.",
  "accessibility": "Accessible canvas forms: PixiFormUI's screen-reader outline, linked errors, keyboard support, high contrast, reduced motion and zoom.",
  "testing": "Test PixiFormUI forms: unit tests for shared rules, browser tests through the accessibility outline, and encryption round-trip tests.",
  "deployment-checklist": "Checklist for deploying PixiFormUI to production: keys, pepper, CSP, HTTPS, rate limits, sessions and monitoring.",
  "troubleshooting-and-faq": "Fix common PixiFormUI problems and find answers about frameworks, custom drawing, password managers and browser support.",
  "api-quick-reference": "Quick reference for the PixiFormUI API: FormUI, Form, controls, layout, theming, security helpers and mountPixiForm options.",
  "using-pixiform-in-existing-apps-html-react-angular": "Embed PixiFormUI in existing apps: the <pixi-form> web component for HTML, React and Angular wrappers, and mountPixiForm().",
  "analytics": "Privacy-safe form analytics with PixiFormUI: funnels, drop-off fields and error codes for GA4, Tag Manager, Segment and PostHog.",
  "serialization-ajax-and-mcp": "Serialize PixiFormUI forms to JSON with encrypted passwords, submit with AJAX without code, generate JSON Schema, and use MCP.",
  "preventing-duplicate-submissions": "Stop double submits in PixiFormUI: busy state, idempotency keys for retries after lost responses, once and cooldown options, and server-side uniqueness.",
  "protecting-forms-from-bots": "Protect PixiFormUI forms from bots: invisible proof-of-work, a server-side timing check, Turnstile or hCaptcha, and a slide-to-the-mark human check.",
  "conditional-and-hidden-fields": "Show and hide PixiFormUI fields and groups with showIf rules (skipped by validation and submission while hidden), setVisible(), and hidden fields that submit a value without showing it.",
  "server-side-rendering-nextjs-remix-astro": "Use PixiFormUI with server-side rendering in Next.js, Remix or Astro: an SSR-safe import, mounting in the browser, and a server-rendered placeholder that prevents layout shift.",
  "autofill-and-passkeys": "Opt-in browser autofill and password managers for PixiFormUI fields, plus passkey (WebAuthn) sign-up and sign-in with server verification.",
  "events-and-loading": "PixiFormUI events: load lifecycle, change, dirty, validate and cancelable beforesubmit, plus lazy loading with a placeholder state.",
  "encrypted-file-uploads": "Encrypted file uploads with PixiFormUI: files sealed in the browser (PFF1), uploaded separately, and decrypted on your server.",
  "forms-in-the-visitors-language": "Show PixiFormUI forms in the visitor's language: collect the config's texts, translate them through an endpoint, and fall back to the original on failure.",
  "multi-step-forms": "Multi-step PixiFormUI forms: split fields into steps with Next and Back, per-step validation, and a progress indicator.",
  "exams-and-quizzes": "Timed exams and quizzes with PixiFormUI: one question per screen, a countdown, mark-for-review, shuffling, and server-side scoring."
};
/** @type {{ url: string, title: string, nav: string, description: string, html: string, toc: {id:string,text:string}[], kind: 'article'|'index'|'legal', src?: string, parts?: {name:string,url:string}[], prev?: any, next?: any, crumbs: {name:string,url:string}[] }[]} */
const pages = [];
/** heading id → page url (for cross-page #anchor links) */
const anchorPage = new Map();
const docFile = { 'DEVELOPER_GUIDE.md': '/docs/guide/', 'ENCRYPTION.md': '/docs/encryption/', 'RENDERER.md': '/docs/renderer/', 'VPAT.md': '/docs/accessibility/', 'STABILITY.md': '/docs/stability/', 'MIGRATIONS.md': '/docs/migrations/', 'COOKBOOK.md': '/docs/cookbook/', 'PRIVACY.md': '/privacy/', 'TERMS.md': '/terms/' };

function lex(md) {
  const marked = new Marked({ gfm: true });
  const tokens = marked.lexer(md);
  // Assign GitHub-style ids to every heading, in document order, de-duplicated across the doc.
  const ids = new Map();
  const seen = new Map();
  for (const t of tokens) {
    if (t.type !== 'heading') continue;
    let id = slugify(unbrand(t.text));
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n) id = `${id}-${n}`;
    ids.set(t, id);
  }
  return { tokens, ids };
}

function renderer(ids, pageUrl, toc) {
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading(token) {
        const html = this.parser.parseInline(token.tokens);
        const id = ids.get(token) ?? slugify(unbrand(token.text));
        if (token.depth === 3 && toc) toc.push({ id, text: strip(html) });
        const anchor = token.depth > 1 ? `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>` : '';
        return `<h${token.depth} id="${id}">${html}${anchor}</h${token.depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const t = title ? ` title="${esc(title)}"` : '';
        if (/^https?:\/\//.test(href)) return `<a href="${esc(href)}"${t} rel="noopener noreferrer">${text}</a>`;
        if (href.startsWith('mailto:') || /^\/(?!\/)/.test(href)) return `<a href="${esc(href)}"${t}>${text}</a>`; // email and site pages
        if (href.startsWith('#')) {
          const id = decodeURIComponent(href.slice(1));
          const target = anchorPage.get(id);
          if (!target || target.url === pageUrl) return `<a href="${esc(href)}"${t}>${text}</a>`;
          return `<a href="${target.url}${target.isChapter === id ? '' : `#${esc(id)}`}"${t}>${text}</a>`;
        }
        const [file, hash] = href.split('#');
        const name = file.split('/').pop();
        if (docFile[name]) {
          const target = hash ? anchorPage.get(hash) : null;
          const url = target ? `${target.url}${target.isChapter === hash ? '' : `#${esc(hash)}`}` : docFile[name];
          return `<a href="${url}"${t}>${text}</a>`;
        }
        if (name === 'README.md') return `<a href="/"${t}>${text}</a>`;
        // Links into the source tree: show the path, no link (the repository isn't public).
        return /<code>/.test(text) ? text : `<code>${text}</code>`;
      },
    },
  });
  return marked;
}

/** The developer guide: an overview page plus one page per `## N. Chapter`. */
function buildGuide() {
  const { tokens, ids } = lex(brand(readFileSync(join(root, 'docs/DEVELOPER_GUIDE.md'), 'utf8')));
  const links = tokens.links;
  const intro = [];
  const chapters = [];
  for (const t of tokens) {
    if (t.type === 'heading' && t.depth === 2 && /^\d+\.\s/.test(t.text)) chapters.push({ heading: t, tokens: [t] });
    else if (chapters.length) chapters[chapters.length - 1].tokens.push(t);
    else intro.push(t);
  }
  // Map every heading id to its chapter page first, so links can cross pages.
  for (const ch of chapters) {
    const id = ids.get(ch.heading);
    ch.number = ch.heading.text.match(/^(\d+)\./)[1];
    ch.name = ch.heading.text.replace(/^\d+\.\s*/, '').replace(/\s*\(.*\)\s*$/, '').trim();
    ch.slug = id.replace(/^\d+-/, '').replace(/-+$/, '');
    ch.url = `/docs/guide/${ch.slug}/`;
    for (const t of ch.tokens) if (t.type === 'heading') anchorPage.set(ids.get(t), { url: ch.url, isChapter: id });
  }
  for (const t of intro) if (t.type === 'heading') anchorPage.set(ids.get(t), { url: '/docs/guide/', isChapter: null });

  // Overview page: the intro, minus the old in-page contents list, plus a chapter list.
  const introTokens = [];
  let skipping = false;
  for (const t of intro) {
    if (t.type === 'heading' && t.depth === 2 && /contents/i.test(t.text)) { skipping = true; continue; }
    if (skipping && t.type === 'heading') skipping = false;
    if (!skipping && t.type !== 'hr') introTokens.push(t);
  }
  introTokens.links = links;
  const introHtml = renderer(ids, '/docs/guide/', null).parser(introTokens);
  const list = chapters
    .map((c) => `<li><a href="${c.url}"><span class="num">${c.number}</span>${esc(strip(renderer(ids, '', null).parseInline(c.name)))}</a></li>`)
    .join('');
  const introText = strip(introHtml).replace(/^PixiFormUI Developer Guide\s*/, '');
  pages.push({
    url: '/docs/guide/',
    title: 'PixiFormUI Developer Guide: secure canvas forms for JavaScript',
    nav: 'Developer guide',
    description: summarize(introText),
    html: `${introHtml}\n<h2 id="chapters">Chapters</h2>\n<ol class="chapter-list">${list}</ol>`,
    toc: [],
    kind: 'index',
    src: 'docs/DEVELOPER_GUIDE.md',
    parts: chapters.map((c) => ({ name: strip(renderer(ids, '', null).parseInline(c.name)), url: c.url })),
    crumbs: [{ name: 'Docs', url: '/docs/' }, { name: 'Developer guide', url: '/docs/guide/' }],
  });

  const guideFiles = existsSync(join(root, 'docs', 'guide'))
    ? readdirSync(join(root, 'docs', 'guide')).filter((f) => /^\d{2}-.*\.md$/.test(f) && f !== '00-intro.md').sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    : [];
  chapters.forEach((ch, i) => {
    const toc = [];
    // The chapter heading becomes the page's h1.
    const h = ch.tokens[0];
    const body = ch.tokens.slice(1);
    body.links = links;
    const html = renderer(ids, ch.url, toc).parser(body);
    const nameText = strip(renderer(ids, '', null).parseInline(ch.name));
    const description = CHAPTER_DESCRIPTIONS[ch.slug] ?? describeTokens(body, renderer(ids, ch.url, null), `${nameText} in PixiFormUI, the secure canvas form library:`);
    pages.push({
      url: ch.url,
      title: `${nameText} · PixiFormUI Developer Guide`,
      h1: `<p class="eyebrow">Chapter ${ch.number}</p>\n        <h1 id="${ids.get(h)}">${renderer(ids, '', null).parseInline(h.text.replace(/^\d+\.\s*/, ''))}</h1>`,
      nav: nameText,
      description,
      html,
      toc,
      kind: 'article',
      src: guideFiles[i] ? `docs/guide/${guideFiles[i]}` : 'docs/DEVELOPER_GUIDE.md',
      prev: chapters[i - 1] ? { url: chapters[i - 1].url, name: strip(renderer(ids, '', null).parseInline(chapters[i - 1].name)) } : null,
      next: chapters[i + 1] ? { url: chapters[i + 1].url, name: strip(renderer(ids, '', null).parseInline(chapters[i + 1].name)) } : null,
      crumbs: [{ name: 'Docs', url: '/docs/' }, { name: 'Developer guide', url: '/docs/guide/' }, { name: nameText, url: ch.url }],
    });
  });
  return chapters;
}

/** A single-page doc (encryption spec, renderer notes). */
function buildSingle(src, url, nav, title, opts = {}) {
  const md = readFileSync(join(root, src), 'utf8');
  const { tokens, ids } = lex(opts.raw ? md : brand(md)); // legal pages keep names exactly as written
  for (const t of tokens) if (t.type === 'heading') anchorPage.set(ids.get(t), { url, isChapter: null });
  return () => {
    const toc = [];
    const marked = renderer(ids, url, null);
    // Use h2s for this page's table of contents.
    const h2toc = tokens.filter((t) => t.type === 'heading' && t.depth === 2).map((t) => ({ id: ids.get(t), text: strip(marked.parseInline(t.text)) }));
    const html = marked.parser(tokens);
    pages.push({
      url,
      title,
      nav,
      description: describeTokens(tokens.filter((t) => !(t.type === 'heading' && t.depth === 1)), marked, nav),
      html,
      toc: h2toc.length ? h2toc : toc,
      kind: opts.kind ?? 'article',
      src,
      crumbs: opts.crumbs ?? [{ name: 'Docs', url: '/docs/' }, { name: nav, url }],
    });
  };
}

const chapters = buildGuide();
const encryption = buildSingle('docs/ENCRYPTION.md', '/docs/encryption/', 'Encryption (PFE1)', 'PFE1 Encryption Spec: Encrypted Password Fields · PixiFormUI');
const rendererDoc = buildSingle('docs/RENDERER.md', '/docs/renderer/', 'Renderer', 'Canvas 2D renderer · PixiFormUI');
const vpatDoc = buildSingle('docs/VPAT.md', '/docs/accessibility/', 'Accessibility (VPAT)', 'Accessibility Conformance Report (VPAT 2.5 · WCAG 2.2 AA) · PixiFormUI');
const stabilityDoc = buildSingle('docs/STABILITY.md', '/docs/stability/', 'Stability & SemVer', 'API Stability, Versioning & Deprecation Policy · PixiFormUI');
const migrationsDoc = buildSingle('docs/MIGRATIONS.md', '/docs/migrations/', 'Migration guides', 'Migrating from HTML forms, Formik & React Hook Form · PixiFormUI');
const cookbookDoc = buildSingle('docs/COOKBOOK.md', '/docs/cookbook/', 'Cookbook', 'Copy-paste recipes for PixiFormUI');
const privacyDoc = buildSingle('docs/PRIVACY.md', '/privacy/', 'Privacy policy', 'Privacy policy · PixiFormUI and PixiForm Cloud', { raw: true, kind: 'legal', crumbs: [{ name: 'Privacy policy', url: '/privacy/' }] });
const termsDoc = buildSingle('docs/TERMS.md', '/terms/', 'Terms of service', 'Terms of service · PixiForm Cloud', { raw: true, kind: 'legal', crumbs: [{ name: 'Terms of service', url: '/terms/' }] });
encryption();
rendererDoc();
vpatDoc();
stabilityDoc();
migrationsDoc();
cookbookDoc();
privacyDoc();
termsDoc();
// ------------------------------------------------------------------ install page + versioned downloads
const lib = JSON.parse(readFileSync(join(root, 'dist-lib/package.json'), 'utf8'));
const files = ['pixiformui.standalone.js', 'pixiformui.js'];
// Always ship the freshly built version's files…
mkdirSync(join(out, 'v', lib.version), { recursive: true });
for (const f of files) {
  const src = join(root, 'dist-lib', f);
  if (!existsSync(src)) throw new Error(`Missing ${src}: run npm run build:lib first`);
  copyFileSync(src, join(out, 'v', lib.version, f));
}
if (existsSync(join(root, 'dist-lib', 'integrity.json'))) {
  copyFileSync(join(root, 'dist-lib', 'integrity.json'), join(out, 'v', lib.version, 'integrity.json'));
}
// …but advertise the latest version that's actually on npm, so CDN links never 404
// between a version bump and `npm publish`.
let published = null;
/** version → publish time on npm (for release notes). */
let npmTimes = {};
try {
  const r = await fetch('https://registry.npmjs.org/pixiformui', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (r.ok) {
    const doc = await r.json();
    published = doc['dist-tags']?.latest ?? null;
    npmTimes = doc.time ?? {};
  }
} catch {}
const version = published && published !== lib.version && existsSync(join(out, 'v', published, files[0])) ? published : lib.version;
if (version !== lib.version) console.log(`install page: npm latest is ${version} (built ${lib.version} not published yet)`);
const downloads = files.map((f) => {
  const buf = readFileSync(join(out, 'v', version, f));
  return { file: f, url: `/v/${version}/${f}`, sri: `sha384-${createHash('sha384').update(buf).digest('base64')}`, kb: Math.round(gzipSync(buf).length / 1024) };
});
const [standalone, esm] = downloads;
// Earlier versions kept under site/public/v/<version>/ (copied into dist-site by Vite).
const sriOf = (p) => `sha384-${createHash('sha384').update(readFileSync(p)).digest('base64')}`;
const older = existsSync(join(out, 'v'))
  ? readdirSync(join(out, 'v'))
      .filter((v) => v !== version && v.localeCompare(version, undefined, { numeric: true }) < 0 && existsSync(join(out, 'v', v, 'pixiformui.standalone.js')))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  : [];
const olderHtml = older.length
  ? `<h2 id="older">Older versions</h2>\n<table><thead><tr><th>Version</th><th>Standalone bundle (SHA-384)</th></tr></thead><tbody>${older
      .map((v) => `<tr><td>${v}</td><td><a href="/v/${v}/pixiformui.standalone.js" download>pixiformui.standalone.js</a><br><code>${sriOf(join(out, 'v', v, 'pixiformui.standalone.js'))}</code></td></tr>`)
      .join('')}</tbody></table>`
  : '';
const code = (s) => `<pre><code>${esc(s)}</code></pre>`;
pages.push({
  url: '/docs/install/',
  title: `Install PixiFormUI ${version}: npm, CDN and self-hosted downloads`,
  nav: 'Install',
  description: `Install PixiFormUI ${version} from npm, load it from a CDN, or self-host the bundle with Subresource Integrity hashes. MIT licensed.`,
  html: `<h1>Install</h1>
<p>Current version: <strong>${version}</strong> · MIT licence · zero dependencies · <a href="/releases/">Release notes</a></p>
<h2 id="starter">Start a new project</h2>
<p><a href="https://www.npmjs.com/package/create-pixiformui" rel="noopener noreferrer"><code>create-pixiformui</code></a> scaffolds a working app with a demo form and a secure server (sessions, CSRF, encrypted passwords, proof-of-work, duplicate protection and validation with the same rules as the browser):</p>
${code('npm create pixiformui@latest my-app\ncd my-app && npm install && npm run dev')}
<p>Templates: <code>vanilla</code> (TypeScript and Vite), <code>react</code> (React 19) and <code>next</code> (Next.js with server-side rendering), e.g. <code>npm create pixiformui@latest my-app -- --template next</code>.</p>
<p>pnpm, Yarn and Bun work the same way, without the <code>--</code>; the starter prints the next commands for the one you used:</p>
${code('pnpm create pixiformui my-app --template react\nyarn create pixiformui my-app --template react\nbun create pixiformui my-app --template react')}
<p>Prefer not to run a server? Use <a href="https://cloud.pixiformui.lets.gen.in/">PixiForm Cloud</a>.</p>
<h2 id="npm">npm (React, Angular, Vue, Svelte, any bundler)</h2>
${code('npm install pixiformui\n# or\npnpm add pixiformui\nyarn add pixiformui\nbun add pixiformui')}
${code(`import { mountPixiForm } from 'pixiformui';\n\nconst form = await mountPixiForm(document.getElementById('signup'), {\n  fields: [{ type: 'email', name: 'email', label: 'Email', required: true }],\n  onSubmit: async (values) => ({ ok: true, message: 'Saved' }),\n});`)}
<p>TypeScript types are included. The <a href="/docs/guide/using-pixiform-in-existing-apps-html-react-angular/">embedding guide</a> has React and Angular wrappers.</p>
<h2 id="self-host">Self-hosted (recommended without a bundler)</h2>
<p>Download the bundle and serve it from your own origin, so a strict <code>script-src 'self'</code> Content Security Policy keeps working:</p>
<table><thead><tr><th>File</th><th>Use</th><th>Size (gzip)</th></tr></thead><tbody>
<tr><td><a href="${standalone.url}" download>${standalone.file}</a></td><td>Plain HTML; registers <code>&lt;pixi-form&gt;</code></td><td>${standalone.kb} KB</td></tr>
<tr><td><a href="${esm.url}" download>${esm.file}</a></td><td>ES module for your own bundling</td><td>${esm.kb} KB</td></tr>
</tbody></table>
${code(`<script type="module" src="/vendor/${standalone.file}"></script>\n<pixi-form id="contact"></pixi-form>`)}
<h2 id="cdn">CDN with integrity check</h2>
<p>Load a pinned version straight from this site or from jsDelivr. The <code>integrity</code> hash makes the browser refuse a modified file:</p>
${code(`<script type="module"\n  src="${SITE}${standalone.url}"\n  integrity="${standalone.sri}"\n  crossorigin="anonymous"></script>`)}
${code(`<script type="module"\n  src="https://cdn.jsdelivr.net/npm/pixiformui@${version}/${standalone.file}"\n  integrity="${standalone.sri}"\n  crossorigin="anonymous"></script>`)}
<p>Remember to allow the CDN host in your CSP <code>script-src</code>.</p>
<table><thead><tr><th>File</th><th>SHA-384 (Subresource Integrity)</th></tr></thead><tbody>
${downloads.map((d) => `<tr><td>${d.file}</td><td><code>${d.sri}</code></td></tr>`).join('')}
</tbody></table>
<p>Machine-readable SRI manifest: <a href="/v/${version}/integrity.json"><code>/v/${version}/integrity.json</code></a>.</p>
${olderHtml}
<h2 id="source">Source code</h2>
<p>The full source (library, reference server, decryptors for seven languages, MCP server, examples and docs) is on <a href="https://github.com/rmsuthar/pixiformui" rel="noopener noreferrer">GitHub</a>. Issues and pull requests are welcome.</p>
<h2 id="server">Server side</h2>
<p>Password fields arrive encrypted (PFE1). Decrypt them with the helper for your language (Node, Python, Go, C#, Ruby, PHP or Java), and validate with the same shared rules: see <a href="/docs/guide/the-server/">The server</a>, <a href="/docs/encryption/">the encryption spec</a> and <a href="/docs/guide/shared-rules/">shared rules</a>.</p>
<h2 id="licence">Licence and support</h2>
<p>PixiFormUI is released under the MIT licence. Questions or integration help: <a href="mailto:ravindra.suthar@me.com">ravindra.suthar@me.com</a> · <a href="https://www.linkedin.com/in/ravindrasuthar/" rel="me noopener noreferrer">LinkedIn</a>.</p>`,
  toc: [
    { id: 'starter', text: 'Start a new project' },
    { id: 'npm', text: 'npm' },
    { id: 'self-host', text: 'Self-hosted' },
    { id: 'cdn', text: 'CDN with integrity' },
    ...(older.length ? [{ id: 'older', text: 'Older versions' }] : []),
    { id: 'source', text: 'Source code' },
    { id: 'server', text: 'Server side' },
    { id: 'licence', text: 'Licence and support' },
  ],
  kind: 'article',
  src: 'package.json', // the page changes with each version
  crumbs: [{ name: 'Docs', url: '/docs/' }, { name: 'Install', url: '/docs/install/' }],
});
console.log(`install page + /v/${version}/ downloads`);
// Header version badge on the Vite-built pages (home, 404).
for (const f of ['index.html', '404.html', 'playground/index.html', 'pro/index.html', 'exam/index.html']) {
  const file = join(out, f);
  // The size quoted on the home page is measured from the standalone bundle on every build.
  let html = readFileSync(file, 'utf8').replaceAll('__PIXIFORM_VERSION__', version).replaceAll('__PIXIFORM_SIZE_KB__', String(standalone.kb));
  const ld = staticJsonLd(f, html);
  if (ld) html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => ld);
  writeFileSync(file, html);
}

/** JSON-LD for the Vite-built pages, from the shared entities. The home page keeps its hand-written FAQ. */
function staticJsonLd(f, html) {
  const urlPath = { 'index.html': '/', 'playground/index.html': '/playground/', 'pro/index.html': '/pro/', 'exam/index.html': '/exam/' }[f];
  if (!urlPath) return null;
  const url = SITE + urlPath;
  const title = strip(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? 'PixiFormUI');
  const description = strip(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  const src = { '/': 'site/index.html', '/playground/': 'site/playground', '/pro/': 'site/pro', '/exam/': 'site/exam' }[urlPath];
  const free = { '@type': 'Offer', price: '0', priceCurrency: 'USD' };
  const crumbName = { '/playground/': 'Playground', '/pro/': 'Pro & Cloud', '/exam/': 'Exam demo' }[urlPath];
  const graph = [ORG, WEBSITE];
  const page = {
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: title,
    description,
    inLanguage: 'en',
    isPartOf: { '@id': WEBSITE_ID },
    dateModified: gitDate(src),
    primaryImageOfPage: { '@type': 'ImageObject', url: `${SITE}/og-image.png`, width: 1200, height: 630 },
  };
  if (crumbName) {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: crumbName, item: url },
      ],
    });
    page.breadcrumb = { '@id': `${url}#breadcrumb` };
  }
  if (urlPath === '/') {
    graph.push({ ...page, about: { '@id': SOFTWARE_ID }, mainEntity: { '@id': SOFTWARE_ID } });
    graph.push({
      '@type': 'SoftwareApplication',
      '@id': SOFTWARE_ID,
      name: 'PixiFormUI',
      alternateName: 'pixiformui',
      applicationCategory: 'DeveloperApplication',
      applicationSubCategory: 'JavaScript form library',
      operatingSystem: 'Any (web browser)',
      url: `${SITE}/`,
      description,
      image: `${SITE}/og-image.png`,
      screenshot: `${SITE}/og-image.png`,
      softwareVersion: version,
      ...(npmTimes[version] ? { dateModified: npmTimes[version].slice(0, 10) } : {}),
      ...(npmTimes.created ? { datePublished: npmTimes.created.slice(0, 10) } : {}),
      offers: free,
      isAccessibleForFree: true,
      license: 'https://opensource.org/licenses/MIT',
      downloadUrl: 'https://www.npmjs.com/package/pixiformui',
      installUrl: `${SITE}/docs/install/`,
      releaseNotes: `${SITE}/releases/`,
      softwareHelp: { '@type': 'CreativeWork', url: `${SITE}/docs/guide/` },
      fileSize: `${standalone.kb} KB (gzipped, standalone bundle)`,
      author: { '@id': ORG_ID },
      publisher: { '@id': ORG_ID },
      sameAs: ['https://www.npmjs.com/package/pixiformui', 'https://github.com/rmsuthar/pixiformui'],
      featureList: [
        'Canvas-rendered fields: typed values never enter the DOM',
        'End-to-end encrypted password fields (ECDH P-256, AES-256-GCM), decrypted in Node.js, Python, Go, C#, Ruby, PHP and Java',
        'Shared validation rules for browser, server and AI agents',
        '32 validation presets with check digits: Aadhaar, PAN, GSTIN, IFSC, SSN, IBAN, card numbers, postcodes',
        'Phone numbers checked per country, with a mobile-only option',
        'Multi-step forms, conditional fields, encrypted file uploads and translation',
        'Screen-reader outline, high contrast, reduced motion and zoom',
        'Privacy-safe analytics adapters',
        'Bot and duplicate-submission protection',
        'Web component, React, Next.js and Angular integration',
        'MCP server and Agent Skill for AI assistants',
      ],
    });
    graph.push({
      '@type': 'SoftwareSourceCode',
      '@id': `${SITE}/#source`,
      name: 'PixiFormUI source code',
      codeRepository: 'https://github.com/rmsuthar/pixiformui',
      programmingLanguage: ['TypeScript', 'JavaScript'],
      runtimePlatform: 'Web browser, Node.js',
      license: 'https://opensource.org/licenses/MIT',
      targetProduct: { '@id': SOFTWARE_ID },
      author: { '@id': ORG_ID },
    });
    // Keep the FAQ written in the page (its answers match the visible FAQ section).
    const old = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    const faq = old ? (JSON.parse(old)['@graph'] ?? []).find((x) => x['@type'] === 'FAQPage') : null;
    if (faq) graph.push({ ...faq, '@id': `${url}#faq`, isPartOf: { '@id': WEBSITE_ID } });
  } else if (urlPath === '/playground/') {
    graph.push({ ...page, mainEntity: { '@id': `${url}#app` } });
    graph.push({
      '@type': 'WebApplication',
      '@id': `${url}#app`,
      name: 'PixiFormUI Playground',
      url,
      description,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires JavaScript and Canvas 2D',
      offers: free,
      isAccessibleForFree: true,
      publisher: { '@id': ORG_ID },
      isBasedOn: SOFTWARE_REF,
    });
  } else if (urlPath === '/exam/') {
    graph.push({ ...page, mainEntity: { '@id': `${url}#app` } });
    graph.push({
      '@type': 'WebApplication',
      '@id': `${url}#app`,
      name: 'PixiFormUI exam demo',
      url,
      description,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any (web browser)',
      offers: free,
      isAccessibleForFree: true,
      publisher: { '@id': ORG_ID },
      isBasedOn: SOFTWARE_REF,
    });
  } else if (urlPath === '/pro/') {
    const cloud = 'https://cloud.pixiformui.lets.gen.in/';
    graph.push({ ...page, about: [{ '@id': `${cloud}#app` }, SOFTWARE_REF] });
    graph.push({
      '@type': 'WebApplication',
      '@id': `${cloud}#app`,
      name: 'PixiForm Cloud',
      url: cloud,
      description: 'Hosted, end-to-end encrypted form backend for PixiFormUI: encrypted submissions only you can decrypt, server-checked bot and duplicate protection, webhooks, email alerts and an inbox with exports.',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any (web browser)',
      // Only the free plan is on sale today; paid plans are announced as "coming soon".
      offers: { ...free, name: 'Free plan', description: '100 encrypted submissions a month, no card needed', url: cloud },
      publisher: { '@id': ORG_ID },
    });
  }
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
}

// ------------------------------------------------------------------ release notes (from CHANGELOG.md)
const REPO = 'https://github.com/rmsuthar/pixiformui';
const releases = (() => {
  const marked = new Marked({ gfm: true });
  const tokens = marked.lexer(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'));
  const list = [];
  for (const t of tokens) {
    if (t.type === 'heading' && t.depth === 2) {
      const m = t.text.match(/^(\d+\.\d+\.\d+)\s*(?:\((.*)\))?/);
      list.push({ version: m ? m[1] : t.text.trim(), note: m?.[2] ?? '', tokens: [] });
    } else if (list.length) list[list.length - 1].tokens.push(t);
  }
  return list.map((r) => {
    const body = Object.assign([...r.tokens], { links: tokens.links });
    const html = marked.parser(body);
    const date = npmTimes[r.version] ? new Date(npmTimes[r.version]) : null;
    return { ...r, html, date, onNpm: !!date, id: `v${r.version}` };
  });
})();
const fmtDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function renderReleaseMetrics() {
  const integrityPath = join(root, 'dist-lib/integrity.json');
  if (!existsSync(integrityPath)) return '';
  const manifest = JSON.parse(readFileSync(integrityPath, 'utf8'));
  const entries = Object.entries(manifest.files)
    .map(([file, info]) => ({
      file: file.replace(/^pixiformui/, '').replace(/^-/, 'core/').replace(/\.js$/, '') || 'core',
      fullName: file,
      bytes: info.bytes,
      kb: Number((info.gzipBytes / 1024).toFixed(1)),
      core: file === 'pixiformui.js' || file === 'pixiformui.standalone.js',
    }))
    .sort((a, b) => b.kb - a.kb);
  const maxKb = Math.max(85, ...entries.map((e) => e.kb));
  const rowH = 26;
  const labelW = 195;
  const barAreaW = 360;
  const rightW = 90;
  const svgW = labelW + barAreaW + rightW;
  const svgH = entries.length * rowH + 12;
  const bars = entries
    .map((e, i) => {
      const y = i * rowH + 6;
      const bw = Math.max(4, Math.round((e.kb / maxKb) * barAreaW));
      const label = e.fullName.replace('.js', '');
      return `<g transform="translate(0,${y})">
  <text x="${labelW - 10}" y="15" text-anchor="end" class="chart-label">${esc(label)}</text>
  <rect x="${labelW}" y="3" width="${barAreaW}" height="16" rx="4" class="chart-track"/>
  <rect x="${labelW}" y="3" width="${bw}" height="16" rx="4" class="${e.core ? 'chart-bar-core' : 'chart-bar'}"/>
  <text x="${labelW + barAreaW + 10}" y="15" class="chart-val">${e.kb.toFixed(1)} KB</text>
</g>`;
    })
    .join('\n');
  const standaloneKb = (manifest.files['pixiformui.standalone.js'].gzipBytes / 1024).toFixed(1);
  const coreKb = (manifest.files['pixiformui.js'].gzipBytes / 1024).toFixed(1);
  const archive010Path = join(root, 'site/public/v/0.1.0/pixiformui.standalone.js');
  const growthNote = existsSync(archive010Path)
    ? `Standalone grew carefully from ${(gzipSync(readFileSync(archive010Path), { level: 9 }).length / 1024).toFixed(1)} KB (v0.1.0) to ${standaloneKb} KB (v${manifest.version}) across ${releases.length} releases while adding passkeys, PoW, 32 presets, multi-step forms, and i18n.`
    : `Measured directly from dist-lib/integrity.json for v${manifest.version}.`;

  return `<section class="release-metrics" aria-labelledby="release-metrics-heading">
<div class="metric-grid">
  <div class="metric-card"><strong>${releases.length}</strong><span>Published releases</span></div>
  <div class="metric-card"><strong>${standaloneKb} KB</strong><span>Standalone (gzip)</span></div>
  <div class="metric-card"><strong>${coreKb} KB</strong><span>Core ESM (gzip)</span></div>
  <div class="metric-card"><strong>${entries.length}</strong><span>Published bundles</span></div>
  <div class="metric-card"><strong>0</strong><span>Runtime dependencies</span></div>
</div>
<div class="chart-card">
  <h2 id="release-metrics-heading">Subpath bundle sizes (v${esc(manifest.version)}, gzipped)</h2>
  <p>${esc(growthNote)}</p>
  <svg class="chart-svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-labelledby="bundle-chart-title">
    <title id="bundle-chart-title">Gzipped bundle sizes in kilobytes for PixiFormUI v${esc(manifest.version)}</title>
${bars}
  </svg>
  <details class="chart-details">
    <summary>View exact byte counts and SHA-384 sizes</summary>
    <table><thead><tr><th>Bundle</th><th>Raw bytes</th><th>Gzip</th></tr></thead><tbody>${entries
      .map((e) => `<tr><td><code>${esc(e.fullName)}</code></td><td>${e.bytes.toLocaleString('en-US')} B</td><td>${e.kb.toFixed(1)} KB</td></tr>`)
      .join('')}</tbody></table>
  </details>
</div>
</section>`;
}

pages.push({
  url: '/releases/',
  title: 'PixiFormUI release notes and changelog',
  nav: 'Release notes',
  description: `What's new in each version of PixiFormUI, the secure canvas form library. Latest: ${published ?? releases[0]?.version}. Subscribe with the Atom feed.`,
  html: `<h1>Release notes</h1>
<p>What changed in each version. Subscribe with the <a href="/releases/feed.xml">Atom feed</a>, or watch releases on <a href="${REPO}/releases" rel="noopener noreferrer">GitHub</a>.</p>
${renderReleaseMetrics()}
${releases
  .map((r) => {
    const badges = [
      r.version === published ? '<span class="badge latest">Latest</span>' : '',
      /^\d/.test(r.version) && !r.onNpm ? '<span class="badge pending">Not yet on npm</span>' : '',
    ].join('');
    const meta = /^\d/.test(r.version)
      ? `<p class="release-meta">${r.date ? `<time datetime="${r.date.toISOString()}">${fmtDate(r.date)}</time> · ` : ''}${
          r.onNpm ? `<a href="https://www.npmjs.com/package/pixiformui/v/${r.version}" rel="noopener noreferrer">npm</a> · ` : ''
        }<a href="${REPO}/tree/v${r.version}" rel="noopener noreferrer">Source (v${r.version})</a>${r.onNpm ? ` · <code>npm install pixiformui@${r.version}</code>` : ''}</p>`
      : '';
    return `<section class="release" aria-labelledby="${r.id}">
<h2 id="${r.id}">${esc(r.version)}${r.note ? ` <small>${esc(r.note)}</small>` : ''}${badges}</h2>
${meta}
${r.html}
</section>`;
  })
  .join('\n')}`,
  toc: releases.map((r) => ({ id: r.id, text: r.version })),
  kind: 'article',
  src: 'CHANGELOG.md',
  crumbs: [{ name: 'Release notes', url: '/releases/' }],
});

pages.push({
  url: '/docs/',
  title: 'PixiFormUI documentation',
  nav: 'Docs',
  description: 'Documentation for PixiFormUI: the developer guide, the PFE1 encryption spec for password fields, and notes on the Canvas 2D renderer.',
  html: `<h1>Documentation</h1>
<ul class="doc-cards">
  <li><a href="/docs/install/"><b>Install</b><span>npm, CDN or self-hosted downloads with integrity hashes. MIT licence.</span></a></li>
  <li><a href="/docs/guide/"><b>Developer guide</b><span>Setup, every control, theming, the server, accessibility, analytics, events and MCP, in ${chapters.length} chapters.</span></a></li>
  <li><a href="/docs/encryption/"><b>Encryption spec (PFE1)</b><span>How password fields are encrypted in the browser and decrypted on your server in seven languages.</span></a></li>
  <li><a href="/docs/renderer/"><b>Renderer</b><span>The Canvas 2D scene graph behind every control, and its API for custom controls.</span></a></li>
  <li><a href="/docs/accessibility/"><b>Accessibility (VPAT)</b><span>WCAG 2.2 Level A &amp; AA conformance statement, screen-reader architecture and known limitations.</span></a></li>
  <li><a href="/docs/stability/"><b>Stability &amp; SemVer</b><span>Public API tiers, envelope versioning guarantees, deprecation rules and the 1.0 roadmap.</span></a></li>
  <li><a href="/docs/migrations/"><b>Migration guides</b><span>Side-by-side migrations from native HTML forms, Formik and React Hook Form.</span></a></li>
  <li><a href="/docs/cookbook/"><b>Cookbook</b><span>Copy-paste workflows: passkeys, encrypted uploads, signatures, drafts and locales.</span></a></li>
</ul>`,
  toc: [],
  kind: 'index',
  src: 'docs/DEVELOPER_GUIDE.md', // the page lists the guide's chapter count
  parts: [
    { name: 'Install', url: '/docs/install/' },
    { name: 'Developer guide', url: '/docs/guide/' },
    { name: 'Encryption spec (PFE1)', url: '/docs/encryption/' },
    { name: 'Renderer', url: '/docs/renderer/' },
    { name: 'Accessibility (VPAT)', url: '/docs/accessibility/' },
    { name: 'Stability & SemVer', url: '/docs/stability/' },
    { name: 'Migration guides', url: '/docs/migrations/' },
    { name: 'Cookbook', url: '/docs/cookbook/' },
  ],
  crumbs: [{ name: 'Docs', url: '/docs/' }],
});

// ------------------------------------------------------------------ layout
function sidebar(current) {
  const top = [
    ['/docs/install/', 'Install'],
    ['/releases/', 'Release notes'],
    ['/docs/guide/', 'Developer guide'],
    ['/docs/encryption/', 'Encryption (PFE1)'],
    ['/docs/renderer/', 'Renderer'],
    ['/docs/accessibility/', 'Accessibility (VPAT)'],
    ['/docs/stability/', 'Stability & SemVer'],
    ['/docs/migrations/', 'Migration guides'],
    ['/docs/cookbook/', 'Cookbook'],
  ];
  const chapterLinks = chapters
    .map((c) => {
      const p = pages.find((x) => x.url === c.url);
      return `<li><a href="${c.url}"${c.url === current.url ? ' aria-current="page"' : ''}><span class="num">${c.number}</span>${esc(p.nav)}</a></li>`;
    })
    .join('');
  const tocHtml = current.toc.length
    ? `<div class="toc"><h2>On this page</h2><ul>${current.toc.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ul></div>`
    : '';
  return `<aside class="docs-side" aria-label="Documentation">
        <h2>Docs</h2>
        <ul>${top.map(([u, n]) => `<li><a href="${u}"${u === current.url ? ' aria-current="page"' : ''}>${n}</a></li>`).join('')}</ul>
        ${tocHtml}
        <div class="chapters-nav">
          <h2>Guide chapters</h2>
          <ul class="chapters">${chapterLinks}</ul>
        </div>
      </aside>`;
}

function jsonLd(p) {
  const url = SITE + p.url;
  const crumbs = {
    '@type': 'BreadcrumbList',
    '@id': `${url}#breadcrumb`,
    itemListElement: [{ name: 'Home', url: '/' }, ...p.crumbs].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + c.url })),
  };
  const page = {
    '@id': `${url}#webpage`,
    url,
    name: p.title,
    description: p.description,
    inLanguage: 'en',
    isPartOf: { '@id': WEBSITE_ID },
    breadcrumb: { '@id': `${url}#breadcrumb` },
    ...(p.src ? { datePublished: gitDate(p.src, true), dateModified: gitDate(p.src) } : {}),
  };
  const graph = [ORG, WEBSITE, crumbs];
  if (p.kind === 'article') {
    graph.push({ '@type': 'WebPage', ...page, mainEntity: { '@id': `${url}#article` } });
    graph.push({
      '@type': 'TechArticle',
      '@id': `${url}#article`,
      headline: p.nav,
      description: p.description,
      url,
      mainEntityOfPage: { '@id': `${url}#webpage` },
      inLanguage: 'en',
      ...(p.src ? { datePublished: gitDate(p.src, true), dateModified: gitDate(p.src) } : {}),
      image: `${SITE}/og-image.png`,
      author: { '@id': ORG_ID },
      publisher: { '@id': ORG_ID },
      isPartOf: { '@id': WEBSITE_ID },
      about: SOFTWARE_REF,
    });
  } else if (p.kind === 'index') {
    // A table of contents: the pages it lists, in order.
    graph.push({
      '@type': 'CollectionPage',
      ...page,
      about: SOFTWARE_REF,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: (p.parts ?? []).map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: SITE + x.url })),
      },
    });
  } else {
    graph.push({ '@type': 'WebPage', ...page, publisher: { '@id': ORG_ID } }); // legal pages
  }
  // A data block, not executed, so the strict CSP (no inline scripts) still applies to real scripts.
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
}

function layout(p) {
  const pager =
    p.prev || p.next
      ? `<nav class="pager" aria-label="Chapters">${p.prev ? `<a rel="prev" href="${p.prev.url}"><small>Previous</small>${esc(p.prev.name)}</a>` : '<span></span>'}${p.next ? `<a rel="next" href="${p.next.url}"><small>Next</small>${esc(p.next.name)}</a>` : ''}</nav>`
      : '';
  const crumbs = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li>${p.crumbs
    .map((c, i) => (i === p.crumbs.length - 1 ? `<li aria-current="page">${esc(c.name)}</li>` : `<li><a href="${c.url}">${esc(c.name)}</a></li>`))
    .join('')}</ol></nav>`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(p.title)}</title>
    <meta name="description" content="${esc(p.description)}" />
    <link rel="canonical" href="${SITE}${p.url}" />
    <meta name="color-scheme" content="light dark" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <meta name="theme-color" content="#4f46e5" />
    <meta property="og:type" content="${p.kind === 'article' ? 'article' : 'website'}" />
    <meta property="og:site_name" content="PixiFormUI" />
    <meta property="og:title" content="${esc(p.title)}" />
    <meta property="og:description" content="${esc(p.description)}" />
    <meta property="og:url" content="${SITE}${p.url}" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="alternate" type="application/atom+xml" title="PixiFormUI releases" href="/releases/feed.xml" />
    <link rel="stylesheet" href="/css/site.css" />
    <script src="/js/menu.js" defer></script>
    <script src="/js/search.js" defer></script>
    ${jsonLd(p)}${p.url === '/docs/guide/' ? '\n    <script src="/js/guide-anchors.js" defer></script>' : ''}${p.url === '/docs/guide/controls-reference/' ? '\n    <script type="module" src="/js/control-playgrounds.js"></script>' : ''}
  </head>
  <body>
    <a class="skip" href="#content">Skip to content</a>
    <header class="nav">
      <div class="wrap nav-inner">
        <a class="brand" href="/" aria-label="PixiFormUI home"><img src="/favicon.svg" alt="" width="28" height="28" /><span>PixiForm<b>UI</b></span></a>
        <a class="version" href="/releases/" title="Release notes" aria-label="Version ${version}: release notes">v${version}</a>
        <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu" hidden>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path class="l1" d="M4 7h16"/><path class="l2" d="M4 12h16"/><path class="l3" d="M4 17h16"/></svg>
        </button>
        <nav id="site-nav" aria-label="Main">
          <a href="/#features">Features</a>
          <a href="/#demo">Demo</a>
          <a href="/playground/">Playground</a>
          <a href="/pro/">Pro</a>
          <a href="/docs/install/">Install</a>
          <a href="/docs/" aria-current="page">Docs</a>
          <a href="/#contact">Contact</a>
          <a href="https://github.com/rmsuthar/pixiformui" rel="noopener noreferrer">GitHub</a>
        </nav>
      </div>
    </header>
    <div class="wrap docs">
      ${sidebar(p)}
      <main id="content" class="prose">
        ${crumbs}
        ${p.h1 ?? ''}
${p.html}
        ${pager}
      </main>
    </div>
    <footer class="footer"><div class="wrap footer-inner"><span>© 2026 PixiFormUI</span><nav aria-label="Footer"><a href="/">Home</a><a href="/docs/">Docs</a><a href="/#demo">Demo</a><a href="/releases/">Releases</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="mailto:ravindra.suthar@me.com">ravindra.suthar@me.com</a><a href="https://www.linkedin.com/in/ravindrasuthar/" rel="me noopener noreferrer">LinkedIn</a><a href="https://github.com/rmsuthar/pixiformui" rel="noopener noreferrer">GitHub</a></nav></div></footer>
  </body>
</html>
`;
}

// Guide pictures (docs/images, made by `npm run docs:images`): served from /docs/images/. The Markdown uses
// <img src="images/…" width="…"> so GitHub shows them too; here they get an absolute path, a height (from the PNG,
// so the page doesn't shift while they load) and lazy loading.
const imagesDir = join(root, 'docs', 'images');
if (existsSync(imagesDir)) cpSync(imagesDir, join(out, 'docs', 'images'), { recursive: true });
const pngSize = (file) => {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
const docImages = (html) =>
  html.replace(/<img src="images\/([^"]+)"([^>]*)>/g, (m, path, rest) => {
    const file = join(imagesDir, path);
    if (!existsSync(file)) throw new Error(`Missing guide image docs/images/${path}`);
    const { w, h } = pngSize(file);
    const width = Number(/width="(\d+)"/.exec(rest)?.[1] ?? Math.round(w / 2));
    const attrs = rest.replace(/\s*width="\d+"/, '');
    return `<img src="/docs/images/${path}" width="${width}" height="${Math.round((width * h) / w)}" loading="lazy" decoding="async"${attrs}>`;
  });

for (const p of pages) {
  const dir = join(out, p.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), docImages(layout(p)));
}
console.log(`docs: ${pages.length} pages (${chapters.length} guide chapters)`);

// Search index for client-side docs search (/docs/search-index.json)
const searchIndex = pages
  .filter((p) => p.kind !== 'legal')
  .map((p) => ({
    url: p.url,
    title: p.title,
    nav: p.nav,
    description: p.description,
    headings: p.toc.map((t) => t.text),
    text: strip(p.html).replace(/\s+/g, ' ').trim().slice(0, 2400),
  }));
writeFileSync(join(out, 'docs', 'search-index.json'), JSON.stringify(searchIndex));

// Machine-readable AI documentation indexes (/llms.txt and /llms-full.txt)
const guideMd = brand(readFileSync(join(root, 'docs', 'DEVELOPER_GUIDE.md'), 'utf8'));
const encMd = brand(readFileSync(join(root, 'docs', 'ENCRYPTION.md'), 'utf8'));
const renMd = brand(readFileSync(join(root, 'docs', 'RENDERER.md'), 'utf8'));
const vpatMd = brand(readFileSync(join(root, 'docs', 'VPAT.md'), 'utf8'));
const stabilityMd = brand(readFileSync(join(root, 'docs', 'STABILITY.md'), 'utf8'));
const migrationsMd = brand(readFileSync(join(root, 'docs', 'MIGRATIONS.md'), 'utf8'));
const cookbookMd = brand(readFileSync(join(root, 'docs', 'COOKBOOK.md'), 'utf8'));
const llmsTxt = [
  '# PixiFormUI',
  '',
  '> Secure, zero-dependency JavaScript form library rendered on HTML5 Canvas 2D, with ECDH P-256 + AES-256-GCM encrypted password/file fields, shared client/server validation, screen-reader accessibility, and WebAuthn passkeys.',
  '',
  `- Version: ${version}`,
  `- Home: ${SITE}/`,
  `- Repository: https://github.com/rmsuthar/pixiformui`,
  `- npm: https://www.npmjs.com/package/pixiformui`,
  `- Integrity manifest: ${SITE}/v/${version}/integrity.json`,
  `- Search index: ${SITE}/docs/search-index.json`,
  `- Full Markdown docs: ${SITE}/llms-full.txt`,
  '',
  '## Core documentation',
  '',
  `- [Install](${SITE}/docs/install/): npm, CDN with SRI hashes, and self-hosted downloads`,
  `- [Developer guide overview](${SITE}/docs/guide/): ${chapters.length}-chapter guide to building and securing forms`,
  `- [Encryption spec (PFE1)](${SITE}/docs/encryption/): ECDH P-256 + HKDF-SHA-256 + AES-256-GCM envelope format`,
  `- [Canvas 2D renderer](${SITE}/docs/renderer/): Retained-mode scene graph and custom controls`,
  `- [Accessibility (VPAT)](${SITE}/docs/accessibility/): WCAG 2.2 AA conformance report and limitations`,
  `- [Stability & SemVer](${SITE}/docs/stability/): API tiers, deprecation policy, and 1.0 roadmap`,
  `- [Migration guides](${SITE}/docs/migrations/): Side-by-side migrations from HTML forms, Formik, and React Hook Form`,
  `- [Cookbook](${SITE}/docs/cookbook/): Task recipes for passkeys, encrypted uploads, signatures, drafts, and locales`,
  `- [Release notes](${SITE}/releases/): Version history and changelog`,
  '',
  '## Developer guide chapters',
  '',
  ...chapters.map((c) => {
    const p = pages.find((x) => x.url === c.url);
    return `- [Chapter ${c.number}: ${p?.nav ?? c.name}](${SITE}${c.url}): ${p?.description ?? ''}`;
  }),
  '',
].join('\n');
writeFileSync(join(out, 'llms.txt'), llmsTxt);
writeFileSync(join(out, 'llms-full.txt'), `${guideMd.trimEnd()}\n\n---\n\n${encMd.trimEnd()}\n\n---\n\n${renMd.trimEnd()}\n\n---\n\n${vpatMd.trimEnd()}\n\n---\n\n${stabilityMd.trimEnd()}\n\n---\n\n${migrationsMd.trimEnd()}\n\n---\n\n${cookbookMd.trimEnd()}\n`);

// Atom feed of releases (published versions only, newest first).
const feedEntries = releases.filter((r) => r.onNpm);
const updated = (feedEntries[0]?.date ?? new Date()).toISOString();
writeFileSync(
  join(out, 'releases', 'feed.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>PixiFormUI releases</title>
  <subtitle>Release notes for PixiFormUI, the secure canvas form library.</subtitle>
  <link href="${SITE}/releases/feed.xml" rel="self" type="application/atom+xml"/>
  <link href="${SITE}/releases/" rel="alternate" type="text/html"/>
  <id>${SITE}/releases/</id>
  <updated>${updated}</updated>
  <author><name>Ravindrakumar Suthar</name></author>
  <icon>${SITE}/favicon.svg</icon>
${feedEntries
  .map(
    (r) => `  <entry>
    <title>PixiFormUI ${esc(r.version)}</title>
    <link href="${SITE}/releases/#${r.id}" rel="alternate" type="text/html"/>
    <id>${SITE}/releases/#${r.id}</id>
    <updated>${r.date.toISOString()}</updated>
    <published>${r.date.toISOString()}</published>
    <content type="html">${esc(r.html)}</content>
  </entry>`,
  )
  .join('\n')}
</feed>
`,
);
console.log(`releases: ${releases.length} versions (${feedEntries.length} in feed)`);

// Old single-page links like /docs/guide/#18-accessibility → the chapter page that now holds that anchor.
const moved = {};
for (const [id, t] of anchorPage) if (t.url.startsWith('/docs/guide/') && t.url !== '/docs/guide/') moved[id] = t.isChapter === id ? t.url : `${t.url}#${id}`;
mkdirSync(join(out, 'js'), { recursive: true });
writeFileSync(
  join(out, 'js', 'guide-anchors.js'),
  `(function(){var m=${JSON.stringify(moved)};var h=decodeURIComponent(location.hash.slice(1));if(h&&m[h])location.replace(m[h]);})();\n`,
);
await esbuild({
  entryPoints: [join(root, 'site', 'control-playgrounds.ts')],
  bundle: true,
  format: 'esm',
  minify: true,
  outfile: join(out, 'js', 'control-playgrounds.js'),
  logLevel: 'silent',
});

// ------------------------------------------------------------------ sitemap + robots
const STATIC_SRC = { '/': 'site/index.html', '/playground/': 'site/playground', '/pro/': 'site/pro', '/exam/': 'site/exam' };
const lastmod = Object.fromEntries([...Object.entries(STATIC_SRC).map(([u, f]) => [u, gitDate(f)]), ...pages.map((p) => [p.url, p.src ? gitDate(p.src) : today])]);
const urls = ['/', '/playground/', '/pro/', '/exam/', ...pages.map((p) => p.url)];
writeFileSync(
  join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${lastmod[u] ?? today}</lastmod><priority>${u === '/' ? '1.0' : u.split('/').length > 4 ? '0.6' : '0.8'}</priority></url>`).join('\n')}
</urlset>
`,
);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /404.html\n\n# llms.txt: ${SITE}/llms.txt\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`sitemap.xml (${urls.length} URLs), llms.txt, search-index.json, robots.txt → dist-site/`);
