# PixiFormUI

**Secure JavaScript forms rendered on canvas.** Every field is drawn on a `<canvas>`, so what people type lives in
wipeable memory, not in the page DOM. Browser extensions, session-replay scripts and injected code can't read it with
`querySelector`. Passwords and uploaded files leave the browser encrypted.

- 🔐 End-to-end encrypted passwords (`PFE1`: ECDH P-256 + AES-256-GCM) & **Web Worker** encrypted files (`PFF1`, with automatic main-thread fallback), with server decryptors for Node, Python, Go, C#, Ruby, PHP and Java
- 🔑 WebAuthn **passkeys** (`createPasskey` / `getPasskey` conditional UI) + opt-in browser autofill
- ⚖️ Shared validation rules for browser, server and AI agents (JSON Schema), declarative `values` defaults, + **32 built-in presets** (PAN, Aadhaar, SSN, IBAN, cards, postcodes…)
- ✍️ Modular add-ons: handwritten **`SignaturePad`** (`pixiformui/signature`), AES-GCM **encrypted draft autosave** (`pixiformui/drafts`), and timed **exams** (`pixiformui/exam`)
- 🌍 **RTL layout** (`dir: 'rtl' | 'auto'`), **8 chrome locale packs** (`pixiformui/locales`), and dynamic translation (`pixiformui/translate`)
- ♿ WCAG 2.2 AA accessibility outline ([VPAT](https://pixiformui.lets.gen.in/docs/accessibility/)), keyboard operation, high contrast, forced colors, reduced motion, zoom
- 🧩 Published **React** (`pixiformui/react`), **Vue 3** (`pixiformui/vue`), **Svelte 4/5** (`pixiformui/svelte`), **SSR skeleton** (`pixiformui/ssr`), `<pixi-form>` web component (`pixiformui/standalone`), Angular, or `mountPixiForm()` anywhere
- 📦 ≈__PIXIFORM_SIZE_KB__ KB gzipped standalone, **zero runtime dependencies**, tree-shakeable ESM, SHA-384 `integrity.json`, strict CSP (no `unsafe-eval`; optional Blob Web Worker for file encryption falls back cleanly to main thread)

**Docs and live demo:** https://pixiformui.lets.gen.in · **Source:** https://github.com/rmsuthar/pixiformui

> **☁️ No server? Use [PixiForm Cloud](https://cloud.pixiformui.lets.gen.in/).** Point a form at your Cloud endpoint and
> skip the backend: submissions are end-to-end encrypted to a key only you hold, with bot protection, webhooks and
> email alerts built in. **Free plan: 100 submissions a month, no card needed.**
> [Start free](https://cloud.pixiformui.lets.gen.in/) · [Pro & Enterprise](https://pixiformui.lets.gen.in/pro/)

## Install

```bash
npm install pixiformui    # or: pnpm add · yarn add · bun add pixiformui
```

ES modules only: use `import … from 'pixiformui'` (there is no CommonJS `require()` build).

## Quick start

```ts
import { mountPixiForm } from 'pixiformui';

const form = await mountPixiForm(document.getElementById('signup')!, {
  title: 'Create account',
  theme: 'indigo',
  fields: [
    { type: 'text', name: 'name', label: 'Name', required: true },
    { type: 'email', name: 'email', label: 'Email', required: true },
    { type: 'password', name: 'password', label: 'Password', required: true, strengthMeter: true },
    { type: 'checkbox', name: 'terms', label: 'I accept the terms', required: true },
  ],
  action: '/api/register',   // POSTs JSON; password fields are encrypted
  session: '/api/session',   // returns { csrfToken, encryption }
});

form.on('success', (e) => console.log(e.result.message));
```

### React / Next.js (`pixiformui/react`)

```tsx
import { useMemo } from 'react';
import type { PixiFormConfig } from 'pixiformui';
import { PixiForm } from 'pixiformui/react';

export function SignupForm() {
  const config = useMemo<PixiFormConfig>(() => ({
    fields: [{ type: 'email', name: 'email', label: 'Email', required: true }],
    onSubmit: async (values) => ({ ok: true, message: `Saved ${values.email}` }),
  }), []);
  return <PixiForm config={config} skeleton />; // StrictMode-safe; `'use client'` built in
}
```

### Vue 3 (`pixiformui/vue`) & Svelte 4/5 (`pixiformui/svelte`)

```vue
<!-- Vue 3 -->
<script setup lang="ts">
import { PixiForm } from 'pixiformui/vue';
const config = { fields: [{ type: 'email', name: 'email', label: 'Email', required: true }] };
</script>
<template><PixiForm :config="config" @success="(d) => console.log(d)" /></template>
```

```svelte
<!-- Svelte 4 / 5 -->
<script lang="ts">
  import { pixiform } from 'pixiformui/svelte';
  const config = { fields: [{ type: 'email', name: 'email', label: 'Email', required: true }] };
</script>
<div use:pixiform={{ config, onSuccess: (d) => console.log(d) }} />
```

### Plain HTML

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/pixiformui@__PIXIFORM_VERSION__/pixiformui.standalone.js"></script>
<pixi-form id="contact"></pixi-form>
<script type="module">
  document.getElementById('contact').config = {
    fields: [{ type: 'email', name: 'email', label: 'Email', required: true }],
    onSubmit: async (values) => ({ ok: true, message: 'Thanks!' }),
  };
</script>
```

For production, download the bundle and serve it from your own origin (see the
[install page](https://pixiformui.lets.gen.in/docs/install/) for versioned files and integrity hashes).

## Subpath exports

| Import | Purpose |
| --- | --- |
| `pixiformui` | Core ESM runtime, controls, rules, presets, `mountPixiForm()`, security & passkeys |
| `pixiformui/react` | `<PixiForm>` component & `usePixiForm()` hook (`react >= 18` optional peer) |
| `pixiformui/vue` | `<PixiForm>` component & `usePixiForm()` composable (`vue >= 3.0` optional peer) |
| `pixiformui/svelte` | `pixiform` Svelte action (`use:pixiform`, Svelte 4 & 5 compatible, zero Svelte dep) |
| `pixiformui/standalone` | Minified all-in-one bundle; auto-registers `<pixi-form>` |
| `pixiformui/ssr` | `pixiformSkeleton()` + `PIXIFORM_SKELETON_CSS` (zero DOM required) |
| `pixiformui/file` | `FileInput`, `fileField()`, and Web Worker `PFF1` encrypted file uploads (`pixiformui/file/standalone` for HTML) |
| `pixiformui/signature` | `SignaturePad` & `signatureField()` handwritten canvas signatures (SVG / PNG / JSON) |
| `pixiformui/drafts` | `enableDraftAutosave()` & `sealDraftSnapshot()` AES-256-GCM save-and-resume drafts |
| `pixiformui/locales` | `applyLocale()` & 8 built-in chrome locale packs (`en`, `es`, `fr`, `de`, `pt`, `hi`, `ja`, `zh`) |
| `pixiformui/translate` | `translateConfig()` dynamic form translation |
| `pixiformui/exam` | `mountExam()` timed exams & integrity logging |
| `pixiformui/integrity.json` | Machine-readable SHA-384 Subresource Integrity hashes |

## Use with AI coding assistants

PixiFormUI ships an [Agent Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview) that
teaches assistants such as Claude Code the config format, field types, validation and business rules, encryption,
multi-step forms, exams, SSR and testing. New projects from `npm create pixiformui` get it in
`.claude/skills/pixiformui/` automatically. In an existing project, copy it from the package:

```bash
mkdir -p .claude/skills && cp -r node_modules/pixiformui/skills/pixiformui .claude/skills/
```

## Documentation

- [Developer guide](https://pixiformui.lets.gen.in/docs/guide/): setup, controls, theming, validation, server, accessibility, events
- [Cookbook](https://pixiformui.lets.gen.in/docs/cookbook/): passkeys, encrypted uploads, signatures, drafts, locales, SSR
- [Migration guides](https://pixiformui.lets.gen.in/docs/migrations/): migrating from HTML `<form>`, Formik, or React Hook Form
- [Encryption spec (PFE1)](https://pixiformui.lets.gen.in/docs/encryption/)
- [Accessibility VPAT (WCAG 2.2 AA)](https://pixiformui.lets.gen.in/docs/accessibility/) · [API stability policy](https://pixiformui.lets.gen.in/docs/stability/)
- [Release notes & bundle sizes](https://pixiformui.lets.gen.in/releases/)

## PixiForm Cloud

The hosted backend for PixiFormUI forms: no server to run, end-to-end encrypted submissions you decrypt in your
browser, signed webhooks, email alerts, CSV export and an embed snippet for any site, WordPress or React/Next.js.

- **Start free:** https://cloud.pixiformui.lets.gen.in (100 submissions a month, no card)
- **Paid plans, secure card field, Pro controls, Enterprise:** https://pixiformui.lets.gen.in/pro/

## Support and contact

- **Questions, integration help, enterprise and compliance:** ravindra.suthar@me.com
- **LinkedIn:** https://www.linkedin.com/in/ravindrasuthar/
- **Bugs and feature requests:** https://github.com/rmsuthar/pixiformui/issues
- **Privacy policy:** https://pixiformui.lets.gen.in/privacy/ · **Terms:** https://pixiformui.lets.gen.in/terms/

## License

MIT
