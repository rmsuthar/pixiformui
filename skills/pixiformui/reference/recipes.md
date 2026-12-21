# PixiFormUI recipes

## Business rules with custom messages

```ts
const RESERVED = new Set(['admin', 'root', 'support']);

mountPixiForm(host, {
  fields: [
    {
      type: 'text', name: 'username', label: 'Username', required: true, maxLength: 24,
      validators: [                                           // field-only checks, in order
        (v) => (/\s/.test(String(v)) ? 'Usernames can’t contain spaces.' : null),
        (v) => (String(v).length >= 3 ? null : 'Use at least 3 characters.'),
        async (v) => ((await api.isTaken(String(v))) ? 'That username is taken.' : null),
      ],
    },
    { type: 'date', name: 'start', label: 'Start', required: true, row: 'd' },
    {
      type: 'date', name: 'end', label: 'End', required: true, row: 'd',
      validators: [(v, ctx) => {                              // cross-field check
        const start = ctx.getField?.('start')?.getValue() as string | null;  // dates are ISO strings
        return start && v && String(v) < start ? 'The end must be after the start.' : null;
      }],
    },
  ],
  onSubmit: async (values) => {                               // whole-form and server checks
    if (RESERVED.has(String(values.username))) {
      return { ok: false, message: 'Please choose another username.', fieldErrors: { username: 'That username is reserved.' } };
    }
    const res = await fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
    const data = await res.json();
    return res.ok ? { ok: true, message: 'Account created.' } : { ok: false, message: data.message, fieldErrors: data.fieldErrors };
  },
});
```

The server must repeat every rule. Values from `onSubmit` contain `Secret` handles for passwords; to send them, use
the next recipe instead of `JSON.stringify(values)`.

## Encrypted passwords (PFE1), no submit code

Browser:

```ts
mountPixiForm(host, {
  action: '/api/signup',      // POSTs JSON; password fields arrive as "pfe1.…" envelopes
  session: '/api/session',    // { csrfToken, encryption: { alg: 'PFE1', kid, spki, challenge } }
  fields: [
    { type: 'email', name: 'email', label: 'Email', required: true },
    { type: 'password', name: 'password', label: 'Password', required: true, strengthMeter: true, autocomplete: 'new-password' },
  ],
});
```

Server (Node, `server/pfe.ts` from the starter; Python, Java and Go versions are in `server/decrypt/`):

```ts
const bytes = openEnvelope(body.password, keyRing.byKid, `${challenge}|password`); // throws on any failure
try { /* hash with Argon2id / bcrypt, or verify */ } finally { bytes.fill(0); }
// reply { ok, message?, fieldErrors?, challenge: nextChallenge }: each challenge works once
```

Never log the envelope or the decrypted bytes, and never decrypt in the browser.

## Encrypted file uploads

```ts
import { mountPixiForm } from 'pixiformui';
import { fileField } from 'pixiformui/file';

mountPixiForm(host, {
  action: '/api/apply', session: '/api/session', upload: '/api/upload',
  fields: [
    { type: 'text', name: 'name', label: 'Full name', required: true },
    fileField({ name: 'cv', label: 'CV', accept: ['.pdf', '.docx'], maxSize: 10 * 1024 * 1024, required: true }),
  ],
});
// The form posts { name, cv: [{ id, key: 'pfe1.…' }] }; each file was encrypted and uploaded first.
```

Server: `openFile(ref.key, storedBytes, keyRing, `${challenge}|cv[${i}]`)` returns `{ manifest: { name, type, size },
data }`. The manifest is untrusted: sanitize the file name.

## Multi-step form

```ts
mountPixiForm(host, {
  title: 'Open an account', submitText: 'Open account',
  steps: [
    { title: 'About you', fields: [
      { type: 'text', name: 'fullName', label: 'Full name', required: true },
      { type: 'radio', name: 'kind', label: 'Account type', value: 'personal', options: [
        { value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }] },
    ] },
    { title: 'Your business', showIf: { field: 'kind', equals: 'business' }, fields: [
      { type: 'text', name: 'company', label: 'Company name', required: true },
    ] },
    { title: 'Contact', fields: [{ type: 'email', name: 'email', label: 'Email', required: true }] },
  ],
  onSubmit: async (values) => save(values),   // one submission with every step's values
});
```

## Timed exam

```ts
import { mountExam } from 'pixiformui/exam';

const exam = await mountExam(host, { title: 'Unit 3 quiz', action: '/api/answers', session: '/api/session' }, {
  endsAt: deadlineFromYourServer,           // or timeLimit: 20 * 60 (seconds); prefer the server's deadline
  shuffleQuestions: true, shuffleOptions: true,
  questions: [
    { id: 'q1', text: 'Which planet is the largest?', options: ['Earth', 'Jupiter', 'Mars'] }, // values a, b, c
    { id: 'q2', text: 'Why do we have seasons?', answer: 'long' },
  ],
  integrity: { requireFullscreen: true, blockPaste: true, maxViolations: 3 },
});
```

The server receives each answer by question id plus `examReport` (JSON: time taken, marked questions, how it ended,
and an integrity log of events with times, never content). Keep the answer key on the server, score there, and
reject submissions after the deadline. PixiForm Cloud hosts this for you (quizzes with question pools, candidate
links, a timeline and a risk score per attempt).

## Visitor's language

```ts
import { translateConfig } from 'pixiformui/translate';

mountPixiForm(host, await translateConfig(config, {
  url: 'https://cloud.pixiformui.lets.gen.in/f/<formId>/translate',   // or translate: (strings, target) => …
}));
```

Only the form's own texts are sent, never answers. On failure or after 4 s the original config is used.

## React

Use the published `pixiformui/react` entrypoint (`PixiForm` and `usePixiForm`, `'use client'` built in):

```tsx
import { useMemo, useRef } from 'react';
import type { PixiFormConfig, PixiFormHandle } from 'pixiformui';
import { PixiForm } from 'pixiformui/react';

export function SignupForm({ accent }: { accent: 'indigo' | 'teal' }) {
  const handle = useRef<PixiFormHandle | null>(null);
  const config = useMemo<PixiFormConfig>(() => ({ // memoise config: a new object rebuilds
    fields: [{ type: 'email', name: 'email', label: 'Email', required: true }],
    onSubmit: async (values) => save(values),
  }), []);

  return <PixiForm config={config} theme={accent} onReady={(h) => (handle.current = h)} />;
}
```

Keep form values out of React state; read them in `onSubmit` or with `handle.values()`.

## Signature pad

```ts
import { mountPixiForm } from 'pixiformui';
import { signatureField } from 'pixiformui/signature';

mountPixiForm(host, {
  fields: [signatureField({ name: 'signature', label: 'Signature', required: true, format: 'svg' })],
  onSubmit: async (values) => save(values), // SVG string (or data URL / JSON strokes)
});
```

## Encrypted drafts & locales

```ts
import { applyLocale } from 'pixiformui/locales';
import { enableDraftAutosave } from 'pixiformui/drafts';

const localized = applyLocale(config, 'es'); // built-in packs: en, es, fr, de, pt, hi, ja, zh
const handle = await mountPixiForm(host, localized);
// Restores any saved non-secret draft on mount, autosaves on changes, and clears on `success`.
await enableDraftAutosave(handle, { storageKey: 'my-form', storage: localStorage });
```

## Vue, Svelte, Angular

Same pattern: mount in `onMounted` / `onMount` / `ngAfterViewInit` on an element ref, keep the handle, call
`destroy()` in `onBeforeUnmount` / the returned cleanup / `ngOnDestroy`. An Angular example is in
`examples/angular/` in the repository.

## SSR (Next.js, Remix, Astro)

```ts
// server: a lightweight placeholder with the labels
import { pixiformSkeleton, PIXIFORM_SKELETON_CSS } from 'pixiformui/ssr';
const html = `<style>${PIXIFORM_SKELETON_CSS}</style><div id="signup">${pixiformSkeleton(config)}</div>`;
// browser: mountPixiForm(document.getElementById('signup')!, config) replaces it
```

In Next.js, render the wrapper in a `'use client'` component (or `dynamic(..., { ssr: false })`), or use
`npm create pixiformui@latest my-app -- --template next`.

## PixiForm Cloud (hosted, end-to-end encrypted)

Create a form at https://cloud.pixiformui.lets.gen.in (it gives the form id and the owner's public key), then:

```ts
mountPixiForm(host, {
  action: 'https://cloud.pixiformui.lets.gen.in/f/<formId>',
  session: 'https://cloud.pixiformui.lets.gen.in/f/<formId>/session',
  fields,
});
```

Add the site's origin to the form's allowed origins. Submissions are sealed to the owner's key in the browser and
decrypted only in the owner's dashboard. Webhooks, retention, files, translations and quizzes are configured there.

Or save the form's design (plain JSON: texts, then `fields` or `steps`) in the dashboard's Design tab, and load it
by id. The reply already contains `action`, `session` and `submitOptions`, and only the form's allowed sites get it:

```ts
const res = await fetch('https://cloud.pixiformui.lets.gen.in/f/<formId>/config');
if (res.ok) mountPixiForm(host, (await res.json()).config);   // edit the design in Cloud, every page updates
```

An Adobe Experience Manager component that does this is in `examples/aem/`.

## Testing with Playwright

```ts
await page.goto('/signup');
const outline = page.locator('#signup .pixiform-a11y');            // the accessibility outline
await expect(outline).toHaveAttribute('aria-label', 'Create your account');
// Focus a field the way a screen reader does: through its outline item (names may add state after a comma).
await outline.locator('[aria-label="Email"], [aria-label^="Email, "]').first().evaluate((el: HTMLElement) => el.focus());
await page.keyboard.type('ada@example.com');
await page.keyboard.press('Tab');
```

Assert on what users perceive (labels, error messages, toasts) through the outline; there are no `<input>`s to
query.
