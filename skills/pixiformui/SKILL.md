---
name: pixiformui
description: Build secure canvas forms with PixiFormUI (the pixiformui npm package): mountPixiForm configs, field types, validation and business rules, encrypted password and file fields (PFE1/PFF1), multi-step forms, timed exams, translations, SSR, React/Vue/Angular embedding and PixiForm Cloud endpoints. Use when code imports pixiformui, calls mountPixiForm or mountExam, uses the pixi-form element, or the user asks for a PixiFormUI or PixiForm form.
---

# PixiFormUI

PixiFormUI draws a whole form on a `<canvas>`. Values live in JavaScript memory, never in the page DOM, so browser
extensions, DOM scrapers and session-replay tools can't read them. Screen readers still work through a hidden
accessibility outline the library maintains. Password and file fields are encrypted in the browser.

Docs: https://pixiformui.lets.gen.in/docs/guide/ · Playground: https://pixiformui.lets.gen.in/playground/

## Start

```bash
npm create pixiformui@latest my-app                       # Vite + TypeScript + reference server
npm create pixiformui@latest my-app -- --template react   # or: next (SSR)
npm install pixiformui                                    # add to an existing app
```

```ts
import { mountPixiForm } from 'pixiformui';

const form = await mountPixiForm(document.getElementById('signup')!, {
  title: 'Create your account',
  submitText: 'Sign up',
  fields: [
    { type: 'text', name: 'name', label: 'Name', required: true, row: 'a' },
    { type: 'email', name: 'email', label: 'Email', required: true, row: 'a' },
    { type: 'password', name: 'password', label: 'Password', required: true, strengthMeter: true },
    { type: 'checkbox', name: 'terms', label: 'I accept the terms', required: true },
  ],
  onSubmit: async (values) => ({ ok: true, message: 'Account created.' }),
});
// form.values(), form.get('email'), form.on('change', e => …), form.destroy()
```

`mountPixiForm` runs in the browser only. In frameworks, call it after mount (`useEffect`, `onMounted`, `onMount`,
`ngAfterViewInit`) and call `destroy()` on unmount. Without a bundler: `<script type="module"
src="/vendor/pixiformui.standalone.js">` registers `<pixi-form>`.

## Rules that matter

1. **Use `fields` or `steps`, never both.** A config needs at least one of them.
2. **Field `name`s are unique** and become the keys of the submitted values (groups don't nest the keys).
3. **Validators return a message or `null`.** They run in order and stop at the first failure; `required` runs
   first. Async validators are fine.
4. **Pick the right place for a check:**
   - only this field's value → `validators` on the field;
   - another field too → a validator using `ctx.getField('other')?.getValue()`;
   - the whole form, a server or a database (reserved names, stock, limits) → `onSubmit` returning
     `{ ok: false, message, fieldErrors: { field: 'message' } }`. Each message shows under its field.
5. **Always repeat the checks on the server.** Browser checks are for feedback; anyone can skip them. Keep shared
   rules in one file used by both (`ruleValidator` / `fromRule`, see the guide's "Shared rules").
6. **Password values are `Secret` objects, not strings.** Never log them, put them in analytics or send them in
   plain text: use `action` + `session` (or `form.serialize({ encryptionKey })`) so they are sealed with PFE1, and
   decrypt only on the server.
7. **Strict CSP friendly:** serve the bundle from your own origin with `script-src 'self'`; the library uses no
   `eval` and no inline scripts. Don't add `'unsafe-inline'` to make something work.
8. **Server replies** use one shape: `{ ok, message?, fieldErrors?, challenge? }`. Pass `challenge` back from every
   response when using encryption (the library does this for `action` forms).
9. **Hidden fields (`showIf` false) aren't validated or submitted.** Use plain-data conditions so configs stay JSON.
10. **Don't put real secrets in configs.** Configs often end up in the page or the playground.

## Submitting

| Need | Use |
| --- | --- |
| Your own code decides | `onSubmit: async (values, form) => SubmitResult` |
| POST JSON with CSRF and encrypted passwords, no code | `action: '/api/signup', session: '/api/session'` |
| Encrypted files | `pixiformui/file` + `upload: '/api/upload'` (see the files recipe) |
| Hosted, end-to-end encrypted inbox | PixiForm Cloud: `action: 'https://cloud.pixiformui.lets.gen.in/f/<formId>'` |

`session` must return `{ csrfToken, encryption: { alg: 'PFE1', kid, spki, challenge } }`. The create-pixiformui
starter's `server/server.ts` and `server/pfe.ts` implement sessions, CSRF, rate limits and PFE1 decryption;
decryptors for Python, Java and Go are in `server/decrypt/`.

## Feature map

| Want | How |
| --- | --- |
| Side-by-side fields | same `row: 'x'` on neighbouring fields |
| Sections | `{ type: 'group', title, collapsible, fields: [...] }` |
| Conditional fields | `showIf: { field: 'kind', equals: 'business' }` (also `in`, `gte`, `filled`, `all`, `any`, `not`) |
| Wizard / multi-step | `steps: [{ title, description?, showIf?, fields }]`; Next validates the current step |
| Timed exam | `mountExam` from `pixiformui/exam` (score and enforce the deadline on the server) |
| Visitor's language | `translateConfig(config, { url })` from `pixiformui/translate` |
| Encrypted uploads | `fileField({...})` from `pixiformui/file` |
| SSR placeholder | `pixiformSkeleton(config)` + `PIXIFORM_SKELETON_CSS` from `pixiformui/ssr` |
| Theme | `theme: 'indigo'` (or teal, rose, amber, violet, slate), a palette, or a full theme; `mode: 'auto' \| 'light' \| 'dark'` |
| Pop-out dialog | `popout: true` |
| Analytics without values | `analytics: { onEvent: analyticsAdapters.ga4() }` (events never include values) |
| Bots | built-in timing guard, `{ type: 'humancheck' }`, optional `captcha: () => token` |
| Custom control | `{ type: 'custom', create: (ui) => new MyControl(ui, …) }` or `registerFieldType` |

## Where to look next

- [reference/config.md](reference/config.md): every field type and its options, the config keys, the handle API.
- [reference/recipes.md](reference/recipes.md): business rules, encryption on the server, files, steps, exams,
  translation, SSR, React/Vue/Angular wrappers, Cloud, testing.

## Testing

Drive forms the way people do, through the accessibility outline: in Playwright,
`page.locator('#host .pixiform-a11y [aria-label]')` holds one labelled element per field; focus it, then type with
the keyboard (one hidden input relays keystrokes and never holds field content).
Wait for `handle.loaded` (or the host's `data-pixiform-state="ready"`) before interacting.

## Common mistakes

- Reading values from the DOM: there are none. Use `handle.values()` or `form.serialize()`.
- Calling `mountPixiForm` during SSR: render `pixiformSkeleton` on the server, mount in the browser.
- Forgetting `destroy()` on unmount. React StrictMode mounts effects twice in development, so guard with a
  cancelled flag and destroy the handle in the cleanup (see the React recipe).
- Sending the exam answer key to the browser, or trusting the browser's clock for deadlines.
- Treating integrity signals (tab switches, pastes) as proof of cheating; they are signals for a person to review.
