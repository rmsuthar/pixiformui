# PixiFormUI Cookbook

Copy-paste recipes for common real-world form workflows using `pixiformui` and its subpath modules.

---

## 1. Sign-in with Encrypted Passwords (`PFE1`) & Passkey Autofill

Combine encrypted password sign-in with conditional UI WebAuthn passkeys (`getPasskey` / `passkeyAutofillAvailable`):

```ts
import { getPasskey, mountPixiForm, passkeyAutofillAvailable, sealSecret, secureSubmit, type Secret } from 'pixiformui';

const ac = new AbortController();
const res = await fetch('/api/session');
const session = await res.json(); // { csrfToken, encryption, passkeyOptions }

const form = await mountPixiForm(document.getElementById('login')!, {
  title: 'Sign in',
  fields: [
    { type: 'text', name: 'username', label: 'Username', required: true, autocomplete: 'username webauthn' },
    { type: 'password', name: 'password', label: 'Password', required: true, autocomplete: 'current-password' },
  ],
  submitText: 'Sign in',
  onSubmit: async (values) => {
    ac.abort(); // cancel conditional passkey prompt on password submit
    const password = await sealSecret(values.password as Secret, session.encryption, 'password');
    const r = await secureSubmit('/api/login', { username: values.username, password }, { csrfToken: session.csrfToken });
    return r.json();
  },
});

if (session.passkeyOptions && (await passkeyAutofillAvailable())) {
  void getPasskey(session.passkeyOptions, { mediation: 'conditional', signal: ac.signal })
    .then((credential) => secureSubmit('/api/passkey/login', { credential }, { csrfToken: session.csrfToken }))
    .catch(() => {}); // user cancelled or typed password instead
}
```

---

## 2. Job Application with Encrypted CV & Handwritten Signature

Use `pixiformui/file` for PFF1-encrypted uploads alongside `pixiformui/signature` for handwritten consent:

```ts
import { mountPixiForm } from 'pixiformui';
import { fileField } from 'pixiformui/file';
import { signatureField } from 'pixiformui/signature';

await mountPixiForm(document.getElementById('apply')!, {
  title: 'Application',
  action: '/api/apply',
  session: '/api/session',
  upload: '/api/upload',
  fields: [
    { type: 'text', name: 'name', label: 'Full name', required: true, row: 'id' },
    { type: 'email', name: 'email', label: 'Email', required: true, row: 'id' },
    fileField({ name: 'cv', label: 'Resume / CV', accept: ['.pdf', '.docx'], maxSize: 10 * 1024 * 1024, required: true }),
    signatureField({ name: 'signature', label: 'Applicant signature', required: true, format: 'svg', height: 120 }),
  ],
  submitText: 'Submit application',
});
```

---

## 3. Multi-Step Onboarding with AES-256-GCM Draft Autosave

Automatically encrypt and save non-secret answers (`pixiformui/drafts`), restoring saved fields automatically on reload without persisting secrets or human checks:

```ts
import { mountPixiForm } from 'pixiformui';
import { enableDraftAutosave } from 'pixiformui/drafts';

const handle = await mountPixiForm(document.getElementById('wizard')!, {
  title: 'Business onboarding',
  steps: [
    {
      title: 'Company',
      fields: [
        { type: 'text', name: 'company', label: 'Legal name', required: true },
        { type: 'text', name: 'taxId', label: 'Tax ID (PAN / EIN)', preset: 'in.pan' },
      ],
    },
    {
      title: 'Primary contact',
      fields: [
        { type: 'email', name: 'email', label: 'Work email', required: true },
        { type: 'phone', name: 'phone', label: 'Phone', defaultCountry: 'IN', required: true },
      ],
    },
  ],
  onSubmit: async (values) => saveOnboarding(values),
});

// Restores any non-expired encrypted draft immediately, saves debounced edits, and clears on `success`.
const drafts = await enableDraftAutosave(handle, {
  storageKey: 'onboarding-v1',
  storage: localStorage, // default is sessionStorage; IndexedDB holds a non-extractable CryptoKey if `key` is omitted
  onRestore: (draft) => console.log('Restored draft saved at', new Date(draft.savedAt)),
});
// Call `await drafts.clear()` for an explicit "Discard draft" button.
void drafts;
```

---

## 4. Built-in Chrome Locales + Dynamic Config Translation

Localize built-in PixiFormUI UI labels (date picker, OTP, file upload, signature buttons, validation prompts) with `pixiformui/locales`, paired with `pixiformui/translate` for custom field titles:

```ts
import { mountPixiForm } from 'pixiformui';
import { applyLocale } from 'pixiformui/locales';
import { translateConfig } from 'pixiformui/translate';

const baseConfig = applyLocale(
  {
    title: 'Contact support',
    fields: [
      { type: 'text', name: 'subject', label: 'Subject', required: true },
      { type: 'textarea', name: 'message', label: 'Message', required: true, rows: 4 },
    ],
    onSubmit: async (values) => sendTicket(values),
  },
  'es', // built-in packs: en, es, fr, de, pt, hi, ja, zh
);

const localized = await translateConfig(baseConfig, { url: '/api/translate', target: 'es' });
await mountPixiForm(document.getElementById('contact')!, localized);
```

---

## 5. Next.js App Router with SSR Skeleton (`pixiformui/react`)

Render an accessible placeholder on the server (`PIXIFORM_SKELETON_CSS`) that smoothly swaps for the interactive `<canvas>` on hydration:

```tsx
// app/SignupClient.tsx
'use client';
import { useMemo, useState } from 'react';
import type { PixiFormConfig } from 'pixiformui';
import { PixiForm } from 'pixiformui/react';

export function SignupClient() {
  const [status, setStatus] = useState('');
  const config = useMemo<PixiFormConfig>(
    () => ({
      title: 'Create account',
      fields: [
        { type: 'email', name: 'email', label: 'Work email', required: true },
        { type: 'password', name: 'password', label: 'Password', required: true, strengthMeter: true },
      ],
      action: '/api/signup',
      session: '/api/session',
    }),
    [],
  );

  return (
    <>
      <PixiForm config={config} skeleton onSuccess={(e) => setStatus(e.result.message ?? 'Done')} />
      <p role="status" aria-live="polite">{status}</p>
    </>
  );
}
```

Include `PIXIFORM_SKELETON_CSS` from `pixiformui/ssr` once in your layout stylesheet or nonce-protected `<style>` tag.

---

## 6. Submit Confirmation Gate (`beforesubmit`)

Intercept a valid submission before requests or `onSubmit` fire—for example, to display a confirmation modal:

```ts
let confirmed = false;
handle.on('beforesubmit', (e) => {
  if (confirmed) return;
  e.preventDefault();
  showConfirmModal({
    summary: `Submit registration for ${String(e.values.email)}?`,
    onConfirm: () => {
      confirmed = true;
      void handle.submit();
    },
  });
});
```
