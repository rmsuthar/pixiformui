## 23. Using PixiForm in existing apps (HTML, React, Angular, …)

You don't need to write canvas code to embed a form. Describe the fields as data and PixiFormUI builds the controls,
layout, validation and submit handling.

| You have | Use | Example |
| --- | --- | --- |
| A plain HTML page (no build step) | `<pixi-form>` + `pixiformui.standalone.js` | `examples/html/` |
| React | `<PixiForm>` & `usePixiForm` (`pixiformui/react`) | `examples/react/` |
| Vue 3 | `<PixiForm>` & `usePixiForm` (`pixiformui/vue`) | §23.6 |
| Svelte 4 / 5 | `use:pixiform` action (`pixiformui/svelte`) | §23.7 |
| Angular | `PixiFormComponent` (copy one file) | `examples/angular/` |
| Adobe Experience Manager (Sites) | Secure Form component: dialog, Sling Model, session and submit servlets | `examples/aem/` |
| Solid, Lit, … | `<pixi-form>` element, or `mountPixiForm()` in a mount hook | §23.8 |

### 23.1 Install

From npm (bundlers: React, Angular, Vue, Svelte, Vite, webpack…):

```bash
npm install pixiformui    # or: pnpm add pixiformui · yarn add pixiformui · bun add pixiformui
```

```ts
import { mountPixiForm } from 'pixiformui';            // ES module + TypeScript types (ESM only; no CommonJS build)
import 'pixiformui/standalone';                         // or: registers <pixi-form> as a side effect
```

The types for this surface are exported too: the config is a `PixiFormConfig`, each entry in
`fields` is a `FieldConfig`, `theme` accepts a `ThemeInput`, and `mountPixiForm()` resolves to a
`PixiFormHandle`. The `<pixi-form>` element class is `PixiFormElement` (register it yourself with
`definePixiFormElement()` instead of importing the standalone bundle); its `config` property takes a
`PixiFormElementConfig`, and a submit without `onSubmit`/`action` arrives as a `pixiform-submit`
event whose detail is a `PixiFormSubmitDetail`. Add-on packages register new field types with
`registerFieldType()` (§32 uses it for `file`).

Without a build step, load the standalone bundle from a CDN, or better, download it and serve it from your own
origin so a strict `script-src 'self'` policy keeps working. Pin the version and add the integrity hash shown on the
[install page](https://pixiformui.lets.gen.in/docs/install/):

```html
<script type="module" src="/vendor/pixiformui.standalone.js"></script>
<!-- or: https://cdn.jsdelivr.net/npm/pixiformui@VERSION/pixiformui.standalone.js (the install page has the current version) -->
```

| File | Contents | For |
| --- | --- | --- |
| `pixiformui.js` | ESM, no dependencies (your bundler minifies it) | Apps with a bundler |
| `pixiformui.standalone.js` | Minified ESM (about 69 KB gzipped; the install page has the exact size); registers `<pixi-form>` and exports only the embedding surface (`mountPixiForm`, the element, `registerFieldType`, translate helpers) — import the full API from `pixiformui` | Plain HTML pages |
| `types/` | TypeScript declarations | Editors and type checking |

To build it yourself from the repository: `npm run build:lib` writes the same package to `dist-lib/`.

### 23.2 The config object

The object below is a `PixiFormConfig`; `mountPixiForm()` returns a `Promise<PixiFormHandle>`, and
every entry in `fields` is a `FieldConfig`.

```ts
import { mountPixiForm } from 'pixiformui';

const handle = await mountPixiForm(document.getElementById('signup')!, {
  title: 'Create account',
  subtitle: 'It takes a minute.',
  theme: 'teal',                 // preset name, a palette { theme, text, accent }, or a full Theme
  mode: 'auto',                  // 'light' | 'dark' | 'auto' (follows the OS live)
  layout: 'auto',                // 'auto': grows with content, the page scrolls | 'fill': fills the host
  maxWidth: 560,
  fields: [
    { type: 'text', name: 'firstName', label: 'First name', required: true, row: 'name' },
    { type: 'text', name: 'lastName', label: 'Last name', required: true, row: 'name' },
    { type: 'email', name: 'email', label: 'Email', required: true, info: 'Used to sign in.' },
    { type: 'password', name: 'password', label: 'Password', required: true, strengthMeter: true },
    { type: 'select', name: 'country', label: 'Country', options: [{ value: 'IN', label: 'India' }] },
    { type: 'otp', name: 'code', label: 'Code', length: 6, groupSize: 3 },
    { type: 'date', name: 'dob', label: 'Date of birth', max: 'today', row: 'more' },
    { type: 'phone', name: 'mobile', label: 'Mobile', defaultCountry: 'IN', row: 'more' },
    { type: 'date', name: 'call', label: 'Call me at', time: { step: 30 }, min: 'today' },
    { type: 'checkbox', name: 'terms', label: 'I accept the terms', required: true },
  ],
  submitText: 'Create account',
  resetText: 'Clear',
  form: { idleTimeoutMs: 180_000, botGuard: { minFillMs: 1500 } },
  onSubmit: async (values) => ({ ok: true, message: 'Welcome!' }),
});
```

**Field types:** `text`, `email`, `tel`, `url`, `number`, `textarea`, `password` (plus `strengthMeter`), `otp`,
`date` (DatePicker), `phone` (PhoneInput), `checkbox`, `switch`, `radio`, `select`, `slider`, and
`heading`/`paragraph` for static text, and `group` for a titled section with its own `fields` (see below). Each accepts the
same options as its control ([§5](#5-controls-reference)): `required`, `validators`, `info`, `formatters`, and so on.
Fields with the same `row` key sit side by side and stack below 520 px.

| Config | Default | Notes |
| --- | --- | --- |
| `layout` | `'auto'` | `'auto'`: the host takes the form's height and the page scrolls natively (`touch-action: pan-y`). Forms taller than about two screens use a canvas "window" that follows the page scroll, so any length stays within mobile canvas limits. `'fill'`: the canvas fills the host and scrolls internally, so give the host a height. |
| `transparent` | `true` in `auto` | The page background shows through around the card. |
| `card` | `true` | Rounded surface behind the form. |
| `maxPixelRatio` | — | Highest canvas pixel density, 1–3. The canvas holds 4 bytes per pixel, so this sets its memory. Unset: up to 2 when the form loads and up to 3 after the browser is zoomed in, so text is sharp at any zoom. `1.5` uses about 44% less canvas memory on Retina screens, with slightly softer text; `1` uses the least. When set, it caps every zoom level too. |
| `privacyScreen` | `true` | Covers the form when the window loses focus. |
| `popout` | `false` | `true` adds a button at the form's top-right corner that opens it in a larger dialog over the page and puts it back, keeping everything typed ([below](#pop-out-a-larger-view-without-losing-anything)). `{ label }` names the dialog for screen readers (default: the title). |
| `toasts` | `true` | Built-in success/failure toasts. Set `false` to show messages in your own UI via events. |
| `id` | — | Form identifier (analytics `formId`). |
| `action` | — | Submit without code: POST the serialized form here ([§25.2](#252-ajax-without-code-action)). `onSubmit` becomes optional. |
| `session` | — | URL returning `{ csrfToken, encryption }`, fetched before the first submit and after a 403. |
| `csrfToken`, `encryptionKey`, `submitOptions` | — | Static alternatives to `session`, plus extra `secureSubmit` options. |
| `a11y` | follows the OS | `label`, `textScale`, `highContrast`, `reducedMotion`, `forcedColors`, `followZoom`, `outline` ([§18](#18-accessibility)). |
| `analytics` | off | `onEvent`, `consent`, `sampleRate`, `events`, `excludeFields`, `trackAbandon` ([§24](#24-analytics)). |

**Groups:** wrap related fields in `{ type: 'group', title, fields: [...] }`. Options: `name`, `description`,
`info`, `collapsible`, `collapsed`, `variant` (`'outline'` | `'card'` | `'plain'`), `gap`, `disabled`, and `row`
(two groups side by side). Groups nest up to four levels. Values still submit flat, with no group prefix, so
your server rules don't change. Access them via `handle.groups[name]` (unnamed groups are `group1`, `group2`, …):

```ts
fields: [
  { type: 'group', title: 'Contact', description: 'How we reach you.', fields: [
    { type: 'email', name: 'email', label: 'Email', required: true },
    { type: 'phone', name: 'mobile', label: 'Mobile' },
  ] },
  { type: 'group', name: 'prefs', title: 'Preferences', collapsible: true, collapsed: true, fields: [
    { type: 'switch', name: 'paperless', label: 'Paperless statements', value: true },
  ] },
]
// handle.groups.prefs.setExpanded(true)
```

**The handle:** `values()`, `submit()`, `reset()`, `get(name)`, `controls`, `groups`, `analytics`, `setTheme(theme, mode?)`,
`toast(msg, kind)`, `on(type, fn)` / `once(type, fn)` → unsubscribe (typed events, [§26](#26-events-and-loading)),
`state`, `loaded`, `isDirty()`, `setVisible()` / `isVisible()`, `popOut()` / `popIn()` / `poppedOut`, plus `form`, `ui`
and `app` for advanced use, and `destroy()`.

#### Pop-out: a larger view without losing anything

Long or detailed forms are easier to fill in a focused view. With `popout: true` the form gets a small button at its
top-right corner. It opens the **same form** in a dialog over the page: the form's element moves into the dialog, so
values, errors, focus, passwords and the human check all stay exactly as they were, and nothing is rebuilt. A
placeholder keeps the page layout from jumping. The button (or Escape, or a click outside the form) puts it back.

```ts
const handle = await mountPixiForm(host, { title: 'Create your account', fields, popout: true, onSubmit });

// Or drive it from your own code, with or without the button:
handle.popOut();                 // open in the dialog
handle.popIn();                  // back to its place
handle.poppedOut;                // true while open
handle.on('popout', () => track('form_expanded'));
handle.on('popin', () => track('form_restored'));
```

While it's open, the rest of the page is inert (keyboard and screen readers stay in the dialog) and doesn't scroll.
An open list or calendar handles Escape first, so Escape closes the dialog only when nothing else needs it. The
button follows the theme, and only uses CSSOM styles, so a strict Content-Security-Policy needs no changes.
`<pixi-form>` has the same `popOut()` and `popIn()` methods, and fires `pixiform-popout` and `pixiform-popin`.

Always call `destroy()` when the form goes away: it wipes secrets, removes listeners and releases the canvas.

### 23.3 Plain HTML (no build tools)

```html
<head>
  <script type="module" src="/vendor/pixiformui.standalone.js"></script>
  <script type="module" src="/js/contact-form.js"></script>
</head>
<body>
  <section class="sidebar">
    <pixi-form id="contact"></pixi-form>     <!-- width comes from your CSS -->
  </section>
</body>
```

```js
// /js/contact-form.js
await customElements.whenDefined('pixi-form');
const el = document.getElementById('contact');
el.config = { title: 'Contact', fields: [/* … */], submitText: 'Save' };

// Without config.onSubmit, the element asks you via an event:
el.addEventListener('pixiform-submit', (e) => {
  e.detail.respondWith(fetch('/api/contact', { /* … */ }).then((r) => ({ ok: r.ok, message: 'Saved.' })));
});
el.addEventListener('pixiform-success', (e) => console.log(e.detail.result));
```

| Element event | `detail` |
| --- | --- |
| `pixiform-ready` | `{ handle }` |
| `pixiform-submit` | `{ values, respondWith(result \| Promise) }` (only when `config.onSubmit` is not set) |
| `pixiform-success` / `pixiform-failure` | `{ result }` |
| `pixiform-invalid` | `{ errors }` |
| `pixiform-change` | `{ name, value }` (secret fields carry a `Secret` handle) |

#### Methods on `<pixi-form>`

The custom element forwards the main form methods directly, so you can interact with it via `document.querySelector('pixi-form')`:

```js
const form = document.querySelector('pixi-form');

form.values()                 // Record<string, unknown> (all fields; passwords are Secret handles)
form.setValues({ ... })       // Updates non-secret fields, re-validates and repaints the canvas
form.get('email')             // Returns the individual Control instance (e.g. form.get('email').setValue('...'))
form.submit()                 // Programmatically triggers validation and onSubmit
form.reset()                  // Restores initial empty state
```

> **Note on DOM scraping:** Native `<input>` selectors like `document.querySelector('input')` will **not** find form fields, because every control is rendered on a `<canvas>`. Always use the `<pixi-form>` element methods or its `.handle` property.

Setting `el.config` again rebuilds the form. `el.handle` gives the live handle, and removing the element from the
DOM destroys it. Run the example with `npm run build:lib && npm run dev`, then open
`http://localhost:8787/examples/html/index.html`.

### 23.4 React

Import the published `<PixiForm>` component (or `usePixiForm()` hook) from `pixiformui/react`:

```tsx
import { useMemo, useRef } from 'react';
import type { PixiFormConfig, PixiFormHandle } from 'pixiformui';
import { PixiForm } from 'pixiformui/react';

const config = useMemo<PixiFormConfig>(() => ({
  fields: [/* … */],
  onSubmit: async (values) => { await api.save(values); return { ok: true }; },
}), []);                                          // memoise: a new object rebuilds the form

<PixiForm config={config} theme={accent} mode="auto" onReady={(h) => (handleRef.current = h)} />
```

- Safe under `<StrictMode>`: the double mount leaves exactly one canvas (verified in [examples/react/](examples/react/)).
- Changing `theme`/`mode` props re-themes live; only a new `config` object rebuilds.
- Event props (`onLoad`, `onChange`, `onSuccess`, `onFailure`, `onInvalid`, `onBlocked`, `onError`, `onReset`, `onStep`) stay reactive without rebuilding the canvas.
- Keep form values out of React state. Read them in `onSubmit`, or call `handle.values()` when needed.
  Secrets stay `Secret` handles.
- Next.js / SSR: `pixiformui/react` includes `'use client'` and accepts `skeleton` for SSR placeholders (§31).

### 23.5 Angular

Copy `examples/angular/src/app/pixi-form.component.ts` (standalone, Angular 16+):

```ts
@Component({
  imports: [PixiFormComponent],
  template: `<pixi-form [config]="config" [theme]="accent()" (success)="saved($event)" (ready)="handle = $event" />`,
})
export class SignupComponent {
  readonly accent = signal<'indigo' | 'teal'>('indigo');
  readonly config: PixiFormConfig = { fields: [/* … */], onSubmit: async (v) => ({ ok: true }) };
}
```

- The component mounts the form **outside the Angular zone**, so animation frames don't trigger change detection.
  `onSubmit` and all outputs re-enter the zone.
- Outputs: `ready`, `success`, `failure`, `invalid`, `valueChange`.
- Alternative: use the `<pixi-form>` web component with `schemas: [CUSTOM_ELEMENTS_SCHEMA]` and bind `[config]`.
- Verified here: the component typechecks with TypeScript 6 against `@angular/core` 22 and the published types
  (`cd examples/angular && npm install && npm run typecheck`). Run it in your own Angular app to test it end to end.

### 23.6 Vue 3

Import `<PixiForm>` or `usePixiForm()` from `pixiformui/vue`:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import type { PixiFormConfig } from 'pixiformui';
import { PixiForm } from 'pixiformui/vue';

const accent = ref<'indigo' | 'teal'>('indigo');
const config: PixiFormConfig = {
  fields: [/* … */],
  onSubmit: async (values) => ({ ok: true }),
};
</script>

<template>
  <PixiForm :config="config" :theme="accent" mode="auto" @success="onSaved" />
</template>
```

- Live `theme` / `mode` updates re-theme the canvas without rebuilding; only a new `config` reference rebuilds.
- Supports `skeleton` for SSR placeholders (`PIXIFORM_SKELETON_CSS`) and all `@load`, `@change`, `@success`, `@failure`, `@invalid`, `@error`, `@reset`, `@step`, and `@ready` events.

### 23.7 Svelte 4 / 5

Use the `pixiform` action from `pixiformui/svelte`:

```svelte
<script lang="ts">
  import type { PixiFormConfig } from 'pixiformui';
  import { pixiform } from 'pixiformui/svelte';

  let theme = 'indigo';
  const config: PixiFormConfig = {
    fields: [/* … */],
    onSubmit: async (values) => ({ ok: true }),
  };
</script>

<div use:pixiform={{ config, theme, mode: 'auto', onSuccess: (d) => console.log(d) }} />
```

- Works in both Svelte 4 and Svelte 5 with zero runtime dependency on `svelte`.
- Updates `theme` and `mode` live, keeps event callbacks reactive, and destroys the form on unmount.

### 23.8 Other frameworks

Any other framework works with `<pixi-form>` (setting its `.config` property) or `mountPixiForm()` inside the framework's mount/cleanup hooks.

### 23.7 Host page requirements

- **CSP:** `script-src 'self'` for the bundle is all it needs. No `'unsafe-eval'`, no workers (`worker-src 'none'`
  is fine), no `blob:` URLs.
- **Secure context:** HTTPS or localhost (Web Crypto, used by `sealSecret`).
- **Width:** the form takes its container's width; set it with your CSS. Heights are automatic in `auto` layout.
- **Multiple forms per page** are fine (there is no WebGL context limit to hit). Each has its own canvas, and keyboard focus moves only within its form.
- **Sticky or scrolling containers:** focused fields are scrolled into view inside whatever element scrolls, and the
  hidden keyboard proxy follows page scrolls (IME candidate windows stay aligned).
