# Changelog

## 0.2.5

- **`create-pixiformui` Vue 3 & Svelte 5 templates:** Added `--template vue` (Vue 3 + `pixiformui/vue` + Vite)
  and `--template svelte` (Svelte 5 + `pixiformui/svelte` + Vite) alongside `vanilla`, `react`, and `next`.
- **Website home page:** Updated features, stack code tabs (`pixiformui/react`, `pixiformui/vue`, `pixiformui/svelte`),
  starter template cards, and FAQ on `pixiformui.lets.gen.in`.

## 0.2.4

- **Declarative default values (`config.values`):** `PixiFormConfig` now accepts `values?: Record<string, unknown>`,
  applied on mount via `form.setValues()` (driving `showIf` visibility without marking the form dirty), restored
  on `reset()`, and used by `pixiformSkeleton()` for SSR `showIf` resolution without printing values into HTML.
- **Standalone bundle trim:** Packed `COUNTRIES` in `countries.ts` and tightened standalone Terser compression
  (`pixiformui.standalone.js` `233.00 → 231.25 KB` min / `70.50 KB` gzip in `dist-lib`, `pixiformui-file.standalone.js`
  `244.54 → 242.78 KB` min).
- **npm README:** Updated `docs/NPM_README.md` with Web Worker `PFF1` encryption, `pixiformui/vue`,
  `pixiformui/svelte`, and declarative `values` defaults.

## 0.2.3

- **Vue 3 & Svelte wrappers (`pixiformui/vue` & `pixiformui/svelte`):**
  - `pixiformui/vue` exports `<PixiForm>` and `usePixiForm()` with reactive `config`/`theme`/`mode` props,
    live `setTheme()` updates, SSR `skeleton` support, and event forwarding (`@ready`, `@load`, `@change`,
    `@success`, `@failure`, `@invalid`, `@error`, `@reset`, `@step`, etc.).
  - `pixiformui/svelte` exports the `pixiform` action (`use:pixiform={{ config, theme, mode, ...events }}`)
    compatible with both Svelte 4 and Svelte 5 with zero runtime dependency on `svelte`.

## 0.2.2

- **Web Worker file encryption (`pixiformui/file` & `pixiformui/file/standalone`):** `sealFile()` now offloads
  reading the `File`/`Blob`, AES-256-GCM encryption, and `SHA-256` hashing into an inline Blob Web Worker with
  zero-copy `ArrayBuffer` transfers and automatic idle cleanup (`5s`), keeping the main UI thread responsive
  during large uploads. Automatically falls back to the main thread when `Worker` is unavailable (Node/SSR) or
  blocked by CSP, and supports opting out via `sealFile(file, key, field, index, { worker: false })`.

## 0.2.1

- **npm package listings (`pixiformui` & `create-pixiformui`):** Updated npm READMEs with the `pixiformui/react`
  quick-start snippet, subpath exports table (`react`, `signature`, `drafts`, `locales`, `file`, `ssr`, `exam`,
  `translate`, `integrity.json`, `skills/*`), RTL/passkey/VPAT highlights, and expanded npm search keywords.
- **CI & tests:** Added Playwright E2E coverage for the React wrapper (`examples/react` built cleanly in CI before
  `test:e2e`), plus the `PFE1`/`PFF1` external security review packet (`docs/SECURITY-REVIEW.md`).

## 0.2.0

- **Standalone diet (−5.6 KB gzip):** `pixiformui.standalone.js` (74.3 → 68.7 KB) and
  `pixiformui-file.standalone.js` (77.1 → 71.5 KB) now export only the embedding surface
  (`mountPixiForm`, `PixiFormElement`/`definePixiFormElement`, `registerFieldType`, translate helpers)
  instead of re-exporting the whole API, which kept passkeys, analytics adapters, JSON Schema and
  crypto helpers alive in a script-tag bundle. Budgets lowered to bank the gain (72/75 KB).
  **Breaking:** code that imported helpers such as `createPasskey`, `sealSecret` or control classes
  from the standalone bundle (or `pixiformui/standalone`) must import them from `pixiformui` instead.
  The documented standalone uses — `<script>` tag, `import 'pixiformui/standalone'`, `el.config` —
  are unchanged.

## 0.1.25

Hardening release — no new features.

- **Fixed: signing on mobile scrolled the page instead of drawing.** `SignaturePad` now claims touch gestures
  that start on the pad (the same `ownTouch` mechanism popups use), so a signing drag — which travels vertically
  as much as horizontally — can no longer be taken over by page scrolling mid-stroke.
- **RTL follows live direction changes:** in `dir: 'auto'` (the default) a form now re-mirrors itself and its
  accessibility outline when the host element or document `dir` flips at runtime (e.g. an SPA switching language),
  without remounting or calling `setDir()`.
- **Docs, honestly scoped:** the encrypted-draft threat model is now stated where `pixiformui/drafts` is documented
  (storage confidentiality, not a boundary against same-origin scripts), `pixiformui/locales`, `pixiformui/drafts`
  and `pixiformui/signature` are marked **Experimental until 1.0** in the stability policy, and the 0.1.23 entry
  below now points at the repo-root `Dockerfile` it actually shipped.
- **Bundle budgets, decided deliberately:** RTL mirroring (0.1.24) left the standalone bundle 0.8 KB from its
  75 KB gzip budget. The standalone and file-standalone budgets rise by 2 KB with the rationale recorded in
  `scripts/size-check.mjs`, which now also warns within 10% of any budget; the next size growth must come from
  dieting (externalizing phone/preset data), not another raise.

## 0.1.24

- **RTL layout support (`dir: 'ltr' | 'rtl' | 'auto'`):** Automatically detects `dir="rtl"` from the host element,
  document, or computed styles (or accepts explicit `dir` / `handle.setDir()`), syncing `.pixiform-a11y[dir]` and
  mirroring multi-column `Row`s, action buttons, labels, info icons, `FieldGroup` headers/chevrons, `Checkbox`,
  `Switch`, `RadioGroup`, `Select`, `Slider`, `TextField` placeholders, and `SignaturePad` chrome.
- **Migration guides & Cookbook:** Added side-by-side migrations from native HTML forms, Formik, and React Hook Form
  ([`docs/MIGRATIONS.md`](docs/MIGRATIONS.md), `/docs/migrations/`) plus copy-paste recipes for passkeys, encrypted
  files + signatures, encrypted draft autosave, and localized/translated forms ([`docs/COOKBOOK.md`](docs/COOKBOOK.md),
  `/docs/cookbook/`), and refreshed Agent Skill recipes.
- **Interactive docs & release metrics:** Added live per-control mini-playgrounds under Guide §5 (`/docs/guide/controls-reference/`)
  and an SVG bundle size & metrics chart on `/releases/`.

## 0.1.23

- **`pixiformui/react` (`PixiForm`, `usePixiForm`):** Published React component and hook with StrictMode mount cancellation,
  reactive event callbacks, live `theme`/`mode` updates, `'use client'` Next.js directive, and SSR `skeleton` support.
- **`pixiformui/signature` (`SignaturePad`):** Handwritten canvas signature field (`{ type: 'signature' }`, `signatureField()`)
  with smooth quadratic Bézier strokes, touch drag capture, Undo (`Ctrl/⌘+Z`), Clear (`Backspace`/`Delete`), and SVG, PNG,
  or JSON vector export. Featured in the homepage live demo.
- **`pixiformui/locales`:** Eight built-in chrome locale packs (`en`, `es`, `fr`, `de`, `pt`, `hi`, `ja`, `zh`) with
  `applyLocale()` and `createLocalePack()`.
- **`pixiformui/drafts`:** AES-256-GCM encrypted `localStorage` draft autosave and PFE1 draft sealing (`enableDraftAutosave()`,
  `sealDraftSnapshot()`, `loadEncryptedDraft()`).
- **Package & supply chain:** Tree-shakeable main entry (`sideEffects` updated), exported `./skills/*` and `./integrity.json`
  (SHA-384 SRI manifest), NodeNext `.d.ts` relative `.js` imports verified by `publint` and `@arethetypeswrong/cli`, plus a
  `Dockerfile` (repo root) for self-hosting the reference server.
- **Security & accessibility:** WebAuthn `authData` bounds fix, randomized fuzz tests for `PFE1`/`PFF1`/CBOR, and new
  [VPAT 2.5 accessibility conformance report](docs/VPAT.md) (`/docs/accessibility/`) and
  [API stability & deprecation policy](docs/STABILITY.md) (`/docs/stability/`).
- **Docs & site:** Developer guide split into 35 chapter pages with generated TypeScript signatures (§22), static site
  search, and `/llms.txt` + `/llms-full.txt`.

## 0.1.22

- **`maxPixelRatio`:** caps the canvas pixel density (1–3) to save memory. The canvas holds 4 bytes per pixel, so on a
  Retina screen `maxPixelRatio: 1.5` uses about 44% less canvas memory (a sign-in form: 3.3 MB → 1.9 MB) with slightly
  softer text, and `1` uses 75% less. Unset, nothing changes: up to 2 on load and up to 3 after zooming in.

## 0.1.21

- **`create-pixiformui` with pnpm, Yarn or Bun:** the starter prints the install and dev commands for the package
  manager that ran it (`pnpm create pixiformui`, `yarn create`, `bun create`), and new apps' READMEs list them.
- **Docs:** install commands for pnpm, Yarn and Bun; the CDN example and bundle size were out of date (the npm README
  now fills in the current version when it's built).

## 0.1.20

- **Playground:** "Add a field" inserts a field with any validation preset (PAN, Aadhaar, SSN, postcodes, IBAN and
  more, grouped by country) or a phone field, with a unique name, and a new "Validation presets (KYC)" example
  shows them working. The example picker is now labelled "Example form".

## 0.1.19

- **URL fields accept local addresses:** `http://localhost:8787`, `*.localhost` and `[::1]` pass the `url` preset (it
  used to require a dot in the host name), so forms can be tested against a local server.

## 0.1.18

- **Preset validations:** `preset: 'in.pan'` on a text field gives it the right characters, length, keyboard and
  case, and checks the value, including check digits. 32 presets: email, URL, international phone, name, username,
  card number/expiry/CVC, IBAN, SWIFT/BIC, IPv4, hex colour; India (Aadhaar, PAN, GSTIN, IFSC, PIN code, UPI,
  voter ID, passport, vehicle registration); US (SSN, EIN, ZIP, routing number); UK (postcode, National
  Insurance); Canada (postal code, SIN); Australia and Germany postcodes; Brazil CPF. Servers run the same check
  with `checkPreset()`, or `preset` on a shared `FieldRule`.
- **Email and URL fields check their format.** `type: 'email'` and `type: 'url'` fields used to accept any text;
  they now use the `email` and `url` presets. Set `preset: false` to keep the old behaviour.
- **Phone numbers:** the leading digits are checked per country (no US area code starting with 1, no Indian number
  starting with 0), `mobileOnly: true` accepts mobile numbers only, and `validatePhone()` runs the same check on
  the server.
- **Playground:** "Describe a form" uses presets for postcodes, IFSC, GSTIN, UPI IDs and similar fields.

## 0.1.17

- **File fields:** the file picker opens every time in Firefox. Pressing Enter again soon after choosing a file
  could do nothing, because the same hidden input was reused; each open now uses a fresh one.
- **Playground:** "Describe a form" can produce multi-step forms (`steps`) for wizards and long forms, and keeps
  steps when refining one. Names stay unique across steps, and step conditions only refer to earlier fields.
- **Releases:** `create-pixiformui` publishes from the Release workflow (trusted publishing now allows it).

## 0.1.16

- **Agent Skill for AI coding assistants:** the package ships `skills/pixiformui/` (a `SKILL.md` with config,
  validation, encryption, steps, exams, SSR and testing references). `npm create pixiformui` installs it in new
  projects as `.claude/skills/pixiformui/`; in existing projects, copy it from `node_modules/pixiformui/skills/`.
- **Translations:** a field label containing `$&` or `$'` is inserted as written in the translated "is required"
  message.
- **Playground:** multi-step presets build again (configs with `steps` and no `fields` were rejected).

## 0.1.15

- **Exam integrity log:** `examReport.integrity` records rule breaks (leaving the tab or window, with how long;
  leaving full screen; pasting) and signals (typing bursts, a narrow window, a second screen, developer-tool and
  print shortcuts, right-click) with times, never content. Options: `requireFullscreen`, `blockPaste`,
  `maxViolations` (submits and locks at the limit), `warn`; `onViolation`, `exam.violations`, `exam.integrity`.
  Brief focus blips are ignored. `examReport.endedBy`: candidate, time or violations.
- **Website:** an exam demo at `/exam/`, scored by the server, which holds the answer key.

## 0.1.14

- **Exams:** on narrow screens the timer and "Mark for review" stack instead of overlapping.

## 0.1.13

- **Exams and quizzes (`pixiformui/exam`):** `mountExam(host, config, { questions, timeLimit | endsAt, allowBack,
  shuffleQuestions, shuffleOptions })`: one question per screen, a countdown (announced at 5 and 1 minutes, submits
  and locks at zero), a keyboard-accessible question navigator (answered, current, marked for review), "Mark for
  review", a warning before finishing with unanswered questions, focus-loss counting, and an `examReport` with the
  answers. About 4 KB; shares the core.
- Core: `allowBack: false` for steps, a `header` slot for add-ons, `form.lock()` is public, and
  `form.submit({ skipValidation })`.

## 0.1.12

- **Multi-step forms:** `steps: [{ title, description, fields, showIf }]` shows one screen per step with a progress
  bar ("Step 2 of 4"), Back and Next. Next checks only the current step; Submit on the last step sends everything
  once. Conditional steps, Enter as Next, a problem on another step brings it back, only the current step in the
  outline and Tab order. `handle.currentStep`, `handle.goToStep()`, the `step` event, `nextText` / `backText` /
  `stepLabel` (translated by `translateConfig()`), and the first step in `pixiformSkeleton()`. A playground preset.
  Size budgets +2 KB.

## 0.1.11

- **Forms in the visitor's language (`pixiformui/translate`):** `translateConfig(config, { url })` translates every
  visible text of a config (labels, help, options, headings, buttons, "is required" messages) into the browser's
  language through an endpoint or your own function, and falls back to the original on any problem. Only form texts
  are sent, never visitors' answers. 1.6 KB; also in the standalone scripts. PixiForm Cloud offers a cached endpoint.

## 0.1.10

- **Encrypted file uploads (`pixiformui/file`):** `fileField({ name, label, accept, maxSize, maxFiles })` adds a
  canvas drop zone with file chips (picker, drag and drop, keyboard). Each file is encrypted in the browser with its
  own key (PFF1: AES-256-GCM, key sealed in a PFE1 envelope with the file's name and type), uploaded to
  `config.upload`, and submitted as `[{ id, key }]`. File names never enter the page. Decryptors: `openFile` (Node)
  and `open_file` (Python), in the cross-language conformance test. A separate 5 KB import that shares the core;
  importing it also enables `{ type: 'file' }` in plain configs, and `pixiformui-file.standalone.js` is the
  all-in-one script with files for plain HTML pages. `registerFieldType()` lets other add-ons do the same.
- `secureUpload()`, `serialize({ upload })`, a `custom` field type for add-ons, and `Control.isAction` (buttons are
  recognised by a flag instead of their ARIA role).
- **Describe a form (playground):** type what you need ("job application with CV link and notice period") and
  Claude designs the config; follow-ups change the current form. The website Worker constrains the reply to a JSON
  schema and rebuilds it from an allowlist, with per-visitor and daily limits. Off until `ANTHROPIC_API_KEY` is set.
- **Pop-out:** `popout: true` adds a button at the form's top-right corner that opens the same form in a larger
  dialog over the page and puts it back (the button, Escape, or a click outside). Values, errors, focus and secrets
  are kept and nothing is rebuilt; the page behind is inert while it's open. `handle.popOut()`, `popIn()` and
  `poppedOut`, `popout` / `popin` events, and the same methods on `<pixi-form>`. The home page demo has it on.
- **Home page demo:** a read-only Source tab with the demo's complete code, and username rules (no spaces, reserved
  names) showing field validators and business rules on submit.

## 0.1.9

Security hardening from a Snyk Code and CodeQL review. No API changes.

- **Starter (`create-pixiformui`):** the generated server only serves files inside `dist/` (sibling folders such as
  `dist-old/` are refused) and answers malformed or null-byte paths with 400 instead of an error.
- **Phone input:** trailing separators are trimmed with a linear loop instead of a regex, so very long pasted input
  can't slow formatting down.
- **Reference server:** keys and secrets in `.keys/` are created atomically (two processes starting at once can't
  overwrite each other's key); request URLs are escaped in the log; passkeys work again on `EXTRA_ALLOWED_HOSTS`
  (device testing) and `[::1]`; idempotency keys are scoped per endpoint; static files aren't rate-limited (behind a
  proxy every visitor shares one IP).
- **Supply chain:** Snyk runs in CI (pinned version, read-only job), not in the npm publish job.

## 0.1.8

- **PixiForm Cloud** is promoted where developers look: a section near the top of the npm README ("No server? Use
  PixiForm Cloud", free plan), a PixiForm Cloud section and a Support and contact section; npm's funding notice after
  `npm install` (`npm fund`) links to the Pro & Cloud page; `npm create pixiformui` mentions Cloud and support when it
  finishes. No install scripts.
- The README quotes the bundle size measured at build time (≈66 KB gzipped) instead of a hard-coded number.
- **Docs:** the guide now shows every control, layout and widget as rendered by the library: control anatomy,
  each control in its typical states (open select and calendar, errors, password strength…), `Column` gaps, `Row`
  side by side and stacked, `FieldGroup` variants and states, toasts, the privacy screen, and conditional fields
  before and after. `npm run docs:images` regenerates them from the current build.

## 0.1.7

- **Conditional fields:** `showIf` on any field, group, heading or paragraph (`{ field, equals | notEquals | in |
  notIn | gt | gte | lt | lte | empty | filled }`, `all` / `any` / `not`, or a function). Hidden fields aren't
  validated or submitted, leave the screen-reader outline and Tab order, give their space to neighbours (including in
  rows), and keep their value. `handle.setVisible(name, true | false | null)`, `handle.isVisible(name)` (also on
  `<pixi-form>`), and a `fieldvisibility` event. `evaluateCondition()` is exported for servers.
- **Hidden fields:** `{ type: 'hidden', name, value }` (`HiddenField`) submits a value that is never drawn and isn't
  in the page's markup.
- The human-check slider keeps its prompt text clear of the mark.
- **Server-side rendering:** `pixiformui` can now be imported in server code (Next.js, Remix, Astro…) without a DOM;
  `mountPixiForm()` explains that it runs in the browser if called on a server. New `pixiformui/ssr` entry with `pixiformSkeleton(config)`
  and `PIXIFORM_SKELETON_CSS` to render a CSP-safe placeholder (title, labels, button, sized like the form, `showIf`
  applied) that the form replaces on its first frame, avoiding layout shift. The React wrapper takes a `skeleton` prop.
- **`npm create pixiformui`** (new package `create-pixiformui`): scaffolds a vanilla TypeScript, React or Next.js (SSR)
  app with a demo form and a dependency-free Node server (CSRF, encrypted passwords, proof-of-work, idempotency, and validation
  with the same field definitions and showIf rules as the browser).

## 0.1.6

- **Duplicate submissions:** `form.idempotencyKey` (stable across retries of the same values, including re-typed
  passwords) is sent as an `Idempotency-Key` header by the `action` option and by `secureSubmit({ idempotencyKey })`.
  The reference server replays the stored response for a repeated key (rejects reused keys with different data, 422,
  and concurrent duplicates, 409), so a retry after a lost response is processed once.
- New form options `once` (lock after success; `form.unlock()`) and `cooldownMs` (blocked event, code `'cooldown'`).
- **Bot protection:** an invisible proof-of-work "form proof" (`FormProof`, `X-Form-Proof` header) that the browser
  solves while the person types and the server checks with one hash; the `action` option handles it automatically.
  The reference server also refuses registrations sent too soon after the session starts (`MIN_FILL_MS`), and
  supports Cloudflare Turnstile or hCaptcha (`TURNSTILE_SECRET` / `HCAPTCHA_SECRET`, `captcha` option,
  `secureSubmit({ captchaToken })`).
- **Human check slider:** new `humancheck` field (`HumanCheck`): drag the handle onto a randomly placed mark. It accepts
  only trusted events and person-like drags, moves the mark after a miss, pauses after repeated misses, and works with
  the keyboard and screen readers. It runs in the browser only and isn't sent with the form; see the guide's chapter
  29 for what it can and can't stop.
- `Control.submits`: UI-only fields can opt out of `form.values()` and `serialize()`.

## 0.1.5

- **Autofill and password managers (opt-in):** fields accept a standard `autocomplete` token (`email`, `name`,
  `tel`, `current-password`, `new-password`, `username webauthn`…); the phone input takes `autocomplete: true`.
  Suggestions replace the value through the usual sanitising and are cleared from the relay input at once. Fields
  without a token are unchanged.
- **Passkeys (WebAuthn):** `createPasskey()`, `getPasskey()` (including passkey suggestions in a username field via
  conditional mediation), `passkeysSupported()`, `passkeyAutofillAvailable()` and `passkeyErrorMessage()`. The
  reference server verifies registrations and sign-ins with Node's crypto (`server/webauthn.ts`), and the demo has a
  Passkeys card.

## 0.1.4

- **Fix: submitting failed in Safari and Firefox (403).** `secureSubmit` used `referrerPolicy: 'no-referrer'`, which
  makes Safari and Firefox send `Origin: null` on same-origin POSTs (per the Fetch spec), so servers checking the origin
  rejected them. It now uses `'strict-origin'` (real Origin header; Referer is the origin only, never the path). The
  reference server also accepts a null origin when the browser marks the request `Sec-Fetch-Site: same-origin`.
- Browser tests now run in Chromium, WebKit (Safari) and Firefox; CI checks bundle size budgets.

## 0.1.3

- Mobile: dragging inside an open dropdown now scrolls the list instead of the page, and swiping left/right on the
  calendar moves to the next/previous month (or year page). Dragging elsewhere on the form still scrolls the page.

## 0.1.2

- Tall forms in `layout: 'auto'`: the canvas stays at most about two screens tall and follows the page scroll, so forms
  of any length stay within mobile canvas limits (iOS Safari) and memory stays flat. Off-screen controls are skipped
  when drawing.
- Toasts appear in the visible part of the form; the keyboard relay input is anchored to the canvas.
- `<pixi-form>` element methods: `values()`, `setValues()`, `get(name)`, `submit()` and `reset()`, so plain-HTML pages
  can read and fill the form without the handle. Secret fields are never set by `setValues()`.
- Project: browser test suite (Playwright) and CI on every push, `SECURITY.md` with private vulnerability reporting,
  and a release workflow that publishes to npm with provenance.

## 0.1.1

- Package metadata: GitHub repository and issue links, updated contact email. No code changes.

## 0.1.0 (first public release)

- Canvas 2D renderer with zero dependencies; values never enter the DOM.
- Controls: text, textarea, password (strength meter), OTP, date/time picker, phone with country code, checkbox, switch, radio, select, slider, button.
- FieldGroup sections (collapsible, error badges), Column/Row/ScrollView layout.
- PFE1 encrypted password fields with decryptors for Node, Python, Go, C#, Ruby, PHP and Java.
- Shared validation rules (browser, server, agents) and JSON Schema generation.
- Accessibility outline, linked errors, forced colors, high contrast, reduced motion, zoom, text scale.
- Palette theming and presets; privacy screen; bot guard and rate limiting.
- Privacy-safe analytics with adapters; typed lifecycle and form events; lazy loading.
- `mountPixiForm()`, `<pixi-form>` web component, React and Angular wrappers; `serialize()`, `setValues()`, no-code `action`.
- MCP server for AI-assisted registration with a secure handoff.
